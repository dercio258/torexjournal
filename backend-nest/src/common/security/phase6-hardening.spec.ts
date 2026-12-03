import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AdminAuthGuard, isIpAllowedByList } from '../../admin/admin-auth.guard';
import {
    MAX_HTML_ROWS,
    MAX_IMPORT_TRADES,
    ReportParserService,
    validateImportFileMagicBytes,
} from '../../import/report-parser.service';
import { TradingViewController } from '../../tradingview/tradingview.controller';
import { MarketDataController } from '../../market-data/market-data.controller';
import {
    MAX_MT5_CSV_CANDLES,
    MarketDataParserService,
} from '../../market-data/market-data-parser.service';
import { RedisSecurityService } from './redis-security.service';
import {
    classifyUploadPath,
    verifyPrivateUploadAccess,
} from './private-uploads-guard.util';

function makeConfig(values: Record<string, string | undefined>): ConfigService {
    return {
        get: (key: string) => values[key],
    } as unknown as ConfigService;
}

describe('Phase 6 — Security & Validation Hardening', () => {
    describe('1. Private /uploads/ static route protection', () => {
        const jwtSecret = 'test_user_jwt_secret_minimum_32_characters_long';
        const configService = makeConfig({ JWT_SECRET: jwtSecret, NODE_ENV: 'test' });
        const jwtService = new JwtService({ secret: jwtSecret });
        const redisSecurity = new RedisSecurityService(makeConfig({}));

        it('allows public uploads such as avatars without authentication', async () => {
            expect(classifyUploadPath('/uploads/avatars/avatar-1.png').isPrivate).toBe(false);
            const res = await verifyPrivateUploadAccess(
                { url: '/uploads/avatars/avatar-1.png', headers: {} },
                { jwtService, configService, redisSecurity },
            );
            expect(res.allowed).toBe(true);
            expect(res.isPrivate).toBe(false);
        });

        it('blocks unauthenticated requests to private screenshot directories (401)', async () => {
            const res = await verifyPrivateUploadAccess(
                { url: '/uploads/backtest-screenshots/user-123/shot1.png', headers: {} },
                { jwtService, configService, redisSecurity },
            );
            expect(res.allowed).toBe(false);
            expect(res.status).toBe(401);
        });

        it('blocks cross-user IDOR access to another user private upload (403)', async () => {
            const tokenUser2 = jwtService.sign({ sub: 'user-999', id: 'user-999', jti: 'jti-2' });
            const res = await verifyPrivateUploadAccess(
                {
                    url: '/uploads/journal-screenshots/user-123/shot1.png',
                    headers: { authorization: `Bearer ${tokenUser2}` },
                },
                { jwtService, configService, redisSecurity },
            );
            expect(res.allowed).toBe(false);
            expect(res.status).toBe(403);
        });

        it('allows owner access with valid non-revoked JWT and blocks traversal (400)', async () => {
            const tokenUser1 = jwtService.sign({ sub: 'user-123', id: 'user-123', jti: 'jti-1' });
            const ok = await verifyPrivateUploadAccess(
                {
                    url: '/uploads/backtest-screenshots/user-123/shot1.png?v=1',
                    headers: { authorization: `Bearer ${tokenUser1}` },
                },
                { jwtService, configService, redisSecurity },
            );
            expect(ok.allowed).toBe(true);
            expect(ok.isPrivate).toBe(true);

            const traversal = await verifyPrivateUploadAccess(
                {
                    url: '/uploads/backtest-screenshots/%2e%2e/avatars/public.png',
                    headers: { authorization: `Bearer ${tokenUser1}` },
                },
                { jwtService, configService, redisSecurity },
            );
            expect(traversal.allowed).toBe(false);
            expect(traversal.status).toBe(400);
        });
    });

    describe('2. Trade Import Magic-Byte Validation & Row Ceilings', () => {
        const parser = new ReportParserService();

        it('accepts valid PDF, XLSX, OLE2 XLS, HTML-XLS, HTML, and CSV headers', () => {
            expect(validateImportFileMagicBytes(Buffer.from('%PDF-1.4\n...'), 'statement.pdf')).toBe('pdf');
            expect(validateImportFileMagicBytes(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]), 'trades.xlsx')).toBe('xlsx');
            expect(validateImportFileMagicBytes(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00]), 'legacy.xls')).toBe('xls');
            expect(validateImportFileMagicBytes(Buffer.from('<html><table></table></html>'), 'mt4.xls')).toBe('html');
            expect(validateImportFileMagicBytes(Buffer.from('<html><body><table></table></body></html>'), 'report.html')).toBe('html');
            expect(validateImportFileMagicBytes(Buffer.from('ticket,open_time,type,size,symbol\n1,2026-01-01,buy,0.1,EURUSD'), 'trades.csv')).toBe('csv');
        });

        it('rejects spoofed executables and mismatched magic bytes before parsing', () => {
            const peExe = Buffer.from('MZ\x90\x00\x03\x00This program cannot be run in DOS mode');
            expect(() => validateImportFileMagicBytes(peExe, 'evil.pdf')).toThrow(BadRequestException);
            expect(() => validateImportFileMagicBytes(peExe, 'evil.xlsx')).toThrow(BadRequestException);
            expect(() => validateImportFileMagicBytes(peExe, 'evil.xls')).toThrow(BadRequestException);
            expect(() => validateImportFileMagicBytes(peExe, 'evil.csv')).toThrow(BadRequestException);
            expect(() => validateImportFileMagicBytes(peExe, 'evil.html')).toThrow(BadRequestException);

            // Plain HTML spoofed as .pdf or .xlsx
            const htmlPayload = Buffer.from('<html><script>alert(1)</script></html>');
            expect(() => validateImportFileMagicBytes(htmlPayload, 'fake.pdf')).toThrow(BadRequestException);
            expect(() => validateImportFileMagicBytes(htmlPayload, 'fake.xlsx')).toThrow(BadRequestException);
        });

        it('enforces MAX_HTML_ROWS ceiling against oversized HTML reports', () => {
            const hugeHtml = `<table>${'<tr></tr>'.repeat(MAX_HTML_ROWS + 1)}</table>`;
            expect(() => parser.parseHtml(hugeHtml)).toThrow(BadRequestException);
            expect(MAX_IMPORT_TRADES).toBe(20_000);
        });
    });

    describe('3. AdminAuthGuard IPv4 CIDR Allowlist & OTP Claim Enforcement', () => {
        it('matches exact IPs, trailing wildcards, ::ffff: mapped IPs, and real IPv4 CIDR subnets', () => {
            const allowlist = '10.20.30.0/24, 192.168.1.*, 203.0.113.5';
            expect(isIpAllowedByList('10.20.30.45', allowlist)).toBe(true);
            expect(isIpAllowedByList('::ffff:10.20.30.254', allowlist)).toBe(true);
            expect(isIpAllowedByList('10.20.31.1', allowlist)).toBe(false);
            expect(isIpAllowedByList('192.168.1.99', allowlist)).toBe(true);
            expect(isIpAllowedByList('203.0.113.5', allowlist)).toBe(true);
            expect(isIpAllowedByList('198.51.100.2', allowlist)).toBe(false);
        });

        it('rejects admin JWT tokens without otpVerified: true claim', async () => {
            const adminSecret = 'admin_jwt_secret_minimum_32_characters_long';
            const configService = makeConfig({
                NODE_ENV: 'test',
                JWT_SECRET: 'user_secret_32_chars_minimum_abcde',
                ADMIN_JWT_SECRET: adminSecret,
                ADMIN_EMAIL: 'admin@torexjournal.com',
            });
            const jwtService = new JwtService({});
            const redisSecurity = new RedisSecurityService(makeConfig({}));
            const guard = new AdminAuthGuard(jwtService, configService, redisSecurity);

            const forgedTokenWithoutOtp = jwtService.sign(
                { email: 'admin@torexjournal.com', role: 'admin', isAdmin: true, jti: 'a1' },
                { secret: adminSecret, expiresIn: '1h' },
            );

            const ctx: any = {
                switchToHttp: () => ({
                    getRequest: () => ({
                        ip: '127.0.0.1',
                        headers: { authorization: `Bearer ${forgedTokenWithoutOtp}` },
                    }),
                }),
            };

            await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
        });
    });

    describe('4. TradingViewController Parameter Validation', () => {
        it('rejects malformed symbols, timeframes, and broker scopes', async () => {
            const controller = new TradingViewController(
                { getCandles: jest.fn(), getQuote: jest.fn() } as any,
                { getUserPlan: jest.fn().mockResolvedValue('PRO') } as any,
            );

            await expect(
                controller.getCandles({ user: { id: 'u1' } }, 'OANDA:EURUSD;DROP', '1H', '100'),
            ).rejects.toThrow(BadRequestException);

            await expect(
                controller.getCandles({ user: { id: 'u1' } }, 'EURUSD', '999X', '100'),
            ).rejects.toThrow(BadRequestException);

            await expect(
                controller.getCandles({ user: { id: 'u1' } }, 'EURUSD', '1H', '100', undefined, undefined, '../etc/passwd'),
            ).rejects.toThrow(BadRequestException);

            await expect(
                controller.getQuote('BAD SYMBOL WITH SPACES'),
            ).rejects.toThrow(BadRequestException);
        });
    });

    describe('5. MarketDataController & MarketDataParserService CSV Hardening', () => {
        it('parses MT5 OHLC CSV timestamps deterministically in UTC, drops corrupt OHLC bars, and enforces candle ceiling', () => {
            const parser = new MarketDataParserService();
            const csv = [
                '# Comment metadata line',
                '2026.01.15 14:30,2650.10,2655.00,2648.00,2653.20,120',
                // Corrupt OHLC bar: high (2640) < open (2650) -> must be dropped
                '2026.01.15 14:45,2650.10,2640.00,2648.00,2649.00,80',
            ].join('\n');

            const parsed = parser.parseMt5Csv(csv);
            expect(parsed).toHaveLength(1);
            expect(parsed[0].time).toBe(Math.floor(Date.UTC(2026, 0, 15, 14, 30, 0) / 1000));
            expect(parsed[0].close).toBe(2653.2);

            const tooManyLines = Array.from(
                { length: MAX_MT5_CSV_CANDLES + 1 },
                () => '2026.01.15 14:30,2650.10,2655.00,2648.00,2653.20,120',
            ).join('\n');
            expect(() => parser.parseMt5Csv(tooManyLines)).toThrow(BadRequestException);
        });

        it('rejects binary PE executable disguised as .csv on POST /market-data/upload-mt5', async () => {
            const controller = new MarketDataController(
                {} as any,
                new MarketDataParserService(),
            );
            const peExe = Buffer.from('MZ\x90\x00\x03\x00This program cannot be run in DOS mode');

            await expect(
                controller.uploadMt5Csv({
                    originalname: 'candles.csv',
                    mimetype: 'text/csv',
                    buffer: peExe,
                }),
            ).rejects.toThrow(BadRequestException);
        });
    });
});
