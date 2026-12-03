import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { DashboardService } from '../../dashboard/dashboard.service';
import { JournalService } from '../../dashboard/journal.service';
import { LeaderboardService } from '../../leaderboard/leaderboard.service';
import { MediaController } from './media.controller';
import { Mt5Controller } from '../../mt5/mt5.controller';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const ACCOUNT_A = '33333333-3333-4333-8333-333333333333';
const ACCOUNT_B = '44444444-4444-4444-8444-444444444444';
const SHARED_UUID = '79d78fe0-71ab-4441-9aec-73ee8c00c5bc';

function createDashboardMocks() {
    const accountRepo = {
        findOne: jest.fn(),
        find: jest.fn().mockResolvedValue([]),
    };
    const makeQb = () => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
    });
    const backtestRepo = {
        findOne: jest.fn(),
        find: jest.fn().mockResolvedValue([]),
        createQueryBuilder: jest.fn().mockImplementation(makeQb),
        save: jest.fn(),
        create: jest.fn((payload) => payload),
    };
    const cacheManager = {
        get: jest.fn().mockResolvedValue(null),
        set: jest.fn().mockResolvedValue(undefined),
        del: jest.fn().mockResolvedValue(undefined),
    };
    const strategyRepo = {
        find: jest.fn().mockResolvedValue([]),
        findOne: jest.fn().mockResolvedValue(null),
        save: jest.fn().mockImplementation(async (row) => row),
    };
    const sessionBlobRepo = {
        find: jest.fn().mockResolvedValue([]),
        findOne: jest.fn().mockResolvedValue(null),
        save: jest.fn().mockImplementation(async (row) => row),
    };
    const hypothesisRepo = {
        find: jest.fn().mockResolvedValue([]),
        findOne: jest.fn().mockResolvedValue(null),
        save: jest.fn().mockImplementation(async (row) => row),
    };

    const service = new DashboardService(
        {} as any,
        {} as any,
        accountRepo as any,
        {} as any,
        {} as any,
        backtestRepo as any,
        {} as any,
        {} as any,
        cacheManager as any,
        {} as any,
        strategyRepo as any,
        sessionBlobRepo as any,
        hypothesisRepo as any,
    );

    return {
        service,
        accountRepo,
        backtestRepo,
        strategyRepo,
        sessionBlobRepo,
        hypothesisRepo,
    };
}

describe('Phase 1 Data Isolation & Privacy', () => {
    describe('Backtest cross-user PK takeover & account ownership', () => {
        it('syncReplaySessionState never overwrites User A session/blob when User B sends User A UUID', async () => {
            const { service, accountRepo, backtestRepo, sessionBlobRepo } = createDashboardMocks();
            accountRepo.findOne.mockResolvedValue({ id: ACCOUNT_B, userId: USER_B });
            // 1) User B lookup by { id, userId } => null
            // 2) User B lookup by { userId, clientSessionId } => null
            // 3) Foreign owner lookup by { id } => belongs to USER_A
            backtestRepo.findOne
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce({ id: SHARED_UUID, userId: USER_A });

            const generatedUuid = '99999999-9999-4999-8999-999999999999';
            backtestRepo.save.mockImplementation(async (entity: any) => ({
                ...entity,
                id: entity.id || generatedUuid,
            }));

            const res: any = await service.syncReplaySessionState(USER_B, {
                sessionId: SHARED_UUID,
                accountId: ACCOUNT_B,
                name: 'User B Session',
                orders: [],
            });

            const createArg = backtestRepo.create.mock.calls[0][0];
            expect(createArg.id).toBeUndefined();
            expect(createArg.userId).toBe(USER_B);
            expect(res.id).toBe(generatedUuid);
            expect(sessionBlobRepo.save).toHaveBeenCalledWith(
                expect.objectContaining({
                    sessionId: generatedUuid,
                    userId: USER_B,
                }),
            );
        });

        it('syncReplaySessionState rejects foreign accountId', async () => {
            const { service, accountRepo, backtestRepo } = createDashboardMocks();
            accountRepo.findOne.mockResolvedValueOnce(null);

            await expect(
                service.syncReplaySessionState(USER_B, {
                    sessionId: SHARED_UUID,
                    accountId: ACCOUNT_A,
                    orders: [],
                }),
            ).rejects.toThrow(ForbiddenException);
            expect(backtestRepo.save).not.toHaveBeenCalled();
        });

        it('syncBacktestStrategy never overwrites User A strategy when User B sends User A UUID', async () => {
            const { service, backtestRepo, strategyRepo } = createDashboardMocks();
            backtestRepo.findOne
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce({ id: SHARED_UUID, userId: USER_A });

            const freshUuid = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
            backtestRepo.save.mockImplementation(async (entity: any) => ({
                ...entity,
                id: entity.id || freshUuid,
                createdAt: new Date(),
                updatedAt: new Date(),
            }));

            await service.syncBacktestStrategy(USER_B, {
                id: SHARED_UUID,
                name: 'User B Strategy',
            });

            expect(backtestRepo.create.mock.calls[0][0].id).toBeUndefined();
            expect(strategyRepo.save.mock.calls[0][0].id).toBe(freshUuid);
            expect(strategyRepo.save.mock.calls[0][0].userId).toBe(USER_B);
        });

        it('saveBacktestHypothesis never overwrites User A hypothesis when User B sends User A UUID', async () => {
            const { service, accountRepo, backtestRepo, hypothesisRepo } = createDashboardMocks();
            accountRepo.findOne.mockResolvedValue({ id: ACCOUNT_B, userId: USER_B });
            backtestRepo.findOne
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce({ id: SHARED_UUID, userId: USER_A });

            const freshHypId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
            backtestRepo.save.mockImplementation(async (entity: any) => ({
                ...entity,
                id: entity.id || freshHypId,
            }));

            const saved: any = await service.saveBacktestHypothesis(USER_B, {
                id: SHARED_UUID,
                accountId: ACCOUNT_B,
                name: 'User B Hyp',
            });

            expect(backtestRepo.create.mock.calls[0][0].id).toBeUndefined();
            expect(saved.id).toBe(freshHypId);
            expect(hypothesisRepo.save.mock.calls[0][0].id).toBe(freshHypId);
            expect(hypothesisRepo.save.mock.calls[0][0].userId).toBe(USER_B);
        });
    });

    describe('Journal daily-note account isolation', () => {
        it('scopes dailyNotes strictly to the selected accountKey without mixing accountKey="all"', async () => {
            const accountRepo = {
                find: jest.fn().mockResolvedValue([{ id: ACCOUNT_A, userId: USER_A, name: 'Acc A', currency: 'USD', isArchived: false }]),
            };
            const tradeRepo = { find: jest.fn().mockResolvedValue([]) };
            const positionRepo = { find: jest.fn().mockResolvedValue([]) };
            const techJournalRepo = { find: jest.fn().mockResolvedValue([]) };
            const dailyNoteRepo = { find: jest.fn().mockResolvedValue([]) };
            const generalNoteRepo = { find: jest.fn().mockResolvedValue([]) };

            const journalService = new JournalService(
                {} as any,
                tradeRepo as any,
                positionRepo as any,
                accountRepo as any,
                {} as any,
                techJournalRepo as any,
                dailyNoteRepo as any,
                {} as any,
                generalNoteRepo as any,
                { get: jest.fn(), set: jest.fn(), del: jest.fn() } as any,
                {} as any,
            );

            await journalService.getOverview(USER_A, ACCOUNT_A);

            expect(dailyNoteRepo.find).toHaveBeenCalledWith({
                where: { userId: USER_A, accountKey: ACCOUNT_A },
                order: { date: 'DESC', updatedAt: 'DESC' },
            });
        });
    });

    describe('Leaderboard privacy masking', () => {
        function createLeaderboardService(rows: any[]) {
            const qb = {
                andWhere: jest.fn().mockReturnThis(),
                orderBy: jest.fn().mockReturnThis(),
                take: jest.fn().mockReturnThis(),
                getMany: jest.fn().mockResolvedValue(rows),
            };
            const rankRepo = {
                count: jest.fn().mockResolvedValue(rows.length),
                createQueryBuilder: jest.fn().mockReturnValue(qb),
                findOne: jest.fn().mockResolvedValue(rows[0] || null),
            };
            const service = new LeaderboardService(
                rankRepo as any,
                {} as any,
                {} as any,
                {} as any,
                { get: jest.fn().mockResolvedValue(null), set: jest.fn().mockResolvedValue(undefined) } as any,
            );
            return { service, qb };
        }

        it('masks third-party identities and blocks searching by real third-party names', async () => {
            const rows = [
                {
                    id: 'r1',
                    userId: USER_A,
                    rank: 1,
                    name: 'Dercio Cossa',
                    username: 'dercio99',
                    avatarUrl: '/avatars/dercio.png',
                    tier: 'GOLD',
                    tierLevel: 'GOLD 1',
                    winRate: 62,
                    profitFactor: 2.1,
                    riskReward: 1.9,
                    compositeScore: 88,
                },
                {
                    id: 'r2',
                    userId: USER_B,
                    rank: 2,
                    name: 'Maria Silva',
                    username: 'mariasilva',
                    avatarUrl: '/avatars/maria.png',
                    tier: 'GOLD',
                    tierLevel: 'GOLD 1',
                    winRate: 58,
                    profitFactor: 1.8,
                    riskReward: 1.5,
                    compositeScore: 80,
                },
            ];
            const { service } = createLeaderboardService(rows);

            const list = (await service.getLeaderboard({}, USER_A)) as any[];
            expect(list).toHaveLength(2);

            // Current user sees own real info
            expect(list[0].isCurrentUser).toBe(true);
            expect(list[0].name).toBe('Dercio Cossa');
            expect(list[0].username).toBe('dercio99');
            expect(list[0].avatarUrl).toBe('/avatars/dercio.png');

            // Third party is masked
            expect(list[1].isCurrentUser).toBe(false);
            expect(list[1].userId).toBe('rank-2');
            expect(list[1].name).toBe('Ma***a Si***a');
            expect(list[1].username).toBe('ma***a');
            expect(list[1].avatarUrl).toBeNull();

            // Searching by third party's real name must NOT match
            const searchRes = (await service.getLeaderboard({ search: 'Maria Silva' }, USER_A)) as any[];
            expect(searchRes).toHaveLength(0);
        });
    });

    describe('Media revocation & MT5 task ownership', () => {
        it('MediaController rejects JWTs revoked via jwt_revoked:<jti>', async () => {
            const r2Storage: any = {
                sanitizeObjectKey: jest.fn((k: string) => k),
                isPrivateKeyOwnedByUser: jest.fn().mockReturnValue(true),
            };
            const jwtService: any = {
                verify: jest.fn().mockReturnValue({ sub: USER_A, jti: 'jti-123' }),
            };
            const configService: any = {
                get: jest.fn().mockReturnValue('test-secret-0123456789'),
            };
            const redisSecurity: any = {
                getValue: jest.fn().mockImplementation(async (key: string) =>
                    key === 'jwt_revoked:jti-123' ? '1' : null,
                ),
            };

            const controller = new MediaController(r2Storage, jwtService, configService, redisSecurity);
            await expect(
                controller.getSignedPrivateUrl(
                    { headers: { authorization: 'Bearer tok' } },
                    'private/tag/shot.png',
                ),
            ).rejects.toThrow(UnauthorizedException);
        });

        it('Mt5Controller.getCloudTaskStatus rejects tasks without options.userId', async () => {
            const mt5WorkerService: any = {
                getTaskById: jest.fn().mockReturnValue({
                    id: 'task-1',
                    login: '12345',
                    server: 'MetaQuotes-Demo',
                    options: {},
                }),
            };
            const controller = new Mt5Controller(
                {} as any,
                {} as any,
                {} as any,
                {} as any,
                mt5WorkerService,
                {} as any,
                {} as any,
                {} as any,
            );

            await expect(
                controller.getCloudTaskStatus('task-1', { user: { id: USER_B } }),
            ).rejects.toThrow(NotFoundException);
        });
    });
});
