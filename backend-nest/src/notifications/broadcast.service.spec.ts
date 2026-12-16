import { BadRequestException } from '@nestjs/common';
import {
    BroadcastingService,
    isBlockedStubBroadcast,
} from './broadcast.service';
import { BroadcastStatus, BroadcastCategory } from './broadcast-notification.entity';

describe('BroadcastingService Stub & Placeholder Guard', () => {
    it('detects amanha / torexjournal / short placeholder broadcasts reliably', () => {
        expect(isBlockedStubBroadcast('torexjournal', 'amanha')).toBe(true);
        expect(isBlockedStubBroadcast('Torex Journal', 'amanhã')).toBe(true);
        expect(isBlockedStubBroadcast('oi', 'tudo bem')).toBe(true);
        expect(isBlockedStubBroadcast('Comunicado', 'oi')).toBe(true);
        expect(isBlockedStubBroadcast('torexjournal', 'breve')).toBe(true);

        expect(
            isBlockedStubBroadcast(
                'Manutenção Programada Torex Journal',
                'Informamos que no próximo domingo faremos atualização nos servidores MT5.',
            ),
        ).toBe(false);
    });

    function createHarness() {
        const rows: any[] = [
            {
                id: 'stub-1',
                title: 'torexjournal',
                message: 'amanha',
                category: BroadcastCategory.ALL,
                channels: ['email'],
                status: BroadcastStatus.SCHEDULED,
                isRecurring: true,
            },
        ];

        const broadcastRepo: any = {
            find: jest.fn(async () => rows),
            findOne: jest.fn(async ({ where }: any) => rows.find((r) => r.id === where.id) || null),
            delete: jest.fn(async (ids: string[]) => ({ affected: ids.length })),
            create: jest.fn((data: any) => ({ id: 'new-1', ...data })),
            save: jest.fn(async (entity: any) => entity),
        };
        const userRepo: any = { find: jest.fn(async () => [{ id: 'u1', email: 'u1@test.com' }]) };
        const subscriptionRepo: any = { find: jest.fn(async () => []) };
        const emailProducer: any = { enqueueBulk: jest.fn().mockResolvedValue(1) };
        const redisSecurity: any = {
            withLock: jest.fn(async (_k: string, _ttl: number, fn: () => Promise<any>) => ({
                acquired: true,
                result: await fn(),
            })),
        };

        const service = new BroadcastingService(
            broadcastRepo,
            userRepo,
            subscriptionRepo,
            emailProducer,
            redisSecurity,
        );

        return { service, broadcastRepo, emailProducer, rows };
    }

    it('purges stub/placeholder broadcasts on module init', async () => {
        const h = createHarness();
        await h.service.onModuleInit();
        expect(h.broadcastRepo.delete).toHaveBeenCalledWith(['stub-1']);
    });

    it('rejects creating a new stub broadcast', async () => {
        const h = createHarness();
        await expect(
            h.service.createBroadcast({ title: 'torexjournal', message: 'amanha' }),
        ).rejects.toThrow(BadRequestException);
    });

    it('cancels stub broadcast during executeBroadcast without sending emails', async () => {
        const h = createHarness();
        const res = await h.service.executeBroadcast('stub-1');
        expect(res).toEqual({
            success: false,
            blockedStub: true,
            broadcastId: 'stub-1',
        });
        expect(h.emailProducer.enqueueBulk).not.toHaveBeenCalled();
        expect(h.rows[0].status).toBe(BroadcastStatus.CANCELLED);
        expect(h.rows[0].isRecurring).toBe(false);
    });
});
