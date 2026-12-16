import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

jest.mock('otplib', () => ({
    generateSecret: jest.fn(() => 'JBSWY3DPEHPK3PXP'),
    generateURI: jest.fn(() => 'otpauth://totp/Torex:test@example.com?secret=JBSWY3DPEHPK3PXP'),
    verifySync: jest.fn(() => ({ valid: true })),
}));

import { AuthService } from './auth.service';
import { RedisSecurityService } from '../common/security/redis-security.service';
import { hashPasswordSecure } from '../common/security/password-hash.util';

function makeConfig(): ConfigService {
    const map: Record<string, string> = {
        NODE_ENV: 'test',
        JWT_SECRET: 'unit-test-user-jwt-secret-key-32-chars-min',
        TWO_FACTOR_JWT_SECRET: 'unit-test-2fa-jwt-secret-key-32-chars-min',
        PASSWORD_RESET_SECRET: 'unit-test-reset-secret-key-32-chars-min',
        SKIP_EMAIL_DNS_CHECK: 'true',
    };
    return {
        get: (key: string, def?: any) => (key in map ? map[key] : def),
    } as unknown as ConfigService;
}

describe('Trusted Device Trust Levels, New-Device Login Alerts & Multi-Device Refresh', () => {
    function createHarness() {
        const users: any[] = [];
        const sessions: any[] = [];
        const devices: any[] = [];
        const sentEmails: Array<{ to: string; template: string; data: any }> = [];
        const notifications: Array<{ userId: string; payload: any }> = [];
        const cacheStore = new Map<string, any>();
        let seq = 0;

        const matchesWhere = (row: any, where: any): boolean => {
            if (!where) return true;
            return Object.entries(where).every(([k, v]) => row[k] === v);
        };

        const usersService: any = {
            findOneByEmail: jest.fn(async (email: string) =>
                users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase()),
            ),
            findOneById: jest.fn(async (id: string) => users.find((u) => u.id === id)),
            findOneByRefreshToken: jest.fn(async (rt: string) =>
                users.find((u) => u.refreshToken === rt),
            ),
            create: jest.fn(async (data: any) => {
                seq += 1;
                const u = {
                    id: `00000000-0000-4000-8000-00000000000${seq}`,
                    isBlocked: false,
                    twoFactorEnabled: false,
                    isTwoFactorConfirmed: false,
                    onboardingCompleted: true,
                    ...data,
                };
                users.push(u);
                return u;
            }),
            update: jest.fn(async (u: any) => {
                const idx = users.findIndex((x) => x.id === u.id);
                if (idx >= 0) Object.assign(users[idx], u);
                return u;
            }),
            updateRefreshToken: jest.fn(async (userId: string, rt: string | null) => {
                const u = users.find((x) => x.id === userId);
                if (u) u.refreshToken = rt;
            }),
            recordUserActivity: jest.fn(async () => undefined),
        };

        const accountRepository: any = {
            findOne: jest.fn(async ({ where }: any) => ({
                id: `acc-${where?.userId}`,
                userId: where?.userId,
            })),
            create: jest.fn((d: any) => d),
            save: jest.fn(async (d: any) => d),
        };

        const sessionRepository: any = {
            findOne: jest.fn(async ({ where }: any) =>
                sessions.find((s) => matchesWhere(s, where)) || null,
            ),
            find: jest.fn(async ({ where }: any) =>
                sessions.filter((s) => matchesWhere(s, where)),
            ),
            count: jest.fn(async ({ where }: any) =>
                sessions.filter((s) => matchesWhere(s, where)).length,
            ),
            save: jest.fn(async (s: any) => {
                if (!s.id) {
                    seq += 1;
                    s.id = `sess-${seq}`;
                }
                const idx = sessions.findIndex((x) => x.id === s.id);
                if (idx >= 0) {
                    Object.assign(sessions[idx], s);
                    return sessions[idx];
                }
                sessions.push(s);
                return s;
            }),
            update: jest.fn(async (where: any, partial: any) => {
                for (const s of sessions) {
                    if (matchesWhere(s, where)) {
                        Object.assign(s, partial);
                    }
                }
            }),
        };

        const userDeviceRepository: any = {
            create: jest.fn((d: any) => ({ ...d })),
            findOne: jest.fn(async ({ where }: any) =>
                devices.find((d) => matchesWhere(d, where)) || null,
            ),
            find: jest.fn(async ({ where }: any) =>
                devices
                    .filter((d) => matchesWhere(d, where))
                    .sort((a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime()),
            ),
            save: jest.fn(async (d: any) => {
                if (!d.id) {
                    seq += 1;
                    d.id = `dev-${seq}`;
                }
                if (!d.createdAt) d.createdAt = new Date();
                d.updatedAt = new Date();
                const idx = devices.findIndex((x) => x.id === d.id);
                if (idx >= 0) {
                    Object.assign(devices[idx], d);
                    return devices[idx];
                }
                devices.push(d);
                return d;
            }),
            update: jest.fn(async (where: any, partial: any) => {
                for (const d of devices) {
                    if (matchesWhere(d, where)) {
                        Object.assign(d, partial);
                    }
                }
            }),
        };

        const emailProducer: any = {
            enqueue: jest.fn(async (to: string, template: string, data: any) => {
                sentEmails.push({ to, template, data });
                return true;
            }),
        };

        const cacheManager: any = {
            get: jest.fn(async (k: string) => cacheStore.get(k) ?? null),
            set: jest.fn(async (k: string, v: any) => {
                cacheStore.set(k, v);
            }),
            del: jest.fn(async (k: string) => {
                cacheStore.delete(k);
            }),
        };

        const notificationsService: any = {
            create: jest.fn(async (userId: string, payload: any) => {
                notifications.push({ userId, payload });
                return payload;
            }),
        };

        const configService = makeConfig();
        const jwtService = new JwtService({
            secret: configService.get<string>('JWT_SECRET'),
            signOptions: { expiresIn: '24h' },
        });
        const redisSecurity = new RedisSecurityService(configService);

        const authService = new AuthService(
            usersService,
            jwtService,
            accountRepository,
            sessionRepository,
            emailProducer,
            cacheManager,
            { getUserPlan: jest.fn(async () => 'PRO') } as any,
            notificationsService,
            { log: jest.fn(async () => null) } as any,
            configService,
            redisSecurity,
            { recordAuthOrBillingConversion: jest.fn() } as any,
            undefined,
            undefined,
            undefined,
            userDeviceRepository,
        );

        const seedVerifiedUser = async (email = 'trader@torex.test', pass = 'Torex#Pass2026!') => {
            const passwordHash = await hashPasswordSecure(pass);
            return usersService.create({
                email,
                name: 'Trader Pro',
                passwordHash,
                emailVerifiedAt: new Date(),
                apiToken: 'API-TOKEN-1',
            });
        };

        return {
            authService,
            seedVerifiedUser,
            sessions,
            devices,
            sentEmails,
            notifications,
            cacheStore,
        };
    }

    it('1. treats first login on an unknown device as NEW (14d refresh / 24h access) and dispatches LOGIN_ALERT + notification', async () => {
        const { authService, seedVerifiedUser, devices, sentEmails, notifications } = createHarness();
        await seedVerifiedUser();

        const res: any = await authService.authenticateAndLogin(
            'trader@torex.test',
            'Torex#Pass2026!',
            '197.249.10.1',
            'Mozilla/5.0 (Windows NT 10.0) Chrome/126.0',
            { deviceToken: 'tdc_device_windows_001', isPwa: false },
        );

        expect(res.success).toBe(true);
        expect(res.isNewDevice).toBe(true);
        expect(res.deviceTrustLevel).toBe('NEW');
        expect(res.accessMaxAgeSeconds).toBe(24 * 3600);
        expect(res.refreshMaxAgeSeconds).toBe(14 * 86400);
        expect(devices).toHaveLength(1);
        expect(sentEmails.filter((e) => e.template === 'LOGIN_ALERT')).toHaveLength(1);
        expect(notifications).toHaveLength(1);
        expect(notifications[0].payload.title).toContain('Novo acesso');
    });

    it('2. promotes same device on next login to KNOWN (7d/60d) and sends ZERO duplicate LOGIN_ALERT emails', async () => {
        const { authService, seedVerifiedUser, sentEmails, notifications, cacheStore } = createHarness();
        await seedVerifiedUser();

        await authService.authenticateAndLogin(
            'trader@torex.test',
            'Torex#Pass2026!',
            '197.249.10.1',
            'Mozilla/5.0 (Windows NT 10.0) Chrome/126.0',
            { deviceToken: 'tdc_device_windows_001' },
        );
        expect(sentEmails).toHaveLength(1);
        expect(notifications).toHaveLength(1);

        // Even after IP changes & dedup cache clears, the SAME device must NOT fire LOGIN_ALERT!
        cacheStore.clear();
        const second: any = await authService.authenticateAndLogin(
            'trader@torex.test',
            'Torex#Pass2026!',
            '41.220.99.5',
            'Mozilla/5.0 (Windows NT 10.0) Chrome/126.0',
            { deviceToken: 'tdc_device_windows_001' },
        );

        expect(second.isNewDevice).toBe(false);
        expect(second.deviceTrustLevel).toBe('KNOWN');
        expect(second.accessMaxAgeSeconds).toBe(7 * 86400);
        expect(second.refreshMaxAgeSeconds).toBe(60 * 86400);
        expect(sentEmails).toHaveLength(1);
        expect(notifications).toHaveLength(1);
    });

    it('3. promotes PWA / repeated device to TRUSTED (14d/180d) on refresh and preserves other device sessions on single-device logout', async () => {
        const { authService, seedVerifiedUser, sessions } = createHarness();
        const user = await seedVerifiedUser();

        const pwaLogin: any = await authService.authenticateAndLogin(
            'trader@torex.test',
            'Torex#Pass2026!',
            '10.0.0.5',
            'Mozilla/5.0 (Linux; Android 14) Chrome/126.0',
            { deviceToken: 'tdc_device_pwa_android', isPwa: true },
        );
        const laptopLogin: any = await authService.authenticateAndLogin(
            'trader@torex.test',
            'Torex#Pass2026!',
            '10.0.0.6',
            'Mozilla/5.0 (Macintosh) Safari/605',
            { deviceToken: 'tdc_device_mac_laptop', isPwa: false },
        );

        // Refresh on PWA promotes NEW -> TRUSTED (since isPwa && refreshCount >= 1)
        const refreshedPwa: any = await authService.refresh(
            pwaLogin.refreshToken,
            '10.0.0.5',
            'Mozilla/5.0 (Linux; Android 14) Chrome/126.0',
            { deviceToken: 'tdc_device_pwa_android', isPwa: true },
        );
        expect(refreshedPwa.deviceTrustLevel).toBe('TRUSTED');
        expect(refreshedPwa.accessMaxAgeSeconds).toBe(14 * 86400);
        expect(refreshedPwa.refreshMaxAgeSeconds).toBe(180 * 86400);

        // Logging out from Mac laptop must NOT kill PWA's active session or refresh token
        await authService.logout(laptopLogin.token, user.id);
        const refreshedPwa2: any = await authService.refresh(
            refreshedPwa.refreshToken,
            '10.0.0.5',
            'Mozilla/5.0 (Linux; Android 14) Chrome/126.0',
            { deviceToken: 'tdc_device_pwa_android', isPwa: true },
        );
        expect(refreshedPwa2.success).toBe(true);
        expect(sessions.filter((s) => s.isActive).length).toBe(1);
    });

    it('4. alerts on a second unseen device while keeping first device refresh valid', async () => {
        const { authService, seedVerifiedUser, sentEmails, notifications } = createHarness();
        await seedVerifiedUser();

        const d1: any = await authService.authenticateAndLogin(
            'trader@torex.test',
            'Torex#Pass2026!',
            '1.1.1.1',
            'Chrome/126 Windows',
            { deviceToken: 'tdc_known_device_one' },
        );
        const d2: any = await authService.authenticateAndLogin(
            'trader@torex.test',
            'Torex#Pass2026!',
            '2.2.2.2',
            'Safari iPhone',
            { deviceToken: 'tdc_brand_new_device_two' },
        );

        expect(d1.isNewDevice).toBe(true);
        expect(d2.isNewDevice).toBe(true);
        expect(sentEmails.filter((e) => e.template === 'LOGIN_ALERT')).toHaveLength(2);
        expect(notifications).toHaveLength(2);

        const refreshD1: any = await authService.refresh(
            d1.refreshToken,
            '1.1.1.1',
            'Chrome/126 Windows',
            { deviceToken: 'tdc_known_device_one' },
        );
        expect(refreshD1.success).toBe(true);
    });

    it('5. revoking a device blocks its refresh token and treats subsequent login on that device as new', async () => {
        const { authService, seedVerifiedUser, devices, sentEmails } = createHarness();
        const user = await seedVerifiedUser();

        const login1: any = await authService.authenticateAndLogin(
            'trader@torex.test',
            'Torex#Pass2026!',
            '3.3.3.3',
            'Chrome Windows',
            { deviceToken: 'tdc_revocable_device_1' },
        );
        expect(devices).toHaveLength(1);

        await authService.revokeUserDevice(user.id, devices[0].id);

        await expect(
            authService.refresh(login1.refreshToken, '3.3.3.3', 'Chrome Windows', {
                deviceToken: 'tdc_revocable_device_1',
            }),
        ).rejects.toBeInstanceOf(UnauthorizedException);

        const loginAfterRevoke: any = await authService.authenticateAndLogin(
            'trader@torex.test',
            'Torex#Pass2026!',
            '3.3.3.3',
            'Chrome Windows',
            { deviceToken: 'tdc_revocable_device_1' },
        );
        expect(loginAfterRevoke.isNewDevice).toBe(true);
        expect(loginAfterRevoke.deviceTrustLevel).toBe('NEW');
        expect(sentEmails.filter((e) => e.template === 'LOGIN_ALERT')).toHaveLength(2);
    });

    it('6. detects refresh token replay and revokes all user sessions & devices', async () => {
        const { authService, seedVerifiedUser, sessions, devices } = createHarness();
        await seedVerifiedUser();

        const loginRes: any = await authService.authenticateAndLogin(
            'trader@torex.test',
            'Torex#Pass2026!',
            '4.4.4.4',
            'Chrome Windows',
            { deviceToken: 'tdc_replay_device_001' },
        );

        await authService.refresh(loginRes.refreshToken, '4.4.4.4', 'Chrome Windows', {
            deviceToken: 'tdc_replay_device_001',
        });

        await expect(
            authService.refresh(loginRes.refreshToken, '9.9.9.9', 'Attacker Agent', {
                deviceToken: 'tdc_replay_device_001',
            }),
        ).rejects.toBeInstanceOf(UnauthorizedException);

        expect(sessions.every((s) => !s.isActive)).toBe(true);
        expect(devices.every((d) => d.isRevoked)).toBe(true);
    });
});
