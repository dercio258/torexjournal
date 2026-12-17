/// <reference path="./node-test-shim.d.ts" />
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    resolveOfflineBannerState,
    resolveStandaloneHomeAction,
} from '../src/lib/planGate';

test('resolveStandaloneHomeAction redirects authenticated sessions to Dashboard and serves Landing to public browser visits', () => {
    assert.equal(
        resolveStandaloneHomeAction({
            isStandalone: false,
            isAuthenticated: false,
            isRestoringSession: false,
            hasCachedOfflineSession: false,
            hasSeenWelcome: false,
        }),
        'SHOW_LANDING',
    );

    assert.equal(
        resolveStandaloneHomeAction({
            isStandalone: false,
            isAuthenticated: true,
            isRestoringSession: false,
            hasCachedOfflineSession: false,
            hasSeenWelcome: false,
        }),
        'REDIRECT_DASHBOARD',
    );

    assert.equal(
        resolveStandaloneHomeAction({
            isStandalone: false,
            isAuthenticated: false,
            isRestoringSession: false,
            hasCachedOfflineSession: true,
            hasSeenWelcome: false,
        }),
        'REDIRECT_DASHBOARD',
    );

    assert.equal(
        resolveStandaloneHomeAction({
            isStandalone: true,
            isAuthenticated: true,
            isRestoringSession: false,
            hasCachedOfflineSession: false,
            hasSeenWelcome: false,
        }),
        'REDIRECT_DASHBOARD',
    );

    assert.equal(
        resolveStandaloneHomeAction({
            isStandalone: true,
            isAuthenticated: false,
            isRestoringSession: false,
            hasCachedOfflineSession: true,
            hasSeenWelcome: true,
        }),
        'REDIRECT_DASHBOARD',
    );

    assert.equal(
        resolveStandaloneHomeAction({
            isStandalone: true,
            isAuthenticated: false,
            isRestoringSession: true,
            hasCachedOfflineSession: false,
            hasSeenWelcome: true,
        }),
        'WAIT_RESTORE',
    );

    assert.equal(
        resolveStandaloneHomeAction({
            isStandalone: true,
            isAuthenticated: false,
            isRestoringSession: false,
            hasCachedOfflineSession: false,
            hasSeenWelcome: false,
        }),
        'SHOW_WELCOME',
    );

    assert.equal(
        resolveStandaloneHomeAction({
            isStandalone: true,
            isAuthenticated: false,
            isRestoringSession: false,
            hasCachedOfflineSession: false,
            hasSeenWelcome: true,
        }),
        'REDIRECT_LOGIN',
    );
});

test('resolveOfflineBannerState enforces BASIC, PRO, and PREMIUM offline limits accurately', () => {
    assert.deepEqual(
        resolveOfflineBannerState({
            tier: 'BASIC',
            isOnline: true,
            pathname: '/dashboard',
        }),
        {
            variant: 'NONE',
            allowOfflineRead: true,
            allowOfflineWrite: true,
            requiresUpgradeTier: null,
        },
    );

    assert.deepEqual(
        resolveOfflineBannerState({
            tier: 'FREE',
            isOnline: false,
            pathname: '/dashboard',
        }),
        {
            variant: 'BASIC_OFFLINE_RESTRICTED',
            allowOfflineRead: false,
            allowOfflineWrite: false,
            requiresUpgradeTier: 'PRO',
        },
    );

    assert.deepEqual(
        resolveOfflineBannerState({
            tier: 'BASIC',
            isOnline: false,
            pathname: '/journal',
        }),
        {
            variant: 'BASIC_OFFLINE_RESTRICTED',
            allowOfflineRead: false,
            allowOfflineWrite: false,
            requiresUpgradeTier: 'PRO',
        },
    );

    assert.deepEqual(
        resolveOfflineBannerState({
            tier: 'PRO',
            isOnline: false,
            pathname: '/dashboard',
        }),
        {
            variant: 'PRO_OFFLINE_ACTIVE',
            allowOfflineRead: true,
            allowOfflineWrite: true,
            requiresUpgradeTier: 'PREMIUM',
        },
    );

    assert.deepEqual(
        resolveOfflineBannerState({
            tier: 'PRO',
            isOnline: false,
            pathname: '/backtesting/replay/abc',
        }),
        {
            variant: 'PRO_REPLAY_REQUIRES_PREMIUM',
            allowOfflineRead: true,
            allowOfflineWrite: false,
            requiresUpgradeTier: 'PREMIUM',
        },
    );

    assert.deepEqual(
        resolveOfflineBannerState({
            tier: 'PREMIUM',
            isOnline: false,
            pathname: '/backtesting/replay/abc',
        }),
        {
            variant: 'PREMIUM_OFFLINE_ACTIVE',
            allowOfflineRead: true,
            allowOfflineWrite: true,
            requiresUpgradeTier: null,
        },
    );

    assert.deepEqual(
        resolveOfflineBannerState({
            tier: 'PRO',
            isOnline: true,
            pathname: '/dashboard',
            syncStatus: 'paused_auth',
            pendingCount: 3,
        }),
        {
            variant: 'SESSION_REAUTH_REQUIRED',
            allowOfflineRead: true,
            allowOfflineWrite: false,
            requiresUpgradeTier: null,
        },
    );
});
