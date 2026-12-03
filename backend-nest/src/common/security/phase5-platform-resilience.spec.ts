import { ForbiddenException } from '@nestjs/common';
import * as WebSocket from 'ws';
import { AiCreditsService } from '../../ai/ai-credits.service';
import { AiController } from '../../ai/ai.controller';
import { DerivClient } from '../../deriv/deriv.client';
import { Mt5Gateway } from '../../mt5/mt5.gateway';
import { ReportParserService } from '../../import/report-parser.service';

describe('Phase 5 Platform Resilience: AI Credits Concurrency, DerivClient, Mt5Gateway & Parsers', () => {
    it('AiCreditsService recovers from 23505 insert race and prevents over-refund via CTE deductedAmount', async () => {
        const planPerm: any = {
            getUserAiDailyAllowance: jest.fn(async () => ({
                tier: 'PRO',
                rawTier: 'PRO',
                dailyLimit: 1500,
            })),
        };

        // 1. Concurrent initial creation 23505 recovery
        const createdRecord = {
            userId: 'u-race-1',
            planTier: 'PRO',
            dailyLimit: 1500,
            creditsRemaining: 1500,
            creditsUsedToday: 0,
            totalCreditsUsed: 0,
            lastResetDate: '2026-12-03',
        };
        const creditsRepo: any = {
            findOne: jest
                .fn()
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce({ ...createdRecord }),
            create: jest.fn((e: any) => e),
            save: jest.fn().mockRejectedValueOnce(Object.assign(new Error('duplicate key value'), { code: '23505' })),
        };
        const ds1: any = { query: jest.fn() };
        const svc1 = new AiCreditsService(ds1, creditsRepo, planPerm);
        const status = await svc1.getCreditStatus('u-race-1');
        expect(status.creditsRemaining).toBe(1500);

        // 2. Concurrent reserveCredits: stale pre-read saw 10, but by the time FOR UPDATE runs only 3 remained!
        const concurrentBeforeRead = {
            userId: 'u-race-2',
            planTier: 'PRO',
            dailyLimit: 1500,
            creditsRemaining: 10,
            creditsUsedToday: 1490,
            totalCreditsUsed: 1490,
            lastResetDate: svc1.getCurrentDateKey(),
        };
        const repo2: any = {
            findOne: jest.fn(async () => ({ ...concurrentBeforeRead })),
            save: jest.fn(async (e: any) => e),
            create: jest.fn((e: any) => e),
        };
        const ds2: any = {
            query: jest.fn(async () => [
                [
                    {
                        userId: 'u-race-2',
                        planTier: 'PRO',
                        dailyLimit: 1500,
                        creditsRemaining: 0,
                        creditsUsedToday: 1500,
                        totalCreditsUsed: 1500,
                        lastResetDate: concurrentBeforeRead.lastResetDate,
                        deductedAmount: 3,
                    },
                ],
            ]),
        };
        const svc2 = new AiCreditsService(ds2, repo2, planPerm);
        const res = await svc2.reserveCredits('u-race-2', 8);
        expect(res.reserved).toBe(true);
        // Must report 3 (actual atomic deduction), NOT 10 (10 - 0 stale diff)!
        expect(res.reservedAmount).toBe(3);
    });

    it('AiController.forceGenerate refunds reserved credits on generation error and rejects exhausted balance', async () => {
        const accountRepo: any = {
            findOne: jest.fn(async () => ({ id: 'acc-1', userId: 'u-ai-1' })),
        };
        const aiCreditsService: any = {
            reserveCredits: jest
                .fn()
                .mockResolvedValueOnce({
                    reserved: true,
                    reservedAmount: 8,
                    credits: { dailyLimit: 1500, creditsRemaining: 1492 },
                })
                .mockResolvedValueOnce({
                    reserved: false,
                    reservedAmount: 0,
                    credits: { dailyLimit: 1500, creditsRemaining: 0 },
                }),
            settleReservedCredits: jest.fn(async () => ({ creditsUsed: 0, credits: {} })),
            calculateInteractionCost: jest.fn(() => ({ cost: 12, estimatedTokens: 100 })),
        };
        const aiService: any = {
            generateInsights: jest.fn().mockRejectedValueOnce(new Error('LLM 503 upstream timeout')),
        };

        const controller = new AiController(
            aiService,
            {} as any,
            aiCreditsService,
            accountRepo,
            {} as any,
        );

        await expect(
            controller.forceGenerate({ user: { id: 'u-ai-1' }, headers: {} }, {
                accountId: 'acc-1',
                metrics: {},
            } as any),
        ).rejects.toThrow('LLM 503');
        expect(aiCreditsService.settleReservedCredits).toHaveBeenCalledWith('u-ai-1', 8, 0);

        await expect(
            controller.forceGenerate({ user: { id: 'u-ai-1' }, headers: {} }, {
                accountId: 'acc-1',
                metrics: {},
            } as any),
        ).rejects.toThrow(ForbiddenException);
    });

    it('DerivClient handles non-OPEN socket sends safely and uses monotonic non-zero req_ids without TDZ', async () => {
        const client = new DerivClient('1089');
        expect(client.send({ ping: 1 })).toBe(false);

        const sentPayloads: any[] = [];
        (client as any).isConnected = true;
        (client as any).isAuthorized = true;
        (client as any).ws = {
            readyState: WebSocket.OPEN,
            send: (raw: string) => {
                sentPayloads.push(JSON.parse(raw));
            },
        };

        const p1 = client.request({ balance: 1 }, 'balance', 5000);
        const p2 = client.request({ time: 1 }, 'time', 5000);

        expect(sentPayloads).toHaveLength(2);
        expect(sentPayloads[0].req_id).toBe(1);
        expect(sentPayloads[1].req_id).toBe(2);

        (client as any).messageSubject.next({ msg_type: 'balance', req_id: 1, balance: { balance: 100 } });
        (client as any).messageSubject.next({ msg_type: 'time', req_id: 2, time: 123456 });
        await expect(p1).resolves.toMatchObject({ msg_type: 'balance' });
        await expect(p2).resolves.toMatchObject({ msg_type: 'time' });

        // Simulate CLOSING socket during request()
        (client as any).ws = { readyState: WebSocket.CLOSING, send: jest.fn() };
        await expect(client.request({ ping: 1 }, 'ping', 5000)).rejects.toThrow('not connected');
    });

    it('Mt5Gateway blocks revoked JWT jti even with active cache and cleans client timeouts', async () => {
        const jwtService: any = {
            verifyAsync: jest.fn().mockResolvedValue({ id: 'u-ws-1', jti: 'jti-revoked-99' }),
        };
        const cacheManager: any = {
            get: jest.fn().mockResolvedValue('active'),
        };
        const redisSecurity: any = {
            getValue: jest.fn(async (k: string) => (k === 'jwt_revoked:jti-revoked-99' ? '1' : null)),
        };

        const gateway = new Mt5Gateway(
            jwtService,
            { get: jest.fn() } as any,
            undefined,
            undefined,
            undefined,
            cacheManager,
            undefined,
            undefined,
            redisSecurity,
        );

        await expect((gateway as any).verifySocketToken('fake.jwt.token')).rejects.toThrow(
            'revogada',
        );

        const clientMock: any = {
            emit: jest.fn(),
            disconnect: jest.fn(),
        };
        const timer = setTimeout(() => {}, 60_000);
        (gateway as any).clients.set(clientMock, {
            authenticated: true,
            userId: 'u-ws-1',
            timeout: timer,
        });
        gateway.handleUserSessionRevoked({ userId: 'u-ws-1', reason: 'logout' });
        expect(clientMock.emit).toHaveBeenCalledWith('session_revoked', { reason: 'logout' });
        expect(clientMock.disconnect).toHaveBeenCalledWith(true);
        expect((gateway as any).clients.size).toBe(0);
    });

    it('ReportParserService parses localized/accounting numbers and quoted CSV columns without corruption', () => {
        const parser = new ReportParserService();

        expect(parser.parseLocalizedNumber('$1,234.56')).toBeCloseTo(1234.56, 2);
        expect(parser.parseLocalizedNumber('1.234,56')).toBeCloseTo(1234.56, 2);
        expect(parser.parseLocalizedNumber('(45.50)')).toBeCloseTo(-45.5, 2);
        expect(parser.parseLocalizedNumber('−12,30')).toBeCloseTo(-12.3, 2);
        expect(parser.parseLocalizedNumber('1,234,567')).toBe(1234567);

        expect(parser.splitCsvLine('101,"XAUUSD",buy,"1,234.56"', ',')).toEqual([
            '101',
            'XAUUSD',
            'buy',
            '1,234.56',
        ]);

        const csvSample = [
            'Ticket,Open Time,Type,Volume,Symbol,Open Price,S/L,T/P,Close Time,Close Price,Commission,Taxes,Swap,Profit',
            '9001,2026.03.10 10:00:00,buy,"0,10",EURUSD,1.0800,1.0750,1.0950,2026.03.10 12:00:00,1.0920,"-3,50",0,0,"1,234.56"',
        ].join('\n');

        const parsed = parser.parseCsv(csvSample);
        expect(parsed).toHaveLength(1);
        expect(parsed[0].ticket).toBe(9001);
        expect(parsed[0].volume).toBeCloseTo(0.1, 2);
        expect(parsed[0].commission).toBeCloseTo(-3.5, 2);
        expect(parsed[0].profit).toBeCloseTo(1234.56, 2);
    });
});
