// tests/pricingPlans.spec.ts
import test from "node:test";
import assert from "node:assert/strict";

// src/lib/pricingPlans.ts
function normalizeWorkspaceTierClient(rawTier) {
  const clean = String(rawTier || "").trim().toUpperCase();
  if (clean === "BASIC" || clean === "BASICO") return "BASIC";
  if (clean === "PRO") return "PRO";
  if (clean === "PREMIUM") return "PREMIUM";
  return null;
}
function normalizeBillingCycle(rawCycle, fallback = "MONTHLY") {
  const clean = String(rawCycle || "").trim().toUpperCase();
  if (clean === "MONTHLY" || clean === "QUARTERLY" || clean === "YEARLY" || clean === "BIENNIAL") {
    return clean;
  }
  if (clean === "ANNUAL") return "YEARLY";
  return fallback;
}
function getCycleMonths(cycle) {
  const normalized = normalizeBillingCycle(cycle);
  if (normalized === "BIENNIAL") return 24;
  if (normalized === "YEARLY") return 12;
  if (normalized === "QUARTERLY") return 3;
  return 1;
}
function getDefaultCreditsForTier(tier) {
  const normalized = normalizeWorkspaceTierClient(tier);
  if (normalized === "PREMIUM") return 4e3;
  if (normalized === "PRO") return 1500;
  return 100;
}
function getPlanSubtitleForTier(tier, isEn) {
  const normalized = normalizeWorkspaceTierClient(tier) ?? "BASIC";
  if (isEn) {
    if (normalized === "BASIC") return "For traders building consistency";
    if (normalized === "PRO") return "For active, disciplined traders";
    return "Maximum performance with AI & backtesting";
  }
  if (normalized === "BASIC") return "Para quem est\xE1 come\xE7ando no trading";
  if (normalized === "PRO") return "Para traders ativos e consistentes";
  return "Performance m\xE1xima com IA e backteste";
}
function getDefaultFeaturesForTier(tier, credits, isEn) {
  const resolvedCredits = Number.isFinite(credits) && credits > 0 ? credits : getDefaultCreditsForTier(tier);
  const formattedCredits = resolvedCredits.toLocaleString(isEn ? "en-US" : "pt-BR");
  const normalized = normalizeWorkspaceTierClient(tier) ?? "BASIC";
  if (isEn) {
    if (normalized === "BASIC") {
      return [
        "3 Active Trading Accounts",
        `${formattedCredits} AI Credits / month`,
        "Torex AI",
        "Automated Journal",
        "Community",
        "Complete operational reports"
      ];
    }
    if (normalized === "PRO") {
      return [
        "Unlimited Trading Accounts",
        `${formattedCredits} AI Credits / month`,
        "AI Coach",
        "10 Backtesting Sessions / month",
        "Unlimited Strategy Testing",
        "Trade Replay",
        "Mentor Mode",
        "Monthly reports",
        "Offline Mode"
      ];
    }
    return [
      "Everything in Pro",
      `${formattedCredits} AI Credits / month`,
      "AI Coach",
      "100 Backtesting Sessions / month",
      "Mentor Mode with unlimited invites",
      "Weekly reports",
      "Priority Support",
      "Full Offline Mode"
    ];
  }
  if (normalized === "BASIC") {
    return [
      "3 Contas de Trading ativas",
      `${formattedCredits} Cr\xE9ditos IA / m\xEAs`,
      "Torex AI",
      "Di\xE1rio Automatizado",
      "Comunidade",
      "Relat\xF3rios operacionais completos"
    ];
  }
  if (normalized === "PRO") {
    return [
      "Contas de Trading ilimitadas",
      `${formattedCredits} Cr\xE9ditos IA / m\xEAs`,
      "AI Coach",
      "10 Sess\xF5es de Backteste / m\xEAs",
      "Teste de Estrat\xE9gias ilimitado",
      "Replay de Mercado",
      "Modo Mentor",
      "Relat\xF3rios mensais",
      "Modo Offline"
    ];
  }
  return [
    "Tudo do Plano Pro",
    `${formattedCredits} Cr\xE9ditos IA / m\xEAs`,
    "AI Coach",
    "100 Sess\xF5es de Backteste / m\xEAs",
    "Modo Mentor com convites ilimitados",
    "Relat\xF3rios semanais",
    "Suporte Priorit\xE1rio",
    "Modo Offline completo"
  ];
}
var FALLBACK_WORKSPACE_PLANS = [
  {
    id: "fallback-basic",
    tier: "BASIC",
    monthlyPrice: 2.99,
    annualMonthlyPrice: 2.24,
    compareAtPrice: 2.99,
    promoDiscountPercent: 25,
    monthlyDiscountPercent: 0,
    quarterlyDiscountPercent: 10,
    annualDiscountPercent: 25,
    biennialDiscountPercent: 30,
    maxTradingAccounts: 3,
    monthlyBacktestsLimit: 0,
    trialEnabled: true,
    trialDays: 30,
    aiDailyCredits: 100
  },
  {
    id: "fallback-pro",
    tier: "PRO",
    monthlyPrice: 19.99,
    annualMonthlyPrice: 12.99,
    compareAtPrice: 19.99,
    promoDiscountPercent: 35,
    monthlyDiscountPercent: 0,
    quarterlyDiscountPercent: 15,
    annualDiscountPercent: 35,
    biennialDiscountPercent: 45,
    maxTradingAccounts: -1,
    monthlyBacktestsLimit: 10,
    trialEnabled: true,
    trialDays: 14,
    aiDailyCredits: 1500
  },
  {
    id: "fallback-premium",
    tier: "PREMIUM",
    monthlyPrice: 39.99,
    annualMonthlyPrice: 20.39,
    compareAtPrice: 39.99,
    promoDiscountPercent: 49,
    monthlyDiscountPercent: 0,
    quarterlyDiscountPercent: 20,
    annualDiscountPercent: 49,
    biennialDiscountPercent: 55,
    maxTradingAccounts: -1,
    monthlyBacktestsLimit: 100,
    trialEnabled: true,
    trialDays: 7,
    aiDailyCredits: 4e3
  }
];
var FALLBACK_BY_TIER = {
  BASIC: FALLBACK_WORKSPACE_PLANS[0],
  PRO: FALLBACK_WORKSPACE_PLANS[1],
  PREMIUM: FALLBACK_WORKSPACE_PLANS[2]
};
var CANONICAL_ORDER = ["BASIC", "PRO", "PREMIUM"];
function getCycleDiscountPercent(plan, rawCycle) {
  const cycle = normalizeBillingCycle(rawCycle);
  const tier = normalizeWorkspaceTierClient(plan?.tier) ?? "BASIC";
  const fallback = FALLBACK_BY_TIER[tier];
  const pickNumeric = (val, fb) => {
    if (val === null || val === void 0 || val === "") return fb;
    const parsed = Number(val);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(90, parsed)) : fb;
  };
  if (cycle === "MONTHLY") {
    return pickNumeric(plan?.monthlyDiscountPercent, fallback.monthlyDiscountPercent);
  }
  if (cycle === "QUARTERLY") {
    return pickNumeric(plan?.quarterlyDiscountPercent, fallback.quarterlyDiscountPercent);
  }
  if (cycle === "BIENNIAL") {
    return pickNumeric(plan?.biennialDiscountPercent, fallback.biennialDiscountPercent);
  }
  return pickNumeric(plan?.annualDiscountPercent, fallback.annualDiscountPercent);
}
function calculatePlanCyclePricing(plan, rawCycle) {
  const cycle = normalizeBillingCycle(rawCycle);
  const months = getCycleMonths(cycle);
  const tier = normalizeWorkspaceTierClient(plan?.tier) ?? "BASIC";
  const fallback = FALLBACK_BY_TIER[tier];
  const rawBase = Number(plan?.monthlyPrice);
  const baseMonthlyUsd = Number(
    (Number.isFinite(rawBase) && rawBase > 0 ? rawBase : fallback.monthlyPrice).toFixed(2)
  );
  const subtotalUsd = Number((baseMonthlyUsd * months).toFixed(2));
  let discountPercent = getCycleDiscountPercent(plan, cycle);
  let effectiveMonthlyUsd;
  if (cycle === "YEARLY" && discountPercent === 0) {
    const explicitAnnualMonthly = Number(plan?.annualMonthlyPrice || 0);
    if (Number.isFinite(explicitAnnualMonthly) && explicitAnnualMonthly > 0 && explicitAnnualMonthly < baseMonthlyUsd) {
      effectiveMonthlyUsd = Number(explicitAnnualMonthly.toFixed(2));
      discountPercent = Math.round((1 - effectiveMonthlyUsd / baseMonthlyUsd) * 100);
    } else {
      effectiveMonthlyUsd = baseMonthlyUsd;
    }
  } else {
    effectiveMonthlyUsd = Number((baseMonthlyUsd * (1 - discountPercent / 100)).toFixed(2));
  }
  const totalUsd = Number((effectiveMonthlyUsd * months).toFixed(2));
  const discountUsd = Math.max(0, Number((subtotalUsd - totalUsd).toFixed(2)));
  return {
    cycle,
    months,
    baseMonthlyUsd,
    effectiveMonthlyUsd,
    subtotalUsd,
    totalUsd,
    discountUsd,
    discountPercent
  };
}
function getMaxDiscountForCycle(plans, cycle) {
  const list = plans.length > 0 ? plans : FALLBACK_WORKSPACE_PLANS;
  const values = list.map((p) => calculatePlanCyclePricing(p, cycle).discountPercent);
  const max = values.length > 0 ? Math.max(...values) : 0;
  const min = values.length > 0 ? Math.min(...values) : 0;
  return { max, uniform: max === min };
}
function buildNormalizedTierPlan(tier, source, isEn) {
  const fallback = FALLBACK_BY_TIER[tier];
  const rawCredits = source.aiDailyCredits !== null && source.aiDailyCredits !== void 0 ? Number(source.aiDailyCredits) : fallback.aiDailyCredits;
  const aiCredits = tier === "BASIC" && (!Number.isFinite(rawCredits) || rawCredits <= 0) ? 100 : rawCredits;
  const isLegacyOverpricedBasic = tier === "BASIC" && Number(source.monthlyPrice) >= 8;
  const monthlyPrice = isLegacyOverpricedBasic ? fallback.monthlyPrice : Number(source.monthlyPrice || fallback.monthlyPrice);
  const maxAccounts = tier === "BASIC" ? Math.max(3, Number(source.maxTradingAccounts ?? 3)) : Number(source.maxTradingAccounts ?? fallback.maxTradingAccounts ?? -1);
  const rawMonthlyDisc = Number(
    source.monthlyDiscountPercent ?? fallback.monthlyDiscountPercent
  );
  const rawQuarterlyDisc = Number(
    source.quarterlyDiscountPercent ?? fallback.quarterlyDiscountPercent
  );
  const rawAnnualDisc = Number(
    source.annualDiscountPercent ?? fallback.annualDiscountPercent
  );
  const rawBiennialDisc = Number(
    source.biennialDiscountPercent ?? fallback.biennialDiscountPercent
  );
  const hasInvertedLegacyDiscounts = rawMonthlyDisc > rawQuarterlyDisc || rawQuarterlyDisc > rawAnnualDisc || rawAnnualDisc > rawBiennialDisc;
  const useFallbackDiscounts = isLegacyOverpricedBasic || hasInvertedLegacyDiscounts;
  return {
    id: String(source.id || fallback.id),
    tier,
    monthlyPrice,
    annualMonthlyPrice: useFallbackDiscounts ? Number((monthlyPrice * (1 - fallback.annualDiscountPercent / 100)).toFixed(2)) : source.annualMonthlyPrice !== null && source.annualMonthlyPrice !== void 0 ? Number(source.annualMonthlyPrice) : Number((monthlyPrice * (1 - rawAnnualDisc / 100)).toFixed(2)),
    compareAtPrice: isLegacyOverpricedBasic || Number(source.compareAtPrice || 0) >= 8 && tier === "BASIC" ? fallback.compareAtPrice : source.compareAtPrice !== null && source.compareAtPrice !== void 0 ? Number(source.compareAtPrice) : monthlyPrice,
    promoDiscountPercent: Number(
      useFallbackDiscounts ? fallback.promoDiscountPercent : source.promoDiscountPercent ?? fallback.promoDiscountPercent ?? 0
    ),
    monthlyDiscountPercent: useFallbackDiscounts ? fallback.monthlyDiscountPercent : rawMonthlyDisc,
    quarterlyDiscountPercent: useFallbackDiscounts ? fallback.quarterlyDiscountPercent : rawQuarterlyDisc,
    annualDiscountPercent: useFallbackDiscounts ? fallback.annualDiscountPercent : rawAnnualDisc,
    biennialDiscountPercent: useFallbackDiscounts ? fallback.biennialDiscountPercent : rawBiennialDisc,
    maxTradingAccounts: maxAccounts,
    monthlyBacktestsLimit: Number(
      source.monthlyBacktestsLimit ?? fallback.monthlyBacktestsLimit ?? 0
    ),
    trialEnabled: Boolean(source.trialEnabled),
    trialDays: Number(source.trialDays || 0),
    aiDailyCredits: aiCredits,
    description: getPlanSubtitleForTier(tier, isEn),
    features: getDefaultFeaturesForTier(tier, aiCredits, isEn)
  };
}
function normalizeSingleWorkspacePlan(rawPlan, isEn) {
  if (!rawPlan) return null;
  const tier = normalizeWorkspaceTierClient(rawPlan?.tier);
  if (!tier) return rawPlan;
  return buildNormalizedTierPlan(tier, rawPlan, isEn);
}
function normalizeWorkspacePlansCatalog(rawPlans, isEn) {
  const grouped = /* @__PURE__ */ new Map();
  for (const plan of rawPlans || []) {
    const tier = normalizeWorkspaceTierClient(plan?.tier);
    if (!tier) continue;
    const list = grouped.get(tier) || [];
    list.push(plan);
    grouped.set(tier, list);
  }
  const result = [];
  for (const tier of CANONICAL_ORDER) {
    const candidates = grouped.get(tier) || [];
    const fallback = FALLBACK_BY_TIER[tier];
    let chosen = null;
    if (candidates.length > 0) {
      const ranked = [...candidates].sort((a, b) => {
        const aExact = String(a?.tier || "").trim().toUpperCase() === tier ? 0 : 1;
        const bExact = String(b?.tier || "").trim().toUpperCase() === tier ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        const aPriceMatch = Math.abs(Number(a?.monthlyPrice || 0) - fallback.monthlyPrice) < 0.05 ? 0 : 1;
        const bPriceMatch = Math.abs(Number(b?.monthlyPrice || 0) - fallback.monthlyPrice) < 0.05 ? 0 : 1;
        if (aPriceMatch !== bPriceMatch) return aPriceMatch - bPriceMatch;
        return Number(a?.monthlyPrice || 0) - Number(b?.monthlyPrice || 0);
      });
      chosen = ranked[0];
    }
    result.push(buildNormalizedTierPlan(tier, chosen || fallback, isEn));
  }
  return result;
}

// tests/pricingPlans.spec.ts
test("normalizeSingleWorkspacePlan preserves PRO and PREMIUM instead of collapsing to BASIC", () => {
  const proInput = {
    id: "pro-db-id",
    tier: "PRO",
    monthlyPrice: 19.99,
    monthlyDiscountPercent: 0,
    quarterlyDiscountPercent: 15,
    annualDiscountPercent: 35,
    biennialDiscountPercent: 45,
    aiDailyCredits: 1500
  };
  const premiumInput = {
    id: "premium-db-id",
    tier: "PREMIUM",
    monthlyPrice: 39.99,
    monthlyDiscountPercent: 0,
    quarterlyDiscountPercent: 20,
    annualDiscountPercent: 49,
    biennialDiscountPercent: 55,
    aiDailyCredits: 4e3
  };
  const normalizedPro = normalizeSingleWorkspacePlan(proInput, false);
  const normalizedPremium = normalizeSingleWorkspacePlan(premiumInput, true);
  assert.equal(normalizedPro?.tier, "PRO");
  assert.equal(normalizedPro?.monthlyPrice, 19.99);
  assert.equal(normalizedPro?.id, "pro-db-id");
  assert.equal(normalizedPremium?.tier, "PREMIUM");
  assert.equal(normalizedPremium?.monthlyPrice, 39.99);
  assert.equal(normalizedPremium?.id, "premium-db-id");
});
test("calculatePlanCyclePricing produces strictly decreasing monthly rate across MONTHLY > QUARTERLY > YEARLY > BIENNIAL", () => {
  const catalog = normalizeWorkspacePlansCatalog(FALLBACK_WORKSPACE_PLANS, false);
  for (const plan of catalog) {
    const m = calculatePlanCyclePricing(plan, "MONTHLY");
    const q = calculatePlanCyclePricing(plan, "QUARTERLY");
    const y = calculatePlanCyclePricing(plan, "YEARLY");
    const b = calculatePlanCyclePricing(plan, "BIENNIAL");
    assert.equal(m.discountPercent, 0);
    assert.equal(m.effectiveMonthlyUsd, plan.monthlyPrice);
    assert.ok(m.effectiveMonthlyUsd > q.effectiveMonthlyUsd);
    assert.ok(q.effectiveMonthlyUsd > y.effectiveMonthlyUsd);
    assert.ok(y.effectiveMonthlyUsd > b.effectiveMonthlyUsd);
    assert.equal(q.totalUsd, Number((q.effectiveMonthlyUsd * 3).toFixed(2)));
    assert.equal(y.totalUsd, Number((y.effectiveMonthlyUsd * 12).toFixed(2)));
    assert.equal(b.totalUsd, Number((b.effectiveMonthlyUsd * 24).toFixed(2)));
  }
  const [basic, pro, premium] = catalog;
  assert.equal(calculatePlanCyclePricing(basic, "MONTHLY").totalUsd, 2.99);
  assert.equal(calculatePlanCyclePricing(basic, "QUARTERLY").totalUsd, 8.07);
  assert.equal(calculatePlanCyclePricing(basic, "YEARLY").totalUsd, 26.88);
  assert.equal(calculatePlanCyclePricing(basic, "BIENNIAL").totalUsd, 50.16);
  assert.equal(calculatePlanCyclePricing(pro, "MONTHLY").totalUsd, 19.99);
  assert.equal(calculatePlanCyclePricing(pro, "QUARTERLY").totalUsd, 50.97);
  assert.equal(calculatePlanCyclePricing(pro, "YEARLY").totalUsd, 155.88);
  assert.equal(calculatePlanCyclePricing(pro, "BIENNIAL").totalUsd, 263.76);
  assert.equal(calculatePlanCyclePricing(premium, "MONTHLY").totalUsd, 39.99);
  assert.equal(calculatePlanCyclePricing(premium, "QUARTERLY").totalUsd, 95.97);
  assert.equal(calculatePlanCyclePricing(premium, "YEARLY").totalUsd, 244.68);
  assert.equal(calculatePlanCyclePricing(premium, "BIENNIAL").totalUsd, 432);
});
test("auto-normalizes legacy inverted discounts (20% monthly > quarterly) and computes dynamic max cycle discounts", () => {
  const legacyRaw = {
    id: "old-pro",
    tier: "PRO",
    monthlyPrice: 19.99,
    monthlyDiscountPercent: 20,
    quarterlyDiscountPercent: 9,
    annualDiscountPercent: 35,
    biennialDiscountPercent: 44
  };
  const healed = normalizeSingleWorkspacePlan(legacyRaw, false);
  assert.equal(healed.monthlyDiscountPercent, 0);
  assert.equal(healed.quarterlyDiscountPercent, 15);
  const catalog = normalizeWorkspacePlansCatalog(FALLBACK_WORKSPACE_PLANS, false);
  assert.deepEqual(getMaxDiscountForCycle(catalog, "MONTHLY"), { max: 0, uniform: true });
  assert.deepEqual(getMaxDiscountForCycle(catalog, "QUARTERLY"), { max: 20, uniform: false });
  assert.deepEqual(getMaxDiscountForCycle(catalog, "YEARLY"), { max: 49, uniform: false });
  assert.deepEqual(getMaxDiscountForCycle(catalog, "BIENNIAL"), { max: 55, uniform: false });
});
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vdGVzdHMvcHJpY2luZ1BsYW5zLnNwZWMudHMiLCAiLi4vc3JjL2xpYi9wcmljaW5nUGxhbnMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0ZXN0IGZyb20gJ25vZGU6dGVzdCc7XG5pbXBvcnQgYXNzZXJ0IGZyb20gJ25vZGU6YXNzZXJ0L3N0cmljdCc7XG5pbXBvcnQge1xuICAgIGNhbGN1bGF0ZVBsYW5DeWNsZVByaWNpbmcsXG4gICAgRkFMTEJBQ0tfV09SS1NQQUNFX1BMQU5TLFxuICAgIGdldE1heERpc2NvdW50Rm9yQ3ljbGUsXG4gICAgbm9ybWFsaXplU2luZ2xlV29ya3NwYWNlUGxhbixcbiAgICBub3JtYWxpemVXb3Jrc3BhY2VQbGFuc0NhdGFsb2csXG59IGZyb20gJy4uL3NyYy9saWIvcHJpY2luZ1BsYW5zLnRzJztcblxudGVzdCgnbm9ybWFsaXplU2luZ2xlV29ya3NwYWNlUGxhbiBwcmVzZXJ2ZXMgUFJPIGFuZCBQUkVNSVVNIGluc3RlYWQgb2YgY29sbGFwc2luZyB0byBCQVNJQycsICgpID0+IHtcbiAgICBjb25zdCBwcm9JbnB1dCA9IHtcbiAgICAgICAgaWQ6ICdwcm8tZGItaWQnLFxuICAgICAgICB0aWVyOiAnUFJPJyxcbiAgICAgICAgbW9udGhseVByaWNlOiAxOS45OSxcbiAgICAgICAgbW9udGhseURpc2NvdW50UGVyY2VudDogMCxcbiAgICAgICAgcXVhcnRlcmx5RGlzY291bnRQZXJjZW50OiAxNSxcbiAgICAgICAgYW5udWFsRGlzY291bnRQZXJjZW50OiAzNSxcbiAgICAgICAgYmllbm5pYWxEaXNjb3VudFBlcmNlbnQ6IDQ1LFxuICAgICAgICBhaURhaWx5Q3JlZGl0czogMTUwMCxcbiAgICB9O1xuICAgIGNvbnN0IHByZW1pdW1JbnB1dCA9IHtcbiAgICAgICAgaWQ6ICdwcmVtaXVtLWRiLWlkJyxcbiAgICAgICAgdGllcjogJ1BSRU1JVU0nLFxuICAgICAgICBtb250aGx5UHJpY2U6IDM5Ljk5LFxuICAgICAgICBtb250aGx5RGlzY291bnRQZXJjZW50OiAwLFxuICAgICAgICBxdWFydGVybHlEaXNjb3VudFBlcmNlbnQ6IDIwLFxuICAgICAgICBhbm51YWxEaXNjb3VudFBlcmNlbnQ6IDQ5LFxuICAgICAgICBiaWVubmlhbERpc2NvdW50UGVyY2VudDogNTUsXG4gICAgICAgIGFpRGFpbHlDcmVkaXRzOiA0MDAwLFxuICAgIH07XG5cbiAgICBjb25zdCBub3JtYWxpemVkUHJvID0gbm9ybWFsaXplU2luZ2xlV29ya3NwYWNlUGxhbihwcm9JbnB1dCwgZmFsc2UpO1xuICAgIGNvbnN0IG5vcm1hbGl6ZWRQcmVtaXVtID0gbm9ybWFsaXplU2luZ2xlV29ya3NwYWNlUGxhbihwcmVtaXVtSW5wdXQsIHRydWUpO1xuXG4gICAgYXNzZXJ0LmVxdWFsKG5vcm1hbGl6ZWRQcm8/LnRpZXIsICdQUk8nKTtcbiAgICBhc3NlcnQuZXF1YWwobm9ybWFsaXplZFBybz8ubW9udGhseVByaWNlLCAxOS45OSk7XG4gICAgYXNzZXJ0LmVxdWFsKG5vcm1hbGl6ZWRQcm8/LmlkLCAncHJvLWRiLWlkJyk7XG5cbiAgICBhc3NlcnQuZXF1YWwobm9ybWFsaXplZFByZW1pdW0/LnRpZXIsICdQUkVNSVVNJyk7XG4gICAgYXNzZXJ0LmVxdWFsKG5vcm1hbGl6ZWRQcmVtaXVtPy5tb250aGx5UHJpY2UsIDM5Ljk5KTtcbiAgICBhc3NlcnQuZXF1YWwobm9ybWFsaXplZFByZW1pdW0/LmlkLCAncHJlbWl1bS1kYi1pZCcpO1xufSk7XG5cbnRlc3QoJ2NhbGN1bGF0ZVBsYW5DeWNsZVByaWNpbmcgcHJvZHVjZXMgc3RyaWN0bHkgZGVjcmVhc2luZyBtb250aGx5IHJhdGUgYWNyb3NzIE1PTlRITFkgPiBRVUFSVEVSTFkgPiBZRUFSTFkgPiBCSUVOTklBTCcsICgpID0+IHtcbiAgICBjb25zdCBjYXRhbG9nID0gbm9ybWFsaXplV29ya3NwYWNlUGxhbnNDYXRhbG9nKEZBTExCQUNLX1dPUktTUEFDRV9QTEFOUywgZmFsc2UpO1xuXG4gICAgZm9yIChjb25zdCBwbGFuIG9mIGNhdGFsb2cpIHtcbiAgICAgICAgY29uc3QgbSA9IGNhbGN1bGF0ZVBsYW5DeWNsZVByaWNpbmcocGxhbiwgJ01PTlRITFknKTtcbiAgICAgICAgY29uc3QgcSA9IGNhbGN1bGF0ZVBsYW5DeWNsZVByaWNpbmcocGxhbiwgJ1FVQVJURVJMWScpO1xuICAgICAgICBjb25zdCB5ID0gY2FsY3VsYXRlUGxhbkN5Y2xlUHJpY2luZyhwbGFuLCAnWUVBUkxZJyk7XG4gICAgICAgIGNvbnN0IGIgPSBjYWxjdWxhdGVQbGFuQ3ljbGVQcmljaW5nKHBsYW4sICdCSUVOTklBTCcpO1xuXG4gICAgICAgIGFzc2VydC5lcXVhbChtLmRpc2NvdW50UGVyY2VudCwgMCk7XG4gICAgICAgIGFzc2VydC5lcXVhbChtLmVmZmVjdGl2ZU1vbnRobHlVc2QsIHBsYW4ubW9udGhseVByaWNlKTtcbiAgICAgICAgYXNzZXJ0Lm9rKG0uZWZmZWN0aXZlTW9udGhseVVzZCA+IHEuZWZmZWN0aXZlTW9udGhseVVzZCk7XG4gICAgICAgIGFzc2VydC5vayhxLmVmZmVjdGl2ZU1vbnRobHlVc2QgPiB5LmVmZmVjdGl2ZU1vbnRobHlVc2QpO1xuICAgICAgICBhc3NlcnQub2soeS5lZmZlY3RpdmVNb250aGx5VXNkID4gYi5lZmZlY3RpdmVNb250aGx5VXNkKTtcbiAgICAgICAgYXNzZXJ0LmVxdWFsKHEudG90YWxVc2QsIE51bWJlcigocS5lZmZlY3RpdmVNb250aGx5VXNkICogMykudG9GaXhlZCgyKSkpO1xuICAgICAgICBhc3NlcnQuZXF1YWwoeS50b3RhbFVzZCwgTnVtYmVyKCh5LmVmZmVjdGl2ZU1vbnRobHlVc2QgKiAxMikudG9GaXhlZCgyKSkpO1xuICAgICAgICBhc3NlcnQuZXF1YWwoYi50b3RhbFVzZCwgTnVtYmVyKChiLmVmZmVjdGl2ZU1vbnRobHlVc2QgKiAyNCkudG9GaXhlZCgyKSkpO1xuICAgIH1cblxuICAgIGNvbnN0IFtiYXNpYywgcHJvLCBwcmVtaXVtXSA9IGNhdGFsb2c7XG4gICAgYXNzZXJ0LmVxdWFsKGNhbGN1bGF0ZVBsYW5DeWNsZVByaWNpbmcoYmFzaWMsICdNT05USExZJykudG90YWxVc2QsIDIuOTkpO1xuICAgIGFzc2VydC5lcXVhbChjYWxjdWxhdGVQbGFuQ3ljbGVQcmljaW5nKGJhc2ljLCAnUVVBUlRFUkxZJykudG90YWxVc2QsIDguMDcpO1xuICAgIGFzc2VydC5lcXVhbChjYWxjdWxhdGVQbGFuQ3ljbGVQcmljaW5nKGJhc2ljLCAnWUVBUkxZJykudG90YWxVc2QsIDI2Ljg4KTtcbiAgICBhc3NlcnQuZXF1YWwoY2FsY3VsYXRlUGxhbkN5Y2xlUHJpY2luZyhiYXNpYywgJ0JJRU5OSUFMJykudG90YWxVc2QsIDUwLjE2KTtcblxuICAgIGFzc2VydC5lcXVhbChjYWxjdWxhdGVQbGFuQ3ljbGVQcmljaW5nKHBybywgJ01PTlRITFknKS50b3RhbFVzZCwgMTkuOTkpO1xuICAgIGFzc2VydC5lcXVhbChjYWxjdWxhdGVQbGFuQ3ljbGVQcmljaW5nKHBybywgJ1FVQVJURVJMWScpLnRvdGFsVXNkLCA1MC45Nyk7XG4gICAgYXNzZXJ0LmVxdWFsKGNhbGN1bGF0ZVBsYW5DeWNsZVByaWNpbmcocHJvLCAnWUVBUkxZJykudG90YWxVc2QsIDE1NS44OCk7XG4gICAgYXNzZXJ0LmVxdWFsKGNhbGN1bGF0ZVBsYW5DeWNsZVByaWNpbmcocHJvLCAnQklFTk5JQUwnKS50b3RhbFVzZCwgMjYzLjc2KTtcblxuICAgIGFzc2VydC5lcXVhbChjYWxjdWxhdGVQbGFuQ3ljbGVQcmljaW5nKHByZW1pdW0sICdNT05USExZJykudG90YWxVc2QsIDM5Ljk5KTtcbiAgICBhc3NlcnQuZXF1YWwoY2FsY3VsYXRlUGxhbkN5Y2xlUHJpY2luZyhwcmVtaXVtLCAnUVVBUlRFUkxZJykudG90YWxVc2QsIDk1Ljk3KTtcbiAgICBhc3NlcnQuZXF1YWwoY2FsY3VsYXRlUGxhbkN5Y2xlUHJpY2luZyhwcmVtaXVtLCAnWUVBUkxZJykudG90YWxVc2QsIDI0NC42OCk7XG4gICAgYXNzZXJ0LmVxdWFsKGNhbGN1bGF0ZVBsYW5DeWNsZVByaWNpbmcocHJlbWl1bSwgJ0JJRU5OSUFMJykudG90YWxVc2QsIDQzMi4wKTtcbn0pO1xuXG50ZXN0KCdhdXRvLW5vcm1hbGl6ZXMgbGVnYWN5IGludmVydGVkIGRpc2NvdW50cyAoMjAlIG1vbnRobHkgPiBxdWFydGVybHkpIGFuZCBjb21wdXRlcyBkeW5hbWljIG1heCBjeWNsZSBkaXNjb3VudHMnLCAoKSA9PiB7XG4gICAgY29uc3QgbGVnYWN5UmF3ID0ge1xuICAgICAgICBpZDogJ29sZC1wcm8nLFxuICAgICAgICB0aWVyOiAnUFJPJyxcbiAgICAgICAgbW9udGhseVByaWNlOiAxOS45OSxcbiAgICAgICAgbW9udGhseURpc2NvdW50UGVyY2VudDogMjAsXG4gICAgICAgIHF1YXJ0ZXJseURpc2NvdW50UGVyY2VudDogOSxcbiAgICAgICAgYW5udWFsRGlzY291bnRQZXJjZW50OiAzNSxcbiAgICAgICAgYmllbm5pYWxEaXNjb3VudFBlcmNlbnQ6IDQ0LFxuICAgIH07XG5cbiAgICBjb25zdCBoZWFsZWQgPSBub3JtYWxpemVTaW5nbGVXb3Jrc3BhY2VQbGFuKGxlZ2FjeVJhdywgZmFsc2UpITtcbiAgICBhc3NlcnQuZXF1YWwoaGVhbGVkLm1vbnRobHlEaXNjb3VudFBlcmNlbnQsIDApO1xuICAgIGFzc2VydC5lcXVhbChoZWFsZWQucXVhcnRlcmx5RGlzY291bnRQZXJjZW50LCAxNSk7XG5cbiAgICBjb25zdCBjYXRhbG9nID0gbm9ybWFsaXplV29ya3NwYWNlUGxhbnNDYXRhbG9nKEZBTExCQUNLX1dPUktTUEFDRV9QTEFOUywgZmFsc2UpO1xuICAgIGFzc2VydC5kZWVwRXF1YWwoZ2V0TWF4RGlzY291bnRGb3JDeWNsZShjYXRhbG9nLCAnTU9OVEhMWScpLCB7IG1heDogMCwgdW5pZm9ybTogdHJ1ZSB9KTtcbiAgICBhc3NlcnQuZGVlcEVxdWFsKGdldE1heERpc2NvdW50Rm9yQ3ljbGUoY2F0YWxvZywgJ1FVQVJURVJMWScpLCB7IG1heDogMjAsIHVuaWZvcm06IGZhbHNlIH0pO1xuICAgIGFzc2VydC5kZWVwRXF1YWwoZ2V0TWF4RGlzY291bnRGb3JDeWNsZShjYXRhbG9nLCAnWUVBUkxZJyksIHsgbWF4OiA0OSwgdW5pZm9ybTogZmFsc2UgfSk7XG4gICAgYXNzZXJ0LmRlZXBFcXVhbChnZXRNYXhEaXNjb3VudEZvckN5Y2xlKGNhdGFsb2csICdCSUVOTklBTCcpLCB7IG1heDogNTUsIHVuaWZvcm06IGZhbHNlIH0pO1xufSk7XG4iLCAiZXhwb3J0IHR5cGUgV29ya3NwYWNlUGxhblRpZXIgPSAnQkFTSUMnIHwgJ1BSTycgfCAnUFJFTUlVTSc7XG5leHBvcnQgdHlwZSBXb3Jrc3BhY2VCaWxsaW5nQ3ljbGUgPSAnTU9OVEhMWScgfCAnUVVBUlRFUkxZJyB8ICdZRUFSTFknIHwgJ0JJRU5OSUFMJztcblxuZXhwb3J0IGNvbnN0IFdPUktTUEFDRV9CSUxMSU5HX0NZQ0xFUzogV29ya3NwYWNlQmlsbGluZ0N5Y2xlW10gPSBbXG4gICAgJ01PTlRITFknLFxuICAgICdRVUFSVEVSTFknLFxuICAgICdZRUFSTFknLFxuICAgICdCSUVOTklBTCcsXG5dO1xuXG5leHBvcnQgaW50ZXJmYWNlIFdvcmtzcGFjZVBsYW5Db25maWcge1xuICAgIGlkOiBzdHJpbmc7XG4gICAgdGllcjogV29ya3NwYWNlUGxhblRpZXIgfCBzdHJpbmc7XG4gICAgbW9udGhseVByaWNlOiBudW1iZXI7XG4gICAgYW5udWFsTW9udGhseVByaWNlPzogbnVtYmVyIHwgbnVsbDtcbiAgICBjb21wYXJlQXRQcmljZT86IG51bWJlciB8IG51bGw7XG4gICAgcHJvbW9EaXNjb3VudFBlcmNlbnQ/OiBudW1iZXI7XG4gICAgbW9udGhseURpc2NvdW50UGVyY2VudDogbnVtYmVyO1xuICAgIHF1YXJ0ZXJseURpc2NvdW50UGVyY2VudDogbnVtYmVyO1xuICAgIGFubnVhbERpc2NvdW50UGVyY2VudDogbnVtYmVyO1xuICAgIGJpZW5uaWFsRGlzY291bnRQZXJjZW50OiBudW1iZXI7XG4gICAgbWF4VHJhZGluZ0FjY291bnRzPzogbnVtYmVyO1xuICAgIG1vbnRobHlCYWNrdGVzdHNMaW1pdD86IG51bWJlcjtcbiAgICB0cmlhbEVuYWJsZWQ6IGJvb2xlYW47XG4gICAgdHJpYWxEYXlzOiBudW1iZXI7XG4gICAgYWlEYWlseUNyZWRpdHM6IG51bWJlcjtcbiAgICBkZXNjcmlwdGlvbj86IHN0cmluZztcbiAgICBmZWF0dXJlcz86IHN0cmluZ1tdO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEN5Y2xlUHJpY2luZ0JyZWFrZG93biB7XG4gICAgY3ljbGU6IFdvcmtzcGFjZUJpbGxpbmdDeWNsZTtcbiAgICBtb250aHM6IG51bWJlcjtcbiAgICBiYXNlTW9udGhseVVzZDogbnVtYmVyO1xuICAgIGVmZmVjdGl2ZU1vbnRobHlVc2Q6IG51bWJlcjtcbiAgICBzdWJ0b3RhbFVzZDogbnVtYmVyO1xuICAgIHRvdGFsVXNkOiBudW1iZXI7XG4gICAgZGlzY291bnRVc2Q6IG51bWJlcjtcbiAgICBkaXNjb3VudFBlcmNlbnQ6IG51bWJlcjtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIG5vcm1hbGl6ZVdvcmtzcGFjZVRpZXJDbGllbnQocmF3VGllcj86IHN0cmluZyB8IG51bGwpOiBXb3Jrc3BhY2VQbGFuVGllciB8IG51bGwge1xuICAgIGNvbnN0IGNsZWFuID0gU3RyaW5nKHJhd1RpZXIgfHwgJycpLnRyaW0oKS50b1VwcGVyQ2FzZSgpO1xuICAgIGlmIChjbGVhbiA9PT0gJ0JBU0lDJyB8fCBjbGVhbiA9PT0gJ0JBU0lDTycpIHJldHVybiAnQkFTSUMnO1xuICAgIGlmIChjbGVhbiA9PT0gJ1BSTycpIHJldHVybiAnUFJPJztcbiAgICBpZiAoY2xlYW4gPT09ICdQUkVNSVVNJykgcmV0dXJuICdQUkVNSVVNJztcbiAgICByZXR1cm4gbnVsbDtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIG5vcm1hbGl6ZUJpbGxpbmdDeWNsZShcbiAgICByYXdDeWNsZT86IHN0cmluZyB8IG51bGwsXG4gICAgZmFsbGJhY2s6IFdvcmtzcGFjZUJpbGxpbmdDeWNsZSA9ICdNT05USExZJyxcbik6IFdvcmtzcGFjZUJpbGxpbmdDeWNsZSB7XG4gICAgY29uc3QgY2xlYW4gPSBTdHJpbmcocmF3Q3ljbGUgfHwgJycpLnRyaW0oKS50b1VwcGVyQ2FzZSgpO1xuICAgIGlmIChjbGVhbiA9PT0gJ01PTlRITFknIHx8IGNsZWFuID09PSAnUVVBUlRFUkxZJyB8fCBjbGVhbiA9PT0gJ1lFQVJMWScgfHwgY2xlYW4gPT09ICdCSUVOTklBTCcpIHtcbiAgICAgICAgcmV0dXJuIGNsZWFuO1xuICAgIH1cbiAgICBpZiAoY2xlYW4gPT09ICdBTk5VQUwnKSByZXR1cm4gJ1lFQVJMWSc7XG4gICAgcmV0dXJuIGZhbGxiYWNrO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZ2V0Q3ljbGVNb250aHMoY3ljbGU6IFdvcmtzcGFjZUJpbGxpbmdDeWNsZSB8IHN0cmluZyk6IG51bWJlciB7XG4gICAgY29uc3Qgbm9ybWFsaXplZCA9IG5vcm1hbGl6ZUJpbGxpbmdDeWNsZShjeWNsZSk7XG4gICAgaWYgKG5vcm1hbGl6ZWQgPT09ICdCSUVOTklBTCcpIHJldHVybiAyNDtcbiAgICBpZiAobm9ybWFsaXplZCA9PT0gJ1lFQVJMWScpIHJldHVybiAxMjtcbiAgICBpZiAobm9ybWFsaXplZCA9PT0gJ1FVQVJURVJMWScpIHJldHVybiAzO1xuICAgIHJldHVybiAxO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZ2V0Q3ljbGVEaXNwbGF5TGFiZWwoXG4gICAgY3ljbGU6IFdvcmtzcGFjZUJpbGxpbmdDeWNsZSB8IHN0cmluZyxcbiAgICBpc0VuOiBib29sZWFuLFxuICAgIGNvbXBhY3QgPSBmYWxzZSxcbik6IHN0cmluZyB7XG4gICAgY29uc3Qgbm9ybWFsaXplZCA9IG5vcm1hbGl6ZUJpbGxpbmdDeWNsZShjeWNsZSk7XG4gICAgaWYgKGNvbXBhY3QpIHtcbiAgICAgICAgaWYgKGlzRW4pIHtcbiAgICAgICAgICAgIGlmIChub3JtYWxpemVkID09PSAnQklFTk5JQUwnKSByZXR1cm4gJ0JpZW5uaWFsICgyWSknO1xuICAgICAgICAgICAgaWYgKG5vcm1hbGl6ZWQgPT09ICdZRUFSTFknKSByZXR1cm4gJ0FubnVhbCc7XG4gICAgICAgICAgICBpZiAobm9ybWFsaXplZCA9PT0gJ1FVQVJURVJMWScpIHJldHVybiAnUXVhcnRlcmx5JztcbiAgICAgICAgICAgIHJldHVybiAnTW9udGhseSc7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKG5vcm1hbGl6ZWQgPT09ICdCSUVOTklBTCcpIHJldHVybiAnQmlhbnVhbCAoMkEpJztcbiAgICAgICAgaWYgKG5vcm1hbGl6ZWQgPT09ICdZRUFSTFknKSByZXR1cm4gJ0FudWFsJztcbiAgICAgICAgaWYgKG5vcm1hbGl6ZWQgPT09ICdRVUFSVEVSTFknKSByZXR1cm4gJ1RyaW1lc3RyYWwnO1xuICAgICAgICByZXR1cm4gJ01lbnNhbCc7XG4gICAgfVxuICAgIGlmIChpc0VuKSB7XG4gICAgICAgIGlmIChub3JtYWxpemVkID09PSAnQklFTk5JQUwnKSByZXR1cm4gJ0JpZW5uaWFsIEJpbGxpbmcgKDI0bSknO1xuICAgICAgICBpZiAobm9ybWFsaXplZCA9PT0gJ1lFQVJMWScpIHJldHVybiAnQW5udWFsIEJpbGxpbmcgKDEybSknO1xuICAgICAgICBpZiAobm9ybWFsaXplZCA9PT0gJ1FVQVJURVJMWScpIHJldHVybiAnUXVhcnRlcmx5IEJpbGxpbmcgKDNtKSc7XG4gICAgICAgIHJldHVybiAnTW9udGhseSBCaWxsaW5nJztcbiAgICB9XG4gICAgaWYgKG5vcm1hbGl6ZWQgPT09ICdCSUVOTklBTCcpIHJldHVybiAnQ29icmFuXHUwMEU3YSBCaWFudWFsICgyNCBtZXNlcyknO1xuICAgIGlmIChub3JtYWxpemVkID09PSAnWUVBUkxZJykgcmV0dXJuICdDb2JyYW5cdTAwRTdhIEFudWFsICgxMiBtZXNlcyknO1xuICAgIGlmIChub3JtYWxpemVkID09PSAnUVVBUlRFUkxZJykgcmV0dXJuICdDb2JyYW5cdTAwRTdhIFRyaW1lc3RyYWwgKDMgbWVzZXMpJztcbiAgICByZXR1cm4gJ0NvYnJhblx1MDBFN2EgTWVuc2FsJztcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldERlZmF1bHRDcmVkaXRzRm9yVGllcih0aWVyOiBzdHJpbmcpOiBudW1iZXIge1xuICAgIGNvbnN0IG5vcm1hbGl6ZWQgPSBub3JtYWxpemVXb3Jrc3BhY2VUaWVyQ2xpZW50KHRpZXIpO1xuICAgIGlmIChub3JtYWxpemVkID09PSAnUFJFTUlVTScpIHJldHVybiA0MDAwO1xuICAgIGlmIChub3JtYWxpemVkID09PSAnUFJPJykgcmV0dXJuIDE1MDA7XG4gICAgcmV0dXJuIDEwMDtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldFBsYW5TdWJ0aXRsZUZvclRpZXIodGllcjogc3RyaW5nLCBpc0VuOiBib29sZWFuKTogc3RyaW5nIHtcbiAgICBjb25zdCBub3JtYWxpemVkID0gbm9ybWFsaXplV29ya3NwYWNlVGllckNsaWVudCh0aWVyKSA/PyAnQkFTSUMnO1xuICAgIGlmIChpc0VuKSB7XG4gICAgICAgIGlmIChub3JtYWxpemVkID09PSAnQkFTSUMnKSByZXR1cm4gJ0ZvciB0cmFkZXJzIGJ1aWxkaW5nIGNvbnNpc3RlbmN5JztcbiAgICAgICAgaWYgKG5vcm1hbGl6ZWQgPT09ICdQUk8nKSByZXR1cm4gJ0ZvciBhY3RpdmUsIGRpc2NpcGxpbmVkIHRyYWRlcnMnO1xuICAgICAgICByZXR1cm4gJ01heGltdW0gcGVyZm9ybWFuY2Ugd2l0aCBBSSAmIGJhY2t0ZXN0aW5nJztcbiAgICB9XG4gICAgaWYgKG5vcm1hbGl6ZWQgPT09ICdCQVNJQycpIHJldHVybiAnUGFyYSBxdWVtIGVzdFx1MDBFMSBjb21lXHUwMEU3YW5kbyBubyB0cmFkaW5nJztcbiAgICBpZiAobm9ybWFsaXplZCA9PT0gJ1BSTycpIHJldHVybiAnUGFyYSB0cmFkZXJzIGF0aXZvcyBlIGNvbnNpc3RlbnRlcyc7XG4gICAgcmV0dXJuICdQZXJmb3JtYW5jZSBtXHUwMEUxeGltYSBjb20gSUEgZSBiYWNrdGVzdGUnO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZ2V0RGVmYXVsdEZlYXR1cmVzRm9yVGllcihcbiAgICB0aWVyOiBzdHJpbmcsXG4gICAgY3JlZGl0czogbnVtYmVyLFxuICAgIGlzRW46IGJvb2xlYW4sXG4pOiBzdHJpbmdbXSB7XG4gICAgY29uc3QgcmVzb2x2ZWRDcmVkaXRzID1cbiAgICAgICAgTnVtYmVyLmlzRmluaXRlKGNyZWRpdHMpICYmIGNyZWRpdHMgPiAwID8gY3JlZGl0cyA6IGdldERlZmF1bHRDcmVkaXRzRm9yVGllcih0aWVyKTtcbiAgICBjb25zdCBmb3JtYXR0ZWRDcmVkaXRzID0gcmVzb2x2ZWRDcmVkaXRzLnRvTG9jYWxlU3RyaW5nKGlzRW4gPyAnZW4tVVMnIDogJ3B0LUJSJyk7XG4gICAgY29uc3Qgbm9ybWFsaXplZCA9IG5vcm1hbGl6ZVdvcmtzcGFjZVRpZXJDbGllbnQodGllcikgPz8gJ0JBU0lDJztcblxuICAgIGlmIChpc0VuKSB7XG4gICAgICAgIGlmIChub3JtYWxpemVkID09PSAnQkFTSUMnKSB7XG4gICAgICAgICAgICByZXR1cm4gW1xuICAgICAgICAgICAgICAgICczIEFjdGl2ZSBUcmFkaW5nIEFjY291bnRzJyxcbiAgICAgICAgICAgICAgICBgJHtmb3JtYXR0ZWRDcmVkaXRzfSBBSSBDcmVkaXRzIC8gbW9udGhgLFxuICAgICAgICAgICAgICAgICdUb3JleCBBSScsXG4gICAgICAgICAgICAgICAgJ0F1dG9tYXRlZCBKb3VybmFsJyxcbiAgICAgICAgICAgICAgICAnQ29tbXVuaXR5JyxcbiAgICAgICAgICAgICAgICAnQ29tcGxldGUgb3BlcmF0aW9uYWwgcmVwb3J0cycsXG4gICAgICAgICAgICBdO1xuICAgICAgICB9XG4gICAgICAgIGlmIChub3JtYWxpemVkID09PSAnUFJPJykge1xuICAgICAgICAgICAgcmV0dXJuIFtcbiAgICAgICAgICAgICAgICAnVW5saW1pdGVkIFRyYWRpbmcgQWNjb3VudHMnLFxuICAgICAgICAgICAgICAgIGAke2Zvcm1hdHRlZENyZWRpdHN9IEFJIENyZWRpdHMgLyBtb250aGAsXG4gICAgICAgICAgICAgICAgJ0FJIENvYWNoJyxcbiAgICAgICAgICAgICAgICAnMTAgQmFja3Rlc3RpbmcgU2Vzc2lvbnMgLyBtb250aCcsXG4gICAgICAgICAgICAgICAgJ1VubGltaXRlZCBTdHJhdGVneSBUZXN0aW5nJyxcbiAgICAgICAgICAgICAgICAnVHJhZGUgUmVwbGF5JyxcbiAgICAgICAgICAgICAgICAnTWVudG9yIE1vZGUnLFxuICAgICAgICAgICAgICAgICdNb250aGx5IHJlcG9ydHMnLFxuICAgICAgICAgICAgICAgICdPZmZsaW5lIE1vZGUnLFxuICAgICAgICAgICAgXTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gW1xuICAgICAgICAgICAgJ0V2ZXJ5dGhpbmcgaW4gUHJvJyxcbiAgICAgICAgICAgIGAke2Zvcm1hdHRlZENyZWRpdHN9IEFJIENyZWRpdHMgLyBtb250aGAsXG4gICAgICAgICAgICAnQUkgQ29hY2gnLFxuICAgICAgICAgICAgJzEwMCBCYWNrdGVzdGluZyBTZXNzaW9ucyAvIG1vbnRoJyxcbiAgICAgICAgICAgICdNZW50b3IgTW9kZSB3aXRoIHVubGltaXRlZCBpbnZpdGVzJyxcbiAgICAgICAgICAgICdXZWVrbHkgcmVwb3J0cycsXG4gICAgICAgICAgICAnUHJpb3JpdHkgU3VwcG9ydCcsXG4gICAgICAgICAgICAnRnVsbCBPZmZsaW5lIE1vZGUnLFxuICAgICAgICBdO1xuICAgIH1cblxuICAgIGlmIChub3JtYWxpemVkID09PSAnQkFTSUMnKSB7XG4gICAgICAgIHJldHVybiBbXG4gICAgICAgICAgICAnMyBDb250YXMgZGUgVHJhZGluZyBhdGl2YXMnLFxuICAgICAgICAgICAgYCR7Zm9ybWF0dGVkQ3JlZGl0c30gQ3JcdTAwRTlkaXRvcyBJQSAvIG1cdTAwRUFzYCxcbiAgICAgICAgICAgICdUb3JleCBBSScsXG4gICAgICAgICAgICAnRGlcdTAwRTFyaW8gQXV0b21hdGl6YWRvJyxcbiAgICAgICAgICAgICdDb211bmlkYWRlJyxcbiAgICAgICAgICAgICdSZWxhdFx1MDBGM3Jpb3Mgb3BlcmFjaW9uYWlzIGNvbXBsZXRvcycsXG4gICAgICAgIF07XG4gICAgfVxuICAgIGlmIChub3JtYWxpemVkID09PSAnUFJPJykge1xuICAgICAgICByZXR1cm4gW1xuICAgICAgICAgICAgJ0NvbnRhcyBkZSBUcmFkaW5nIGlsaW1pdGFkYXMnLFxuICAgICAgICAgICAgYCR7Zm9ybWF0dGVkQ3JlZGl0c30gQ3JcdTAwRTlkaXRvcyBJQSAvIG1cdTAwRUFzYCxcbiAgICAgICAgICAgICdBSSBDb2FjaCcsXG4gICAgICAgICAgICAnMTAgU2Vzc1x1MDBGNWVzIGRlIEJhY2t0ZXN0ZSAvIG1cdTAwRUFzJyxcbiAgICAgICAgICAgICdUZXN0ZSBkZSBFc3RyYXRcdTAwRTlnaWFzIGlsaW1pdGFkbycsXG4gICAgICAgICAgICAnUmVwbGF5IGRlIE1lcmNhZG8nLFxuICAgICAgICAgICAgJ01vZG8gTWVudG9yJyxcbiAgICAgICAgICAgICdSZWxhdFx1MDBGM3Jpb3MgbWVuc2FpcycsXG4gICAgICAgICAgICAnTW9kbyBPZmZsaW5lJyxcbiAgICAgICAgXTtcbiAgICB9XG4gICAgcmV0dXJuIFtcbiAgICAgICAgJ1R1ZG8gZG8gUGxhbm8gUHJvJyxcbiAgICAgICAgYCR7Zm9ybWF0dGVkQ3JlZGl0c30gQ3JcdTAwRTlkaXRvcyBJQSAvIG1cdTAwRUFzYCxcbiAgICAgICAgJ0FJIENvYWNoJyxcbiAgICAgICAgJzEwMCBTZXNzXHUwMEY1ZXMgZGUgQmFja3Rlc3RlIC8gbVx1MDBFQXMnLFxuICAgICAgICAnTW9kbyBNZW50b3IgY29tIGNvbnZpdGVzIGlsaW1pdGFkb3MnLFxuICAgICAgICAnUmVsYXRcdTAwRjNyaW9zIHNlbWFuYWlzJyxcbiAgICAgICAgJ1N1cG9ydGUgUHJpb3JpdFx1MDBFMXJpbycsXG4gICAgICAgICdNb2RvIE9mZmxpbmUgY29tcGxldG8nLFxuICAgIF07XG59XG5cbmV4cG9ydCBjb25zdCBGQUxMQkFDS19XT1JLU1BBQ0VfUExBTlM6IFdvcmtzcGFjZVBsYW5Db25maWdbXSA9IFtcbiAgICB7XG4gICAgICAgIGlkOiAnZmFsbGJhY2stYmFzaWMnLFxuICAgICAgICB0aWVyOiAnQkFTSUMnLFxuICAgICAgICBtb250aGx5UHJpY2U6IDIuOTksXG4gICAgICAgIGFubnVhbE1vbnRobHlQcmljZTogMi4yNCxcbiAgICAgICAgY29tcGFyZUF0UHJpY2U6IDIuOTksXG4gICAgICAgIHByb21vRGlzY291bnRQZXJjZW50OiAyNSxcbiAgICAgICAgbW9udGhseURpc2NvdW50UGVyY2VudDogMCxcbiAgICAgICAgcXVhcnRlcmx5RGlzY291bnRQZXJjZW50OiAxMCxcbiAgICAgICAgYW5udWFsRGlzY291bnRQZXJjZW50OiAyNSxcbiAgICAgICAgYmllbm5pYWxEaXNjb3VudFBlcmNlbnQ6IDMwLFxuICAgICAgICBtYXhUcmFkaW5nQWNjb3VudHM6IDMsXG4gICAgICAgIG1vbnRobHlCYWNrdGVzdHNMaW1pdDogMCxcbiAgICAgICAgdHJpYWxFbmFibGVkOiB0cnVlLFxuICAgICAgICB0cmlhbERheXM6IDMwLFxuICAgICAgICBhaURhaWx5Q3JlZGl0czogMTAwLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2ZhbGxiYWNrLXBybycsXG4gICAgICAgIHRpZXI6ICdQUk8nLFxuICAgICAgICBtb250aGx5UHJpY2U6IDE5Ljk5LFxuICAgICAgICBhbm51YWxNb250aGx5UHJpY2U6IDEyLjk5LFxuICAgICAgICBjb21wYXJlQXRQcmljZTogMTkuOTksXG4gICAgICAgIHByb21vRGlzY291bnRQZXJjZW50OiAzNSxcbiAgICAgICAgbW9udGhseURpc2NvdW50UGVyY2VudDogMCxcbiAgICAgICAgcXVhcnRlcmx5RGlzY291bnRQZXJjZW50OiAxNSxcbiAgICAgICAgYW5udWFsRGlzY291bnRQZXJjZW50OiAzNSxcbiAgICAgICAgYmllbm5pYWxEaXNjb3VudFBlcmNlbnQ6IDQ1LFxuICAgICAgICBtYXhUcmFkaW5nQWNjb3VudHM6IC0xLFxuICAgICAgICBtb250aGx5QmFja3Rlc3RzTGltaXQ6IDEwLFxuICAgICAgICB0cmlhbEVuYWJsZWQ6IHRydWUsXG4gICAgICAgIHRyaWFsRGF5czogMTQsXG4gICAgICAgIGFpRGFpbHlDcmVkaXRzOiAxNTAwLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2ZhbGxiYWNrLXByZW1pdW0nLFxuICAgICAgICB0aWVyOiAnUFJFTUlVTScsXG4gICAgICAgIG1vbnRobHlQcmljZTogMzkuOTksXG4gICAgICAgIGFubnVhbE1vbnRobHlQcmljZTogMjAuMzksXG4gICAgICAgIGNvbXBhcmVBdFByaWNlOiAzOS45OSxcbiAgICAgICAgcHJvbW9EaXNjb3VudFBlcmNlbnQ6IDQ5LFxuICAgICAgICBtb250aGx5RGlzY291bnRQZXJjZW50OiAwLFxuICAgICAgICBxdWFydGVybHlEaXNjb3VudFBlcmNlbnQ6IDIwLFxuICAgICAgICBhbm51YWxEaXNjb3VudFBlcmNlbnQ6IDQ5LFxuICAgICAgICBiaWVubmlhbERpc2NvdW50UGVyY2VudDogNTUsXG4gICAgICAgIG1heFRyYWRpbmdBY2NvdW50czogLTEsXG4gICAgICAgIG1vbnRobHlCYWNrdGVzdHNMaW1pdDogMTAwLFxuICAgICAgICB0cmlhbEVuYWJsZWQ6IHRydWUsXG4gICAgICAgIHRyaWFsRGF5czogNyxcbiAgICAgICAgYWlEYWlseUNyZWRpdHM6IDQwMDAsXG4gICAgfSxcbl07XG5cbmNvbnN0IEZBTExCQUNLX0JZX1RJRVI6IFJlY29yZDxXb3Jrc3BhY2VQbGFuVGllciwgV29ya3NwYWNlUGxhbkNvbmZpZz4gPSB7XG4gICAgQkFTSUM6IEZBTExCQUNLX1dPUktTUEFDRV9QTEFOU1swXSxcbiAgICBQUk86IEZBTExCQUNLX1dPUktTUEFDRV9QTEFOU1sxXSxcbiAgICBQUkVNSVVNOiBGQUxMQkFDS19XT1JLU1BBQ0VfUExBTlNbMl0sXG59O1xuXG5jb25zdCBDQU5PTklDQUxfT1JERVI6IFdvcmtzcGFjZVBsYW5UaWVyW10gPSBbJ0JBU0lDJywgJ1BSTycsICdQUkVNSVVNJ107XG5cbi8qKlxuICogUmVzb2x2ZXMgdGhlIGNvbmZpZ3VyZWQgZGlzY291bnQgcGVyY2VudGFnZSBmb3IgYSBwbGFuICYgYmlsbGluZyBjeWNsZSxcbiAqIHJlc3BlY3RpbmcgZXhwbGljaXQgMCUgdmFsdWVzIGFuZCBmYWxsaW5nIGJhY2sgdG8gdGllci1zcGVjaWZpYyBkZWZhdWx0cyBvbmx5IHdoZW4gYWJzZW50LlxuICovXG5leHBvcnQgZnVuY3Rpb24gZ2V0Q3ljbGVEaXNjb3VudFBlcmNlbnQoXG4gICAgcGxhbjogUGFydGlhbDxXb3Jrc3BhY2VQbGFuQ29uZmlnPiB8IG51bGwgfCB1bmRlZmluZWQsXG4gICAgcmF3Q3ljbGU6IFdvcmtzcGFjZUJpbGxpbmdDeWNsZSB8IHN0cmluZyxcbik6IG51bWJlciB7XG4gICAgY29uc3QgY3ljbGUgPSBub3JtYWxpemVCaWxsaW5nQ3ljbGUocmF3Q3ljbGUpO1xuICAgIGNvbnN0IHRpZXIgPSBub3JtYWxpemVXb3Jrc3BhY2VUaWVyQ2xpZW50KHBsYW4/LnRpZXIpID8/ICdCQVNJQyc7XG4gICAgY29uc3QgZmFsbGJhY2sgPSBGQUxMQkFDS19CWV9USUVSW3RpZXJdO1xuXG4gICAgY29uc3QgcGlja051bWVyaWMgPSAodmFsOiB1bmtub3duLCBmYjogbnVtYmVyKTogbnVtYmVyID0+IHtcbiAgICAgICAgaWYgKHZhbCA9PT0gbnVsbCB8fCB2YWwgPT09IHVuZGVmaW5lZCB8fCB2YWwgPT09ICcnKSByZXR1cm4gZmI7XG4gICAgICAgIGNvbnN0IHBhcnNlZCA9IE51bWJlcih2YWwpO1xuICAgICAgICByZXR1cm4gTnVtYmVyLmlzRmluaXRlKHBhcnNlZCkgPyBNYXRoLm1heCgwLCBNYXRoLm1pbig5MCwgcGFyc2VkKSkgOiBmYjtcbiAgICB9O1xuXG4gICAgaWYgKGN5Y2xlID09PSAnTU9OVEhMWScpIHtcbiAgICAgICAgcmV0dXJuIHBpY2tOdW1lcmljKHBsYW4/Lm1vbnRobHlEaXNjb3VudFBlcmNlbnQsIGZhbGxiYWNrLm1vbnRobHlEaXNjb3VudFBlcmNlbnQpO1xuICAgIH1cbiAgICBpZiAoY3ljbGUgPT09ICdRVUFSVEVSTFknKSB7XG4gICAgICAgIHJldHVybiBwaWNrTnVtZXJpYyhwbGFuPy5xdWFydGVybHlEaXNjb3VudFBlcmNlbnQsIGZhbGxiYWNrLnF1YXJ0ZXJseURpc2NvdW50UGVyY2VudCk7XG4gICAgfVxuICAgIGlmIChjeWNsZSA9PT0gJ0JJRU5OSUFMJykge1xuICAgICAgICByZXR1cm4gcGlja051bWVyaWMocGxhbj8uYmllbm5pYWxEaXNjb3VudFBlcmNlbnQsIGZhbGxiYWNrLmJpZW5uaWFsRGlzY291bnRQZXJjZW50KTtcbiAgICB9XG4gICAgcmV0dXJuIHBpY2tOdW1lcmljKHBsYW4/LmFubnVhbERpc2NvdW50UGVyY2VudCwgZmFsbGJhY2suYW5udWFsRGlzY291bnRQZXJjZW50KTtcbn1cblxuLyoqXG4gKiBTaW5nbGUgc291cmNlIG9mIHRydXRoIG1pcnJvcmluZyBiYWNrZW5kIGBTdWJzY3JpcHRpb25TZXJ2aWNlLmdldEFtb3VudFVzZGBcbiAqIHNvIFByaWNpbmcgTW9kYWwsIENoZWNrb3V0IFN1bW1hcnksIGFuZCBQYXltZW50IEdhdGV3YXlzIGFsd2F5cyBjb21wdXRlIGlkZW50aWNhbCBVU0QgdG90YWxzLlxuICovXG5leHBvcnQgZnVuY3Rpb24gY2FsY3VsYXRlUGxhbkN5Y2xlUHJpY2luZyhcbiAgICBwbGFuOiBQYXJ0aWFsPFdvcmtzcGFjZVBsYW5Db25maWc+IHwgbnVsbCB8IHVuZGVmaW5lZCxcbiAgICByYXdDeWNsZTogV29ya3NwYWNlQmlsbGluZ0N5Y2xlIHwgc3RyaW5nLFxuKTogQ3ljbGVQcmljaW5nQnJlYWtkb3duIHtcbiAgICBjb25zdCBjeWNsZSA9IG5vcm1hbGl6ZUJpbGxpbmdDeWNsZShyYXdDeWNsZSk7XG4gICAgY29uc3QgbW9udGhzID0gZ2V0Q3ljbGVNb250aHMoY3ljbGUpO1xuICAgIGNvbnN0IHRpZXIgPSBub3JtYWxpemVXb3Jrc3BhY2VUaWVyQ2xpZW50KHBsYW4/LnRpZXIpID8/ICdCQVNJQyc7XG4gICAgY29uc3QgZmFsbGJhY2sgPSBGQUxMQkFDS19CWV9USUVSW3RpZXJdO1xuXG4gICAgY29uc3QgcmF3QmFzZSA9IE51bWJlcihwbGFuPy5tb250aGx5UHJpY2UpO1xuICAgIGNvbnN0IGJhc2VNb250aGx5VXNkID0gTnVtYmVyKFxuICAgICAgICAoTnVtYmVyLmlzRmluaXRlKHJhd0Jhc2UpICYmIHJhd0Jhc2UgPiAwID8gcmF3QmFzZSA6IGZhbGxiYWNrLm1vbnRobHlQcmljZSkudG9GaXhlZCgyKSxcbiAgICApO1xuICAgIGNvbnN0IHN1YnRvdGFsVXNkID0gTnVtYmVyKChiYXNlTW9udGhseVVzZCAqIG1vbnRocykudG9GaXhlZCgyKSk7XG5cbiAgICBsZXQgZGlzY291bnRQZXJjZW50ID0gZ2V0Q3ljbGVEaXNjb3VudFBlcmNlbnQocGxhbiwgY3ljbGUpO1xuICAgIGxldCBlZmZlY3RpdmVNb250aGx5VXNkOiBudW1iZXI7XG5cbiAgICBpZiAoY3ljbGUgPT09ICdZRUFSTFknICYmIGRpc2NvdW50UGVyY2VudCA9PT0gMCkge1xuICAgICAgICBjb25zdCBleHBsaWNpdEFubnVhbE1vbnRobHkgPSBOdW1iZXIocGxhbj8uYW5udWFsTW9udGhseVByaWNlIHx8IDApO1xuICAgICAgICBpZiAoXG4gICAgICAgICAgICBOdW1iZXIuaXNGaW5pdGUoZXhwbGljaXRBbm51YWxNb250aGx5KSAmJlxuICAgICAgICAgICAgZXhwbGljaXRBbm51YWxNb250aGx5ID4gMCAmJlxuICAgICAgICAgICAgZXhwbGljaXRBbm51YWxNb250aGx5IDwgYmFzZU1vbnRobHlVc2RcbiAgICAgICAgKSB7XG4gICAgICAgICAgICBlZmZlY3RpdmVNb250aGx5VXNkID0gTnVtYmVyKGV4cGxpY2l0QW5udWFsTW9udGhseS50b0ZpeGVkKDIpKTtcbiAgICAgICAgICAgIGRpc2NvdW50UGVyY2VudCA9IE1hdGgucm91bmQoKDEgLSBlZmZlY3RpdmVNb250aGx5VXNkIC8gYmFzZU1vbnRobHlVc2QpICogMTAwKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIGVmZmVjdGl2ZU1vbnRobHlVc2QgPSBiYXNlTW9udGhseVVzZDtcbiAgICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICAgIGVmZmVjdGl2ZU1vbnRobHlVc2QgPSBOdW1iZXIoKGJhc2VNb250aGx5VXNkICogKDEgLSBkaXNjb3VudFBlcmNlbnQgLyAxMDApKS50b0ZpeGVkKDIpKTtcbiAgICB9XG5cbiAgICBjb25zdCB0b3RhbFVzZCA9IE51bWJlcigoZWZmZWN0aXZlTW9udGhseVVzZCAqIG1vbnRocykudG9GaXhlZCgyKSk7XG4gICAgY29uc3QgZGlzY291bnRVc2QgPSBNYXRoLm1heCgwLCBOdW1iZXIoKHN1YnRvdGFsVXNkIC0gdG90YWxVc2QpLnRvRml4ZWQoMikpKTtcblxuICAgIHJldHVybiB7XG4gICAgICAgIGN5Y2xlLFxuICAgICAgICBtb250aHMsXG4gICAgICAgIGJhc2VNb250aGx5VXNkLFxuICAgICAgICBlZmZlY3RpdmVNb250aGx5VXNkLFxuICAgICAgICBzdWJ0b3RhbFVzZCxcbiAgICAgICAgdG90YWxVc2QsXG4gICAgICAgIGRpc2NvdW50VXNkLFxuICAgICAgICBkaXNjb3VudFBlcmNlbnQsXG4gICAgfTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldE1heERpc2NvdW50Rm9yQ3ljbGUoXG4gICAgcGxhbnM6IFdvcmtzcGFjZVBsYW5Db25maWdbXSxcbiAgICBjeWNsZTogV29ya3NwYWNlQmlsbGluZ0N5Y2xlLFxuKTogeyBtYXg6IG51bWJlcjsgdW5pZm9ybTogYm9vbGVhbiB9IHtcbiAgICBjb25zdCBsaXN0ID0gcGxhbnMubGVuZ3RoID4gMCA/IHBsYW5zIDogRkFMTEJBQ0tfV09SS1NQQUNFX1BMQU5TO1xuICAgIGNvbnN0IHZhbHVlcyA9IGxpc3QubWFwKChwKSA9PiBjYWxjdWxhdGVQbGFuQ3ljbGVQcmljaW5nKHAsIGN5Y2xlKS5kaXNjb3VudFBlcmNlbnQpO1xuICAgIGNvbnN0IG1heCA9IHZhbHVlcy5sZW5ndGggPiAwID8gTWF0aC5tYXgoLi4udmFsdWVzKSA6IDA7XG4gICAgY29uc3QgbWluID0gdmFsdWVzLmxlbmd0aCA+IDAgPyBNYXRoLm1pbiguLi52YWx1ZXMpIDogMDtcbiAgICByZXR1cm4geyBtYXgsIHVuaWZvcm06IG1heCA9PT0gbWluIH07XG59XG5cbmZ1bmN0aW9uIGJ1aWxkTm9ybWFsaXplZFRpZXJQbGFuKFxuICAgIHRpZXI6IFdvcmtzcGFjZVBsYW5UaWVyLFxuICAgIHNvdXJjZTogYW55LFxuICAgIGlzRW46IGJvb2xlYW4sXG4pOiBXb3Jrc3BhY2VQbGFuQ29uZmlnIHtcbiAgICBjb25zdCBmYWxsYmFjayA9IEZBTExCQUNLX0JZX1RJRVJbdGllcl07XG4gICAgY29uc3QgcmF3Q3JlZGl0cyA9XG4gICAgICAgIHNvdXJjZS5haURhaWx5Q3JlZGl0cyAhPT0gbnVsbCAmJiBzb3VyY2UuYWlEYWlseUNyZWRpdHMgIT09IHVuZGVmaW5lZFxuICAgICAgICAgICAgPyBOdW1iZXIoc291cmNlLmFpRGFpbHlDcmVkaXRzKVxuICAgICAgICAgICAgOiBmYWxsYmFjay5haURhaWx5Q3JlZGl0cztcbiAgICBjb25zdCBhaUNyZWRpdHMgPVxuICAgICAgICB0aWVyID09PSAnQkFTSUMnICYmICghTnVtYmVyLmlzRmluaXRlKHJhd0NyZWRpdHMpIHx8IHJhd0NyZWRpdHMgPD0gMClcbiAgICAgICAgICAgID8gMTAwXG4gICAgICAgICAgICA6IHJhd0NyZWRpdHM7XG5cbiAgICBjb25zdCBpc0xlZ2FjeU92ZXJwcmljZWRCYXNpYyA9IHRpZXIgPT09ICdCQVNJQycgJiYgTnVtYmVyKHNvdXJjZS5tb250aGx5UHJpY2UpID49IDg7XG4gICAgY29uc3QgbW9udGhseVByaWNlID0gaXNMZWdhY3lPdmVycHJpY2VkQmFzaWNcbiAgICAgICAgPyBmYWxsYmFjay5tb250aGx5UHJpY2VcbiAgICAgICAgOiBOdW1iZXIoc291cmNlLm1vbnRobHlQcmljZSB8fCBmYWxsYmFjay5tb250aGx5UHJpY2UpO1xuXG4gICAgY29uc3QgbWF4QWNjb3VudHMgPVxuICAgICAgICB0aWVyID09PSAnQkFTSUMnXG4gICAgICAgICAgICA/IE1hdGgubWF4KDMsIE51bWJlcihzb3VyY2UubWF4VHJhZGluZ0FjY291bnRzID8/IDMpKVxuICAgICAgICAgICAgOiBOdW1iZXIoc291cmNlLm1heFRyYWRpbmdBY2NvdW50cyA/PyBmYWxsYmFjay5tYXhUcmFkaW5nQWNjb3VudHMgPz8gLTEpO1xuXG4gICAgY29uc3QgcmF3TW9udGhseURpc2MgPSBOdW1iZXIoXG4gICAgICAgIHNvdXJjZS5tb250aGx5RGlzY291bnRQZXJjZW50ID8/IGZhbGxiYWNrLm1vbnRobHlEaXNjb3VudFBlcmNlbnQsXG4gICAgKTtcbiAgICBjb25zdCByYXdRdWFydGVybHlEaXNjID0gTnVtYmVyKFxuICAgICAgICBzb3VyY2UucXVhcnRlcmx5RGlzY291bnRQZXJjZW50ID8/IGZhbGxiYWNrLnF1YXJ0ZXJseURpc2NvdW50UGVyY2VudCxcbiAgICApO1xuICAgIGNvbnN0IHJhd0FubnVhbERpc2MgPSBOdW1iZXIoXG4gICAgICAgIHNvdXJjZS5hbm51YWxEaXNjb3VudFBlcmNlbnQgPz8gZmFsbGJhY2suYW5udWFsRGlzY291bnRQZXJjZW50LFxuICAgICk7XG4gICAgY29uc3QgcmF3Qmllbm5pYWxEaXNjID0gTnVtYmVyKFxuICAgICAgICBzb3VyY2UuYmllbm5pYWxEaXNjb3VudFBlcmNlbnQgPz8gZmFsbGJhY2suYmllbm5pYWxEaXNjb3VudFBlcmNlbnQsXG4gICAgKTtcblxuICAgIC8vIEd1YXJkIGFnYWluc3QgbGVnYWN5IGludmVydGVkIGRpc2NvdW50IHJvd3MgKGUuZy4gTW9udGhseSAyMCUgPiBRdWFydGVybHkgNSUpXG4gICAgY29uc3QgaGFzSW52ZXJ0ZWRMZWdhY3lEaXNjb3VudHMgPVxuICAgICAgICByYXdNb250aGx5RGlzYyA+IHJhd1F1YXJ0ZXJseURpc2MgfHxcbiAgICAgICAgcmF3UXVhcnRlcmx5RGlzYyA+IHJhd0FubnVhbERpc2MgfHxcbiAgICAgICAgcmF3QW5udWFsRGlzYyA+IHJhd0JpZW5uaWFsRGlzYztcblxuICAgIGNvbnN0IHVzZUZhbGxiYWNrRGlzY291bnRzID0gaXNMZWdhY3lPdmVycHJpY2VkQmFzaWMgfHwgaGFzSW52ZXJ0ZWRMZWdhY3lEaXNjb3VudHM7XG5cbiAgICByZXR1cm4ge1xuICAgICAgICBpZDogU3RyaW5nKHNvdXJjZS5pZCB8fCBmYWxsYmFjay5pZCksXG4gICAgICAgIHRpZXIsXG4gICAgICAgIG1vbnRobHlQcmljZSxcbiAgICAgICAgYW5udWFsTW9udGhseVByaWNlOiB1c2VGYWxsYmFja0Rpc2NvdW50c1xuICAgICAgICAgICAgPyBOdW1iZXIoKG1vbnRobHlQcmljZSAqICgxIC0gZmFsbGJhY2suYW5udWFsRGlzY291bnRQZXJjZW50IC8gMTAwKSkudG9GaXhlZCgyKSlcbiAgICAgICAgICAgIDogc291cmNlLmFubnVhbE1vbnRobHlQcmljZSAhPT0gbnVsbCAmJiBzb3VyY2UuYW5udWFsTW9udGhseVByaWNlICE9PSB1bmRlZmluZWRcbiAgICAgICAgICAgICAgPyBOdW1iZXIoc291cmNlLmFubnVhbE1vbnRobHlQcmljZSlcbiAgICAgICAgICAgICAgOiBOdW1iZXIoKG1vbnRobHlQcmljZSAqICgxIC0gcmF3QW5udWFsRGlzYyAvIDEwMCkpLnRvRml4ZWQoMikpLFxuICAgICAgICBjb21wYXJlQXRQcmljZTpcbiAgICAgICAgICAgIGlzTGVnYWN5T3ZlcnByaWNlZEJhc2ljIHx8IChOdW1iZXIoc291cmNlLmNvbXBhcmVBdFByaWNlIHx8IDApID49IDggJiYgdGllciA9PT0gJ0JBU0lDJylcbiAgICAgICAgICAgICAgICA/IGZhbGxiYWNrLmNvbXBhcmVBdFByaWNlXG4gICAgICAgICAgICAgICAgOiBzb3VyY2UuY29tcGFyZUF0UHJpY2UgIT09IG51bGwgJiYgc291cmNlLmNvbXBhcmVBdFByaWNlICE9PSB1bmRlZmluZWRcbiAgICAgICAgICAgICAgICAgID8gTnVtYmVyKHNvdXJjZS5jb21wYXJlQXRQcmljZSlcbiAgICAgICAgICAgICAgICAgIDogbW9udGhseVByaWNlLFxuICAgICAgICBwcm9tb0Rpc2NvdW50UGVyY2VudDogTnVtYmVyKFxuICAgICAgICAgICAgdXNlRmFsbGJhY2tEaXNjb3VudHNcbiAgICAgICAgICAgICAgICA/IGZhbGxiYWNrLnByb21vRGlzY291bnRQZXJjZW50XG4gICAgICAgICAgICAgICAgOiAoc291cmNlLnByb21vRGlzY291bnRQZXJjZW50ID8/IGZhbGxiYWNrLnByb21vRGlzY291bnRQZXJjZW50ID8/IDApLFxuICAgICAgICApLFxuICAgICAgICBtb250aGx5RGlzY291bnRQZXJjZW50OiB1c2VGYWxsYmFja0Rpc2NvdW50c1xuICAgICAgICAgICAgPyBmYWxsYmFjay5tb250aGx5RGlzY291bnRQZXJjZW50XG4gICAgICAgICAgICA6IHJhd01vbnRobHlEaXNjLFxuICAgICAgICBxdWFydGVybHlEaXNjb3VudFBlcmNlbnQ6IHVzZUZhbGxiYWNrRGlzY291bnRzXG4gICAgICAgICAgICA/IGZhbGxiYWNrLnF1YXJ0ZXJseURpc2NvdW50UGVyY2VudFxuICAgICAgICAgICAgOiByYXdRdWFydGVybHlEaXNjLFxuICAgICAgICBhbm51YWxEaXNjb3VudFBlcmNlbnQ6IHVzZUZhbGxiYWNrRGlzY291bnRzXG4gICAgICAgICAgICA/IGZhbGxiYWNrLmFubnVhbERpc2NvdW50UGVyY2VudFxuICAgICAgICAgICAgOiByYXdBbm51YWxEaXNjLFxuICAgICAgICBiaWVubmlhbERpc2NvdW50UGVyY2VudDogdXNlRmFsbGJhY2tEaXNjb3VudHNcbiAgICAgICAgICAgID8gZmFsbGJhY2suYmllbm5pYWxEaXNjb3VudFBlcmNlbnRcbiAgICAgICAgICAgIDogcmF3Qmllbm5pYWxEaXNjLFxuICAgICAgICBtYXhUcmFkaW5nQWNjb3VudHM6IG1heEFjY291bnRzLFxuICAgICAgICBtb250aGx5QmFja3Rlc3RzTGltaXQ6IE51bWJlcihcbiAgICAgICAgICAgIHNvdXJjZS5tb250aGx5QmFja3Rlc3RzTGltaXQgPz8gZmFsbGJhY2subW9udGhseUJhY2t0ZXN0c0xpbWl0ID8/IDAsXG4gICAgICAgICksXG4gICAgICAgIHRyaWFsRW5hYmxlZDogQm9vbGVhbihzb3VyY2UudHJpYWxFbmFibGVkKSxcbiAgICAgICAgdHJpYWxEYXlzOiBOdW1iZXIoc291cmNlLnRyaWFsRGF5cyB8fCAwKSxcbiAgICAgICAgYWlEYWlseUNyZWRpdHM6IGFpQ3JlZGl0cyxcbiAgICAgICAgZGVzY3JpcHRpb246IGdldFBsYW5TdWJ0aXRsZUZvclRpZXIodGllciwgaXNFbiksXG4gICAgICAgIGZlYXR1cmVzOiBnZXREZWZhdWx0RmVhdHVyZXNGb3JUaWVyKHRpZXIsIGFpQ3JlZGl0cywgaXNFbiksXG4gICAgfTtcbn1cblxuLyoqXG4gKiBOb3JtYWxpemVzIGEgU0lOR0xFIHNlbGVjdGVkIHBsYW4gd2l0aG91dCBjb2xsYXBzaW5nIFBSTyBvciBQUkVNSVVNIGludG8gQkFTSUMuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBub3JtYWxpemVTaW5nbGVXb3Jrc3BhY2VQbGFuKFxuICAgIHJhd1BsYW46IGFueSxcbiAgICBpc0VuOiBib29sZWFuLFxuKTogV29ya3NwYWNlUGxhbkNvbmZpZyB8IG51bGwge1xuICAgIGlmICghcmF3UGxhbikgcmV0dXJuIG51bGw7XG4gICAgY29uc3QgdGllciA9IG5vcm1hbGl6ZVdvcmtzcGFjZVRpZXJDbGllbnQocmF3UGxhbj8udGllcik7XG4gICAgaWYgKCF0aWVyKSByZXR1cm4gcmF3UGxhbiBhcyBXb3Jrc3BhY2VQbGFuQ29uZmlnO1xuICAgIHJldHVybiBidWlsZE5vcm1hbGl6ZWRUaWVyUGxhbih0aWVyLCByYXdQbGFuLCBpc0VuKTtcbn1cblxuLyoqXG4gKiBEZWR1cGxpY2F0ZXMgbGVnYWN5IHRpZXJzIChlLmcuIGR1cGxpY2F0ZSAkOS8kMTAgQkFTSUMvQkFTSUNPIHJvd3MpIHNvIG9ubHkgb25lXG4gKiBCQVNJQyAoJDIuOTkgLyAxMDAgQUkgY3JlZGl0cyAvIDMgYWNjb3VudHMpLCBQUk8sIGFuZCBQUkVNSVVNIHBsYW4gZXhpc3QsXG4gKiB3aXRoIGxvY2FsZS1zdHJpY3QgZGVzY3JpcHRpb25zIGFuZCBmZWF0dXJlIGxhYmVscy5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIG5vcm1hbGl6ZVdvcmtzcGFjZVBsYW5zQ2F0YWxvZyhcbiAgICByYXdQbGFuczogYW55W10gfCBudWxsIHwgdW5kZWZpbmVkLFxuICAgIGlzRW46IGJvb2xlYW4sXG4pOiBXb3Jrc3BhY2VQbGFuQ29uZmlnW10ge1xuICAgIGNvbnN0IGdyb3VwZWQgPSBuZXcgTWFwPFdvcmtzcGFjZVBsYW5UaWVyLCBhbnlbXT4oKTtcbiAgICBmb3IgKGNvbnN0IHBsYW4gb2YgcmF3UGxhbnMgfHwgW10pIHtcbiAgICAgICAgY29uc3QgdGllciA9IG5vcm1hbGl6ZVdvcmtzcGFjZVRpZXJDbGllbnQocGxhbj8udGllcik7XG4gICAgICAgIGlmICghdGllcikgY29udGludWU7XG4gICAgICAgIGNvbnN0IGxpc3QgPSBncm91cGVkLmdldCh0aWVyKSB8fCBbXTtcbiAgICAgICAgbGlzdC5wdXNoKHBsYW4pO1xuICAgICAgICBncm91cGVkLnNldCh0aWVyLCBsaXN0KTtcbiAgICB9XG5cbiAgICBjb25zdCByZXN1bHQ6IFdvcmtzcGFjZVBsYW5Db25maWdbXSA9IFtdO1xuICAgIGZvciAoY29uc3QgdGllciBvZiBDQU5PTklDQUxfT1JERVIpIHtcbiAgICAgICAgY29uc3QgY2FuZGlkYXRlcyA9IGdyb3VwZWQuZ2V0KHRpZXIpIHx8IFtdO1xuICAgICAgICBjb25zdCBmYWxsYmFjayA9IEZBTExCQUNLX0JZX1RJRVJbdGllcl07XG5cbiAgICAgICAgbGV0IGNob3NlbjogYW55ID0gbnVsbDtcbiAgICAgICAgaWYgKGNhbmRpZGF0ZXMubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgY29uc3QgcmFua2VkID0gWy4uLmNhbmRpZGF0ZXNdLnNvcnQoKGEsIGIpID0+IHtcbiAgICAgICAgICAgICAgICBjb25zdCBhRXhhY3QgPSBTdHJpbmcoYT8udGllciB8fCAnJykudHJpbSgpLnRvVXBwZXJDYXNlKCkgPT09IHRpZXIgPyAwIDogMTtcbiAgICAgICAgICAgICAgICBjb25zdCBiRXhhY3QgPSBTdHJpbmcoYj8udGllciB8fCAnJykudHJpbSgpLnRvVXBwZXJDYXNlKCkgPT09IHRpZXIgPyAwIDogMTtcbiAgICAgICAgICAgICAgICBpZiAoYUV4YWN0ICE9PSBiRXhhY3QpIHJldHVybiBhRXhhY3QgLSBiRXhhY3Q7XG5cbiAgICAgICAgICAgICAgICBjb25zdCBhUHJpY2VNYXRjaCA9XG4gICAgICAgICAgICAgICAgICAgIE1hdGguYWJzKE51bWJlcihhPy5tb250aGx5UHJpY2UgfHwgMCkgLSBmYWxsYmFjay5tb250aGx5UHJpY2UpIDwgMC4wNSA/IDAgOiAxO1xuICAgICAgICAgICAgICAgIGNvbnN0IGJQcmljZU1hdGNoID1cbiAgICAgICAgICAgICAgICAgICAgTWF0aC5hYnMoTnVtYmVyKGI/Lm1vbnRobHlQcmljZSB8fCAwKSAtIGZhbGxiYWNrLm1vbnRobHlQcmljZSkgPCAwLjA1ID8gMCA6IDE7XG4gICAgICAgICAgICAgICAgaWYgKGFQcmljZU1hdGNoICE9PSBiUHJpY2VNYXRjaCkgcmV0dXJuIGFQcmljZU1hdGNoIC0gYlByaWNlTWF0Y2g7XG5cbiAgICAgICAgICAgICAgICByZXR1cm4gTnVtYmVyKGE/Lm1vbnRobHlQcmljZSB8fCAwKSAtIE51bWJlcihiPy5tb250aGx5UHJpY2UgfHwgMCk7XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIGNob3NlbiA9IHJhbmtlZFswXTtcbiAgICAgICAgfVxuXG4gICAgICAgIHJlc3VsdC5wdXNoKGJ1aWxkTm9ybWFsaXplZFRpZXJQbGFuKHRpZXIsIGNob3NlbiB8fCBmYWxsYmFjaywgaXNFbikpO1xuICAgIH1cblxuICAgIHJldHVybiByZXN1bHQ7XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsT0FBTyxVQUFVO0FBQ2pCLE9BQU8sWUFBWTs7O0FDd0NaLFNBQVMsNkJBQTZCLFNBQW1EO0FBQzVGLFFBQU0sUUFBUSxPQUFPLFdBQVcsRUFBRSxFQUFFLEtBQUssRUFBRSxZQUFZO0FBQ3ZELE1BQUksVUFBVSxXQUFXLFVBQVUsU0FBVSxRQUFPO0FBQ3BELE1BQUksVUFBVSxNQUFPLFFBQU87QUFDNUIsTUFBSSxVQUFVLFVBQVcsUUFBTztBQUNoQyxTQUFPO0FBQ1g7QUFFTyxTQUFTLHNCQUNaLFVBQ0EsV0FBa0MsV0FDYjtBQUNyQixRQUFNLFFBQVEsT0FBTyxZQUFZLEVBQUUsRUFBRSxLQUFLLEVBQUUsWUFBWTtBQUN4RCxNQUFJLFVBQVUsYUFBYSxVQUFVLGVBQWUsVUFBVSxZQUFZLFVBQVUsWUFBWTtBQUM1RixXQUFPO0FBQUEsRUFDWDtBQUNBLE1BQUksVUFBVSxTQUFVLFFBQU87QUFDL0IsU0FBTztBQUNYO0FBRU8sU0FBUyxlQUFlLE9BQStDO0FBQzFFLFFBQU0sYUFBYSxzQkFBc0IsS0FBSztBQUM5QyxNQUFJLGVBQWUsV0FBWSxRQUFPO0FBQ3RDLE1BQUksZUFBZSxTQUFVLFFBQU87QUFDcEMsTUFBSSxlQUFlLFlBQWEsUUFBTztBQUN2QyxTQUFPO0FBQ1g7QUFnQ08sU0FBUyx5QkFBeUIsTUFBc0I7QUFDM0QsUUFBTSxhQUFhLDZCQUE2QixJQUFJO0FBQ3BELE1BQUksZUFBZSxVQUFXLFFBQU87QUFDckMsTUFBSSxlQUFlLE1BQU8sUUFBTztBQUNqQyxTQUFPO0FBQ1g7QUFFTyxTQUFTLHVCQUF1QixNQUFjLE1BQXVCO0FBQ3hFLFFBQU0sYUFBYSw2QkFBNkIsSUFBSSxLQUFLO0FBQ3pELE1BQUksTUFBTTtBQUNOLFFBQUksZUFBZSxRQUFTLFFBQU87QUFDbkMsUUFBSSxlQUFlLE1BQU8sUUFBTztBQUNqQyxXQUFPO0FBQUEsRUFDWDtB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
