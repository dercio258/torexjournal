/**
 * Torex Journal - Script Standalone de Auditoria & Limpeza Financeira
 *
 * Lê transações, subscrições, faturas CRM, pagamentos legados, despesas, folha e
 * saldo de caixa no PostgreSQL, identifica dados falsos/teste/não-pagos que distorcem
 * métricas de CFO (MRR, Pagamentos Sucedidos, Saldo de Caixa, Churn e Gateways)
 * e, com --apply, executa higienização transacional + reconciliação do Ledger Imutável.
 *
 * Uso:
 *   node scripts/audit-and-clean-finance.js --dry-run
 *   node scripts/audit-and-clean-finance.js --apply
 *   node scripts/audit-and-clean-finance.js --help
 */

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const GENESIS_HASH = '0'.repeat(64);
const round2 = (n) => Number((Number.isFinite(Number(n)) ? Number(n) : 0).toFixed(2));
const round1 = (n) => Number((Number.isFinite(Number(n)) ? Number(n) : 0).toFixed(1));

const TRIAL_METHODS = new Set(['trial', 'free_trial']);
const FREE_TIER_MANUAL_METHODS = new Set([
    'admin_manual',
    'manual',
    'manual_approval',
    'free_tier',
    'free',
    'complimentary',
    'cortesia',
    'comp',
    'referral_credits',
    'bonus',
]);
const FREE_TIER_REF_PREFIXES = [
    'admin_',
    'admin_rec_',
    'crm_paid_',
    'free_',
    'comp_',
    'manual_',
    'bonus_',
    'ref_',
];

const TEST_REF_PREFIXES = [
    'test_',
    'test-',
    'mock_',
    'mock-',
    'demo_',
    'demo-',
    'sandbox_',
    'sandbox-',
    'sim_',
    'fake_',
    'seed_',
];

const SUCCEEDED_LEGACY_STATUSES = new Set([
    'aprovada',
    'approved',
    'paid',
    'completed',
    'active',
]);
const FAILED_LEGACY_STATUSES = new Set([
    'falhou',
    'failed',
    'cancelled',
    'canceled',
    'rejected',
    'expired',
    'recusada',
]);

function parseCsvLowerList(raw) {
    return String(raw || '')
        .split(',')
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean);
}

function parseCsvExactList(raw) {
    return String(raw || '')
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
}

function parseCliArgs(argv = []) {
    const opts = {
        apply: false,
        dryRun: true,
        deleteFake: false,
        onlyFake: false,
        downgradeUnverified: false,
        zeroCashBalance: false,
        setOpeningCash: null,
        rebuildLedger: false,
        listSucceeded: false,
        listPending: false,
        listAll: false,
        purgeEmails: [],
        purgeIds: [],
        purgeRefs: [],
        purgeLegacyIds: [],
        purgeInvoiceIds: [],
        outPath: null,
        noReport: false,
        verbose: false,
        help: false,
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = String(argv[i] || '').trim();
        if (!arg) continue;
        if (arg === '--help' || arg === '-h') {
            opts.help = true;
        } else if (arg === '--apply') {
            opts.apply = true;
            opts.dryRun = false;
        } else if (arg === '--dry-run') {
            opts.apply = false;
            opts.dryRun = true;
        } else if (arg === '--delete-fake') {
            opts.deleteFake = true;
        } else if (arg === '--only-fake') {
            opts.onlyFake = true;
        } else if (arg === '--downgrade-unverified') {
            opts.downgradeUnverified = true;
        } else if (arg === '--zero-cash-balance' || arg === '--reset-cash-balance') {
            opts.zeroCashBalance = true;
        } else if (arg === '--rebuild-ledger') {
            opts.rebuildLedger = true;
        } else if (arg === '--list-succeeded') {
            opts.listSucceeded = true;
        } else if (arg === '--list-pending') {
            opts.listPending = true;
        } else if (arg === '--list-all') {
            opts.listAll = true;
        } else if (arg === '--no-report') {
            opts.noReport = true;
        } else if (arg === '--verbose' || arg === '-v') {
            opts.verbose = true;
        } else if (arg.startsWith('--set-opening-cash=')) {
            const val = Number(arg.slice('--set-opening-cash='.length));
            if (Number.isFinite(val)) {
                opts.setOpeningCash = round2(val);
            }
        } else if (arg === '--set-opening-cash' && i + 1 < argv.length) {
            const val = Number(argv[++i]);
            if (Number.isFinite(val)) {
                opts.setOpeningCash = round2(val);
            }
        } else if (arg.startsWith('--purge-emails=')) {
            opts.purgeEmails.push(...parseCsvLowerList(arg.slice('--purge-emails='.length)));
        } else if (arg.startsWith('--purge-ids=')) {
            opts.purgeIds.push(...parseCsvLowerList(arg.slice('--purge-ids='.length)));
        } else if (arg.startsWith('--purge-refs=')) {
            opts.purgeRefs.push(...parseCsvLowerList(arg.slice('--purge-refs='.length)));
        } else if (arg.startsWith('--purge-legacy-ids=')) {
            opts.purgeLegacyIds.push(...parseCsvExactList(arg.slice('--purge-legacy-ids='.length)));
        } else if (arg.startsWith('--purge-invoice-ids=')) {
            opts.purgeInvoiceIds.push(...parseCsvLowerList(arg.slice('--purge-invoice-ids='.length)));
        } else if (arg.startsWith('--out=')) {
            opts.outPath = arg.slice('--out='.length).trim() || null;
        }
    }

    return opts;
}

function printHelp() {
    console.log(`
====================================================================
TOREX JOURNAL — AUDITORIA E LIMPEZA FINANCEIRA (PostgreSQL)
====================================================================

Uso:
  node scripts/audit-and-clean-finance.js [opções]

Fluxo seguro recomendado em produção (remover APENAS dados falsos):
  1) Inspecionar todas as transações sucedidas e pendentes (sem alterar nada):
     node scripts/audit-and-clean-finance.js --dry-run --list-succeeded --list-pending

  2) Remover cirurgicamente APENAS os IDs/referências falsas (mantendo transações reais intactas):
     node scripts/audit-and-clean-finance.js --apply --only-fake --delete-fake --purge-ids=<uuid1,uuid2> --purge-refs=<ref1> --rebuild-ledger

Opções principais:
  --dry-run                Apenas leitura e diagnóstico (padrão; nada é alterado)
  --apply                  Aplica limpeza transacional (BEGIN ... COMMIT) no banco
  --only-fake              (com --apply) Remove/limpa APENAS registos falsos/alvo sem alterar transações reais
  --delete-fake            (com --apply) Remove fisicamente registos falsos/teste em vez de apenas cancelar/zerar
  --downgrade-unverified   (com --apply) Converte ativas pagas sem prova de gateway para Free Tier ($0.00)
  --purge-ids=a,b          UUIDs exatos de subscrições falsas/teste a remover
  --purge-refs=r1,r2       Referências ou IDs externos (paymentReference / vendaId / externalTransactionId) a remover
  --purge-legacy-ids=1,2   IDs numéricos da tabela legada "payments" a remover
  --purge-invoice-ids=a,b  UUIDs de faturas CRM falsas a remover
  --purge-emails=a,b       E-mails adicionais a tratar como transações falsas/teste
  --list-succeeded         Lista todas as transações contadas como sucedidas (ID, email, gateway, valor, prova)
  --list-pending           Lista transações pendentes/falhadas e faturas CRM abertas
  --list-all               Lista sucedidas, pendentes/falhadas e anomalias
  --zero-cash-balance      (com --apply) Zera opening_cash_balance_usd (GLOBAL = 0)
  --set-opening-cash=N     (com --apply) Define opening_cash_balance_usd = N (GLOBAL)
  --rebuild-ledger         (com --apply) Cria (se ausente) e reconstrói financial_ledger_entries com SHA-256 limpo
  --out=caminho.json       Caminho customizado do relatório JSON
  --no-report              Não grava ficheiro JSON em disco
  --verbose, -v            Lista detalhada de todas as transações e linhas anómalas
  --help, -h               Mostra esta ajuda
`);
}

function getCycleMonths(cycle) {
    const c = String(cycle || '').trim().toUpperCase();
    if (c === 'BIENNIAL') return 24;
    if (c === 'YEARLY' || c === 'ANNUAL') return 12;
    if (c === 'QUARTERLY') return 3;
    return 1;
}

function computePlanCycleFallbackUsd(sub) {
    const monthly = Number(sub.planMonthlyPrice ?? sub.planConfig?.monthlyPrice ?? 0);
    if (!Number.isFinite(monthly) || monthly <= 0) return 0;
    const c = String(sub.cycle || 'MONTHLY').trim().toUpperCase();
    if (c === 'BIENNIAL') {
        const disc = Number(sub.planBiennialDiscount ?? sub.planConfig?.biennialDiscountPercent ?? 0);
        return round2(monthly * 24 * (1 - disc / 100));
    }
    if (c === 'YEARLY' || c === 'ANNUAL') {
        const disc = Number(sub.planAnnualDiscount ?? sub.planConfig?.annualDiscountPercent ?? 0);
        return round2(monthly * 12 * (1 - disc / 100));
    }
    if (c === 'QUARTERLY') {
        const disc = Number(sub.planQuarterlyDiscount ?? sub.planConfig?.quarterlyDiscountPercent ?? 0);
        return round2(monthly * 3 * (1 - disc / 100));
    }
    const disc = Number(sub.planMonthlyDiscount ?? sub.planConfig?.monthlyDiscountPercent ?? 0);
    return round2(monthly * (1 - disc / 100));
}

function isTrialRow(sub) {
    if (!sub) return false;
    const method = String(sub.paymentMethod || '').trim().toLowerCase();
    const ref = String(sub.paymentReference || '').trim().toLowerCase();
    if (TRIAL_METHODS.has(method) || method.includes('trial')) return true;
    if (
        ref.startsWith('trial') ||
        ref.includes('trial_') ||
        ref.includes('trial-') ||
        ref.includes('trial_campaign') ||
        ref.includes('free_trial')
    ) {
        return true;
    }
    return false;
}

function isManualOrFreeTierRow(sub) {
    if (!sub || isTrialRow(sub)) return false;
    const method = String(sub.paymentMethod || '').trim().toLowerCase();
    const ref = String(sub.paymentReference || '').trim().toLowerCase();
    const gateway = String(sub.paymentGateway ?? sub.payment_gateway ?? '').trim().toLowerCase();
    const meta = sub.gatewayMetadata ?? sub.gateway_metadata ?? null;

    if (!method && !ref && !gateway && !meta) return false;
    if (method && FREE_TIER_MANUAL_METHODS.has(method)) return true;
    if (ref && FREE_TIER_REF_PREFIXES.some((p) => ref.startsWith(p))) return true;
    if (meta && typeof meta === 'object') {
        if (
            meta.manualGrant === true ||
            meta.manualApproval === true ||
            meta.reconciledManually === true ||
            String(meta.billingCategory || '').trim().toUpperCase() === 'FREE_TIER'
        ) {
            return true;
        }
    }
    if (gateway === 'internal' || gateway === 'manual') return true;
    return false;
}

function getBillingCategory(sub) {
    const meta = sub?.gatewayMetadata ?? sub?.gateway_metadata ?? null;
    if (meta?.refund?.refunded === true) return 'REFUND';
    if (isTrialRow(sub)) return 'TRIAL';
    if (isManualOrFreeTierRow(sub)) return 'FREE_TIER';
    const rawUsd = sub?.amountUsd ?? sub?.amount_usd;
    if (rawUsd !== null && rawUsd !== undefined && rawUsd !== '') {
        const numeric = Number(rawUsd);
        if (Number.isFinite(numeric) && numeric <= 0) return 'FREE_TIER';
    }
    return 'PAID';
}

function isNonPaidRevenueRow(sub) {
    if (!sub) return true;
    const cat = getBillingCategory(sub);
    return cat !== 'PAID';
}

function resolveLegacyGateway(sub) {
    const explicit = String(sub?.paymentGateway ?? sub?.payment_gateway ?? '')
        .trim()
        .toLowerCase();
    if (explicit) return explicit;

    const meta = sub?.gatewayMetadata ?? sub?.gateway_metadata ?? null;
    if (meta && typeof meta === 'object') {
        const metaGw = String(meta.originalGateway || meta.gateway || '').trim().toLowerCase();
        if (metaGw) return metaGw;
        if (meta.epayTransactionId || meta.epayChannel) return 'epay';
    }

    const extId = String(sub?.externalTransactionId ?? sub?.debitoTransactionId ?? '').trim();
    if (
        extId.startsWith('cs_') ||
        extId.startsWith('pi_') ||
        extId.startsWith('seti_') ||
        extId.startsWith('in_') ||
        extId.startsWith('ch_')
    ) {
        return 'stripe';
    }

    if (isTrialRow(sub) || isManualOrFreeTierRow(sub)) {
        return 'internal';
    }

    const m = String(sub?.paymentMethod || '').trim().toLowerCase();
    if (m === 'crypto') return 'nowpayments';
    if (['mb_way', 'satispay', 'bancontact', 'eps', 'amazon_pay'].includes(m)) return 'stripe';
    if (m === 'pix') return 'hubbly';
    if (['mpesa', 'emola', 'payfast', 'card'].includes(m)) return 'debitopay';
    return 'legacy';
}

function resolvePaidAmountUsd(sub) {
    if (!sub || isNonPaidRevenueRow(sub)) return 0;
    const rawUsd = sub.amountUsd ?? sub.amount_usd;
    if (rawUsd !== null && rawUsd !== undefined && rawUsd !== '') {
        const n = Number(rawUsd);
        if (Number.isFinite(n) && n > 0) return round2(n);
    }
    return computePlanCycleFallbackUsd(sub);
}

function isTestEmail(email, extraPurgeEmailsSet) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return false;
    if (extraPurgeEmailsSet && extraPurgeEmailsSet.has(clean)) return true;
    if (
        /@(test|example|fake|mailinator|yopmail|tempmail|disposable)\./i.test(clean) ||
        /\.(test|local|invalid)$/i.test(clean) ||
        /^test[+._-]/i.test(clean) ||
        /(^|[._-])(smoke|dummy|sandbox|qa-test|fakeuser)([._@-]|$)/i.test(clean)
    ) {
        return true;
    }
    return false;
}

function hasExternalGatewayProof(sub) {
    if (!sub) return false;
    const extId = String(sub.externalTransactionId ?? sub.debitoTransactionId ?? '').trim();
    if (extId) return true;

    const meta = sub.gatewayMetadata ?? sub.gateway_metadata ?? null;
    if (!meta || typeof meta !== 'object') return false;

    const proofKeys = [
        'epayTransactionId',
        'stripeSessionId',
        'stripePaymentIntentId',
        'paymentIntentId',
        'nowpaymentsPaymentId',
        'providerTransactionId',
        'transactionId',
        'debitoTransactionId',
        'receiptUrl',
    ];
    for (const k of proofKeys) {
        if (meta[k] !== undefined && meta[k] !== null && String(meta[k]).trim() !== '') {
            return true;
        }
    }
    return Boolean(
        meta.webhookVerified === true ||
            meta.confirmedByWebhook === true ||
            meta.debitoConfirmed === true,
    );
}

function detectFakeOrTestReasons(row, extraPurgeEmailsSet, purgeTargets = {}) {
    const reasons = [];
    const idLower = String(row.id || '').trim().toLowerCase();
    const email = String(row.customerEmail ?? row.email ?? '').trim().toLowerCase();
    const refRaw = String(row.paymentReference ?? row.vendaId ?? '').trim();
    const ref = refRaw.toLowerCase();
    const extRaw = String(row.externalTransactionId ?? row.debitoTransactionId ?? '').trim();
    const extId = extRaw.toLowerCase();
    const meta = row.gatewayMetadata ?? row.gateway_metadata ?? null;
    const rawAmount = row.amountUsd ?? row.amount_usd ?? row.preco;
    const numericAmount =
        rawAmount !== null && rawAmount !== undefined && rawAmount !== '' ? Number(rawAmount) : null;

    if (idLower && purgeTargets.ids && purgeTargets.ids.has(idLower)) {
        reasons.push(`alvo_id:${row.id}`);
    }
    if (
        row.id !== undefined &&
        row.id !== null &&
        purgeTargets.legacyIds &&
        purgeTargets.legacyIds.has(String(row.id))
    ) {
        reasons.push(`alvo_legacy_id:${row.id}`);
    }
    if (purgeTargets.refs) {
        if (ref && purgeTargets.refs.has(ref)) {
            reasons.push(`alvo_ref:${refRaw}`);
        }
        if (extId && purgeTargets.refs.has(extId)) {
            reasons.push(`alvo_ext_id:${extRaw}`);
        }
    }
    if (isTestEmail(email, extraPurgeEmailsSet)) {
        reasons.push(`email_teste:${email}`);
    }
    if (ref && TEST_REF_PREFIXES.some((p) => ref.startsWith(p))) {
        reasons.push(`ref_teste:${refRaw}`);
    }
    if (extId && TEST_REF_PREFIXES.some((p) => extId.startsWith(p))) {
        reasons.push(`ext_id_teste:${extRaw}`);
    }
    if (meta && typeof meta === 'object' && (meta.isTest === true || meta.simulated === true || meta.fake === true)) {
        reasons.push('metadata_teste');
    }
    if (numericAmount !== null && Number.isFinite(numericAmount) && (numericAmount < 0 || numericAmount > 10000)) {
        reasons.push(`valor_corrompido:${numericAmount}`);
    }

    return reasons;
}

function classifyAuditSubscription(sub, extraPurgeEmailsSet, purgeTargets = {}) {
    const flags = [];
    const isTrial = isTrialRow(sub);
    const isFreeTier = !isTrial && isManualOrFreeTierRow(sub);
    const billingCategory = getBillingCategory(sub);
    const rawUsd = sub.amountUsd ?? sub.amount_usd;
    const numericUsd = rawUsd !== null && rawUsd !== undefined && rawUsd !== '' ? Number(rawUsd) : null;
    const rawCharged = sub.chargedAmount ?? sub.charged_amount;
    const numericCharged =
        rawCharged !== null && rawCharged !== undefined && rawCharged !== '' ? Number(rawCharged) : null;
    const rawGateway = String(sub.paymentGateway ?? sub.payment_gateway ?? '').trim().toLowerCase();
    const resolvedGateway = resolveLegacyGateway(sub);

    const fakeReasons = detectFakeOrTestReasons(sub, extraPurgeEmailsSet, purgeTargets);
    if (fakeReasons.length > 0) {
        flags.push('FAKE_TEST_SUBSCRIPTION');
    }

    if (numericUsd !== null && numericUsd < 0) {
        flags.push('NEGATIVE_OR_CORRUPT_AMOUNT');
    }

    if (isTrial && ((numericUsd !== null && numericUsd > 0) || (numericCharged !== null && numericCharged > 0) || !rawGateway)) {
        flags.push('TRIAL_NON_ZERO');
    }

    if (isFreeTier && ((numericUsd !== null && numericUsd > 0) || (numericCharged !== null && numericCharged > 0))) {
        flags.push('MANUAL_FREE_TIER_NON_ZERO');
    }

    if (!rawGateway) {
        flags.push('LEGACY_GATEWAY_MISSING');
    }

    const status = String(sub.status || '').toUpperCase();
    const hasMetaProof = Boolean(
        (sub.gatewayMetadata || sub.gateway_metadata) &&
            Object.keys(sub.gatewayMetadata || sub.gateway_metadata || {}).length > 0,
    );
    const hasGatewayProof = Boolean(
        String(sub.paymentReference || '').trim() ||
            String(sub.externalTransactionId ?? sub.debitoTransactionId ?? '').trim() ||
            hasMetaProof,
    );
    const extProof = hasExternalGatewayProof(sub);

    if (
        billingCategory === 'PAID' &&
        (status === 'ACTIVE' || status === 'APPROVED') &&
        !hasGatewayProof
    ) {
        flags.push('UNVERIFIED_ACTIVE_NO_GATEWAY_PROOF');
    }

    if (
        fakeReasons.length === 0 &&
        billingCategory === 'PAID' &&
        ['ACTIVE', 'APPROVED', 'SCHEDULED', 'EXPIRED'].includes(status) &&
        !extProof
    ) {
        flags.push('SUCCEEDED_NO_EXTERNAL_PROOF');
    }

    return {
        flags,
        fakeReasons,
        isTrial,
        isFreeTier,
        billingCategory,
        resolvedGateway,
        storedGateway: rawGateway || null,
        storedAmountUsd: numericUsd,
        effectivePaidUsd: resolvePaidAmountUsd(sub),
        hasExternalProof: extProof,
    };
}

function isTrialOrFreeLegacyPayment(p) {
    const amount = Number(p?.preco || 0);
    if (!Number.isFinite(amount) || amount <= 0) return true;
    const text = `${String(p?.produto || '')} ${String(p?.vendaId || '')}`.trim().toLowerCase();
    return /\b(trial|free|gratuito|teste)\b|trial_/i.test(text);
}

function classifyLegacyPayment(payment, knownSubRefsSet, extraPurgeEmailsSet, purgeTargets = {}) {
    const flags = [];
    const reasons = detectFakeOrTestReasons(payment, extraPurgeEmailsSet, purgeTargets);
    if (reasons.length > 0) {
        flags.push('LEGACY_PAYMENT_FAKE_TEST');
    }
    if (isTrialOrFreeLegacyPayment(payment)) {
        flags.push('LEGACY_PAYMENT_TRIAL_OR_ZERO');
    }
    const vendaKey = String(payment?.vendaId || '').trim().toLowerCase();
    if (vendaKey && knownSubRefsSet && knownSubRefsSet.has(vendaKey)) {
        flags.push('LEGACY_PAYMENT_DUPLICATE');
    }
    return {
        flags,
        reasons,
        isClean: flags.length === 0,
    };
}

function computeLedgerHash(parts) {
    const occurredIso = new Date(parts.occurredAt).toISOString();
    const nominalStr = Number(parts.nominalAmountUsd || 0).toFixed(2);
    const recognizedStr = Number(parts.recognizedRevenueUsd || 0).toFixed(2);
    const localStr =
        parts.localAmount !== null && parts.localAmount !== undefined && parts.localAmount !== ''
            ? Number(parts.localAmount).toFixed(4)
            : '';

    const canonical = [
        String(parts.prevHash || GENESIS_HASH),
        occurredIso,
        String(parts.eventType || '').trim().toUpperCase(),
        String(parts.billingCategory || '').trim().toUpperCase(),
        String(parts.sourceType || '').trim().toUpperCase(),
        parts.subscriptionId || '',
        parts.invoiceId || '',
        parts.userId || '',
        String(parts.paymentMethod || '').trim().toLowerCase(),
        String(parts.paymentGateway || '').trim().toLowerCase(),
        parts.paymentReference || '',
        nominalStr,
        recognizedStr,
        localStr,
        parts.localCurrency ? String(parts.localCurrency).trim().toUpperCase() : '',
    ].join('|');

    return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

function computeFinanceAuditSnapshot({
    subscriptions = [],
    legacyPayments = [],
    invoices = [],
    expenses = [],
    payouts = [],
    globalSetting = null,
    monthSetting = null,
    extraPurgeEmails = [],
    purgeIds = [],
    purgeRefs = [],
    purgeLegacyIds = [],
    purgeInvoiceIds = [],
    now = new Date(),
}) {
    const nowMs = now.getTime();
    const monthStartMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0);
    const extraSet = new Set(
        (extraPurgeEmails || []).map((e) => String(e || '').trim().toLowerCase()).filter(Boolean),
    );
    const purgeTargets = {
        ids: new Set((purgeIds || []).map((id) => String(id || '').trim().toLowerCase()).filter(Boolean)),
        refs: new Set((purgeRefs || []).map((r) => String(r || '').trim().toLowerCase()).filter(Boolean)),
        legacyIds: new Set((purgeLegacyIds || []).map((id) => String(id || '').trim()).filter(Boolean)),
        invoiceIds: new Set(
            (purgeInvoiceIds || []).map((id) => String(id || '').trim().toLowerCase()).filter(Boolean),
        ),
    };

    const knownRefs = new Set();
    for (const s of subscriptions) {
        if (s.paymentReference) knownRefs.add(String(s.paymentReference).trim().toLowerCase());
        const ext = s.externalTransactionId ?? s.debitoTransactionId;
        if (ext) knownRefs.add(String(ext).trim().toLowerCase());
    }

    const findings = {
        trialNonZero: [],
        manualFreeTierNonZero: [],
        fakeTestSubscriptions: [],
        unverifiedActiveNoProof: [],
        unverifiedSucceededNoExtProof: [],
        legacyGatewayMissing: [],
        negativeOrCorruptAmount: [],
        legacyPaymentsTrialOrZero: [],
        legacyPaymentsDuplicate: [],
        legacyPaymentsFakeTest: [],
        fakeInvoices: [],
    };
    const succeededTransactions = [];
    const pendingOrFailedTransactions = [];

    let mrrUsd = 0;
    let activePaidSubscribers = 0;
    let activeFreeTierSubscribers = 0;
    let activeTrialSubscribers = 0;

    let allTimeSucceededUsd = 0;
    let allTimeSucceededCount = 0;
    let currentMonthSucceededUsd = 0;
    let currentMonthSucceededCount = 0;

    let pendingCount = 0;
    let pendingUsd = 0;
    let failedCount = 0;
    let failedUsd = 0;

    const gatewayMap = new Map();
    const methodMap = new Map();
    const tierMap = new Map();

    const bumpTier = (tierKey) => {
        if (!tierMap.has(tierKey)) {
            tierMap.set(tierKey, { tier: tierKey, activeCount: 0, mrrUsd: 0, revenueUsd: 0 });
        }
        return tierMap.get(tierKey);
    };

    for (const sub of subscriptions) {
        const cls = classifyAuditSubscription(sub, extraSet, purgeTargets);
        const tierKey = String(sub.tier || sub.planTier || sub.planConfig?.tier || 'BASIC').toUpperCase();
        const tEntry = bumpTier(tierKey);

        const compactRow = {
            id: sub.id,
            userId: sub.userId,
            email: sub.customerEmail || sub.email || '-',
            tier: tierKey,
            status: sub.status,
            paymentMethod: sub.paymentMethod || null,
            storedGateway: cls.storedGateway,
            resolvedGateway: cls.resolvedGateway,
            storedAmountUsd: cls.storedAmountUsd,
            effectivePaidUsd: cls.effectivePaidUsd,
            hasExtProof: cls.hasExternalProof,
            paymentReference: sub.paymentReference || null,
            externalTransactionId: sub.externalTransactionId || sub.debitoTransactionId || null,
            createdAt: sub.createdAt ? new Date(sub.createdAt).toISOString() : null,
            reasons: cls.fakeReasons,
        };

        if (cls.flags.includes('TRIAL_NON_ZERO')) findings.trialNonZero.push(compactRow);
        if (cls.flags.includes('MANUAL_FREE_TIER_NON_ZERO')) findings.manualFreeTierNonZero.push(compactRow);
        if (cls.flags.includes('FAKE_TEST_SUBSCRIPTION')) findings.fakeTestSubscriptions.push(compactRow);
        if (cls.flags.includes('UNVERIFIED_ACTIVE_NO_GATEWAY_PROOF')) findings.unverifiedActiveNoProof.push(compactRow);
        if (cls.flags.includes('SUCCEEDED_NO_EXTERNAL_PROOF')) findings.unverifiedSucceededNoExtProof.push(compactRow);
        if (cls.flags.includes('LEGACY_GATEWAY_MISSING')) findings.legacyGatewayMissing.push(compactRow);
        if (cls.flags.includes('NEGATIVE_OR_CORRUPT_AMOUNT')) findings.negativeOrCorruptAmount.push(compactRow);

        const status = String(sub.status || '').toUpperCase();
        const endMs = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : null;
        const isActiveNow =
            (status === 'ACTIVE' || status === 'APPROVED') && (endMs === null || endMs > nowMs);

        // Fake subscriptions never count toward real KPIs in the clean snapshot,
        // though we also track how much distortion existed in raw stored amounts.
        const isFake = cls.flags.includes('FAKE_TEST_SUBSCRIPTION');

        if (isActiveNow && !isFake) {
            if (cls.isTrial) {
                activeTrialSubscribers += 1;
            } else if (cls.isFreeTier) {
                activeFreeTierSubscribers += 1;
            } else if (cls.billingCategory === 'PAID' && cls.effectivePaidUsd > 0) {
                activePaidSubscribers += 1;
                const monthlyEq = round2(cls.effectivePaidUsd / getCycleMonths(sub.cycle));
                mrrUsd = round2(mrrUsd + monthlyEq);
                tEntry.activeCount += 1;
                tEntry.mrrUsd = round2(tEntry.mrrUsd + monthlyEq);
            }
        }

        if (cls.isTrial || cls.isFreeTier || cls.billingCategory !== 'PAID' || isFake) {
            continue;
        }

        const paidUsd = cls.effectivePaidUsd;
        const createdMs = sub.createdAt ? new Date(sub.createdAt).getTime() : 0;
        const isSucceeded =
            (status === 'ACTIVE' || status === 'APPROVED' || status === 'SCHEDULED' || status === 'EXPIRED') &&
            paidUsd > 0;

        if (isSucceeded) {
            allTimeSucceededUsd = round2(allTimeSucceededUsd + paidUsd);
            allTimeSucceededCount += 1;
            if (createdMs >= monthStartMs) {
                currentMonthSucceededUsd = round2(currentMonthSucceededUsd + paidUsd);
                currentMonthSucceededCount += 1;
            }

            tEntry.revenueUsd = round2(tEntry.revenueUsd + paidUsd);

            const gw = cls.resolvedGateway || 'legacy';
            const gEntry = gatewayMap.get(gw) || { gateway: gw, count: 0, revenueUsd: 0 };
            gEntry.count += 1;
            gEntry.revenueUsd = round2(gEntry.revenueUsd + paidUsd);
            gatewayMap.set(gw, gEntry);

            const meth = String(sub.paymentMethod || 'card').trim().toLowerCase();
            const mEntry = methodMap.get(meth) || { method: meth, count: 0, revenueUsd: 0 };
            mEntry.count += 1;
            mEntry.revenueUsd = round2(mEntry.revenueUsd + paidUsd);
            methodMap.set(meth, mEntry);

            succeededTransactions.push({
                source: 'sub',
                id: sub.id,
                email: sub.customerEmail || sub.email || '-',
                tier: tierKey,
                cycle: String(sub.cycle || 'MONTHLY').toUpperCase(),
                status,
                gateway: gw,
                method: meth,
                amountUsd: paidUsd,
                ref: sub.paymentReference || null,
                extId: sub.externalTransactionId || sub.debitoTransactionId || null,
                hasExtProof: cls.hasExternalProof,
                createdAt: sub.createdAt ? new Date(sub.createdAt).toISOString() : null,
            });
        } else if (status === 'APPROVAL_PENDING') {
            pendingCount += 1;
            pendingUsd = round2(pendingUsd + paidUsd);
            pendingOrFailedTransactions.push({
                source: 'sub',
                id: sub.id,
                email: sub.customerEmail || sub.email || '-',
                tier: tierKey,
                status,
                gateway: cls.resolvedGateway || 'legacy',
                amountUsd: paidUsd,
                ref: sub.paymentReference || null,
                extId: sub.externalTransactionId || sub.debitoTransactionId || null,
                createdAt: sub.createdAt ? new Date(sub.createdAt).toISOString() : null,
            });
        } else if (status === 'CANCELLED') {
            failedCount += 1;
            failedUsd = round2(failedUsd + paidUsd);
            pendingOrFailedTransactions.push({
                source: 'sub',
                id: sub.id,
                email: sub.customerEmail || sub.email || '-',
                tier: tierKey,
                status,
                gateway: cls.resolvedGateway || 'legacy',
                amountUsd: paidUsd,
                ref: sub.paymentReference || null,
                extId: sub.externalTransactionId || sub.debitoTransactionId || null,
                createdAt: sub.createdAt ? new Date(sub.createdAt).toISOString() : null,
            });
        }
    }

    // Legacy `payments` table rows (deduplicated, non-trial, non-fake)
    for (const p of legacyPayments) {
        const lCls = classifyLegacyPayment(p, knownRefs, extraSet, purgeTargets);
        const lRow = {
            id: p.id,
            email: p.email || '-',
            produto: p.produto || '-',
            preco: Number(p.preco || 0),
            status: p.status,
            vendaId: p.vendaId || null,
            dataHora: p.dataHora ? new Date(p.dataHora).toISOString() : null,
            reasons: lCls.reasons,
        };
        if (lCls.flags.includes('LEGACY_PAYMENT_TRIAL_OR_ZERO')) findings.legacyPaymentsTrialOrZero.push(lRow);
        if (lCls.flags.includes('LEGACY_PAYMENT_DUPLICATE')) findings.legacyPaymentsDuplicate.push(lRow);
        if (lCls.flags.includes('LEGACY_PAYMENT_FAKE_TEST')) findings.legacyPaymentsFakeTest.push(lRow);

        if (!lCls.isClean) continue;

        const amt = round2(Number(p.preco || 0));
        const stLower = String(p.status || '').trim().toLowerCase();
        const createdMs = new Date(p.dataHora || p.createdAt || 0).getTime();

        if (SUCCEEDED_LEGACY_STATUSES.has(stLower)) {
            allTimeSucceededUsd = round2(allTimeSucceededUsd + amt);
            allTimeSucceededCount += 1;
            if (createdMs >= monthStartMs) {
                currentMonthSucceededUsd = round2(currentMonthSucceededUsd + amt);
                currentMonthSucceededCount += 1;
            }
            const gEntry = gatewayMap.get('legacy') || { gateway: 'legacy', count: 0, revenueUsd: 0 };
            gEntry.count += 1;
            gEntry.revenueUsd = round2(gEntry.revenueUsd + amt);
            gatewayMap.set('legacy', gEntry);

            const mEntry = methodMap.get('card') || { method: 'card', count: 0, revenueUsd: 0 };
            mEntry.count += 1;
            mEntry.revenueUsd = round2(mEntry.revenueUsd + amt);
            methodMap.set('card', mEntry);

            succeededTransactions.push({
                source: 'legacy',
                id: String(p.id),
                email: p.email || '-',
                tier: String(p.produto || 'LEGACY').slice(0, 24),
                cycle: 'LEGACY',
                status: String(p.status || '').toUpperCase(),
                gateway: 'legacy',
                method: 'card',
                amountUsd: amt,
                ref: p.vendaId || null,
                extId: null,
                hasExtProof: Boolean(p.vendaId),
                createdAt: p.dataHora ? new Date(p.dataHora).toISOString() : null,
            });
        } else if (FAILED_LEGACY_STATUSES.has(stLower)) {
            failedCount += 1;
            failedUsd = round2(failedUsd + amt);
            pendingOrFailedTransactions.push({
                source: 'legacy',
                id: String(p.id),
                email: p.email || '-',
                tier: String(p.produto || 'LEGACY').slice(0, 24),
                status: String(p.status || '').toUpperCase(),
                gateway: 'legacy',
                amountUsd: amt,
                ref: p.vendaId || null,
                extId: null,
                createdAt: p.dataHora ? new Date(p.dataHora).toISOString() : null,
            });
        } else {
            pendingCount += 1;
            pendingUsd = round2(pendingUsd + amt);
            pendingOrFailedTransactions.push({
                source: 'legacy',
                id: String(p.id),
                email: p.email || '-',
                tier: String(p.produto || 'LEGACY').slice(0, 24),
                status: String(p.status || '').toUpperCase(),
                gateway: 'legacy',
                amountUsd: amt,
                ref: p.vendaId || null,
                extId: null,
                createdAt: p.dataHora ? new Date(p.dataHora).toISOString() : null,
            });
        }
    }

    let overdueInvoicesCount = 0;
    let overdueInvoicesUsd = 0;
    for (const inv of invoices) {
        const invIdLower = String(inv.id || '').trim().toLowerCase();
        const invEmail = String(inv.customerEmail || inv.email || '').trim().toLowerCase();
        const isFakeInv =
            (invIdLower && purgeTargets.invoiceIds.has(invIdLower)) ||
            (inv.subscription_id && purgeTargets.ids.has(String(inv.subscription_id).toLowerCase())) ||
            isTestEmail(invEmail, extraSet);

        if (isFakeInv) {
            findings.fakeInvoices.push({
                id: inv.id,
                userId: inv.user_id,
                email: invEmail || '-',
                tier: inv.tier,
                status: inv.status,
                amountUsd: Number(inv.amountUsd ?? inv.amount_usd ?? 0),
            });
            continue;
        }

        const st = String(inv.status || '').toUpperCase();
        if (st === 'PENDING' || st === 'EXPIRED') {
            overdueInvoicesCount += 1;
            const invAmt = Number(inv.amountUsd ?? inv.amount_usd ?? 0);
            overdueInvoicesUsd = round2(overdueInvoicesUsd + invAmt);
            pendingOrFailedTransactions.push({
                source: 'invoice',
                id: inv.id,
                email: invEmail || '-',
                tier: inv.tier || 'CRM',
                status: st,
                gateway: 'crm_invoice',
                amountUsd: round2(invAmt),
                ref: inv.subscription_id || null,
                extId: null,
                createdAt: inv.due_date ? new Date(inv.due_date).toISOString() : null,
            });
        }
    }

    const gatewayFeePercent = Number(
        monthSetting?.gatewayFeePercent ??
            monthSetting?.gateway_fee_percent ??
            globalSetting?.gatewayFeePercent ??
            globalSetting?.gateway_fee_percent ??
            3.5,
    );
    const feeRatio = Math.max(0, Math.min(0.3, (Number.isFinite(gatewayFeePercent) ? gatewayFeePercent : 3.5) / 100));
    const openingCashBalanceUsd = round2(
        Number(globalSetting?.openingCashBalanceUsd ?? globalSetting?.opening_cash_balance_usd ?? 0),
    );
    const allTimePaidExpensesUsd = round2(
        expenses
            .filter((e) => e.isActive !== false && e.is_active !== false && String(e.status || '').toUpperCase() === 'PAID')
            .reduce((sum, e) => sum + Number(e.amountUsd ?? e.amount_usd ?? 0), 0),
    );
    const allTimePaidPayoutsUsd = round2(
        payouts
            .filter((p) => String(p.status || '').toUpperCase() === 'PAID')
            .reduce((sum, p) => sum + Number(p.totalUsd ?? p.total_usd ?? 0), 0),
    );
    const allTimeGatewayFeesUsd = round2(allTimeSucceededUsd * feeRatio);
    const cumulativeOutflowUsd = round2(allTimePaidExpensesUsd + allTimePaidPayoutsUsd + allTimeGatewayFeesUsd);
    const cashBalanceUsd = round2(openingCashBalanceUsd + allTimeSucceededUsd - cumulativeOutflowUsd);

    const cashBalanceDiagnostics = [];
    if (openingCashBalanceUsd === 0) {
        cashBalanceDiagnostics.push(
            'opening_cash_balance_usd (GLOBAL) está em $0.00 (use --set-opening-cash=<valor> se houver saldo inicial em banco/carteira).',
        );
    }
    if (allTimeSucceededUsd === 0) {
        cashBalanceDiagnostics.push('Nenhuma receita paga confirmada registada até ao momento ($0.00 de entradas).');
    }
    if (cashBalanceUsd <= 0) {
        cashBalanceDiagnostics.push(
            `Saldo de Caixa (${cashBalanceUsd.toFixed(2)} USD) <= $0.00: Entradas $${allTimeSucceededUsd.toFixed(2)} - Saídas/Taxas $${cumulativeOutflowUsd.toFixed(2)} + Caixa Inicial $${openingCashBalanceUsd.toFixed(2)}.`,
        );
    }

    const delinquencyUsd = round2(pendingUsd + failedUsd + overdueInvoicesUsd);
    const avgTicketUsd = allTimeSucceededCount > 0 ? round2(allTimeSucceededUsd / allTimeSucceededCount) : 0;
    const arpuUsd = activePaidSubscribers > 0 ? round2(mrrUsd / activePaidSubscribers) : 0;

    const totalGatewayUsd = Array.from(gatewayMap.values()).reduce((s, g) => s + g.revenueUsd, 0);
    const revenueByGateway = Array.from(gatewayMap.values())
        .sort((a, b) => b.revenueUsd - a.revenueUsd)
        .map((g) => ({
            ...g,
            sharePct: totalGatewayUsd > 0 ? round1((g.revenueUsd / totalGatewayUsd) * 100) : 0,
        }));

    const revenueByMethod = Array.from(methodMap.values()).sort((a, b) => b.revenueUsd - a.revenueUsd);
    const revenueByTier = Array.from(tierMap.values()).sort((a, b) => b.mrrUsd - a.mrrUsd);

    succeededTransactions.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    pendingOrFailedTransactions.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    return {
        generatedAt: now.toISOString(),
        cfo: {
            mrrUsd,
            arrUsd: round2(mrrUsd * 12),
            arpuUsd,
            activePaidSubscribers,
            activeFreeTierSubscribers,
            activeTrialSubscribers,
            allTimeSucceededUsd,
            allTimeSucceededCount,
            currentMonthSucceededUsd,
            currentMonthSucceededCount,
            avgTicketUsd,
            pendingCount,
            pendingUsd,
            failedCount,
            failedUsd,
            overdueInvoicesCount,
            overdueInvoicesUsd,
            delinquencyUsd,
        },
        treasury: {
            openingCashBalanceUsd,
            cumulativeInflowUsd: allTimeSucceededUsd,
            allTimePaidExpensesUsd,
            allTimePaidPayoutsUsd,
            allTimeGatewayFeesUsd,
            gatewayFeePercent,
            cumulativeOutflowUsd,
            cashBalanceUsd,
            diagnostics: cashBalanceDiagnostics,
        },
        revenueByGateway,
        revenueByMethod,
        revenueByTier,
        succeededTransactions,
        pendingOrFailedTransactions,
        findings,
        findingCounts: {
            trialNonZero: findings.trialNonZero.length,
            manualFreeTierNonZero: findings.manualFreeTierNonZero.length,
            fakeTestSubscriptions: findings.fakeTestSubscriptions.length,
            unverifiedActiveNoProof: findings.unverifiedActiveNoProof.length,
            unverifiedSucceededNoExtProof: findings.unverifiedSucceededNoExtProof.length,
            legacyGatewayMissing: findings.legacyGatewayMissing.length,
            negativeOrCorruptAmount: findings.negativeOrCorruptAmount.length,
            legacyPaymentsTrialOrZero: findings.legacyPaymentsTrialOrZero.length,
            legacyPaymentsDuplicate: findings.legacyPaymentsDuplicate.length,
            legacyPaymentsFakeTest: findings.legacyPaymentsFakeTest.length,
            fakeInvoices: findings.fakeInvoices.length,
        },
    };
}

function loadEnv() {
    const dotenv = require('dotenv');
    dotenv.config({ path: path.resolve(__dirname, '../.env') });
    dotenv.config({ path: path.resolve(process.cwd(), '.env') });
    dotenv.config({ path: path.resolve(process.cwd(), 'backend-nest/.env') });
}

async function tableExists(client, tableName) {
    const res = await client.query(`SELECT to_regclass($1) AS reg`, [`public.${tableName}`]);
    return Boolean(res.rows?.[0]?.reg);
}

async function loadDatabaseDataset(client) {
    const hasUsers = await tableExists(client, 'users');
    const hasPlans = await tableExists(client, 'subscription_plan_configs');
    const hasSubs = await tableExists(client, 'subscriptions');
    const hasPayments = await tableExists(client, 'payments');
    const hasInvoices = await tableExists(client, 'subscription_renewal_invoices');
    const hasExpenses = await tableExists(client, 'company_expenses');
    const hasPayouts = await tableExists(client, 'company_monthly_payouts');
    const hasSettings = await tableExists(client, 'finance_monthly_settings');
    const hasLedger = await tableExists(client, 'financial_ledger_entries');

    if (!hasSubs) {
        throw new Error('Tabela "subscriptions" não encontrada na base de dados.');
    }

    const subQuery = `
        SELECT
            s.id,
            s."userId" AS "userId",
            s."planConfigId" AS "planConfigId",
            s."paymentReference" AS "paymentReference",
            s."debitoTransactionId" AS "externalTransactionId",
            s.status,
            s.cycle,
            s."currentPeriodEnd" AS "currentPeriodEnd",
            s."paymentMethod" AS "paymentMethod",
            s."payment_gateway" AS "paymentGateway",
            s."amount_usd" AS "amountUsd",
            s."charged_amount" AS "chargedAmount",
            s."charged_currency" AS "chargedCurrency",
            s."fx_rate_used" AS "fxRateUsed",
            s."gateway_metadata" AS "gatewayMetadata",
            s."createdAt" AS "createdAt",
            s."updatedAt" AS "updatedAt"
            ${hasUsers ? `, u.email AS "customerEmail", COALESCE(NULLIF(u.name, ''), u.username, 'Cliente') AS "customerName"` : `, '-' AS "customerEmail", 'Cliente' AS "customerName"`}
            ${hasPlans ? `, pc.tier AS "planTier", pc."monthlyPrice" AS "planMonthlyPrice", pc."monthlyDiscountPercent" AS "planMonthlyDiscount", pc."quarterlyDiscountPercent" AS "planQuarterlyDiscount", pc."annualDiscountPercent" AS "planAnnualDiscount", pc."biennialDiscountPercent" AS "planBiennialDiscount"` : `, 'BASIC' AS "planTier", 0 AS "planMonthlyPrice"`}
        FROM "subscriptions" s
        ${hasUsers ? 'LEFT JOIN "users" u ON u.id = s."userId"' : ''}
        ${hasPlans ? 'LEFT JOIN "subscription_plan_configs" pc ON pc.id = s."planConfigId"' : ''}
        ORDER BY s."createdAt" ASC
    `;

    const now = new Date();
    const currentMonthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

    const [
        subsRes,
        paymentsRes,
        invoicesRes,
        expensesRes,
        payoutsRes,
        globalSettingRes,
        monthSettingRes,
        ledgerSummaryRes,
    ] = await Promise.all([
        client.query(subQuery),
        hasPayments
            ? client.query(`SELECT id, email, "nomeCliente", produto, preco, status, "vendaId", "dataHora", "createdAt" FROM "payments" ORDER BY "dataHora" DESC`)
            : Promise.resolve({ rows: [] }),
        hasInvoices
            ? client.query(`
                SELECT sri.id, sri.user_id, sri.subscription_id, sri.tier, sri.cycle, sri.amount_usd, sri.status, sri.due_date, sri.expires_at, sri.paid_at
                ${hasUsers ? `, u.email AS "customerEmail"` : `, '-' AS "customerEmail"`}
                FROM "subscription_renewal_invoices" sri
                ${hasUsers ? 'LEFT JOIN "users" u ON u.id = sri.user_id' : ''}
            `)
            : Promise.resolve({ rows: [] }),
        hasExpenses
            ? client.query(`SELECT id, title, amount_usd, status, recurrence, month_key, is_active FROM "company_expenses"`)
            : Promise.resolve({ rows: [] }),
        hasPayouts
            ? client.query(`SELECT id, month_key, total_usd, status FROM "company_monthly_payouts"`)
            : Promise.resolve({ rows: [] }),
        hasSettings
            ? client.query(`SELECT month_key, monthly_goal_usd, gateway_fee_percent, opening_cash_balance_usd FROM "finance_monthly_settings" WHERE month_key = 'GLOBAL' LIMIT 1`)
            : Promise.resolve({ rows: [] }),
        hasSettings
            ? client.query(`SELECT month_key, monthly_goal_usd, gateway_fee_percent, opening_cash_balance_usd FROM "finance_monthly_settings" WHERE month_key = $1 LIMIT 1`, [currentMonthKey])
            : Promise.resolve({ rows: [] }),
        hasLedger
            ? client.query(`SELECT COUNT(*)::int AS total, COALESCE(SUM(CASE WHEN billing_category = 'PAID' AND counts_as_revenue THEN recognized_revenue_usd ELSE 0 END), 0) AS paid_usd, COUNT(*) FILTER (WHERE billing_category = 'FREE_TIER')::int AS free_tier_events, COUNT(*) FILTER (WHERE billing_category = 'TRIAL')::int AS trial_events FROM "financial_ledger_entries"`)
            : Promise.resolve({ rows: [] }),
    ]);

    return {
        tables: { hasUsers, hasPlans, hasSubs, hasPayments, hasInvoices, hasExpenses, hasPayouts, hasSettings, hasLedger },
        subscriptions: subsRes.rows || [],
        legacyPayments: paymentsRes.rows || [],
        invoices: invoicesRes.rows || [],
        expenses: expensesRes.rows || [],
        payouts: payoutsRes.rows || [],
        globalSetting: globalSettingRes.rows?.[0] || null,
        monthSetting: monthSettingRes.rows?.[0] || null,
        ledgerSummary: hasLedger ? ledgerSummaryRes.rows?.[0] || null : null,
    };
}

function formatUsd(n) {
    return `$${Number(n || 0).toFixed(2)} USD`;
}

function printSnapshot(title, snap, ledgerSummary, optsOrVerbose = false) {
    const opts = typeof optsOrVerbose === 'boolean' ? { verbose: optsOrVerbose } : (optsOrVerbose || {});
    const { cfo, treasury, findingCounts, findings } = snap;
    console.log(`\n==================== ${title} ====================`);
    console.log('--- Métricas CFO ---');
    console.log(`  MRR Ativo Pago      : ${formatUsd(cfo.mrrUsd)} (ARR: ${formatUsd(cfo.arrUsd)} | ARPU: ${formatUsd(cfo.arpuUsd)})`);
    console.log(`  Assinantes Ativos   : ${cfo.activePaidSubscribers} Pagos | ${cfo.activeFreeTierSubscribers} Free Tier ($0) | ${cfo.activeTrialSubscribers} Trial ($0)`);
    console.log(`  Pagamentos Sucedidos: ${cfo.allTimeSucceededCount} total (${formatUsd(cfo.allTimeSucceededUsd)}) | Mês atual: ${cfo.currentMonthSucceededCount} (${formatUsd(cfo.currentMonthSucceededUsd)})`);
    console.log(`  Ticket Médio Pago   : ${formatUsd(cfo.avgTicketUsd)}`);
    console.log(`  Pendentes / Falhados: ${cfo.pendingCount} pendentes (${formatUsd(cfo.pendingUsd)}) | ${cfo.failedCount} falhados/cancel (${formatUsd(cfo.failedUsd)})`);
    console.log(`  Faturas CRM Abertas : ${cfo.overdueInvoicesCount} (${formatUsd(cfo.overdueInvoicesUsd)}) | Inadimplência Total: ${formatUsd(cfo.delinquencyUsd)}`);

    console.log('\n--- Tesouraria & Saldo de Caixa ---');
    console.log(`  Caixa Inicial (GLOBAL): ${formatUsd(treasury.openingCashBalanceUsd)}`);
    console.log(`  Entradas Confirmadas  : +${formatUsd(treasury.cumulativeInflowUsd)}`);
    console.log(`  Saídas & Taxas (${treasury.gatewayFeePercent}%) : -${formatUsd(treasury.cumulativeOutflowUsd)} (Despesas: ${formatUsd(treasury.allTimePaidExpensesUsd)} | Folha: ${formatUsd(treasury.allTimePaidPayoutsUsd)} | Taxas: ${formatUsd(treasury.allTimeGatewayFeesUsd)})`);
    console.log(`  Saldo de Caixa Atual  : ${formatUsd(treasury.cashBalanceUsd)}`);
    for (const d of treasury.diagnostics) {
        console.log(`  [!] ${d}`);
    }

    if (snap.revenueByGateway.length > 0) {
        console.log('\n--- Receita Confirmada por Gateway ---');
        for (const g of snap.revenueByGateway) {
            console.log(`  ${g.gateway.padEnd(14)} : ${String(g.count).padStart(4)}x | ${formatUsd(g.revenueUsd).padStart(14)} (${g.sharePct}%)`);
        }
    }

    if (snap.revenueByTier.length > 0) {
        console.log('\n--- Receita & MRR por Plano ---');
        for (const t of snap.revenueByTier) {
            console.log(`  ${t.tier.padEnd(10)} : ${String(t.activeCount).padStart(3)} ativos | MRR ${formatUsd(t.mrrUsd).padStart(12)} | Receita ${formatUsd(t.revenueUsd).padStart(12)}`);
        }
    }

    console.log('\n--- Anomalias & Dados Falsos Detetados ---');
    console.log(`  Trials com valor/gateway inconsistente : ${findingCounts.trialNonZero}`);
    console.log(`  Free Tier / Manual com valor != $0     : ${findingCounts.manualFreeTierNonZero}`);
    console.log(`  Subscrições Falsas / Teste / Alvo      : ${findingCounts.fakeTestSubscriptions}`);
    console.log(`  Ativas Pagas sem prova de gateway      : ${findingCounts.unverifiedActiveNoProof}`);
    console.log(`  Sucedidas sem ID externo do gateway    : ${findingCounts.unverifiedSucceededNoExtProof}`);
    console.log(`  Subscrições legadas sem payment_gateway: ${findingCounts.legacyGatewayMissing}`);
    console.log(`  Valores negativos/corrompidos          : ${findingCounts.negativeOrCorruptAmount}`);
    console.log(`  Legado payments Trial / $0             : ${findingCounts.legacyPaymentsTrialOrZero}`);
    console.log(`  Legado payments Duplicados             : ${findingCounts.legacyPaymentsDuplicate}`);
    console.log(`  Legado payments Falsos / Teste         : ${findingCounts.legacyPaymentsFakeTest}`);
    if (findingCounts.fakeInvoices > 0) {
        console.log(`  Faturas CRM Falsas / Alvo              : ${findingCounts.fakeInvoices}`);
    }

    console.log('\n--- Ledger Imutável (financial_ledger_entries) ---');
    if (ledgerSummary) {
        console.log(`  Registos: ${ledgerSummary.total} | Receita Reconhecida: ${formatUsd(ledgerSummary.paid_usd)} | Free Tier: ${ledgerSummary.free_tier_events} | Trial: ${ledgerSummary.trial_events}`);
    } else {
        console.log('  [!] Tabela "financial_ledger_entries" ainda não existe na BD (será criada automaticamente ao correr com --apply --rebuild-ledger).');
    }

    if (opts.listSucceeded || opts.listAll || opts.verbose) {
        const list = snap.succeededTransactions || [];
        console.log(`\n--- Transações Contadas como Sucedidas (${list.length}) ---`);
        if (list.length > 0) {
            console.table(
                list.map((t) => ({
                    source: t.source,
                    id: t.id,
                    email: t.email,
                    tier: t.tier,
                    gateway: t.gateway,
                    usd: t.amountUsd,
                    ref: t.ref || '-',
                    extId: t.extId || '-',
                    extProof: t.hasExtProof ? 'SIM' : 'NÃO',
                    date: t.createdAt ? t.createdAt.slice(0, 16).replace('T', ' ') : '-',
                })),
            );
        }
    }

    if (opts.listPending || opts.listAll) {
        const pend = snap.pendingOrFailedTransactions || [];
        console.log(`\n--- Transações Pendentes / Falhadas / Faturas Abertas (${pend.length}) ---`);
        if (pend.length > 0) {
            console.table(
                pend.slice(0, 60).map((t) => ({
                    source: t.source,
                    id: t.id,
                    email: t.email,
                    tier: t.tier,
                    status: t.status,
                    gateway: t.gateway,
                    usd: t.amountUsd,
                    ref: t.ref || '-',
                    date: t.createdAt ? t.createdAt.slice(0, 16).replace('T', ' ') : '-',
                })),
            );
        }
    }

    if (opts.verbose) {
        const showList = (label, arr) => {
            if (!arr || arr.length === 0) return;
            console.log(`\n  [Detalhes: ${label} (${arr.length})]`);
            console.table(arr.slice(0, 25));
        };
        showList('Sucedidas sem ID externo do gateway', findings.unverifiedSucceededNoExtProof);
        showList('Trials inconsistentes', findings.trialNonZero);
        showList('Manuais / Free Tier > $0', findings.manualFreeTierNonZero);
        showList('Subscrições Falsas/Teste/Alvo', findings.fakeTestSubscriptions);
        showList('Ativas sem prova gateway', findings.unverifiedActiveNoProof);
        showList('Legadas sem gateway', findings.legacyGatewayMissing);
        showList('Payments legado falsos/duplicados', [
            ...findings.legacyPaymentsFakeTest,
            ...findings.legacyPaymentsDuplicate,
            ...findings.legacyPaymentsTrialOrZero,
        ]);
        showList('Faturas CRM Falsas', findings.fakeInvoices);
    }
}

async function ensureFinancialLedgerTable(client) {
    await client.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await client.query(`
        CREATE TABLE IF NOT EXISTS "financial_ledger_entries" (
            "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
            "sequence_no" BIGSERIAL NOT NULL,
            "entry_key" character varying(160),
            "event_type" character varying(32) NOT NULL,
            "billing_category" character varying(24) NOT NULL,
            "counts_as_revenue" boolean NOT NULL DEFAULT false,
            "source_type" character varying(24) NOT NULL DEFAULT 'SUBSCRIPTION',
            "subscription_id" uuid,
            "invoice_id" uuid,
            "user_id" uuid,
            "customer_name" character varying(160) NOT NULL DEFAULT 'Cliente',
            "customer_email" character varying(180) NOT NULL DEFAULT '-',
            "tier" character varying(40) NOT NULL DEFAULT 'BASIC',
            "cycle" character varying(24) NOT NULL DEFAULT 'MONTHLY',
            "payment_method" character varying(40) NOT NULL,
            "payment_gateway" character varying(32) NOT NULL,
            "payment_reference" character varying(120),
            "external_transaction_id" character varying(160),
            "nominal_amount_usd" numeric(10,2) NOT NULL DEFAULT 0,
            "recognized_revenue_usd" numeric(10,2) NOT NULL DEFAULT 0,
            "local_amount" numeric(14,4),
            "local_currency" character varying(16),
            "fx_rate_used" numeric(12,4),
            "actor_type" character varying(32) NOT NULL DEFAULT 'SYSTEM',
            "actor_email" character varying(160),
            "notes" text,
            "snapshot_metadata" jsonb,
            "prev_hash" character varying(64) NOT NULL,
            "entry_hash" character varying(64) NOT NULL,
            "occurred_at" TIMESTAMPTZ NOT NULL,
            "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT "PK_financial_ledger_entries" PRIMARY KEY ("id")
        )
    `);
    await client.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_fin_ledger_entry_key" ON "financial_ledger_entries" ("entry_key") WHERE "entry_key" IS NOT NULL`);
    await client.query(`CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_subscription_id" ON "financial_ledger_entries" ("subscription_id")`);
    await client.query(`CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_user_id" ON "financial_ledger_entries" ("user_id")`);
    await client.query(`CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_payment_ref" ON "financial_ledger_entries" ("payment_reference")`);
    await client.query(`CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_gateway" ON "financial_ledger_entries" ("payment_gateway")`);
    await client.query(`CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_billing_cat" ON "financial_ledger_entries" ("billing_category")`);
    await client.query(`CREATE INDEX IF NOT EXISTS "IDX_fin_ledger_occurred_at" ON "financial_ledger_entries" ("occurred_at")`);
    await client.query(`
        CREATE OR REPLACE FUNCTION prevent_financial_ledger_mutation()
        RETURNS TRIGGER AS $$
        BEGIN
            RAISE EXCEPTION 'financial_ledger_entries is append-only and immutable';
        END;
        $$ LANGUAGE plpgsql;
    `);
    await client.query(`DROP TRIGGER IF EXISTS "trg_financial_ledger_immutable" ON "financial_ledger_entries"`);
    await client.query(`
        CREATE TRIGGER "trg_financial_ledger_immutable"
        BEFORE UPDATE OR DELETE ON "financial_ledger_entries"
        FOR EACH ROW
        EXECUTE FUNCTION prevent_financial_ledger_mutation();
    `);
}

async function applyTransactionalCleanup(client, dataset, snap, opts) {
    const summary = {
        normalizedTrials: 0,
        normalizedFreeTiers: 0,
        stampedLegacyGateways: 0,
        cleanedFakeSubscriptions: 0,
        deletedFakeSubscriptions: 0,
        downgradedUnverified: 0,
        deletedLegacyPayments: 0,
        deletedFakeInvoices: 0,
        updatedOpeningCashUsd: null,
        ledgerCreated: false,
        ledgerBackfilled: 0,
        ledgerRebuilt: false,
    };

    const { tables } = dataset;
    const { findings } = snap;
    let hasLedgerNow = Boolean(tables.hasLedger);

    await client.query('BEGIN');
    try {
        if (!opts.onlyFake) {
            // 1. Stamp NULL payment_gateway safely (never overwriting existing gateways)
            const stampRes = await client.query(`
                UPDATE "subscriptions"
                SET "payment_gateway" = CASE
                    WHEN LOWER(COALESCE("paymentMethod", '')) IN ('trial', 'free_trial', 'admin_manual', 'manual', 'manual_approval', 'free_tier', 'free', 'complimentary', 'cortesia', 'comp', 'referral_credits', 'bonus')
                      OR LOWER(COALESCE("paymentMethod", '')) LIKE '%trial%'
                      OR LOWER(COALESCE("paymentReference", '')) LIKE 'trial%'
                      OR LOWER(COALESCE("paymentReference", '')) LIKE 'admin_%'
                      OR LOWER(COALESCE("paymentReference", '')) LIKE 'crm_paid_%'
                      OR LOWER(COALESCE("paymentReference", '')) LIKE 'free_%'
                      OR LOWER(COALESCE("paymentReference", '')) LIKE 'comp_%'
                      OR LOWER(COALESCE("paymentReference", '')) LIKE 'manual_%'
                      OR LOWER(COALESCE("paymentReference", '')) LIKE 'bonus_%'
                      OR LOWER(COALESCE("paymentReference", '')) LIKE 'ref_%'
                        THEN 'internal'
                    WHEN COALESCE("debitoTransactionId", '') LIKE 'cs\\_%' ESCAPE '\\'
                      OR COALESCE("debitoTransactionId", '') LIKE 'pi\\_%' ESCAPE '\\'
                      OR COALESCE("debitoTransactionId", '') LIKE 'seti\\_%' ESCAPE '\\'
                      OR COALESCE("debitoTransactionId", '') LIKE 'in\\_%' ESCAPE '\\'
                      OR COALESCE("debitoTransactionId", '') LIKE 'ch\\_%' ESCAPE '\\'
                        THEN 'stripe'
                    WHEN ("gateway_metadata"->>'epayTransactionId') IS NOT NULL
                      OR ("gateway_metadata"->>'epayChannel') IS NOT NULL
                        THEN 'epay'
                    WHEN LOWER(COALESCE("paymentMethod", '')) = 'crypto'
                        THEN 'nowpayments'
                    WHEN LOWER(COALESCE("paymentMethod", '')) IN ('mb_way', 'satispay', 'bancontact', 'eps', 'amazon_pay')
                        THEN 'stripe'
                    WHEN LOWER(COALESCE("paymentMethod", '')) = 'pix'
                        THEN 'hubbly'
                    WHEN LOWER(COALESCE("paymentMethod", '')) IN ('mpesa', 'emola', 'payfast', 'card')
                        THEN 'debitopay'
                    ELSE 'legacy'
                END
                WHERE "payment_gateway" IS NULL
            `);
            summary.stampedLegacyGateways = stampRes.rowCount || 0;

            // 2. Zero all Trial subscriptions
            const trialRes = await client.query(`
                UPDATE "subscriptions"
                SET "amount_usd" = 0,
                    "charged_amount" = 0,
                    "charged_currency" = 'USD',
                    "payment_gateway" = COALESCE("payment_gateway", 'internal')
                WHERE (
                    LOWER(COALESCE("paymentMethod", '')) IN ('trial', 'free_trial')
                    OR LOWER(COALESCE("paymentMethod", '')) LIKE '%trial%'
                    OR LOWER(COALESCE("paymentReference", '')) LIKE 'trial%'
                )
                AND (
                    COALESCE("amount_usd", -1) <> 0
                    OR COALESCE("charged_amount", -1) <> 0
                    OR "payment_gateway" IS NULL
                )
            `);
            summary.normalizedTrials = trialRes.rowCount || 0;

            // 3. Zero all Free Tier / Manual Grants & Manual Approvals (never mutating existing payment_gateway)
            const freeRes = await client.query(`
                UPDATE "subscriptions"
                SET "amount_usd" = 0,
                    "charged_amount" = 0,
                    "charged_currency" = 'USD',
                    "payment_gateway" = COALESCE("payment_gateway", 'internal'),
                    "gateway_metadata" = COALESCE("gateway_metadata", '{}'::jsonb) || '{"billingCategory":"FREE_TIER","manualGrant":true}'::jsonb
                WHERE (
                    LOWER(COALESCE("paymentMethod", '')) IN ('admin_manual', 'manual', 'manual_approval', 'free_tier', 'free', 'complimentary', 'cortesia', 'comp', 'referral_credits', 'bonus')
                    OR LOWER(COALESCE("paymentReference", '')) LIKE 'admin_%'
                    OR LOWER(COALESCE("paymentReference", '')) LIKE 'crm_paid_%'
                    OR LOWER(COALESCE("paymentReference", '')) LIKE 'free_%'
                    OR LOWER(COALESCE("paymentReference", '')) LIKE 'comp_%'
                    OR LOWER(COALESCE("paymentReference", '')) LIKE 'manual_%'
                    OR LOWER(COALESCE("paymentReference", '')) LIKE 'bonus_%'
                    OR LOWER(COALESCE("paymentReference", '')) LIKE 'ref_%'
                    OR ("gateway_metadata"->>'manualApproval') = 'true'
                    OR ("gateway_metadata"->>'manualGrant') = 'true'
                    OR ("gateway_metadata"->>'reconciledManually') = 'true'
                    OR UPPER(COALESCE("gateway_metadata"->>'billingCategory', '')) = 'FREE_TIER'
                )
                AND (
                    COALESCE("amount_usd", -1) <> 0
                    OR COALESCE("charged_amount", -1) <> 0
                    OR UPPER(COALESCE("gateway_metadata"->>'billingCategory', '')) <> 'FREE_TIER'
                )
            `);
            summary.normalizedFreeTiers = freeRes.rowCount || 0;
        }

        // 4. Clean fake / test / negative-amount / explicitly targeted subscriptions
        const fakeIds = Array.from(
            new Set([
                ...findings.fakeTestSubscriptions.map((r) => r.id),
                ...findings.negativeOrCorruptAmount.map((r) => r.id),
            ]),
        ).filter(Boolean);

        if (fakeIds.length > 0) {
            if (opts.deleteFake) {
                if (await tableExists(client, 'crypto_payment_sessions')) {
                    await client.query(
                        `DELETE FROM "crypto_payment_sessions" WHERE "subscription_id" = ANY($1::uuid[])`,
                        [fakeIds],
                    );
                }
                if (await tableExists(client, 'pix_payment_sessions')) {
                    await client.query(
                        `DELETE FROM "pix_payment_sessions" WHERE "subscription_id" = ANY($1::uuid[])`,
                        [fakeIds],
                    );
                }
                if (await tableExists(client, 'subscription_renewal_invoices')) {
                    await client.query(
                        `UPDATE "subscription_renewal_invoices" SET "subscription_id" = NULL WHERE "subscription_id" = ANY($1::uuid[])`,
                        [fakeIds],
                    );
                    await client.query(
                        `UPDATE "subscription_renewal_invoices" SET "paid_subscription_id" = NULL WHERE "paid_subscription_id" = ANY($1::uuid[])`,
                        [fakeIds],
                    );
                }
                const delSub = await client.query(
                    `DELETE FROM "subscriptions" WHERE "id" = ANY($1::uuid[])`,
                    [fakeIds],
                );
                summary.deletedFakeSubscriptions = delSub.rowCount || 0;
            } else {
                const updSub = await client.query(
                    `UPDATE "subscriptions"
                     SET "status" = 'CANCELLED',
                         "currentPeriodEnd" = NOW(),
                         "amount_usd" = 0,
                         "charged_amount" = 0,
                         "charged_currency" = 'USD',
                         "gateway_metadata" = COALESCE("gateway_metadata", '{}'::jsonb) || '{"purgedFakeOrTest":true,"billingCategory":"FREE_TIER"}'::jsonb
                     WHERE "id" = ANY($1::uuid[])`,
                    [fakeIds],
                );
                summary.cleanedFakeSubscriptions = updSub.rowCount || 0;
            }
        }

        // 5. Optional: downgrade active paid subscriptions without any gateway proof (skipped under --only-fake)
        if (!opts.onlyFake && opts.downgradeUnverified && findings.unverifiedActiveNoProof.length > 0) {
            const unverifiedIds = findings.unverifiedActiveNoProof.map((r) => r.id).filter(Boolean);
            const dgRes = await client.query(
                `UPDATE "subscriptions"
                 SET "paymentMethod" = COALESCE("paymentMethod", 'ADMIN_MANUAL'),
                     "payment_gateway" = COALESCE("payment_gateway", 'internal'),
                     "amount_usd" = 0,
                     "charged_amount" = 0,
                     "charged_currency" = 'USD',
                     "gateway_metadata" = COALESCE("gateway_metadata", '{}'::jsonb) || '{"billingCategory":"FREE_TIER","manualGrant":true,"downgradedUnverified":true}'::jsonb
                 WHERE "id" = ANY($1::uuid[])`,
                [unverifiedIds],
            );
            summary.downgradedUnverified = dgRes.rowCount || 0;
        }

        // 6. Remove fake rows from legacy `payments` (only targeted fake/test rows when --only-fake is set)
        if (tables.hasPayments) {
            const legacyDeleteIds = Array.from(
                new Set(
                    opts.onlyFake
                        ? findings.legacyPaymentsFakeTest.map((r) => r.id)
                        : [
                              ...findings.legacyPaymentsTrialOrZero.map((r) => r.id),
                              ...findings.legacyPaymentsDuplicate.map((r) => r.id),
                              ...findings.legacyPaymentsFakeTest.map((r) => r.id),
                          ],
                ),
            ).filter((id) => Number.isInteger(Number(id)));

            if (legacyDeleteIds.length > 0) {
                const delPay = await client.query(
                    `DELETE FROM "payments" WHERE id = ANY($1::int[])`,
                    [legacyDeleteIds],
                );
                summary.deletedLegacyPayments = delPay.rowCount || 0;
            }
        }

        // 6b. Remove explicitly targeted / fake CRM renewal invoices
        if (tables.hasInvoices && findings.fakeInvoices.length > 0) {
            const fakeInvoiceIds = findings.fakeInvoices.map((r) => r.id).filter(Boolean);
            if (fakeInvoiceIds.length > 0) {
                const delInv = await client.query(
                    `DELETE FROM "subscription_renewal_invoices" WHERE id = ANY($1::uuid[])`,
                    [fakeInvoiceIds],
                );
                summary.deletedFakeInvoices = delInv.rowCount || 0;
            }
        }

        // 7. Opening Cash Balance adjustment (GLOBAL) if requested
        if (tables.hasSettings && (opts.zeroCashBalance || opts.setOpeningCash !== null)) {
            const targetOpening = opts.zeroCashBalance ? 0 : round2(Number(opts.setOpeningCash || 0));
            await client.query(
                `INSERT INTO "finance_monthly_settings" ("month_key", "monthly_goal_usd", "gateway_fee_percent", "opening_cash_balance_usd", "updated_by")
                 VALUES ('GLOBAL', 0, 3.5, $1, 'audit-and-clean-finance.js')
                 ON CONFLICT ("month_key") DO UPDATE SET "opening_cash_balance_usd" = EXCLUDED."opening_cash_balance_usd", "updated_by" = EXCLUDED."updated_by", "updated_at" = NOW()`,
                [targetOpening],
            );
            summary.updatedOpeningCashUsd = targetOpening;
        }

        // 8. Provision (if missing) & rebuild/append immutable ledger entries
        if (opts.rebuildLedger && !hasLedgerNow) {
            await ensureFinancialLedgerTable(client);
            hasLedgerNow = true;
            summary.ledgerCreated = true;
        }

        if (hasLedgerNow) {
            if (opts.rebuildLedger) {
                await client.query(
                    `ALTER TABLE "financial_ledger_entries" DISABLE TRIGGER "trg_financial_ledger_immutable"`,
                );
                await client.query(`DELETE FROM "financial_ledger_entries"`);
                summary.ledgerRebuilt = true;
            } else if (opts.deleteFake && fakeIds.length > 0) {
                await client.query(
                    `ALTER TABLE "financial_ledger_entries" DISABLE TRIGGER "trg_financial_ledger_immutable"`,
                );
                await client.query(
                    `DELETE FROM "financial_ledger_entries" WHERE "subscription_id" = ANY($1::uuid[])`,
                    [fakeIds],
                );
                await client.query(
                    `ALTER TABLE "financial_ledger_entries" ENABLE TRIGGER "trg_financial_ledger_immutable"`,
                );
            }

            // Re-read sanitized subscriptions inside TX
            const refreshedRes = await client.query(`
                SELECT
                    s.id,
                    s."userId",
                    s."paymentReference",
                    s."debitoTransactionId" AS "externalTransactionId",
                    s.status,
                    s.cycle,
                    s."paymentMethod",
                    s."payment_gateway" AS "paymentGateway",
                    s."amount_usd" AS "amountUsd",
                    s."charged_amount" AS "chargedAmount",
                    s."charged_currency" AS "chargedCurrency",
                    s."fx_rate_used" AS "fxRateUsed",
                    s."gateway_metadata" AS "gatewayMetadata",
                    s."createdAt"
                    ${tables.hasUsers ? `, u.email AS "customerEmail", COALESCE(NULLIF(u.name, ''), u.username, 'Cliente') AS "customerName"` : `, '-' AS "customerEmail", 'Cliente' AS "customerName"`}
                    ${tables.hasPlans ? `, pc.tier AS "planTier", pc."monthlyPrice" AS "planMonthlyPrice", pc."monthlyDiscountPercent" AS "planMonthlyDiscount", pc."quarterlyDiscountPercent" AS "planQuarterlyDiscount", pc."annualDiscountPercent" AS "planAnnualDiscount", pc."biennialDiscountPercent" AS "planBiennialDiscount"` : `, 'BASIC' AS "planTier", 0 AS "planMonthlyPrice"`}
                FROM "subscriptions" s
                ${tables.hasUsers ? 'LEFT JOIN "users" u ON u.id = s."userId"' : ''}
                ${tables.hasPlans ? 'LEFT JOIN "subscription_plan_configs" pc ON pc.id = s."planConfigId"' : ''}
                ORDER BY s."createdAt" ASC
            `);

            const existingKeysRes = await client.query(
                `SELECT "entry_key" FROM "financial_ledger_entries" WHERE "entry_key" IS NOT NULL`,
            );
            const existingKeys = new Set(
                (existingKeysRes.rows || []).map((r) => String(r.entry_key)),
            );

            const tailRes = await client.query(
                `SELECT "entry_hash" FROM "financial_ledger_entries" ORDER BY "sequence_no" DESC NULLS LAST, "created_at" DESC, "id" DESC LIMIT 1`,
            );
            let prevHash = String(tailRes.rows?.[0]?.entry_hash || GENESIS_HASH);

            for (const sub of refreshedRes.rows || []) {
                const entryKey = `backfill:sub:${sub.id}`;
                if (existingKeys.has(entryKey)) continue;

                const isTrial = isTrialRow(sub);
                const billingCategory = getBillingCategory(sub);
                const method = isTrial ? 'trial' : String(sub.paymentMethod || 'card').trim().toLowerCase();
                const gateway = resolveLegacyGateway(sub);
                const status = String(sub.status || '').toUpperCase();
                const isTerminalPaidStatus = ['ACTIVE', 'APPROVED', 'SCHEDULED', 'EXPIRED'].includes(status);
                const paidUsd =
                    billingCategory === 'PAID' && isTerminalPaidStatus ? resolvePaidAmountUsd(sub) : 0;
                const nominalUsd =
                    sub.amountUsd !== null && sub.amountUsd !== undefined && Number(sub.amountUsd) > 0
                        ? round2(Number(sub.amountUsd))
                        : computePlanCycleFallbackUsd(sub);

                let eventType = 'LEGACY_IMPORT';
                if (billingCategory === 'REFUND') eventType = 'REFUND';
                else if (isTrial) eventType = 'TRIAL_GRANT';
                else if (billingCategory === 'FREE_TIER') {
                    eventType =
                        sub.gatewayMetadata?.manualApproval || sub.gatewayMetadata?.reconciledManually
                            ? 'MANUAL_APPROVAL'
                            : 'MANUAL_GRANT';
                } else if (isTerminalPaidStatus && paidUsd > 0) eventType = 'PAYMENT_CONFIRMED';
                else if (status === 'APPROVAL_PENDING') eventType = 'CHECKOUT_INITIATED';
                else if (status === 'CANCELLED') eventType = 'CANCELLATION';

                const countsAsRevenue = billingCategory === 'PAID' && isTerminalPaidStatus && paidUsd > 0;
                const recognizedRevenueUsd = countsAsRevenue ? paidUsd : 0;
                const occurredAt = sub.createdAt ? new Date(sub.createdAt) : new Date();
                const localAmount =
                    countsAsRevenue && sub.chargedAmount !== null && sub.chargedAmount !== undefined
                        ? Number(sub.chargedAmount)
                        : null;
                const localCurrency = countsAsRevenue ? sub.chargedCurrency || null : null;
                const fxRateUsed =
                    countsAsRevenue && sub.fxRateUsed !== null && sub.fxRateUsed !== undefined
                        ? Number(sub.fxRateUsed)
                        : null;

                const entryHash = computeLedgerHash({
                    prevHash,
                    occurredAt,
                    eventType,
                    billingCategory,
                    sourceType: 'SUBSCRIPTION',
                    subscriptionId: sub.id,
                    userId: sub.userId,
                    paymentMethod: method,
                    paymentGateway: gateway,
                    paymentReference: sub.paymentReference || null,
                    nominalAmountUsd: nominalUsd,
                    recognizedRevenueUsd,
                    localAmount,
                    localCurrency,
                });

                await client.query(
                    `INSERT INTO "financial_ledger_entries" (
                        "entry_key", "event_type", "billing_category", "counts_as_revenue",
                        "source_type", "subscription_id", "user_id", "customer_name", "customer_email",
                        "tier", "cycle", "payment_method", "payment_gateway", "payment_reference",
                        "external_transaction_id", "nominal_amount_usd", "recognized_revenue_usd",
                        "local_amount", "local_currency", "fx_rate_used", "actor_type", "notes",
                        "snapshot_metadata", "prev_hash", "entry_hash", "occurred_at"
                    ) VALUES (
                        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23::jsonb,$24,$25,$26
                    )
                    ON CONFLICT ("entry_key") WHERE "entry_key" IS NOT NULL DO NOTHING`,
                    [
                        entryKey,
                        eventType,
                        billingCategory,
                        countsAsRevenue,
                        'SUBSCRIPTION',
                        sub.id,
                        sub.userId,
                        String(sub.customerName || 'Cliente').slice(0, 160),
                        String(sub.customerEmail || '-').slice(0, 180),
                        String(sub.planTier || 'BASIC').toUpperCase().slice(0, 40),
                        String(sub.cycle || 'MONTHLY').toUpperCase().slice(0, 24),
                        method.slice(0, 40),
                        gateway.slice(0, 32),
                        sub.paymentReference ? String(sub.paymentReference).slice(0, 120) : null,
                        sub.externalTransactionId ? String(sub.externalTransactionId).slice(0, 160) : null,
                        nominalUsd,
                        recognizedRevenueUsd,
                        localAmount,
                        localCurrency ? String(localCurrency).toUpperCase().slice(0, 16) : null,
                        fxRateUsed,
                        'BACKFILL',
                        `Sanitização financeira via script (status=${status})`,
                        JSON.stringify({ originalStatus: status, gatewayMetadata: sub.gatewayMetadata || null }),
                        prevHash,
                        entryHash,
                        occurredAt.toISOString(),
                    ],
                );
                prevHash = entryHash;
                existingKeys.add(entryKey);
                summary.ledgerBackfilled += 1;
            }

            if (opts.rebuildLedger) {
                await client.query(
                    `ALTER TABLE "financial_ledger_entries" ENABLE TRIGGER "trg_financial_ledger_immutable"`,
                );
            }
        }

        await client.query('COMMIT');
        return summary;
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    }
}

async function invalidateFinancialRedisCache() {
    try {
        const Redis = require('ioredis');
        const redis = new Redis({
            host: process.env.REDIS_HOST || '127.0.0.1',
            port: Number(process.env.REDIS_PORT || 6379),
            password: process.env.REDIS_PASSWORD || undefined,
            connectTimeout: 2000,
            maxRetriesPerRequest: 1,
            lazyConnect: true,
        });
        await redis.connect();
        await redis.del('admin:financial_stats');
        await redis.quit();
        return true;
    } catch {
        return false;
    }
}

async function runAuditAndClean(argv = process.argv.slice(2)) {
    const opts = parseCliArgs(argv);
    if (opts.help) {
        printHelp();
        return { exitCode: 0 };
    }

    loadEnv();
    const { Client } = require('pg');

    const user = process.env.DB_USER;
    const password = process.env.DB_PASS;
    const database = process.env.DB_NAME;
    const host = process.env.DB_HOST || '127.0.0.1';
    const port = parseInt(process.env.DB_PORT || '5432', 10);

    if (!user || !password || !database) {
        console.error('❌ Variáveis DB_USER, DB_PASS ou DB_NAME ausentes no .env.');
        return { exitCode: 1 };
    }

    const client = new Client({ host, port, user, password, database });
    try {
        await client.connect();
        console.log(`🔌 Ligado ao PostgreSQL (${host}:${port}/${database}) — Modo: ${opts.apply ? 'APPLY (Limpeza)' : 'DRY-RUN (Leitura)'}`);

        const datasetBefore = await loadDatabaseDataset(client);
        const targetFilters = {
            extraPurgeEmails: opts.purgeEmails,
            purgeIds: opts.purgeIds,
            purgeRefs: opts.purgeRefs,
            purgeLegacyIds: opts.purgeLegacyIds,
            purgeInvoiceIds: opts.purgeInvoiceIds,
        };
        const beforeSnap = computeFinanceAuditSnapshot({
            ...datasetBefore,
            ...targetFilters,
        });

        printSnapshot(
            opts.apply ? 'DIAGNÓSTICO ANTES DA LIMPEZA' : 'AUDITORIA FINANCEIRA (DRY-RUN)',
            beforeSnap,
            datasetBefore.ledgerSummary,
            opts,
        );

        let applySummary = null;
        let afterSnap = null;
        let redisInvalidated = false;

        if (opts.apply) {
            applySummary = await applyTransactionalCleanup(client, datasetBefore, beforeSnap, opts);
            redisInvalidated = await invalidateFinancialRedisCache();

            const datasetAfter = await loadDatabaseDataset(client);
            afterSnap = computeFinanceAuditSnapshot({
                ...datasetAfter,
                ...targetFilters,
            });
            printSnapshot('RESULTADO APÓS LIMPEZA', afterSnap, datasetAfter.ledgerSummary, {
                ...opts,
                verbose: false,
            });

            console.log('\n--- Resumo das Alterações Aplicadas ---');
            console.table([{
                ...applySummary,
                redisCacheInvalidated: redisInvalidated,
            }]);
        } else {
            console.log('\nℹ️ Nenhuma alteração foi gravada (--dry-run). Execute com --apply para limpar e selar no ledger.');
        }

        if (!opts.noReport) {
            const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
            const reportPath = opts.outPath
                ? path.resolve(process.cwd(), opts.outPath)
                : path.resolve(__dirname, '../reports', `finance-audit-${stamp}.json`);
            fs.mkdirSync(path.dirname(reportPath), { recursive: true });
            fs.writeFileSync(
                reportPath,
                JSON.stringify(
                    {
                        mode: opts.apply ? 'apply' : 'dry-run',
                        options: opts,
                        before: beforeSnap,
                        applySummary,
                        after: afterSnap,
                    },
                    null,
                    2,
                ),
                'utf8',
            );
            console.log(`\n📄 Relatório JSON guardado em: ${reportPath}`);
        }

        return { exitCode: 0, beforeSnap, applySummary, afterSnap };
    } catch (err) {
        console.error('❌ Erro na auditoria financeira:', err?.message || err);
        return { exitCode: 1, error: err };
    } finally {
        await client.end().catch(() => {});
    }
}

if (require.main === module) {
    runAuditAndClean()
        .then((res) => process.exit(res?.exitCode ?? 0))
        .catch((err) => {
            console.error(err);
            process.exit(1);
        });
}

module.exports = {
    parseCliArgs,
    isTrialRow,
    isManualOrFreeTierRow,
    getBillingCategory,
    isNonPaidRevenueRow,
    hasExternalGatewayProof,
    resolveLegacyGateway,
    resolvePaidAmountUsd,
    detectFakeOrTestReasons,
    classifyAuditSubscription,
    isTrialOrFreeLegacyPayment,
    classifyLegacyPayment,
    computeLedgerHash,
    computeFinanceAuditSnapshot,
    runAuditAndClean,
};
