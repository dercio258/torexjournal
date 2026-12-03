import test from 'node:test';
import assert from 'node:assert/strict';
import {
    clearBacktestTransientClientState,
    loadBacktestSessions,
    loadBacktestStrategies,
} from '../src/services/backtestWorkspaceStore.ts';
import {
    readLocalReplaySnapshot,
    writeLocalReplaySnapshot,
    BACKTEST_SNAPSHOT_SCHEMA_VERSION,
} from '../src/services/backtestSessionSnapshot.ts';

function withMockStorage(fn: (store: Map<string, string>) => void) {
    const originalStorage = (globalThis as any).localStorage;
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
        get length() {
            return store.size;
        },
        key: (index: number) => Array.from(store.keys())[index] ?? null,
        getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
        setItem: (k: string, v: string) => store.set(k, String(v)),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
    };
    try {
        fn(store);
    } finally {
        if (originalStorage === undefined) {
            delete (globalThis as any).localStorage;
        } else {
            (globalThis as any).localStorage = originalStorage;
        }
    }
}

test('loadBacktestStrategies and loadBacktestSessions return empty when unauthenticated and generate unique UUIDs per user', () => {
    withMockStorage((store) => {
        assert.deepEqual(loadBacktestStrategies(), []);
        assert.deepEqual(loadBacktestSessions(), []);

        store.set('token', 'hdr.eyJzdWIiOiJ1c2VyLWEifQ.sig');
        store.set('torex_last_user_scope', 'user-a');
        const stratsA = loadBacktestStrategies();
        const sessA = loadBacktestSessions();
        assert.equal(stratsA.length, 1);
        assert.equal(sessA.length, 2);

        store.set('token', 'hdr.eyJzdWIiOiJ1c2VyLWIifQ.sig');
        store.set('torex_last_user_scope', 'user-b');
        const stratsB = loadBacktestStrategies();
        const sessB = loadBacktestSessions();
        assert.notEqual(stratsA[0].id, stratsB[0].id);
        assert.notEqual(sessA[0].id, sessB[0].id);
    });
});

test('writeLocalReplaySnapshot blocks anon/logged-out writes and clearBacktestTransientClientState wipes all user-scoped keys', () => {
    withMockStorage((store) => {
        writeLocalReplaySnapshot('sess-1', {
            schemaVersion: BACKTEST_SNAPSHOT_SCHEMA_VERSION,
            revision: 1,
            sessionId: 'sess-1',
            updatedAtMs: Date.now(),
            ticker: 'XAUUSD',
            periodText: '5m',
            secondaryPeriodText: '1h',
            dataSource: 'TRADINGVIEW',
            layoutMode: '1x1',
            selectedCandleStyle: 'candles',
            replayTimestamp: null,
            replayActive: true,
            syncEnabled: true,
            yAxis: { autoScale: true, logScale: false },
            drawingTools: { magnetMode: false, drawingsLocked: false, drawingsVisible: true },
            ticketDefaults: {
                orderSide: 'BUY',
                orderType: 'MARKET',
                riskPercent: 1,
                slDistancePct: 0.5,
                rrTarget: 2,
                spread: 0,
                commission: 0,
            },
            drawings: [],
            drawnItems: [],
            drawingStylesById: {},
            overlayGeometries: {},
            activeIndicators: [],
            indicatorParamsByCode: {},
            orders: [],
            journalNotes: 'secret note',
            sessionScreenshots: [],
            spread: 0,
            commission: 0,
        });

        assert.equal(readLocalReplaySnapshot('sess-1'), null);
        assert.equal(store.size, 0);

        store.set('torex_backtest_sessions_v1:user-a', '[]');
        store.set('cossa_kline_replay_state_v1_user-a_sess-1', '{}');
        store.set('torex_journal_fallback_v2:user-a', '{}');
        store.set('torex_shared_mt5_demo_feed_v1:user-a', '{}');
        store.set('torex_device_vault_seed_v1', 'seed');

        clearBacktestTransientClientState();
        assert.equal(store.size, 0);
    });
});
