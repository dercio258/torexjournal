/// <reference path="./node-test-shim.d.ts" />
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    BASIC_BACKTEST_MAX_SESSIONS,
    canAccessLimitedBacktest,
    canCreateNewBacktestSession,
    canOpenBacktestSession,
    getMaxBacktestSessionsForTier,
} from '../src/lib/planGate';

test('getMaxBacktestSessionsForTier grants 1 test session to BASIC, 0 to FREE, and unlimited (null) to PRO/PREMIUM', () => {
    assert.equal(BASIC_BACKTEST_MAX_SESSIONS, 1);
    assert.equal(getMaxBacktestSessionsForTier('FREE'), 0);
    assert.equal(getMaxBacktestSessionsForTier(undefined), 0);
    assert.equal(getMaxBacktestSessionsForTier('BASIC'), 1);
    assert.equal(getMaxBacktestSessionsForTier('BASICO'), 1);
    assert.equal(getMaxBacktestSessionsForTier('PRO'), null);
    assert.equal(getMaxBacktestSessionsForTier('PREMIUM'), null);
});

test('canAccessLimitedBacktest unlocks workspace for BASIC, PRO, PREMIUM and blocks FREE', () => {
    assert.equal(canAccessLimitedBacktest('FREE'), false);
    assert.equal(canAccessLimitedBacktest(''), false);
    assert.equal(canAccessLimitedBacktest('BASIC'), true);
    assert.equal(canAccessLimitedBacktest('PRO'), true);
    assert.equal(canAccessLimitedBacktest('PREMIUM'), true);
});

test('canCreateNewBacktestSession enforces strict 1-session cap on BASIC while keeping PRO/PREMIUM unrestricted', () => {
    assert.equal(canCreateNewBacktestSession('FREE', 0), false);
    assert.equal(canCreateNewBacktestSession('BASIC', 0), true);
    assert.equal(canCreateNewBacktestSession('BASIC', 1), false);
    assert.equal(canCreateNewBacktestSession('BASIC', 3), false);
    assert.equal(canCreateNewBacktestSession('PRO', 0), true);
    assert.equal(canCreateNewBacktestSession('PRO', 25), true);
    assert.equal(canCreateNewBacktestSession('PREMIUM', 100), true);
});

test('canOpenBacktestSession allows BASIC to reopen its 1 allowed session and blocks opening a 2nd distinct session', () => {
    assert.equal(canOpenBacktestSession('FREE', 's1', []), false);
    assert.equal(canOpenBacktestSession('BASIC', 's1', []), true);
    assert.equal(canOpenBacktestSession('BASIC', 's1', ['s1']), true);
    assert.equal(canOpenBacktestSession('BASIC', 's2', ['s1']), false);
    assert.equal(canOpenBacktestSession('BASIC', undefined, ['s1']), false);
    assert.equal(canOpenBacktestSession('PRO', 's3', ['s1', 's2']), true);
    assert.equal(canOpenBacktestSession('PREMIUM', 's3', ['s1', 's2']), true);
});
