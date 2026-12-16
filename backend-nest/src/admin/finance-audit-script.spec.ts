import { computeFinancialLedgerEntryHash } from '../payment/financial-ledger.service';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const auditScript = require('../../scripts/audit-and-clean-finance.js');

describe('audit-and-clean-finance.js standalone script helpers', () => {
    it('parses CLI flags cleanly', () => {
        const dry = auditScript.parseCliArgs(['--dry-run', '--verbose', '--no-report']);
        expect(dry.apply).toBe(false);
        expect(dry.dryRun).toBe(true);
        expect(dry.verbose).toBe(true);
        expect(dry.noReport).toBe(true);

        const apply = auditScript.parseCliArgs([
            '--apply',
            '--delete-fake',
            '--downgrade-unverified',
            '--zero-cash-balance',
            '--rebuild-ledger',
            '--purge-emails=QA@torex.io,fake@mail.com',
        ]);
        expect(apply.apply).toBe(true);
        expect(apply.dryRun).toBe(false);
        expect(apply.deleteFake).toBe(true);
        expect(apply.downgradeUnverified).toBe(true);
        expect(apply.zeroCashBalance).toBe(true);
        expect(apply.rebuildLedger).toBe(true);
        expect(apply.purgeEmails).toEqual(['qa@torex.io', 'fake@mail.com']);

        const customCash = auditScript.parseCliArgs(['--apply', '--set-opening-cash=1250.5']);
        expect(customCash.setOpeningCash).toBe(1250.5);
    });

    it('detects trial/manual non-zero, fake/test rows, unverified active rows, and missing legacy gateways', () => {
        const purgeSet = new Set(['qa-buyer@torex.com']);

        const trialNonZero = auditScript.classifyAuditSubscription(
            {
                id: 'sub-trial',
                status: 'ACTIVE',
                paymentMethod: 'TRIAL',
                paymentReference: 'TRIAL_PRO_14D_1',
                amountUsd: 19.99,
            },
            purgeSet,
        );
        expect(trialNonZero.flags).toContain('TRIAL_NON_ZERO');
        expect(trialNonZero.flags).toContain('LEGACY_GATEWAY_MISSING');
        expect(trialNonZero.effectivePaidUsd).toBe(0);

        const manualNonZero = auditScript.classifyAuditSubscription(
            {
                id: 'sub-manual',
                status: 'ACTIVE',
                paymentMethod: 'ADMIN_MANUAL',
                paymentReference: 'ADMIN_PRO_999',
                amountUsd: 19.99,
                paymentGateway: 'internal',
            },
            purgeSet,
        );
        expect(manualNonZero.flags).toContain('MANUAL_FREE_TIER_NON_ZERO');
        expect(manualNonZero.effectivePaidUsd).toBe(0);

        const fakeTest = auditScript.classifyAuditSubscription(
            {
                id: 'sub-fake',
                status: 'ACTIVE',
                customerEmail: 'trader@example.com',
                paymentMethod: 'card',
                paymentReference: 'TEST_CARD_123',
                amountUsd: 99,
                paymentGateway: 'stripe',
            },
            purgeSet,
        );
        expect(fakeTest.flags).toContain('FAKE_TEST_SUBSCRIPTION');
        expect(fakeTest.fakeReasons.length).toBeGreaterThanOrEqual(2);

        const purgedByEmail = auditScript.classifyAuditSubscription(
            {
                id: 'sub-qa',
                status: 'ACTIVE',
                customerEmail: 'qa-buyer@torex.com',
                paymentMethod: 'mpesa',
                paymentReference: 'TOREX1',
                amountUsd: 19.99,
                paymentGateway: 'epay',
            },
            purgeSet,
        );
        expect(purgedByEmail.flags).toContain('FAKE_TEST_SUBSCRIPTION');

        const unverified = auditScript.classifyAuditSubscription(
            {
                id: 'sub-unverified',
                status: 'ACTIVE',
                customerEmail: 'real@gmail.com',
                paymentMethod: 'card',
                amountUsd: 19.99,
            },
            purgeSet,
        );
        expect(unverified.flags).toContain('UNVERIFIED_ACTIVE_NO_GATEWAY_PROOF');
        expect(unverified.resolvedGateway).toBe('debitopay');

        const realPaidEpay = auditScript.classifyAuditSubscription(
            {
                id: 'sub-real',
                status: 'ACTIVE',
                customerEmail: 'real@gmail.com',
                paymentMethod: 'mpesa',
                paymentGateway: 'epay',
                paymentReference: 'TOREX20261201ABC',
                externalTransactionId: 'epay-tx-1',
                amountUsd: 19.99,
            },
            purgeSet,
        );
        expect(realPaidEpay.flags).toEqual([]);
        expect(realPaidEpay.effectivePaidUsd).toBe(19.99);
    });

    it('flags trial/$0, fake, and duplicate legacy payments rows', () => {
        const knownRefs = new Set(['ref-in-subs']);
        const purgeSet = new Set(['fake@client.com']);

        expect(
            auditScript.classifyLegacyPayment(
                { id: 1, email: 'u@gmail.com', produto: 'Trial PRO', preco: 19.99, vendaId: 'V1' },
                knownRefs,
                purgeSet,
            ).flags,
        ).toContain('LEGACY_PAYMENT_TRIAL_OR_ZERO');

        expect(
            auditScript.classifyLegacyPayment(
                { id: 2, email: 'u@gmail.com', produto: 'PRO', preco: 19.99, vendaId: 'REF-IN-SUBS' },
                knownRefs,
                purgeSet,
            ).flags,
        ).toContain('LEGACY_PAYMENT_DUPLICATE');

        expect(
            auditScript.classifyLegacyPayment(
                { id: 3, email: 'fake@client.com', produto: 'PRO', preco: 19.99, vendaId: 'V3' },
                knownRefs,
                purgeSet,
            ).flags,
        ).toContain('LEGACY_PAYMENT_FAKE_TEST');

        expect(
            auditScript.classifyLegacyPayment(
                { id: 4, email: 'real@gmail.com', produto: 'PRO Mensal', preco: 19.99, vendaId: 'V4' },
                knownRefs,
                purgeSet,
            ).isClean,
        ).toBe(true);
    });

    it('computes clean CFO metrics, zero cash balance diagnostics, and preserves DebitoPay vs ePay gateways', () => {
        const now = new Date('2026-12-16T12:00:00.000Z');
        const snap = auditScript.computeFinanceAuditSnapshot({
            now,
            subscriptions: [
                {
                    id: 's1',
                    userId: 'u1',
                    customerEmail: 'real1@gmail.com',
                    planTier: 'PRO',
                    cycle: 'MONTHLY',
                    status: 'ACTIVE',
                    paymentMethod: 'mpesa',
                    paymentGateway: null, // historical DebitoPay
                    paymentReference: 'TOREX_LEG_1',
                    amountUsd: 19.99,
                    createdAt: new Date('2026-12-05T10:00:00.000Z'),
                    currentPeriodEnd: new Date('2027-01-05T10:00:00.000Z'),
                },
                {
                    id: 's2',
                    userId: 'u2',
                    customerEmail: 'real2@gmail.com',
                    planTier: 'PREMIUM',
                    cycle: 'MONTHLY',
                    status: 'ACTIVE',
                    paymentMethod: 'mpesa',
                    paymentGateway: 'epay',
                    paymentReference: 'TOREX_EPAY_2',
                    amountUsd: 39.99,
                    createdAt: new Date('2026-12-10T10:00:00.000Z'),
                    currentPeriodEnd: new Date('2027-01-10T10:00:00.000Z'),
                },
                {
                    id: 's3',
                    userId: 'u3',
                    customerEmail: 'manual@gmail.com',
                    planTier: 'PREMIUM',
                    cycle: 'MONTHLY',
                    status: 'ACTIVE',
                    paymentMethod: 'ADMIN_MANUAL',
                    paymentGateway: 'internal',
                    paymentReference: 'ADMIN_PREMIUM_1',
                    amountUsd: 39.99, // inflated legacy manual grant
                    createdAt: new Date('2026-12-11T10:00:00.000Z'),
                    currentPeriodEnd: new Date('2027-01-11T10:00:00.000Z'),
                },
                {
                    id: 's4',
                    userId: 'u4',
                    customerEmail: 'smoke@example.com',
                    planTier: 'PRO',
                    cycle: 'MONTHLY',
                    status: 'ACTIVE',
                    paymentMethod: 'card',
                    paymentGateway: 'stripe',
                    paymentReference: 'TEST_STRIPE_99',
                    amountUsd: 999,
                    createdAt: new Date('2026-12-12T10:00:00.000Z'),
                    currentPeriodEnd: new Date('2027-01-12T10:00:00.000Z'),
                },
            ],
            legacyPayments: [],
            invoices: [],
            expenses: [{ amount_usd: 100, status: 'PAID', is_active: true }],
            payouts: [],
            globalSetting: { opening_cash_balance_usd: 0, gateway_fee_percent: 5 },
            monthSetting: null,
        });

        // Only s1 (19.99) + s2 (39.99) count
        expect(snap.cfo.activePaidSubscribers).toBe(2);
        expect(snap.cfo.activeFreeTierSubscribers).toBe(1);
        expect(snap.cfo.mrrUsd).toBe(59.98);
        expect(snap.cfo.allTimeSucceededUsd).toBe(59.98);
        expect(snap.cfo.allTimeSucceededCount).toBe(2);

        // Cash balance: 0 + 59.98 - (100 + 3.00 fees) = -43.02
        expect(snap.treasury.allTimeGatewayFeesUsd).toBe(3);
        expect(snap.treasury.cashBalanceUsd).toBe(-43.02);
        expect(snap.treasury.diagnostics.length).toBeGreaterThanOrEqual(2);

        // Gateway breakdown keeps s1 on debitopay and s2 on epay
        const debitopay = snap.revenueByGateway.find((g: any) => g.gateway === 'debitopay');
        const epay = snap.revenueByGateway.find((g: any) => g.gateway === 'epay');
        expect(debitopay?.revenueUsd).toBe(19.99);
        expect(epay?.revenueUsd).toBe(39.99);

        expect(snap.findingCounts.manualFreeTierNonZero).toBe(1);
        expect(snap.findingCounts.fakeTestSubscriptions).toBe(1);
        expect(snap.findingCounts.legacyGatewayMissing).toBe(1);
    });

    it('computeLedgerHash matches computeFinancialLedgerEntryHash byte-for-byte', () => {
        const sample = {
            prevHash: 'a'.repeat(64),
            occurredAt: '2026-12-16T12:00:00.000Z',
            eventType: 'PAYMENT_CONFIRMED',
            billingCategory: 'PAID',
            sourceType: 'SUBSCRIPTION',
            subscriptionId: '11111111-1111-1111-1111-111111111111',
            invoiceId: null,
            userId: '22222222-2222-2222-2222-222222222222',
            paymentMethod: 'mpesa',
            paymentGateway: 'epay',
            paymentReference: 'TOREX123',
            nominalAmountUsd: 19.99,
            recognizedRevenueUsd: 19.99,
            localAmount: 1479.26,
            localCurrency: 'MZN',
        };
        expect(auditScript.computeLedgerHash(sample)).toBe(
            computeFinancialLedgerEntryHash(sample),
        );
    });

    it('parses surgical purge & listing flags and removes only targeted fake transactions', () => {
        const opts = auditScript.parseCliArgs([
            '--apply',
            '--only-fake',
            '--delete-fake',
            '--list-succeeded',
            '--list-pending',
            '--purge-ids=sub-fake-1,SUB-FAKE-2',
            '--purge-refs=TOREX_FAKE_99',
            '--purge-legacy-ids=77,88',
            '--purge-invoice-ids=inv-fake-1',
            '--rebuild-ledger',
        ]);

        expect(opts.onlyFake).toBe(true);
        expect(opts.listSucceeded).toBe(true);
        expect(opts.listPending).toBe(true);
        expect(opts.purgeIds).toEqual(['sub-fake-1', 'sub-fake-2']);
        expect(opts.purgeRefs).toEqual(['torex_fake_99']);
        expect(opts.purgeLegacyIds).toEqual(['77', '88']);
        expect(opts.purgeInvoiceIds).toEqual(['inv-fake-1']);

        // External gateway proof helper distinguishes real provider IDs from local checkout ref only
        expect(
            auditScript.hasExternalGatewayProof({
                paymentReference: 'TOREX20261216ABC',
                externalTransactionId: null,
                gatewayMetadata: { billingCategory: 'PAID' },
            }),
        ).toBe(false);
        expect(
            auditScript.hasExternalGatewayProof({
                paymentReference: 'TOREX20261216ABC',
                gatewayMetadata: { epayTransactionId: 'epay-9988' },
            }),
        ).toBe(true);
        expect(
            auditScript.hasExternalGatewayProof({
                externalTransactionId: 'cs_live_123',
            }),
        ).toBe(true);

        // Two subscriptions under the SAME real customer email: one fake (targeted by ref/id) and one genuine
        const now = new Date('2026-12-16T18:00:00.000Z');
        const snap = auditScript.computeFinanceAuditSnapshot({
            now,
            purgeIds: ['sub-fake-1'],
            purgeRefs: ['TOREX_FAKE_99'],
            purgeLegacyIds: ['77'],
            purgeInvoiceIds: ['inv-fake-1'],
            subscriptions: [
                {
                    id: 'sub-real-1',
                    userId: 'u-admin',
                    customerEmail: 'real.customer@gmail.com',
                    planTier: 'BASIC',
                    cycle: 'MONTHLY',
                    status: 'ACTIVE',
                    paymentMethod: 'mpesa',
                    paymentGateway: 'epay',
                    paymentReference: 'TOREX_REAL_01',
                    externalTransactionId: 'epay-real-101',
                    amountUsd: 19.99,
                    createdAt: new Date('2026-12-15T10:00:00.000Z'),
                    currentPeriodEnd: new Date('2027-01-15T10:00:00.000Z'),
                },
                {
                    id: 'sub-fake-1',
                    userId: 'u-admin',
                    customerEmail: 'real.customer@gmail.com',
                    planTier: 'PREMIUM',
                    cycle: 'YEARLY',
                    status: 'ACTIVE',
                    paymentMethod: 'emola',
                    paymentGateway: 'epay',
                    paymentReference: 'TOREX_TEST_BYPASS',
                    amountUsd: 489.36,
                    createdAt: new Date('2026-12-16T10:00:00.000Z'),
                    currentPeriodEnd: new Date('2027-12-16T10:00:00.000Z'),
                },
                {
                    id: 'sub-real-no-ext',
                    userId: 'u-2',
                    customerEmail: 'other@gmail.com',
                    planTier: 'PRO',
                    cycle: 'MONTHLY',
                    status: 'EXPIRED',
                    paymentMethod: 'mpesa',
                    paymentGateway: 'debitopay',
                    paymentReference: 'TOREX_LOCAL_ONLY',
                    amountUsd: 29.99,
                    createdAt: new Date('2026-11-10T10:00:00.000Z'),
                    currentPeriodEnd: new Date('2026-12-10T10:00:00.000Z'),
                },
            ],
            legacyPayments: [
                { id: 77, email: 'real.customer@gmail.com', produto: 'PRO', preco: 50, status: 'paid', vendaId: 'V77' },
                { id: 78, email: 'real.customer@gmail.com', produto: 'PRO', preco: 20, status: 'paid', vendaId: 'V78' },
            ],
            invoices: [
                { id: 'inv-fake-1', user_id: 'u-admin', customerEmail: 'real.customer@gmail.com', tier: 'PRO', status: 'PENDING', amount_usd: 39.99 },
            ],
        });

        // Only sub-real-1 (19.99), sub-real-no-ext (29.99), and legacy 78 (20.00) remain succeeded
        expect(snap.cfo.allTimeSucceededCount).toBe(3);
        expect(snap.cfo.allTimeSucceededUsd).toBe(69.98);
        expect(snap.cfo.overdueInvoicesCount).toBe(0);
        expect(snap.findingCounts.fakeTestSubscriptions).toBe(1);
        expect(snap.findingCounts.legacyPaymentsFakeTest).toBe(1);
        expect(snap.findingCounts.fakeInvoices).toBe(1);
        expect(snap.findingCounts.unverifiedSucceededNoExtProof).toBe(1);
        expect(snap.succeededTransactions.map((t: any) => t.id)).toEqual(
            expect.arrayContaining(['sub-real-1', 'sub-real-no-ext', '78']),
        );
        expect(snap.succeededTransactions.map((t: any) => t.id)).not.toContain('sub-fake-1');
        expect(snap.succeededTransactions.map((t: any) => t.id)).not.toContain('77');
    });
});
