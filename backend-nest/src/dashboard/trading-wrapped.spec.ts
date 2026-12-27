import {
    resolveWrappedSeasonWindow,
    TradingWrappedService,
} from './trading-wrapped.service';

function makeMocks(opts: {
    accounts?: any[];
    user?: any;
    years?: number[];
    trades?: any[];
    prevYearTrades?: any[];
    dailyNotes?: any[];
    tradeNotes?: any[];
}) {
    const tradeRepo: any = {
        query: jest.fn(async (sql: string) => {
            if (sql.includes('EXTRACT(YEAR')) {
                return (opts.years || []).map((y) => ({ y }));
            }
            return [];
        }),
        createQueryBuilder: jest.fn(() => {
            let startBound: Date | null = null;
            const qb: any = {
                where: () => qb,
                andWhere: (clause: string, params: any) => {
                    if (clause.includes('startUtc') && params?.startUtc) {
                        startBound = params.startUtc;
                    }
                    if (clause.includes('pStart') && params?.pStart) {
                        startBound = params.pStart;
                    }
                    return qb;
                },
                orderBy: () => qb,
                getMany: async () => {
                    if (startBound && startBound.getUTCFullYear() === 2024 && opts.prevYearTrades) {
                        return opts.prevYearTrades;
                    }
                    return opts.trades || [];
                },
            };
            return qb;
        }),
    };

    const accountRepo: any = {
        find: jest.fn(async () => opts.accounts || []),
    };

    const userRepo: any = {
        findOne: jest.fn(async () => opts.user || null),
    };

    const dailyNoteRepo: any = {
        createQueryBuilder: jest.fn(() => {
            const qb: any = {
                where: () => qb,
                andWhere: () => qb,
                getMany: async () => opts.dailyNotes || [],
            };
            return qb;
        }),
    };

    const tradeNoteRepo: any = {
        createQueryBuilder: jest.fn(() => {
            const qb: any = {
                where: () => qb,
                andWhere: () => qb,
                getMany: async () => opts.tradeNotes || [],
            };
            return qb;
        }),
    };

    return {
        service: new TradingWrappedService(
            tradeRepo,
            accountRepo,
            userRepo,
            dailyNoteRepo,
            tradeNoteRepo,
        ),
    };
}

function makeTrade(overrides: Record<string, any>) {
    return {
        id: 't-' + Math.random().toString(36).slice(2, 8),
        accountId: '11111111-1111-4111-8111-111111111111',
        symbol: 'XAUUSD',
        type: 'BUY',
        volume: 1.0,
        openPrice: 2600,
        closePrice: 2620,
        profit: 500,
        commission: -7,
        swap: -3,
        initialSl: 2590,
        initialTp: 2620,
        rMultiple: 2.0,
        session: 'London',
        mood: null,
        openTime: new Date('2026-06-10T08:00:00Z'),
        closeTime: new Date('2026-06-10T10:30:00Z'),
        status: 'CLOSED',
        ...overrides,
    };
}

describe('TradingWrappedService', () => {
    describe('resolveWrappedSeasonWindow', () => {
        it('stays inactive in early December (before Dec 15)', () => {
            const res = resolveWrappedSeasonWindow(new Date('2026-12-05T12:00:00Z'));
            expect(res.isYearEndSeason).toBe(false);
            expect(res.isPreliminary).toBe(false);
        });

        it('activates Dec 15–31 as preliminary for current year', () => {
            const res = resolveWrappedSeasonWindow(new Date('2026-12-27T12:00:00Z'));
            expect(res.isYearEndSeason).toBe(true);
            expect(res.isPreliminary).toBe(true);
            expect(res.targetSeasonYear).toBe(2026);
        });

        it('activates in January as final edition targeting previous year', () => {
            const res = resolveWrappedSeasonWindow(new Date('2027-01-15T12:00:00Z'));
            expect(res.isYearEndSeason).toBe(true);
            expect(res.isPreliminary).toBe(false);
            expect(res.targetSeasonYear).toBe(2026);
        });

        it('stays inactive mid-year', () => {
            const res = resolveWrappedSeasonWindow(new Date('2026-06-15T12:00:00Z'));
            expect(res.isYearEndSeason).toBe(false);
        });
    });

    it('normalizes multi-currency consolidated accounts (USD + MZN) accurately', async () => {
        const trades = [
            makeTrade({
                id: 'usd-1',
                accountId: '11111111-1111-4111-8111-111111111111',
                profit: 100,
                commission: 0,
                swap: 0,
                symbol: 'EURUSD',
            }),
            makeTrade({
                id: 'mzn-1',
                accountId: '22222222-2222-4222-8222-222222222222',
                profit: 6500, // 6500 MZN / 65 = 100 USD
                commission: 0,
                swap: 0,
                symbol: 'XAUUSD',
            }),
        ];

        const { service } = makeMocks({
            accounts: [
                {
                    id: '11111111-1111-4111-8111-111111111111',
                    currency: 'USD',
                    initialBalance: 1000,
                },
                {
                    id: '22222222-2222-4222-8222-222222222222',
                    currency: 'MZN',
                    initialBalance: 65000, // 1000 USD
                },
            ],
            user: { id: 'u1', name: 'Dercio Cossa', username: 'dercio', createdAt: new Date('2025-01-01Z') },
            years: [2026],
            trades,
        });

        const report = await service.getTradingWrapped('u1', { year: 2026 });
        expect(report.currency).toBe('USD');
        expect(report.overview.netPnl).toBe(200); // 100 USD + 100 USD (NOT 6600!)
        expect(report.overview.startBalance).toBe(2000);
        expect(report.overview.returnPct).toBe(10);
    });

    it('respects user timezone (Africa/Maputo UTC+2) for local day, weekday and hour', async () => {
        // 2026-11-18T22:30:00Z is Wednesday in UTC, but 2026-11-19 00:30 Thursday in Africa/Maputo
        const trades = [
            makeTrade({
                openTime: new Date('2026-11-18T22:15:00Z'),
                closeTime: new Date('2026-11-18T22:30:00Z'),
                profit: 400,
                commission: 0,
                swap: 0,
            }),
        ];

        const { service } = makeMocks({
            accounts: [{ id: '11111111-1111-4111-8111-111111111111', currency: 'USD', initialBalance: 4000 }],
            user: { id: 'u1', name: 'Dercio', username: 'dercio', createdAt: new Date('2025-01-01Z') },
            years: [2026],
            trades,
        });

        const report = await service.getTradingWrapped('u1', {
            year: 2026,
            tz: 'Africa/Maputo',
        });

        expect(report.timezone).toBe('Africa/Maputo');
        expect(report.bestWeekday?.weekdayIndex).toBe(4); // Thursday
        expect(report.bestHour?.hour).toBe(0);
        expect(report.bestHour?.label).toBe('00h');
        expect(report.bestTrade?.localDateLabelPt).toBe('19 de novembro');
    });

    it('handles negative years with dignified archetype, default privacy mode, and bestPhase', async () => {
        const trades = [
            ...Array.from({ length: 12 }, (_, i) =>
                makeTrade({
                    id: `loss-${i}`,
                    profit: -200,
                    commission: 0,
                    swap: 0,
                    rMultiple: -1,
                    closeTime: new Date(`2026-03-${String(i + 1).padStart(2, '0')}T12:00:00Z`),
                }),
            ),
            ...Array.from({ length: 8 }, (_, i) =>
                makeTrade({
                    id: `win-${i}`,
                    profit: 150,
                    commission: 0,
                    swap: 0,
                    rMultiple: 1.5,
                    closeTime: new Date(`2026-10-${String(i + 1).padStart(2, '0')}T12:00:00Z`),
                }),
            ),
        ];

        const { service } = makeMocks({
            accounts: [{ id: '11111111-1111-4111-8111-111111111111', currency: 'USD', initialBalance: 10000 }],
            user: { id: 'u1', name: 'Ana Silva', username: 'ana', createdAt: new Date('2025-01-01Z') },
            years: [2026],
            trades,
        });

        const report = await service.getTradingWrapped('u1', { year: 2026 });
        expect(report.edition).toBe('FULL');
        expect(report.isPositiveYear).toBe(false);
        expect(report.defaultPrivacyMode).toBe(true);
        expect(report.archetype.code).toBe('CAPITAL_GUARDIAN');
        expect(report.archetype.titlePt).toBe('Guardião de Capital');
        expect(report.bestPhase?.kind).toBe('MONTH');
        expect(report.bestPhase?.labelPt).toBe('Outubro');
        expect(report.shareCaptions.privatePt).toContain('#TorexWrapped2026');
        expect(report.shareCaptions.publicPt).toContain('#TorexWrapped2026');

        // SYSTEMATIC_ANALYST (>= 30 trades, low SL compliance)
        const analystTrades = Array.from({ length: 32 }, (_, i) =>
            makeTrade({
                id: `an-${i}`,
                profit: -100,
                commission: 0,
                swap: 0,
                initialSl: null,
                sl: null,
                closeTime: new Date(`2026-04-${String((i % 28) + 1).padStart(2, '0')}T12:00:00Z`),
            }),
        );
        const analystMock = makeMocks({
            accounts: [{ id: '11111111-1111-4111-8111-111111111111', currency: 'USD', initialBalance: 10000 }],
            user: { id: 'u1', name: 'Ana Silva', username: 'ana', createdAt: new Date('2025-01-01Z') },
            years: [2026],
            trades: analystTrades,
        });
        const analystReport = await analystMock.service.getTradingWrapped('u1', { year: 2026 });
        expect(analystReport.archetype.code).toBe('SYSTEMATIC_ANALYST');
        expect(analystReport.archetype.titlePt).toBe('Analista Sistemático');

        // TACTICAL_OPERATOR (< 30 trades, low SL compliance)
        const tacticalTrades = Array.from({ length: 12 }, (_, i) =>
            makeTrade({
                id: `tc-${i}`,
                profit: -100,
                commission: 0,
                swap: 0,
                initialSl: null,
                sl: null,
                closeTime: new Date(`2026-05-${String(i + 1).padStart(2, '0')}T12:00:00Z`),
            }),
        );
        const tacticalMock = makeMocks({
            accounts: [{ id: '11111111-1111-4111-8111-111111111111', currency: 'USD', initialBalance: 10000 }],
            user: { id: 'u1', name: 'Ana Silva', username: 'ana', createdAt: new Date('2025-01-01Z') },
            years: [2026],
            trades: tacticalTrades,
        });
        const tacticalReport = await tacticalMock.service.getTradingWrapped('u1', { year: 2026 });
        expect(tacticalReport.archetype.code).toBe('TACTICAL_OPERATOR');
        expect(tacticalReport.archetype.titlePt).toBe('Operador Tático');
    });

    it('computes FULL/COMPACT/EARLY/EMPTY editions, psychology mood, YoY delta and hashtags', async () => {
        const trades2026 = Array.from({ length: 22 }, (_, i) =>
            makeTrade({
                id: `t26-${i}`,
                profit: i < 15 ? 300 : -150,
                commission: 0,
                swap: 0,
                mood: i < 10 ? 'Calmo' : 'Focado',
                openTime: new Date(`2026-08-${String((i % 20) + 1).padStart(2, '0')}T13:00:00Z`),
                closeTime: new Date(`2026-08-${String((i % 20) + 1).padStart(2, '0')}T15:00:00Z`),
            }),
        );
        const trades2025 = Array.from({ length: 10 }, (_, i) =>
            makeTrade({
                id: `t25-${i}`,
                profit: i < 5 ? 100 : -100,
                closeTime: new Date(`2025-06-${String(i + 1).padStart(2, '0')}T12:00:00Z`),
            }),
        );

        const { service } = makeMocks({
            accounts: [{ id: '11111111-1111-4111-8111-111111111111', currency: 'USD', initialBalance: 10000 }],
            user: { id: 'u1', name: 'Dercio Cossa', username: 'dercio', createdAt: new Date('2024-01-01Z') },
            years: [2026, 2025],
            trades: trades2026,
            prevYearTrades: trades2025,
            dailyNotes: [{ date: '2026-08-01', mood: 'Calmo', content: 'Plano respeitado.' }],
            tradeNotes: [
                { content: 'Entrada confirmada na sessão de Londres.' },
                { content: '', mistakes: 'Saída antecipada' },
                { content: '', lessons: 'Aguardar fechamento H1' },
                { content: '<p>ok</p>', psychCheck: { feeling: 'Calmo' } },
                // Empty/HTML-only notes should NOT be counted
                { content: '<p>   </p>', mistakes: '', lessons: '', psychCheck: {} },
                { content: 'curto', mistakes: 'no', lessons: '', psychCheck: { feeling: '   ' } },
            ],
        });

        const report = await service.getTradingWrapped('u1', {
            year: 2026,
            now: new Date('2026-12-27T12:00:00Z'),
        });

        expect(report.edition).toBe('FULL');
        expect(report.trader.firstName).toBe('Dercio');
        expect(report.psychology.journalEntriesCount).toBe(5);
        expect(report.psychology.bestMoodPt).toBe('Calmo');
        expect(report.psychology.bestMoodWinRate).toBe(100);
        expect(report.psychology.bestMoodTrades).toBe(10);
        expect(report.yoyComparison?.previousYear).toBe(2025);
        expect(report.yoyComparison?.winRateDeltaPts).toBeGreaterThan(0);
        expect(report.shareCaptions.publicPt).toContain('#TorexWrapped2026');
        expect(report.shareCaptions.publicPt).toContain('O ouro foi o seu mercado.');

        // Compact edition check (10 trades across 4 distinct days -> eligible)
        const compactTrades = Array.from({ length: 10 }, (_, i) =>
            makeTrade({
                id: `cmp-${i}`,
                closeTime: new Date(`2026-08-${String((i % 4) + 1).padStart(2, '0')}T12:00:00Z`),
            }),
        );
        const compactMock = makeMocks({
            accounts: [{ id: '11111111-1111-4111-8111-111111111111', currency: 'USD' }],
            user: { id: 'u1', name: 'Dercio' },
            years: [2026],
            trades: compactTrades,
        });
        const compactStatus = await compactMock.service.getWrappedStatus(
            'u1',
            undefined,
            new Date('2026-12-27T12:00:00Z'),
        );
        expect(compactStatus.edition).toBe('COMPACT');
        expect(compactStatus.activeDaysInTargetYear).toBe(4);
        expect(compactStatus.isEligible).toBe(true);
        expect(compactStatus.autoSpotlight).toBe(true);

        // Early edition check A (< 10 trades even across 6 days -> not eligible)
        const earlyMockFewTrades = makeMocks({
            accounts: [{ id: '11111111-1111-4111-8111-111111111111', currency: 'USD' }],
            user: { id: 'u1', name: 'Dercio' },
            years: [2026],
            trades: trades2026.slice(0, 6),
        });
        const earlyFewStatus = await earlyMockFewTrades.service.getWrappedStatus(
            'u1',
            undefined,
            new Date('2026-12-27T12:00:00Z'),
        );
        expect(earlyFewStatus.edition).toBe('EARLY');
        expect(earlyFewStatus.isEligible).toBe(false);
        expect(earlyFewStatus.autoSpotlight).toBe(false);

        // Early edition check B (12 trades all on 1 single day -> < 3 active days -> not eligible)
        const singleDayTrades = Array.from({ length: 12 }, (_, i) =>
            makeTrade({
                id: `sd-${i}`,
                closeTime: new Date(`2026-08-10T${String(10 + (i % 10)).padStart(2, '0')}:00:00Z`),
            }),
        );
        const earlyMockFewDays = makeMocks({
            accounts: [{ id: '11111111-1111-4111-8111-111111111111', currency: 'USD' }],
            user: { id: 'u1', name: 'Dercio' },
            years: [2026],
            trades: singleDayTrades,
        });
        const earlyDaysStatus = await earlyMockFewDays.service.getWrappedStatus(
            'u1',
            undefined,
            new Date('2026-12-27T12:00:00Z'),
        );
        expect(earlyDaysStatus.edition).toBe('EARLY');
        expect(earlyDaysStatus.activeDaysInTargetYear).toBe(1);
        expect(earlyDaysStatus.isEligible).toBe(false);
        expect(earlyDaysStatus.autoSpotlight).toBe(false);
    });

    it('enforces strict journal/psychology trustworthiness (fidedignidade) gates', async () => {
        const winningMoodTrades = Array.from({ length: 6 }, (_, i) =>
            makeTrade({
                id: `wm-${i}`,
                profit: i < 4 ? 200 : -100,
                commission: 0,
                swap: 0,
                mood: 'Calmo',
                closeTime: new Date(`2026-07-${String(i + 1).padStart(2, '0')}T12:00:00Z`),
            }),
        );

        // 1) Fewer than 5 real journal entries (HTML-only / whitespace ignored) -> null mood
        const lowJournalMock = makeMocks({
            accounts: [{ id: '11111111-1111-4111-8111-111111111111', currency: 'USD', initialBalance: 10000 }],
            user: { id: 'u1', name: 'Dercio' },
            years: [2026],
            trades: winningMoodTrades,
            dailyNotes: [
                { date: '2026-07-01', mood: 'Calmo', content: '' },
                { date: '2026-07-02', content: '<p>  </p>', mood: '', psychCheck: { focus: '' } },
                { date: '2026-07-03', content: 'curto', mood: null, psychCheck: {} },
            ],
            tradeNotes: [
                { content: 'Anotação completa da operação.', mistakes: '', lessons: '', psychCheck: {} },
                { content: '<br/><span>  </span>', mistakes: '  ', lessons: '', psychCheck: {} },
            ],
        });
        const lowJournalReport = await lowJournalMock.service.getTradingWrapped('u1', { year: 2026 });
        expect(lowJournalReport.psychology.journalEntriesCount).toBe(2);
        expect(lowJournalReport.psychology.bestMoodPt).toBeNull();
        expect(lowJournalReport.psychology.bestMoodWinRate).toBeNull();
        expect(lowJournalReport.psychology.bestMoodTrades).toBeNull();

        // 2) >= 5 real entries, but mood has < 5 trades -> null mood
        const smallSampleTrades = winningMoodTrades.slice(0, 4);
        const smallSampleMock = makeMocks({
            accounts: [{ id: '11111111-1111-4111-8111-111111111111', currency: 'USD', initialBalance: 10000 }],
            user: { id: 'u1', name: 'Dercio' },
            years: [2026],
            trades: smallSampleTrades,
            dailyNotes: [
                { date: '2026-07-01', mood: 'Calmo', content: 'Nota real suficiente.' },
                { date: '2026-07-02', content: 'Segunda nota real do dia.' },
                { date: '2026-07-03', content: 'Terceira nota real do dia.' },
                { date: '2026-07-04', content: 'Quarta nota real do dia.' },
                { date: '2026-07-05', content: 'Quinta nota real do dia.' },
            ],
        });
        const smallSampleReport = await smallSampleMock.service.getTradingWrapped('u1', { year: 2026 });
        expect(smallSampleReport.psychology.journalEntriesCount).toBe(5);
        expect(smallSampleReport.psychology.bestMoodPt).toBeNull();

        // 3) >= 5 real entries and >= 5 trades, but negative netPnl -> null mood
        const losingMoodTrades = Array.from({ length: 6 }, (_, i) =>
            makeTrade({
                id: `lm-${i}`,
                profit: i < 3 ? 100 : -200,
                commission: 0,
                swap: 0,
                mood: 'Ansioso',
                closeTime: new Date(`2026-07-${String(i + 1).padStart(2, '0')}T12:00:00Z`),
            }),
        );
        const losingMoodMock = makeMocks({
            accounts: [{ id: '11111111-1111-4111-8111-111111111111', currency: 'USD', initialBalance: 10000 }],
            user: { id: 'u1', name: 'Dercio' },
            years: [2026],
            trades: losingMoodTrades,
            dailyNotes: Array.from({ length: 5 }, (_, i) => ({
                date: `2026-07-0${i + 1}`,
                content: `Registro válido número ${i + 1}.`,
            })),
        });
        const losingMoodReport = await losingMoodMock.service.getTradingWrapped('u1', { year: 2026 });
        expect(losingMoodReport.psychology.bestMoodPt).toBeNull();

        // 4) >= 5 real entries, >= 5 profitable trades, >= 50% win rate -> populated accurately
        const validMoodMock = makeMocks({
            accounts: [{ id: '11111111-1111-4111-8111-111111111111', currency: 'USD', initialBalance: 10000 }],
            user: { id: 'u1', name: 'Dercio' },
            years: [2026],
            trades: winningMoodTrades,
            dailyNotes: Array.from({ length: 3 }, (_, i) => ({
                date: `2026-07-0${i + 1}`,
                content: `Registro diário válido ${i + 1}.`,
            })),
            tradeNotes: [
                { content: 'Análise clara do setup.' },
                { content: '', lessons: 'Paciência na entrada' },
            ],
        });
        const validMoodReport = await validMoodMock.service.getTradingWrapped('u1', { year: 2026 });
        expect(validMoodReport.psychology.journalEntriesCount).toBe(5);
        expect(validMoodReport.psychology.bestMoodPt).toBe('Calmo');
        expect(validMoodReport.psychology.bestMoodEn).toBe('Calm');
        expect(validMoodReport.psychology.bestMoodWinRate).toBe(66.67);
        expect(validMoodReport.psychology.bestMoodTrades).toBe(6);
    });
});
