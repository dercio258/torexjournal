import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildChartContextOrderAction,
    resolveQuickTimeframeInput,
} from '../src/components/kline-replay/hooks/tradingViewUxUtils.ts';
import { buildScopedSymbolKey } from '../src/services/historicalBatchCache.ts';

test('resolveQuickTimeframeInput resolves TradingView interval typing shortcuts', () => {
    assert.equal(resolveQuickTimeframeInput('1')?.text, '1m');
    assert.equal(resolveQuickTimeframeInput('5')?.text, '5m');
    assert.equal(resolveQuickTimeframeInput('15')?.text, '15m');
    assert.equal(resolveQuickTimeframeInput('30')?.text, '30m');
    assert.equal(resolveQuickTimeframeInput('60')?.text, '1h');
    assert.equal(resolveQuickTimeframeInput('240')?.text, '4h');
    assert.equal(resolveQuickTimeframeInput('4h')?.text, '4h');
    assert.equal(resolveQuickTimeframeInput('d')?.text, 'D');
    assert.equal(resolveQuickTimeframeInput('1d')?.text, 'D');
    assert.equal(resolveQuickTimeframeInput('w')?.text, 'W');
    assert.equal(resolveQuickTimeframeInput('1w')?.text, 'W');
    assert.equal(resolveQuickTimeframeInput('999z'), null);
    assert.equal(resolveQuickTimeframeInput('   '), null);
});

test('buildChartContextOrderAction distinguishes Limit vs Stop based on clicked price vs close', () => {
    const buyLimit = buildChartContextOrderAction('BUY', 2640, 2650);
    assert.equal(buyLimit.orderType, 'LIMIT');
    assert.equal(buyLimit.labelEn, 'Buy Limit');

    const buyStop = buildChartContextOrderAction('BUY', 2660, 2650);
    assert.equal(buyStop.orderType, 'STOP');
    assert.equal(buyStop.labelEn, 'Buy Stop');

    const sellLimit = buildChartContextOrderAction('SELL', 2660, 2650);
    assert.equal(sellLimit.orderType, 'LIMIT');
    assert.equal(sellLimit.labelEn, 'Sell Limit');

    const sellStop = buildChartContextOrderAction('SELL', 2640, 2650);
    assert.equal(sellStop.orderType, 'STOP');
    assert.equal(sellStop.labelEn, 'Sell Stop');
});

test('buildScopedSymbolKey isolates IndexedDB broker namespaces while preserving canonical format', () => {
    assert.equal(buildScopedSymbolKey('XAUUSD'), 'XAUUSD');
    assert.equal(buildScopedSymbolKey('XAUUSD', 'canonical'), 'XAUUSD');
    assert.equal(buildScopedSymbolKey('XAUUSD', 'ICMarketsSC-Demo02'), 'icmarketssc-demo02::XAUUSD');
    assert.equal(buildScopedSymbolKey('XAUUSD', 'Exness-MT5Trial7'), 'exness-mt5trial7::XAUUSD');
});
