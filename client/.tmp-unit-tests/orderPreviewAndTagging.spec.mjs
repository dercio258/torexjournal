// tests/orderPreviewAndTagging.spec.ts
import test from "node:test";
import assert from "node:assert/strict";

// src/components/kline-replay/orderPreviewMath.ts
function inferPendingOrderTypeFromEntry(nextEntryPrice, referencePrice, orderSide) {
  if (!Number.isFinite(referencePrice) || referencePrice <= 0) {
    return "LIMIT";
  }
  if (orderSide === "BUY") {
    return nextEntryPrice > referencePrice ? "STOP" : "LIMIT";
  }
  return nextEntryPrice < referencePrice ? "STOP" : "LIMIT";
}
function applyPreviewEntryDrag(params) {
  const { nextEntryPrice, orderType, orderSide, referencePrice, slDistancePct, rrTarget } = params;
  if (!Number.isFinite(nextEntryPrice) || nextEntryPrice <= 0) {
    return { valid: false, reason: "Pre\xE7o de entrada inv\xE1lido" };
  }
  const safeSlPct = Number.isFinite(slDistancePct) && slDistancePct > 0 ? slDistancePct : 0.35;
  const safeRr = Number.isFinite(rrTarget) && rrTarget > 0 ? rrTarget : 2;
  const resolvedOrderType = orderType === "MARKET" ? inferPendingOrderTypeFromEntry(nextEntryPrice, referencePrice, orderSide) : inferPendingOrderTypeFromEntry(nextEntryPrice, referencePrice, orderSide);
  const slDistanceAbs = nextEntryPrice * (safeSlPct / 100);
  const tpDistanceAbs = slDistanceAbs * safeRr;
  const stopLoss = orderSide === "BUY" ? nextEntryPrice - slDistanceAbs : nextEntryPrice + slDistanceAbs;
  const takeProfit = orderSide === "BUY" ? nextEntryPrice + tpDistanceAbs : nextEntryPrice - tpDistanceAbs;
  if (stopLoss <= 0 || takeProfit <= 0) {
    return { valid: false, reason: "Stop Loss ou Take Profit resultou em pre\xE7o n\xE3o positivo" };
  }
  return {
    valid: true,
    limitEntryPrice: nextEntryPrice,
    orderType: resolvedOrderType,
    stopLoss,
    takeProfit
  };
}
function applyPreviewSlDrag(params) {
  const { nextSlPrice, entryPrice, orderSide } = params;
  if (!Number.isFinite(nextSlPrice) || nextSlPrice <= 0 || !Number.isFinite(entryPrice) || entryPrice <= 0) {
    return { valid: false, reason: "Pre\xE7o de Stop Loss inv\xE1lido" };
  }
  const validSide = orderSide === "BUY" ? nextSlPrice < entryPrice : nextSlPrice > entryPrice;
  if (!validSide) {
    return {
      valid: false,
      reason: orderSide === "BUY" ? "Stop Loss de compra deve ficar abaixo do pre\xE7o de entrada" : "Stop Loss de venda deve ficar acima do pre\xE7o de entrada"
    };
  }
  const rawPct = Math.abs(entryPrice - nextSlPrice) / entryPrice * 100;
  const clampedPct = Number(Math.max(0.01, Math.min(25, rawPct)).toFixed(4));
  const finalSl = orderSide === "BUY" ? entryPrice * (1 - clampedPct / 100) : entryPrice * (1 + clampedPct / 100);
  return {
    valid: true,
    slDistancePct: clampedPct,
    stopLoss: finalSl
  };
}
function applyPreviewTpDrag(params) {
  const { nextTpPrice, entryPrice, stopLoss, orderSide } = params;
  if (!Number.isFinite(nextTpPrice) || nextTpPrice <= 0 || !Number.isFinite(entryPrice) || entryPrice <= 0 || !Number.isFinite(stopLoss) || stopLoss <= 0) {
    return { valid: false, reason: "Pre\xE7o de Take Profit inv\xE1lido" };
  }
  const validSide = orderSide === "BUY" ? nextTpPrice > entryPrice : nextTpPrice < entryPrice;
  if (!validSide) {
    return {
      valid: false,
      reason: orderSide === "BUY" ? "Take Profit de compra deve ficar acima do pre\xE7o de entrada" : "Take Profit de venda deve ficar abaixo do pre\xE7o de entrada"
    };
  }
  const slDistanceAbs = Math.abs(entryPrice - stopLoss);
  if (slDistanceAbs <= 0) {
    return { valid: false, reason: "Dist\xE2ncia de Stop Loss zero" };
  }
  const rawRr = Math.abs(nextTpPrice - entryPrice) / slDistanceAbs;
  const clampedRr = Number(Math.max(0.1, Math.min(25, rawRr)).toFixed(2));
  const finalTp = orderSide === "BUY" ? entryPrice + slDistanceAbs * clampedRr : entryPrice - slDistanceAbs * clampedRr;
  return {
    valid: true,
    rrTarget: clampedRr,
    takeProfit: finalTp
  };
}
function applyOrderQuickTagPatch(order, patch) {
  const nextRating = patch.rating === null ? void 0 : typeof patch.rating === "number" && Number.isFinite(patch.rating) ? Math.max(1, Math.min(5, Math.round(patch.rating))) : order.rating;
  const nextSetup = patch.setup !== void 0 ? patch.setup.trim() || void 0 : order.setup;
  const nextJournalContent = patch.journalContent !== void 0 ? patch.journalContent : order.journalContent;
  const mergedPsych = patch.psychCheck !== void 0 ? {
    ...order.psychCheck || {},
    ...patch.psychCheck
  } : order.psychCheck;
  const cleanPsych = mergedPsych && Object.values(mergedPsych).some((v) => v !== void 0) ? mergedPsych : void 0;
  return {
    ...order,
    rating: nextRating,
    setup: nextSetup,
    journalContent: nextJournalContent,
    psychCheck: cleanPsych
  };
}

// src/schemas/backtestContracts.ts
import { z } from "zod";
var OrderSideSchema = z.enum(["BUY", "SELL"]);
var OrderTypeSchema = z.enum(["MARKET", "LIMIT", "STOP"]);
var OrderStatusSchema = z.enum(["PENDING", "OPEN", "WIN", "LOSS", "CANCELLED", "CLOSED"]);
var ExitReasonSchema = z.enum(["TP", "SL", "MANUAL"]);
var OrderPsychCheckSchema = z.object({
  feeling: z.string().max(240).nullable().optional(),
  followingPlan: z.string().max(240).nullable().optional(),
  entryDriver: z.string().max(240).nullable().optional(),
  riskComfort: z.string().max(240).nullable().optional()
}).passthrough();
var ReplayOrderSchema = z.object({
  id: z.string().min(1),
  symbol: z.string().min(1),
  side: OrderSideSchema,
  orderType: OrderTypeSchema.catch("MARKET"),
  entryPrice: z.number().finite().nonnegative(),
  stopLoss: z.number().finite().nonnegative().catch(0),
  initialStopLoss: z.number().finite().nonnegative().optional(),
  takeProfit: z.number().finite().nonnegative().catch(0),
  lots: z.number().finite().positive().catch(0.01),
  riskAmount: z.number().finite().nonnegative().catch(0),
  rrRatio: z.number().finite().nonnegative().catch(1),
  spread: z.number().finite().nonnegative().optional(),
  commission: z.number().finite().nonnegative().optional(),
  parentOrderId: z.string().max(96).optional(),
  isPartialClose: z.boolean().optional(),
  status: OrderStatusSchema.catch("CLOSED"),
  exitPrice: z.number().finite().optional(),
  exitReason: ExitReasonSchema.optional(),
  pnl: z.number().finite().catch(0),
  rMultiple: z.number().finite().optional(),
  mfe: z.preprocess(
    (v) => v === null ? null : v === void 0 ? void 0 : Math.abs(Number(v)) || 0,
    z.number().finite().nonnegative().nullable().optional()
  ),
  mae: z.preprocess(
    (v) => v === null ? null : v === void 0 ? void 0 : Math.abs(Number(v)) || 0,
    z.number().finite().nonnegative().nullable().optional()
  ),
  openedAt: z.number().finite(),
  filledAt: z.number().finite().optional(),
  closedAt: z.number().finite().optional(),
  cancelledAt: z.number().finite().optional(),
  manualCloseAt: z.number().finite().optional(),
  manualClosePrice: z.number().finite().optional(),
  slModifiedAt: z.number().finite().optional(),
  isImportedTrade: z.boolean().optional(),
  historicalExitPrice: z.number().finite().optional(),
  historicalClosedAt: z.number().finite().optional(),
  historicalPnl: z.number().finite().optional(),
  historicalExitReason: ExitReasonSchema.optional(),
  journalContent: z.string().max(64e3).optional(),
  journalImages: z.array(z.string()).max(25).optional(),
  setup: z.string().max(120).nullable().optional(),
  rating: z.number().min(0).max(5).optional(),
  psychCheck: z.preprocess(
    (v) => {
      if (v === null || v === void 0 || v === "") return void 0;
      if (typeof v === "string") return { feeling: v.trim().slice(0, 240) };
      return v;
    },
    OrderPsychCheckSchema.optional()
  ),
  journalEmotion: z.string().optional(),
  journalSetup: z.string().optional(),
  journalExecution: z.string().optional(),
  journalLesson: z.string().optional(),
  journalRating: z.number().min(0).max(5).optional(),
  journalNotes: z.string().optional()
}).passthrough();
var TicketDefaultsSchema = z.object({
  orderSide: OrderSideSchema.catch("BUY"),
  orderType: OrderTypeSchema.catch("MARKET"),
  riskPercent: z.number().finite().min(0.05).max(50).catch(1),
  slDistancePct: z.number().finite().min(0.01).max(25).catch(0.3),
  rrTarget: z.number().finite().min(0.1).max(50).catch(2),
  spread: z.number().finite().min(0).max(1e4).catch(0),
  commission: z.number().finite().min(0).max(1e4).catch(0)
});
var CandleBarSchema = z.object({
  timestamp: z.number().finite().positive(),
  open: z.number().finite().positive(),
  high: z.number().finite().positive(),
  low: z.number().finite().positive(),
  close: z.number().finite().positive(),
  volume: z.number().finite().nonnegative().default(0)
});
var OrderIntentInputSchema = z.object({
  symbol: z.string().min(1, "Ativo inv\xE1lido"),
  side: OrderSideSchema,
  orderType: OrderTypeSchema,
  bid: z.number().finite().positive("Sem cota\xE7\xE3o ativa no gr\xE1fico"),
  requestedPrice: z.number().finite().positive("Pre\xE7o de entrada deve ser maior que zero").nullable().optional(),
  balance: z.number().finite().positive("Saldo da conta deve ser positivo"),
  riskPercent: z.number().finite().min(0.05, "Risco m\xEDnimo \xE9 0.05%").max(50, "Risco m\xE1ximo permitido por opera\xE7\xE3o \xE9 50%"),
  slDistancePct: z.number().finite().min(0.01, "Dist\xE2ncia de Stop m\xEDnima \xE9 0.01%").max(25, "Dist\xE2ncia de Stop m\xE1xima \xE9 25%"),
  rrTarget: z.number().finite().min(0.1, "R:R m\xEDnimo \xE9 0.1").max(50, "R:R m\xE1ximo \xE9 50"),
  spread: z.number().finite().min(0, "Spread n\xE3o pode ser negativo").default(0),
  commission: z.number().finite().min(0, "Comiss\xE3o n\xE3o pode ser negativa").default(0),
  decimals: z.number().int().min(0).max(8).default(2)
});
function computeOrdersSignature(orders) {
  if (!Array.isArray(orders) || orders.length === 0) return "empty";
  let out = `${orders.length}#`;
  for (let i = 0; i < orders.length; i++) {
    const o = orders[i];
    if (!o) continue;
    out += `${o.id}:${o.status}:${o.orderType}:${o.entryPrice}:${o.stopLoss}:${o.takeProfit}:${o.lots}:${o.pnl}:${o.filledAt ?? ""}:${o.closedAt ?? ""}:${o.rating ?? ""}:${o.setup ?? ""}:${o.psychCheck?.followingPlan ?? ""}:${o.psychCheck?.feeling ?? ""}:${o.journalContent ?? ""}|`;
  }
  return out;
}

// tests/orderPreviewAndTagging.spec.ts
test("inferPendingOrderTypeFromEntry and applyPreviewEntryDrag classify LIMIT vs STOP and recalculate SL/TP", () => {
  assert.equal(inferPendingOrderTypeFromEntry(2660, 2650, "BUY"), "STOP");
  assert.equal(inferPendingOrderTypeFromEntry(2640, 2650, "BUY"), "LIMIT");
  assert.equal(inferPendingOrderTypeFromEntry(2640, 2650, "SELL"), "STOP");
  assert.equal(inferPendingOrderTypeFromEntry(2660, 2650, "SELL"), "LIMIT");
  const buyStop = applyPreviewEntryDrag({
    nextEntryPrice: 2e3,
    orderType: "MARKET",
    orderSide: "BUY",
    referencePrice: 1990,
    slDistancePct: 1,
    rrTarget: 2
  });
  assert.equal(buyStop.valid, true);
  assert.equal(buyStop.orderType, "STOP");
  assert.equal(buyStop.limitEntryPrice, 2e3);
  assert.equal(buyStop.stopLoss, 1980);
  assert.equal(buyStop.takeProfit, 2040);
  const buyLimit = applyPreviewEntryDrag({
    nextEntryPrice: 2e3,
    orderType: "STOP",
    orderSide: "BUY",
    referencePrice: 2010,
    slDistancePct: 1,
    rrTarget: 3
  });
  assert.equal(buyLimit.valid, true);
  assert.equal(buyLimit.orderType, "LIMIT");
  assert.equal(buyLimit.stopLoss, 1980);
  assert.equal(buyLimit.takeProfit, 2060);
  const sellStop = applyPreviewEntryDrag({
    nextEntryPrice: 1e3,
    orderType: "MARKET",
    orderSide: "SELL",
    referencePrice: 1010,
    slDistancePct: 1,
    rrTarget: 2
  });
  assert.equal(sellStop.valid, true);
  assert.equal(sellStop.orderType, "STOP");
  assert.equal(sellStop.stopLoss, 1010);
  assert.equal(sellStop.takeProfit, 980);
  const sellLimit = applyPreviewEntryDrag({
    nextEntryPrice: 1e3,
    orderType: "MARKET",
    orderSide: "SELL",
    referencePrice: 995,
    slDistancePct: 2,
    rrTarget: 2.5
  });
  assert.equal(sellLimit.valid, true);
  assert.equal(sellLimit.orderType, "LIMIT");
  assert.equal(sellLimit.stopLoss, 1020);
  assert.equal(sellLimit.takeProfit, 950);
  assert.equal(
    applyPreviewEntryDrag({
      nextEntryPrice: 0,
      orderType: "LIMIT",
      orderSide: "BUY",
      referencePrice: 2e3,
      slDistancePct: 1,
      rrTarget: 2
    }).valid,
    false
  );
  assert.equal(
    applyPreviewEntryDrag({
      nextEntryPrice: -50,
      orderType: "LIMIT",
      orderSide: "SELL",
      referencePrice: 2e3,
      slDistancePct: 1,
      rrTarget: 2
    }).valid,
    false
  );
});
test("applyPreviewSlDrag validates side constraints and recalculates slDistancePct", () => {
  const validBuy = applyPreviewSlDrag({
    nextSlPrice: 1990,
    entryPrice: 2e3,
    orderSide: "BUY"
  });
  assert.equal(validBuy.valid, true);
  assert.equal(validBuy.slDistancePct, 0.5);
  assert.equal(validBuy.stopLoss, 1990);
  const validSell = applyPreviewSlDrag({
    nextSlPrice: 1020,
    entryPrice: 1e3,
    orderSide: "SELL"
  });
  assert.equal(validSell.valid, true);
  assert.equal(validSell.slDistancePct, 2);
  assert.equal(validSell.stopLoss, 1020);
  assert.equal(
    applyPreviewSlDrag({
      nextSlPrice: 2005,
      entryPrice: 2e3,
      orderSide: "BUY"
    }).valid,
    false
  );
  assert.equal(
    applyPreviewSlDrag({
      nextSlPrice: 2e3,
      entryPrice: 2e3,
      orderSide: "BUY"
    }).valid,
    false
  );
  assert.equal(
    applyPreviewSlDrag({
      nextSlPrice: 995,
      entryPrice: 1e3,
      orderSide: "SELL"
    }).valid,
    false
  );
});
test("applyPreviewTpDrag validates side constraints and recalculates rrTarget", () => {
  const validBuy = applyPreviewTpDrag({
    nextTpPrice: 2030,
    entryPrice: 2e3,
    stopLoss: 1990,
    orderSide: "BUY"
  });
  assert.equal(validBuy.valid, true);
  assert.equal(validBuy.rrTarget, 3);
  assert.equal(validBuy.takeProfit, 2030);
  const validSell = applyPreviewTpDrag({
    nextTpPrice: 960,
    entryPrice: 1e3,
    stopLoss: 1020,
    orderSide: "SELL"
  });
  assert.equal(validSell.valid, true);
  assert.equal(validSell.rrTarget, 2);
  assert.equal(validSell.takeProfit, 960);
  assert.equal(
    applyPreviewTpDrag({
      nextTpPrice: 1995,
      entryPrice: 2e3,
      stopLoss: 1990,
      orderSide: "BUY"
    }).valid,
    false
  );
  assert.equal(
    applyPreviewTpDrag({
      nextTpPrice: 1005,
      entryPrice: 1e3,
      stopLoss: 1020,
      orderSide: "SELL"
    }).valid,
    false
  );
});
test("applyOrderQuickTagPatch updates order immutably and computeOrdersSignature reflects tag edits", () => {
  const baseOrder = {
    id: "ord-quick-tag-1",
    symbol: "XAUUSD",
    side: "BUY",
    orderType: "LIMIT",
    entryPrice: 2650,
    stopLoss: 2640,
    takeProfit: 2680,
    lots: 0.25,
    riskAmount: 250,
    rrRatio: 3,
    status: "WIN",
    pnl: 750,
    openedAt: 17e11,
    closedAt: 17000036e5
  };
  const sigBase = computeOrdersSignature([baseOrder]);
  const rated = applyOrderQuickTagPatch(baseOrder, { rating: 4.7 });
  assert.notEqual(rated, baseOrder);
  assert.equal(baseOrder.rating, void 0);
  assert.equal(rated.rating, 5);
  const sigRated = computeOrdersSignature([rated]);
  assert.notEqual(sigRated, sigBase);
  const withSetup = applyOrderQuickTagPatch(rated, { setup: "  London Sweep  " });
  assert.equal(withSetup.setup, "London Sweep");
  const sigSetup = computeOrdersSignature([withSetup]);
  assert.notEqual(sigSetup, sigRated);
  const withPsych = applyOrderQuickTagPatch(withSetup, {
    psychCheck: {
      feeling: "Calmo",
      followingPlan: "Sim",
      entryDriver: "Estrat\xE9gia",
      riskComfort: "Sim"
    }
  });
  assert.deepEqual(withPsych.psychCheck, {
    feeling: "Calmo",
    followingPlan: "Sim",
    entryDriver: "Estrat\xE9gia",
    riskComfort: "Sim"
  });
  const sigPsych = computeOrdersSignature([withPsych]);
  assert.notEqual(sigPsych, sigSetup);
  const withJournal = applyOrderQuickTagPatch(withPsych, {
    journalContent: "Entrada confirmada apos MSS M5"
  });
  assert.equal(withJournal.journalContent, "Entrada confirmada apos MSS M5");
  const sigJournal = computeOrdersSignature([withJournal]);
  assert.notEqual(sigJournal, sigPsych);
  const cleared = applyOrderQuickTagPatch(withJournal, {
    rating: null,
    setup: "   "
  });
  assert.equal(cleared.rating, void 0);
  assert.equal(cleared.setup, void 0);
  assert.equal(cleared.journalContent, "Entrada confirmada apos MSS M5");
  assert.equal(cleared.psychCheck?.followingPlan, "Sim");
});
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vdGVzdHMvb3JkZXJQcmV2aWV3QW5kVGFnZ2luZy5zcGVjLnRzIiwgIi4uL3NyYy9jb21wb25lbnRzL2tsaW5lLXJlcGxheS9vcmRlclByZXZpZXdNYXRoLnRzIiwgIi4uL3NyYy9zY2hlbWFzL2JhY2t0ZXN0Q29udHJhY3RzLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdGVzdCBmcm9tICdub2RlOnRlc3QnO1xyXG5pbXBvcnQgYXNzZXJ0IGZyb20gJ25vZGU6YXNzZXJ0L3N0cmljdCc7XHJcbmltcG9ydCB7XHJcbiAgICBpbmZlclBlbmRpbmdPcmRlclR5cGVGcm9tRW50cnksXHJcbiAgICBhcHBseVByZXZpZXdFbnRyeURyYWcsXHJcbiAgICBhcHBseVByZXZpZXdTbERyYWcsXHJcbiAgICBhcHBseVByZXZpZXdUcERyYWcsXHJcbiAgICBhcHBseU9yZGVyUXVpY2tUYWdQYXRjaCxcclxufSBmcm9tICcuLi9zcmMvY29tcG9uZW50cy9rbGluZS1yZXBsYXkvb3JkZXJQcmV2aWV3TWF0aC50cyc7XHJcbmltcG9ydCB7IGNvbXB1dGVPcmRlcnNTaWduYXR1cmUsIHR5cGUgUmVwbGF5T3JkZXIgfSBmcm9tICcuLi9zcmMvc2NoZW1hcy9iYWNrdGVzdENvbnRyYWN0cy50cyc7XHJcblxyXG50ZXN0KCdpbmZlclBlbmRpbmdPcmRlclR5cGVGcm9tRW50cnkgYW5kIGFwcGx5UHJldmlld0VudHJ5RHJhZyBjbGFzc2lmeSBMSU1JVCB2cyBTVE9QIGFuZCByZWNhbGN1bGF0ZSBTTC9UUCcsICgpID0+IHtcclxuICAgIGFzc2VydC5lcXVhbChpbmZlclBlbmRpbmdPcmRlclR5cGVGcm9tRW50cnkoMjY2MCwgMjY1MCwgJ0JVWScpLCAnU1RPUCcpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGluZmVyUGVuZGluZ09yZGVyVHlwZUZyb21FbnRyeSgyNjQwLCAyNjUwLCAnQlVZJyksICdMSU1JVCcpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGluZmVyUGVuZGluZ09yZGVyVHlwZUZyb21FbnRyeSgyNjQwLCAyNjUwLCAnU0VMTCcpLCAnU1RPUCcpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGluZmVyUGVuZGluZ09yZGVyVHlwZUZyb21FbnRyeSgyNjYwLCAyNjUwLCAnU0VMTCcpLCAnTElNSVQnKTtcclxuXHJcbiAgICBjb25zdCBidXlTdG9wID0gYXBwbHlQcmV2aWV3RW50cnlEcmFnKHtcclxuICAgICAgICBuZXh0RW50cnlQcmljZTogMjAwMCxcclxuICAgICAgICBvcmRlclR5cGU6ICdNQVJLRVQnLFxyXG4gICAgICAgIG9yZGVyU2lkZTogJ0JVWScsXHJcbiAgICAgICAgcmVmZXJlbmNlUHJpY2U6IDE5OTAsXHJcbiAgICAgICAgc2xEaXN0YW5jZVBjdDogMSxcclxuICAgICAgICByclRhcmdldDogMixcclxuICAgIH0pO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGJ1eVN0b3AudmFsaWQsIHRydWUpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGJ1eVN0b3Aub3JkZXJUeXBlLCAnU1RPUCcpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGJ1eVN0b3AubGltaXRFbnRyeVByaWNlLCAyMDAwKTtcclxuICAgIGFzc2VydC5lcXVhbChidXlTdG9wLnN0b3BMb3NzLCAxOTgwKTtcclxuICAgIGFzc2VydC5lcXVhbChidXlTdG9wLnRha2VQcm9maXQsIDIwNDApO1xyXG5cclxuICAgIGNvbnN0IGJ1eUxpbWl0ID0gYXBwbHlQcmV2aWV3RW50cnlEcmFnKHtcclxuICAgICAgICBuZXh0RW50cnlQcmljZTogMjAwMCxcclxuICAgICAgICBvcmRlclR5cGU6ICdTVE9QJyxcclxuICAgICAgICBvcmRlclNpZGU6ICdCVVknLFxyXG4gICAgICAgIHJlZmVyZW5jZVByaWNlOiAyMDEwLFxyXG4gICAgICAgIHNsRGlzdGFuY2VQY3Q6IDEsXHJcbiAgICAgICAgcnJUYXJnZXQ6IDMsXHJcbiAgICB9KTtcclxuICAgIGFzc2VydC5lcXVhbChidXlMaW1pdC52YWxpZCwgdHJ1ZSk7XHJcbiAgICBhc3NlcnQuZXF1YWwoYnV5TGltaXQub3JkZXJUeXBlLCAnTElNSVQnKTtcclxuICAgIGFzc2VydC5lcXVhbChidXlMaW1pdC5zdG9wTG9zcywgMTk4MCk7XHJcbiAgICBhc3NlcnQuZXF1YWwoYnV5TGltaXQudGFrZVByb2ZpdCwgMjA2MCk7XHJcblxyXG4gICAgY29uc3Qgc2VsbFN0b3AgPSBhcHBseVByZXZpZXdFbnRyeURyYWcoe1xyXG4gICAgICAgIG5leHRFbnRyeVByaWNlOiAxMDAwLFxyXG4gICAgICAgIG9yZGVyVHlwZTogJ01BUktFVCcsXHJcbiAgICAgICAgb3JkZXJTaWRlOiAnU0VMTCcsXHJcbiAgICAgICAgcmVmZXJlbmNlUHJpY2U6IDEwMTAsXHJcbiAgICAgICAgc2xEaXN0YW5jZVBjdDogMSxcclxuICAgICAgICByclRhcmdldDogMixcclxuICAgIH0pO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHNlbGxTdG9wLnZhbGlkLCB0cnVlKTtcclxuICAgIGFzc2VydC5lcXVhbChzZWxsU3RvcC5vcmRlclR5cGUsICdTVE9QJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwoc2VsbFN0b3Auc3RvcExvc3MsIDEwMTApO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHNlbGxTdG9wLnRha2VQcm9maXQsIDk4MCk7XHJcblxyXG4gICAgY29uc3Qgc2VsbExpbWl0ID0gYXBwbHlQcmV2aWV3RW50cnlEcmFnKHtcclxuICAgICAgICBuZXh0RW50cnlQcmljZTogMTAwMCxcclxuICAgICAgICBvcmRlclR5cGU6ICdNQVJLRVQnLFxyXG4gICAgICAgIG9yZGVyU2lkZTogJ1NFTEwnLFxyXG4gICAgICAgIHJlZmVyZW5jZVByaWNlOiA5OTUsXHJcbiAgICAgICAgc2xEaXN0YW5jZVBjdDogMixcclxuICAgICAgICByclRhcmdldDogMi41LFxyXG4gICAgfSk7XHJcbiAgICBhc3NlcnQuZXF1YWwoc2VsbExpbWl0LnZhbGlkLCB0cnVlKTtcclxuICAgIGFzc2VydC5lcXVhbChzZWxsTGltaXQub3JkZXJUeXBlLCAnTElNSVQnKTtcclxuICAgIGFzc2VydC5lcXVhbChzZWxsTGltaXQuc3RvcExvc3MsIDEwMjApO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHNlbGxMaW1pdC50YWtlUHJvZml0LCA5NTApO1xyXG5cclxuICAgIGFzc2VydC5lcXVhbChcclxuICAgICAgICBhcHBseVByZXZpZXdFbnRyeURyYWcoe1xyXG4gICAgICAgICAgICBuZXh0RW50cnlQcmljZTogMCxcclxuICAgICAgICAgICAgb3JkZXJUeXBlOiAnTElNSVQnLFxyXG4gICAgICAgICAgICBvcmRlclNpZGU6ICdCVVknLFxyXG4gICAgICAgICAgICByZWZlcmVuY2VQcmljZTogMjAwMCxcclxuICAgICAgICAgICAgc2xEaXN0YW5jZVBjdDogMSxcclxuICAgICAgICAgICAgcnJUYXJnZXQ6IDIsXHJcbiAgICAgICAgfSkudmFsaWQsXHJcbiAgICAgICAgZmFsc2VcclxuICAgICk7XHJcbiAgICBhc3NlcnQuZXF1YWwoXHJcbiAgICAgICAgYXBwbHlQcmV2aWV3RW50cnlEcmFnKHtcclxuICAgICAgICAgICAgbmV4dEVudHJ5UHJpY2U6IC01MCxcclxuICAgICAgICAgICAgb3JkZXJUeXBlOiAnTElNSVQnLFxyXG4gICAgICAgICAgICBvcmRlclNpZGU6ICdTRUxMJyxcclxuICAgICAgICAgICAgcmVmZXJlbmNlUHJpY2U6IDIwMDAsXHJcbiAgICAgICAgICAgIHNsRGlzdGFuY2VQY3Q6IDEsXHJcbiAgICAgICAgICAgIHJyVGFyZ2V0OiAyLFxyXG4gICAgICAgIH0pLnZhbGlkLFxyXG4gICAgICAgIGZhbHNlXHJcbiAgICApO1xyXG59KTtcclxuXHJcbnRlc3QoJ2FwcGx5UHJldmlld1NsRHJhZyB2YWxpZGF0ZXMgc2lkZSBjb25zdHJhaW50cyBhbmQgcmVjYWxjdWxhdGVzIHNsRGlzdGFuY2VQY3QnLCAoKSA9PiB7XHJcbiAgICBjb25zdCB2YWxpZEJ1eSA9IGFwcGx5UHJldmlld1NsRHJhZyh7XHJcbiAgICAgICAgbmV4dFNsUHJpY2U6IDE5OTAsXHJcbiAgICAgICAgZW50cnlQcmljZTogMjAwMCxcclxuICAgICAgICBvcmRlclNpZGU6ICdCVVknLFxyXG4gICAgfSk7XHJcbiAgICBhc3NlcnQuZXF1YWwodmFsaWRCdXkudmFsaWQsIHRydWUpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHZhbGlkQnV5LnNsRGlzdGFuY2VQY3QsIDAuNSk7XHJcbiAgICBhc3NlcnQuZXF1YWwodmFsaWRCdXkuc3RvcExvc3MsIDE5OTApO1xyXG5cclxuICAgIGNvbnN0IHZhbGlkU2VsbCA9IGFwcGx5UHJldmlld1NsRHJhZyh7XHJcbiAgICAgICAgbmV4dFNsUHJpY2U6IDEwMjAsXHJcbiAgICAgICAgZW50cnlQcmljZTogMTAwMCxcclxuICAgICAgICBvcmRlclNpZGU6ICdTRUxMJyxcclxuICAgIH0pO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHZhbGlkU2VsbC52YWxpZCwgdHJ1ZSk7XHJcbiAgICBhc3NlcnQuZXF1YWwodmFsaWRTZWxsLnNsRGlzdGFuY2VQY3QsIDIpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHZhbGlkU2VsbC5zdG9wTG9zcywgMTAyMCk7XHJcblxyXG4gICAgYXNzZXJ0LmVxdWFsKFxyXG4gICAgICAgIGFwcGx5UHJldmlld1NsRHJhZyh7XHJcbiAgICAgICAgICAgIG5leHRTbFByaWNlOiAyMDA1LFxyXG4gICAgICAgICAgICBlbnRyeVByaWNlOiAyMDAwLFxyXG4gICAgICAgICAgICBvcmRlclNpZGU6ICdCVVknLFxyXG4gICAgICAgIH0pLnZhbGlkLFxyXG4gICAgICAgIGZhbHNlXHJcbiAgICApO1xyXG4gICAgYXNzZXJ0LmVxdWFsKFxyXG4gICAgICAgIGFwcGx5UHJldmlld1NsRHJhZyh7XHJcbiAgICAgICAgICAgIG5leHRTbFByaWNlOiAyMDAwLFxyXG4gICAgICAgICAgICBlbnRyeVByaWNlOiAyMDAwLFxyXG4gICAgICAgICAgICBvcmRlclNpZGU6ICdCVVknLFxyXG4gICAgICAgIH0pLnZhbGlkLFxyXG4gICAgICAgIGZhbHNlXHJcbiAgICApO1xyXG4gICAgYXNzZXJ0LmVxdWFsKFxyXG4gICAgICAgIGFwcGx5UHJldmlld1NsRHJhZyh7XHJcbiAgICAgICAgICAgIG5leHRTbFByaWNlOiA5OTUsXHJcbiAgICAgICAgICAgIGVudHJ5UHJpY2U6IDEwMDAsXHJcbiAgICAgICAgICAgIG9yZGVyU2lkZTogJ1NFTEwnLFxyXG4gICAgICAgIH0pLnZhbGlkLFxyXG4gICAgICAgIGZhbHNlXHJcbiAgICApO1xyXG59KTtcclxuXHJcbnRlc3QoJ2FwcGx5UHJldmlld1RwRHJhZyB2YWxpZGF0ZXMgc2lkZSBjb25zdHJhaW50cyBhbmQgcmVjYWxjdWxhdGVzIHJyVGFyZ2V0JywgKCkgPT4ge1xyXG4gICAgY29uc3QgdmFsaWRCdXkgPSBhcHBseVByZXZpZXdUcERyYWcoe1xyXG4gICAgICAgIG5leHRUcFByaWNlOiAyMDMwLFxyXG4gICAgICAgIGVudHJ5UHJpY2U6IDIwMDAsXHJcbiAgICAgICAgc3RvcExvc3M6IDE5OTAsXHJcbiAgICAgICAgb3JkZXJTaWRlOiAnQlVZJyxcclxuICAgIH0pO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHZhbGlkQnV5LnZhbGlkLCB0cnVlKTtcclxuICAgIGFzc2VydC5lcXVhbCh2YWxpZEJ1eS5yclRhcmdldCwgMyk7XHJcbiAgICBhc3NlcnQuZXF1YWwodmFsaWRCdXkudGFrZVByb2ZpdCwgMjAzMCk7XHJcblxyXG4gICAgY29uc3QgdmFsaWRTZWxsID0gYXBwbHlQcmV2aWV3VHBEcmFnKHtcclxuICAgICAgICBuZXh0VHBQcmljZTogOTYwLFxyXG4gICAgICAgIGVudHJ5UHJpY2U6IDEwMDAsXHJcbiAgICAgICAgc3RvcExvc3M6IDEwMjAsXHJcbiAgICAgICAgb3JkZXJTaWRlOiAnU0VMTCcsXHJcbiAgICB9KTtcclxuICAgIGFzc2VydC5lcXVhbCh2YWxpZFNlbGwudmFsaWQsIHRydWUpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHZhbGlkU2VsbC5yclRhcmdldCwgMik7XHJcbiAgICBhc3NlcnQuZXF1YWwodmFsaWRTZWxsLnRha2VQcm9maXQsIDk2MCk7XHJcblxyXG4gICAgYXNzZXJ0LmVxdWFsKFxyXG4gICAgICAgIGFwcGx5UHJldmlld1RwRHJhZyh7XHJcbiAgICAgICAgICAgIG5leHRUcFByaWNlOiAxOTk1LFxyXG4gICAgICAgICAgICBlbnRyeVByaWNlOiAyMDAwLFxyXG4gICAgICAgICAgICBzdG9wTG9zczogMTk5MCxcclxuICAgICAgICAgICAgb3JkZXJTaWRlOiAnQlVZJyxcclxuICAgICAgICB9KS52YWxpZCxcclxuICAgICAgICBmYWxzZVxyXG4gICAgKTtcclxuICAgIGFzc2VydC5lcXVhbChcclxuICAgICAgICBhcHBseVByZXZpZXdUcERyYWcoe1xyXG4gICAgICAgICAgICBuZXh0VHBQcmljZTogMTAwNSxcclxuICAgICAgICAgICAgZW50cnlQcmljZTogMTAwMCxcclxuICAgICAgICAgICAgc3RvcExvc3M6IDEwMjAsXHJcbiAgICAgICAgICAgIG9yZGVyU2lkZTogJ1NFTEwnLFxyXG4gICAgICAgIH0pLnZhbGlkLFxyXG4gICAgICAgIGZhbHNlXHJcbiAgICApO1xyXG59KTtcclxuXHJcbnRlc3QoJ2FwcGx5T3JkZXJRdWlja1RhZ1BhdGNoIHVwZGF0ZXMgb3JkZXIgaW1tdXRhYmx5IGFuZCBjb21wdXRlT3JkZXJzU2lnbmF0dXJlIHJlZmxlY3RzIHRhZyBlZGl0cycsICgpID0+IHtcclxuICAgIGNvbnN0IGJhc2VPcmRlcjogUmVwbGF5T3JkZXIgPSB7XHJcbiAgICAgICAgaWQ6ICdvcmQtcXVpY2stdGFnLTEnLFxyXG4gICAgICAgIHN5bWJvbDogJ1hBVVVTRCcsXHJcbiAgICAgICAgc2lkZTogJ0JVWScsXHJcbiAgICAgICAgb3JkZXJUeXBlOiAnTElNSVQnLFxyXG4gICAgICAgIGVudHJ5UHJpY2U6IDI2NTAsXHJcbiAgICAgICAgc3RvcExvc3M6IDI2NDAsXHJcbiAgICAgICAgdGFrZVByb2ZpdDogMjY4MCxcclxuICAgICAgICBsb3RzOiAwLjI1LFxyXG4gICAgICAgIHJpc2tBbW91bnQ6IDI1MCxcclxuICAgICAgICByclJhdGlvOiAzLFxyXG4gICAgICAgIHN0YXR1czogJ1dJTicsXHJcbiAgICAgICAgcG5sOiA3NTAsXHJcbiAgICAgICAgb3BlbmVkQXQ6IDE3MDAwMDAwMDAwMDAsXHJcbiAgICAgICAgY2xvc2VkQXQ6IDE3MDAwMDM2MDAwMDAsXHJcbiAgICB9O1xyXG5cclxuICAgIGNvbnN0IHNpZ0Jhc2UgPSBjb21wdXRlT3JkZXJzU2lnbmF0dXJlKFtiYXNlT3JkZXJdKTtcclxuXHJcbiAgICBjb25zdCByYXRlZCA9IGFwcGx5T3JkZXJRdWlja1RhZ1BhdGNoKGJhc2VPcmRlciwgeyByYXRpbmc6IDQuNyB9KTtcclxuICAgIGFzc2VydC5ub3RFcXVhbChyYXRlZCwgYmFzZU9yZGVyKTtcclxuICAgIGFzc2VydC5lcXVhbChiYXNlT3JkZXIucmF0aW5nLCB1bmRlZmluZWQpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHJhdGVkLnJhdGluZywgNSk7XHJcbiAgICBjb25zdCBzaWdSYXRlZCA9IGNvbXB1dGVPcmRlcnNTaWduYXR1cmUoW3JhdGVkXSk7XHJcbiAgICBhc3NlcnQubm90RXF1YWwoc2lnUmF0ZWQsIHNpZ0Jhc2UpO1xyXG5cclxuICAgIGNvbnN0IHdpdGhTZXR1cCA9IGFwcGx5T3JkZXJRdWlja1RhZ1BhdGNoKHJhdGVkLCB7IHNldHVwOiAnICBMb25kb24gU3dlZXAgICcgfSk7XHJcbiAgICBhc3NlcnQuZXF1YWwod2l0aFNldHVwLnNldHVwLCAnTG9uZG9uIFN3ZWVwJyk7XHJcbiAgICBjb25zdCBzaWdTZXR1cCA9IGNvbXB1dGVPcmRlcnNTaWduYXR1cmUoW3dpdGhTZXR1cF0pO1xyXG4gICAgYXNzZXJ0Lm5vdEVxdWFsKHNpZ1NldHVwLCBzaWdSYXRlZCk7XHJcblxyXG4gICAgY29uc3Qgd2l0aFBzeWNoID0gYXBwbHlPcmRlclF1aWNrVGFnUGF0Y2god2l0aFNldHVwLCB7XHJcbiAgICAgICAgcHN5Y2hDaGVjazoge1xyXG4gICAgICAgICAgICBmZWVsaW5nOiAnQ2FsbW8nLFxyXG4gICAgICAgICAgICBmb2xsb3dpbmdQbGFuOiAnU2ltJyxcclxuICAgICAgICAgICAgZW50cnlEcml2ZXI6ICdFc3RyYXRcdTAwRTlnaWEnLFxyXG4gICAgICAgICAgICByaXNrQ29tZm9ydDogJ1NpbScsXHJcbiAgICAgICAgfSxcclxuICAgIH0pO1xyXG4gICAgYXNzZXJ0LmRlZXBFcXVhbCh3aXRoUHN5Y2gucHN5Y2hDaGVjaywge1xyXG4gICAgICAgIGZlZWxpbmc6ICdDYWxtbycsXHJcbiAgICAgICAgZm9sbG93aW5nUGxhbjogJ1NpbScsXHJcbiAgICAgICAgZW50cnlEcml2ZXI6ICdFc3RyYXRcdTAwRTlnaWEnLFxyXG4gICAgICAgIHJpc2tDb21mb3J0OiAnU2ltJyxcclxuICAgIH0pO1xyXG4gICAgY29uc3Qgc2lnUHN5Y2ggPSBjb21wdXRlT3JkZXJzU2lnbmF0dXJlKFt3aXRoUHN5Y2hdKTtcclxuICAgIGFzc2VydC5ub3RFcXVhbChzaWdQc3ljaCwgc2lnU2V0dXApO1xyXG5cclxuICAgIGNvbnN0IHdpdGhKb3VybmFsID0gYXBwbHlPcmRlclF1aWNrVGFnUGF0Y2god2l0aFBzeWNoLCB7XHJcbiAgICAgICAgam91cm5hbENvbnRlbnQ6ICdFbnRyYWRhIGNvbmZpcm1hZGEgYXBvcyBNU1MgTTUnLFxyXG4gICAgfSk7XHJcbiAgICBhc3NlcnQuZXF1YWwod2l0aEpvdXJuYWwuam91cm5hbENvbnRlbnQsICdFbnRyYWRhIGNvbmZpcm1hZGEgYXBvcyBNU1MgTTUnKTtcclxuICAgIGNvbnN0IHNpZ0pvdXJuYWwgPSBjb21wdXRlT3JkZXJzU2lnbmF0dXJlKFt3aXRoSm91cm5hbF0pO1xyXG4gICAgYXNzZXJ0Lm5vdEVxdWFsKHNpZ0pvdXJuYWwsIHNpZ1BzeWNoKTtcclxuXHJcbiAgICBjb25zdCBjbGVhcmVkID0gYXBwbHlPcmRlclF1aWNrVGFnUGF0Y2god2l0aEpvdXJuYWwsIHtcclxuICAgICAgICByYXRpbmc6IG51bGwsXHJcbiAgICAgICAgc2V0dXA6ICcgICAnLFxyXG4gICAgfSk7XHJcbiAgICBhc3NlcnQuZXF1YWwoY2xlYXJlZC5yYXRpbmcsIHVuZGVmaW5lZCk7XHJcbiAgICBhc3NlcnQuZXF1YWwoY2xlYXJlZC5zZXR1cCwgdW5kZWZpbmVkKTtcclxuICAgIGFzc2VydC5lcXVhbChjbGVhcmVkLmpvdXJuYWxDb250ZW50LCAnRW50cmFkYSBjb25maXJtYWRhIGFwb3MgTVNTIE01Jyk7XHJcbiAgICBhc3NlcnQuZXF1YWwoY2xlYXJlZC5wc3ljaENoZWNrPy5mb2xsb3dpbmdQbGFuLCAnU2ltJyk7XHJcbn0pO1xyXG4iLCAiaW1wb3J0IHR5cGUgeyBSZXBsYXlPcmRlciB9IGZyb20gJy4uLy4uL3NjaGVtYXMvYmFja3Rlc3RDb250cmFjdHMnO1xyXG5cclxuZXhwb3J0IGludGVyZmFjZSBQcmV2aWV3RW50cnlEcmFnUmVzdWx0IHtcclxuICAgIHZhbGlkOiBib29sZWFuO1xyXG4gICAgbGltaXRFbnRyeVByaWNlPzogbnVtYmVyO1xyXG4gICAgb3JkZXJUeXBlPzogJ0xJTUlUJyB8ICdTVE9QJztcclxuICAgIHN0b3BMb3NzPzogbnVtYmVyO1xyXG4gICAgdGFrZVByb2ZpdD86IG51bWJlcjtcclxuICAgIHJlYXNvbj86IHN0cmluZztcclxufVxyXG5cclxuZXhwb3J0IGludGVyZmFjZSBQcmV2aWV3U2xEcmFnUmVzdWx0IHtcclxuICAgIHZhbGlkOiBib29sZWFuO1xyXG4gICAgc2xEaXN0YW5jZVBjdD86IG51bWJlcjtcclxuICAgIHN0b3BMb3NzPzogbnVtYmVyO1xyXG4gICAgcmVhc29uPzogc3RyaW5nO1xyXG59XHJcblxyXG5leHBvcnQgaW50ZXJmYWNlIFByZXZpZXdUcERyYWdSZXN1bHQge1xyXG4gICAgdmFsaWQ6IGJvb2xlYW47XHJcbiAgICByclRhcmdldD86IG51bWJlcjtcclxuICAgIHRha2VQcm9maXQ/OiBudW1iZXI7XHJcbiAgICByZWFzb24/OiBzdHJpbmc7XHJcbn1cclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgT3JkZXJRdWlja1RhZ1BhdGNoIHtcclxuICAgIHJhdGluZz86IG51bWJlciB8IG51bGw7XHJcbiAgICBzZXR1cD86IHN0cmluZztcclxuICAgIGpvdXJuYWxDb250ZW50Pzogc3RyaW5nO1xyXG4gICAgcHN5Y2hDaGVjaz86IFJlcGxheU9yZGVyWydwc3ljaENoZWNrJ107XHJcbn1cclxuXHJcbmV4cG9ydCBmdW5jdGlvbiBpbmZlclBlbmRpbmdPcmRlclR5cGVGcm9tRW50cnkoXHJcbiAgICBuZXh0RW50cnlQcmljZTogbnVtYmVyLFxyXG4gICAgcmVmZXJlbmNlUHJpY2U6IG51bWJlcixcclxuICAgIG9yZGVyU2lkZTogJ0JVWScgfCAnU0VMTCdcclxuKTogJ0xJTUlUJyB8ICdTVE9QJyB7XHJcbiAgICBpZiAoIU51bWJlci5pc0Zpbml0ZShyZWZlcmVuY2VQcmljZSkgfHwgcmVmZXJlbmNlUHJpY2UgPD0gMCkge1xyXG4gICAgICAgIHJldHVybiAnTElNSVQnO1xyXG4gICAgfVxyXG4gICAgaWYgKG9yZGVyU2lkZSA9PT0gJ0JVWScpIHtcclxuICAgICAgICByZXR1cm4gbmV4dEVudHJ5UHJpY2UgPiByZWZlcmVuY2VQcmljZSA/ICdTVE9QJyA6ICdMSU1JVCc7XHJcbiAgICB9XHJcbiAgICByZXR1cm4gbmV4dEVudHJ5UHJpY2UgPCByZWZlcmVuY2VQcmljZSA/ICdTVE9QJyA6ICdMSU1JVCc7XHJcbn1cclxuXHJcbmV4cG9ydCBmdW5jdGlvbiBhcHBseVByZXZpZXdFbnRyeURyYWcocGFyYW1zOiB7XHJcbiAgICBuZXh0RW50cnlQcmljZTogbnVtYmVyO1xyXG4gICAgb3JkZXJUeXBlOiAnTUFSS0VUJyB8ICdMSU1JVCcgfCAnU1RPUCc7XHJcbiAgICBvcmRlclNpZGU6ICdCVVknIHwgJ1NFTEwnO1xyXG4gICAgcmVmZXJlbmNlUHJpY2U6IG51bWJlcjtcclxuICAgIHNsRGlzdGFuY2VQY3Q6IG51bWJlcjtcclxuICAgIHJyVGFyZ2V0OiBudW1iZXI7XHJcbn0pOiBQcmV2aWV3RW50cnlEcmFnUmVzdWx0IHtcclxuICAgIGNvbnN0IHsgbmV4dEVudHJ5UHJpY2UsIG9yZGVyVHlwZSwgb3JkZXJTaWRlLCByZWZlcmVuY2VQcmljZSwgc2xEaXN0YW5jZVBjdCwgcnJUYXJnZXQgfSA9IHBhcmFtcztcclxuICAgIGlmICghTnVtYmVyLmlzRmluaXRlKG5leHRFbnRyeVByaWNlKSB8fCBuZXh0RW50cnlQcmljZSA8PSAwKSB7XHJcbiAgICAgICAgcmV0dXJuIHsgdmFsaWQ6IGZhbHNlLCByZWFzb246ICdQcmVcdTAwRTdvIGRlIGVudHJhZGEgaW52XHUwMEUxbGlkbycgfTtcclxuICAgIH1cclxuICAgIGNvbnN0IHNhZmVTbFBjdCA9IE51bWJlci5pc0Zpbml0ZShzbERpc3RhbmNlUGN0KSAmJiBzbERpc3RhbmNlUGN0ID4gMCA/IHNsRGlzdGFuY2VQY3QgOiAwLjM1O1xyXG4gICAgY29uc3Qgc2FmZVJyID0gTnVtYmVyLmlzRmluaXRlKHJyVGFyZ2V0KSAmJiByclRhcmdldCA+IDAgPyByclRhcmdldCA6IDIuMDtcclxuXHJcbiAgICBjb25zdCByZXNvbHZlZE9yZGVyVHlwZTogJ0xJTUlUJyB8ICdTVE9QJyA9XHJcbiAgICAgICAgb3JkZXJUeXBlID09PSAnTUFSS0VUJ1xyXG4gICAgICAgICAgICA/IGluZmVyUGVuZGluZ09yZGVyVHlwZUZyb21FbnRyeShuZXh0RW50cnlQcmljZSwgcmVmZXJlbmNlUHJpY2UsIG9yZGVyU2lkZSlcclxuICAgICAgICAgICAgOiBpbmZlclBlbmRpbmdPcmRlclR5cGVGcm9tRW50cnkobmV4dEVudHJ5UHJpY2UsIHJlZmVyZW5jZVByaWNlLCBvcmRlclNpZGUpO1xyXG5cclxuICAgIGNvbnN0IHNsRGlzdGFuY2VBYnMgPSBuZXh0RW50cnlQcmljZSAqIChzYWZlU2xQY3QgLyAxMDApO1xyXG4gICAgY29uc3QgdHBEaXN0YW5jZUFicyA9IHNsRGlzdGFuY2VBYnMgKiBzYWZlUnI7XHJcbiAgICBjb25zdCBzdG9wTG9zcyA9IG9yZGVyU2lkZSA9PT0gJ0JVWScgPyBuZXh0RW50cnlQcmljZSAtIHNsRGlzdGFuY2VBYnMgOiBuZXh0RW50cnlQcmljZSArIHNsRGlzdGFuY2VBYnM7XHJcbiAgICBjb25zdCB0YWtlUHJvZml0ID0gb3JkZXJTaWRlID09PSAnQlVZJyA/IG5leHRFbnRyeVByaWNlICsgdHBEaXN0YW5jZUFicyA6IG5leHRFbnRyeVByaWNlIC0gdHBEaXN0YW5jZUFicztcclxuXHJcbiAgICBpZiAoc3RvcExvc3MgPD0gMCB8fCB0YWtlUHJvZml0IDw9IDApIHtcclxuICAgICAgICByZXR1cm4geyB2YWxpZDogZmFsc2UsIHJlYXNvbjogJ1N0b3AgTG9zcyBvdSBUYWtlIFByb2ZpdCByZXN1bHRvdSBlbSBwcmVcdTAwRTdvIG5cdTAwRTNvIHBvc2l0aXZvJyB9O1xyXG4gICAgfVxyXG5cclxuICAgIHJldHVybiB7XHJcbiAgICAgICAgdmFsaWQ6IHRydWUsXHJcbiAgICAgICAgbGltaXRFbnRyeVByaWNlOiBuZXh0RW50cnlQcmljZSxcclxuICAgICAgICBvcmRlclR5cGU6IHJlc29sdmVkT3JkZXJUeXBlLFxyXG4gICAgICAgIHN0b3BMb3NzLFxyXG4gICAgICAgIHRha2VQcm9maXQsXHJcbiAgICB9O1xyXG59XHJcblxyXG5leHBvcnQgZnVuY3Rpb24gYXBwbHlQcmV2aWV3U2xEcmFnKHBhcmFtczoge1xyXG4gICAgbmV4dFNsUHJpY2U6IG51bWJlcjtcclxuICAgIGVudHJ5UHJpY2U6IG51bWJlcjtcclxuICAgIG9yZGVyU2lkZTogJ0JVWScgfCAnU0VMTCc7XHJcbn0pOiBQcmV2aWV3U2xEcmFnUmVzdWx0IHtcclxuICAgIGNvbnN0IHsgbmV4dFNsUHJpY2UsIGVudHJ5UHJpY2UsIG9yZGVyU2lkZSB9ID0gcGFyYW1zO1xyXG4gICAgaWYgKCFOdW1iZXIuaXNGaW5pdGUobmV4dFNsUHJpY2UpIHx8IG5leHRTbFByaWNlIDw9IDAgfHwgIU51bWJlci5pc0Zpbml0ZShlbnRyeVByaWNlKSB8fCBlbnRyeVByaWNlIDw9IDApIHtcclxuICAgICAgICByZXR1cm4geyB2YWxpZDogZmFsc2UsIHJlYXNvbjogJ1ByZVx1MDBFN28gZGUgU3RvcCBMb3NzIGludlx1MDBFMWxpZG8nIH07XHJcbiAgICB9XHJcblxyXG4gICAgY29uc3QgdmFsaWRTaWRlID0gb3JkZXJTaWRlID09PSAnQlVZJyA/IG5leHRTbFByaWNlIDwgZW50cnlQcmljZSA6IG5leHRTbFByaWNlID4gZW50cnlQcmljZTtcclxuICAgIGlmICghdmFsaWRTaWRlKSB7XHJcbiAgICAgICAgcmV0dXJuIHtcclxuICAgICAgICAgICAgdmFsaWQ6IGZhbHNlLFxyXG4gICAgICAgICAgICByZWFzb246XHJcbiAgICAgICAgICAgICAgICBvcmRlclNpZGUgPT09ICdCVVknXHJcbiAgICAgICAgICAgICAgICAgICAgPyAnU3RvcCBMb3NzIGRlIGNvbXByYSBkZXZlIGZpY2FyIGFiYWl4byBkbyBwcmVcdTAwRTdvIGRlIGVudHJhZGEnXHJcbiAgICAgICAgICAgICAgICAgICAgOiAnU3RvcCBMb3NzIGRlIHZlbmRhIGRldmUgZmljYXIgYWNpbWEgZG8gcHJlXHUwMEU3byBkZSBlbnRyYWRhJyxcclxuICAgICAgICB9O1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IHJhd1BjdCA9IChNYXRoLmFicyhlbnRyeVByaWNlIC0gbmV4dFNsUHJpY2UpIC8gZW50cnlQcmljZSkgKiAxMDA7XHJcbiAgICBjb25zdCBjbGFtcGVkUGN0ID0gTnVtYmVyKE1hdGgubWF4KDAuMDEsIE1hdGgubWluKDI1LCByYXdQY3QpKS50b0ZpeGVkKDQpKTtcclxuICAgIGNvbnN0IGZpbmFsU2wgPVxyXG4gICAgICAgIG9yZGVyU2lkZSA9PT0gJ0JVWSdcclxuICAgICAgICAgICAgPyBlbnRyeVByaWNlICogKDEgLSBjbGFtcGVkUGN0IC8gMTAwKVxyXG4gICAgICAgICAgICA6IGVudHJ5UHJpY2UgKiAoMSArIGNsYW1wZWRQY3QgLyAxMDApO1xyXG5cclxuICAgIHJldHVybiB7XHJcbiAgICAgICAgdmFsaWQ6IHRydWUsXHJcbiAgICAgICAgc2xEaXN0YW5jZVBjdDogY2xhbXBlZFBjdCxcclxuICAgICAgICBzdG9wTG9zczogZmluYWxTbCxcclxuICAgIH07XHJcbn1cclxuXHJcbmV4cG9ydCBmdW5jdGlvbiBhcHBseVByZXZpZXdUcERyYWcocGFyYW1zOiB7XHJcbiAgICBuZXh0VHBQcmljZTogbnVtYmVyO1xyXG4gICAgZW50cnlQcmljZTogbnVtYmVyO1xyXG4gICAgc3RvcExvc3M6IG51bWJlcjtcclxuICAgIG9yZGVyU2lkZTogJ0JVWScgfCAnU0VMTCc7XHJcbn0pOiBQcmV2aWV3VHBEcmFnUmVzdWx0IHtcclxuICAgIGNvbnN0IHsgbmV4dFRwUHJpY2UsIGVudHJ5UHJpY2UsIHN0b3BMb3NzLCBvcmRlclNpZGUgfSA9IHBhcmFtcztcclxuICAgIGlmIChcclxuICAgICAgICAhTnVtYmVyLmlzRmluaXRlKG5leHRUcFByaWNlKSB8fFxyXG4gICAgICAgIG5leHRUcFByaWNlIDw9IDAgfHxcclxuICAgICAgICAhTnVtYmVyLmlzRmluaXRlKGVudHJ5UHJpY2UpIHx8XHJcbiAgICAgICAgZW50cnlQcmljZSA8PSAwIHx8XHJcbiAgICAgICAgIU51bWJlci5pc0Zpbml0ZShzdG9wTG9zcykgfHxcclxuICAgICAgICBzdG9wTG9zcyA8PSAwXHJcbiAgICApIHtcclxuICAgICAgICByZXR1cm4geyB2YWxpZDogZmFsc2UsIHJlYXNvbjogJ1ByZVx1MDBFN28gZGUgVGFrZSBQcm9maXQgaW52XHUwMEUxbGlkbycgfTtcclxuICAgIH1cclxuXHJcbiAgICBjb25zdCB2YWxpZFNpZGUgPSBvcmRlclNpZGUgPT09ICdCVVknID8gbmV4dFRwUHJpY2UgPiBlbnRyeVByaWNlIDogbmV4dFRwUHJpY2UgPCBlbnRyeVByaWNlO1xyXG4gICAgaWYgKCF2YWxpZFNpZGUpIHtcclxuICAgICAgICByZXR1cm4ge1xyXG4gICAgICAgICAgICB2YWxpZDogZmFsc2UsXHJcbiAgICAgICAgICAgIHJlYXNvbjpcclxuICAgICAgICAgICAgICAgIG9yZGVyU2lkZSA9PT0gJ0JVWSdcclxuICAgICAgICAgICAgICAgICAgICA/ICdUYWtlIFByb2ZpdCBkZSBjb21wcmEgZGV2ZSBmaWNhciBhY2ltYSBkbyBwcmVcdTAwRTdvIGRlIGVudHJhZGEnXHJcbiAgICAgICAgICAgICAgICAgICAgOiAnVGFrZSBQcm9maXQgZGUgdmVuZGEgZGV2ZSBmaWNhciBhYmFpeG8gZG8gcHJlXHUwMEU3byBkZSBlbnRyYWRhJyxcclxuICAgICAgICB9O1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IHNsRGlzdGFuY2VBYnMgPSBNYXRoLmFicyhlbnRyeVByaWNlIC0gc3RvcExvc3MpO1xyXG4gICAgaWYgKHNsRGlzdGFuY2VBYnMgPD0gMCkge1xyXG4gICAgICAgIHJldHVybiB7IHZhbGlkOiBmYWxzZSwgcmVhc29uOiAnRGlzdFx1MDBFMm5jaWEgZGUgU3RvcCBMb3NzIHplcm8nIH07XHJcbiAgICB9XHJcblxyXG4gICAgY29uc3QgcmF3UnIgPSBNYXRoLmFicyhuZXh0VHBQcmljZSAtIGVudHJ5UHJpY2UpIC8gc2xEaXN0YW5jZUFicztcclxuICAgIGNvbnN0IGNsYW1wZWRSciA9IE51bWJlcihNYXRoLm1heCgwLjEsIE1hdGgubWluKDI1LCByYXdScikpLnRvRml4ZWQoMikpO1xyXG4gICAgY29uc3QgZmluYWxUcCA9XHJcbiAgICAgICAgb3JkZXJTaWRlID09PSAnQlVZJ1xyXG4gICAgICAgICAgICA/IGVudHJ5UHJpY2UgKyBzbERpc3RhbmNlQWJzICogY2xhbXBlZFJyXHJcbiAgICAgICAgICAgIDogZW50cnlQcmljZSAtIHNsRGlzdGFuY2VBYnMgKiBjbGFtcGVkUnI7XHJcblxyXG4gICAgcmV0dXJuIHtcclxuICAgICAgICB2YWxpZDogdHJ1ZSxcclxuICAgICAgICByclRhcmdldDogY2xhbXBlZFJyLFxyXG4gICAgICAgIHRha2VQcm9maXQ6IGZpbmFsVHAsXHJcbiAgICB9O1xyXG59XHJcblxyXG5leHBvcnQgZnVuY3Rpb24gYXBwbHlPcmRlclF1aWNrVGFnUGF0Y2gob3JkZXI6IFJlcGxheU9yZGVyLCBwYXRjaDogT3JkZXJRdWlja1RhZ1BhdGNoKTogUmVwbGF5T3JkZXIge1xyXG4gICAgY29uc3QgbmV4dFJhdGluZyA9XHJcbiAgICAgICAgcGF0Y2gucmF0aW5nID09PSBudWxsXHJcbiAgICAgICAgICAgID8gdW5kZWZpbmVkXHJcbiAgICAgICAgICAgIDogdHlwZW9mIHBhdGNoLnJhdGluZyA9PT0gJ251bWJlcicgJiYgTnVtYmVyLmlzRmluaXRlKHBhdGNoLnJhdGluZylcclxuICAgICAgICAgICAgICA/IE1hdGgubWF4KDEsIE1hdGgubWluKDUsIE1hdGgucm91bmQocGF0Y2gucmF0aW5nKSkpXHJcbiAgICAgICAgICAgICAgOiBvcmRlci5yYXRpbmc7XHJcblxyXG4gICAgY29uc3QgbmV4dFNldHVwID1cclxuICAgICAgICBwYXRjaC5zZXR1cCAhPT0gdW5kZWZpbmVkXHJcbiAgICAgICAgICAgID8gcGF0Y2guc2V0dXAudHJpbSgpIHx8IHVuZGVmaW5lZFxyXG4gICAgICAgICAgICA6IG9yZGVyLnNldHVwO1xyXG5cclxuICAgIGNvbnN0IG5leHRKb3VybmFsQ29udGVudCA9XHJcbiAgICAgICAgcGF0Y2guam91cm5hbENvbnRlbnQgIT09IHVuZGVmaW5lZFxyXG4gICAgICAgICAgICA/IHBhdGNoLmpvdXJuYWxDb250ZW50XHJcbiAgICAgICAgICAgIDogb3JkZXIuam91cm5hbENvbnRlbnQ7XHJcblxyXG4gICAgY29uc3QgbWVyZ2VkUHN5Y2ggPVxyXG4gICAgICAgIHBhdGNoLnBzeWNoQ2hlY2sgIT09IHVuZGVmaW5lZFxyXG4gICAgICAgICAgICA/IHtcclxuICAgICAgICAgICAgICAgICAgLi4uKG9yZGVyLnBzeWNoQ2hlY2sgfHwge30pLFxyXG4gICAgICAgICAgICAgICAgICAuLi5wYXRjaC5wc3ljaENoZWNrLFxyXG4gICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgOiBvcmRlci5wc3ljaENoZWNrO1xyXG5cclxuICAgIGNvbnN0IGNsZWFuUHN5Y2ggPVxyXG4gICAgICAgIG1lcmdlZFBzeWNoICYmIE9iamVjdC52YWx1ZXMobWVyZ2VkUHN5Y2gpLnNvbWUoKHYpID0+IHYgIT09IHVuZGVmaW5lZClcclxuICAgICAgICAgICAgPyBtZXJnZWRQc3ljaFxyXG4gICAgICAgICAgICA6IHVuZGVmaW5lZDtcclxuXHJcbiAgICByZXR1cm4ge1xyXG4gICAgICAgIC4uLm9yZGVyLFxyXG4gICAgICAgIHJhdGluZzogbmV4dFJhdGluZyxcclxuICAgICAgICBzZXR1cDogbmV4dFNldHVwLFxyXG4gICAgICAgIGpvdXJuYWxDb250ZW50OiBuZXh0Sm91cm5hbENvbnRlbnQsXHJcbiAgICAgICAgcHN5Y2hDaGVjazogY2xlYW5Qc3ljaCxcclxuICAgIH07XHJcbn1cclxuIiwgImltcG9ydCB7IHogfSBmcm9tICd6b2QnO1xyXG5pbXBvcnQgeyBLTGluZURhdGEgfSBmcm9tICdrbGluZWNoYXJ0cyc7XHJcbmltcG9ydCB7IFJlcGxheU9yZGVyIH0gZnJvbSAnLi4vY29tcG9uZW50cy9rbGluZS1yZXBsYXkvdHlwZXMnO1xyXG5leHBvcnQgdHlwZSB7IFJlcGxheU9yZGVyIH07XHJcblxyXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XHJcbi8vIDEuIENPUkUgWk9EIFNDSEVNQVMgRk9SIE1BUktFVCBFWEVDVVRJT04sIE9SREVSUywgQ0FORExFUyAmIFNOQVBTSE9UU1xyXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XHJcblxyXG5leHBvcnQgY29uc3QgT3JkZXJTaWRlU2NoZW1hID0gei5lbnVtKFsnQlVZJywgJ1NFTEwnXSk7XHJcbmV4cG9ydCBjb25zdCBPcmRlclR5cGVTY2hlbWEgPSB6LmVudW0oWydNQVJLRVQnLCAnTElNSVQnLCAnU1RPUCddKTtcclxuZXhwb3J0IGNvbnN0IE9yZGVyU3RhdHVzU2NoZW1hID0gei5lbnVtKFsnUEVORElORycsICdPUEVOJywgJ1dJTicsICdMT1NTJywgJ0NBTkNFTExFRCcsICdDTE9TRUQnXSk7XHJcbmV4cG9ydCBjb25zdCBFeGl0UmVhc29uU2NoZW1hID0gei5lbnVtKFsnVFAnLCAnU0wnLCAnTUFOVUFMJ10pO1xyXG5cclxuZXhwb3J0IGNvbnN0IE9yZGVyUHN5Y2hDaGVja1NjaGVtYSA9IHpcclxuICAgIC5vYmplY3Qoe1xyXG4gICAgICAgIGZlZWxpbmc6IHouc3RyaW5nKCkubWF4KDI0MCkubnVsbGFibGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGZvbGxvd2luZ1BsYW46IHouc3RyaW5nKCkubWF4KDI0MCkubnVsbGFibGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGVudHJ5RHJpdmVyOiB6LnN0cmluZygpLm1heCgyNDApLm51bGxhYmxlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICByaXNrQ29tZm9ydDogei5zdHJpbmcoKS5tYXgoMjQwKS5udWxsYWJsZSgpLm9wdGlvbmFsKCksXHJcbiAgICB9KVxyXG4gICAgLnBhc3N0aHJvdWdoKCk7XHJcblxyXG5leHBvcnQgY29uc3QgUmVwbGF5T3JkZXJTY2hlbWEgPSB6XHJcbiAgICAub2JqZWN0KHtcclxuICAgICAgICBpZDogei5zdHJpbmcoKS5taW4oMSksXHJcbiAgICAgICAgc3ltYm9sOiB6LnN0cmluZygpLm1pbigxKSxcclxuICAgICAgICBzaWRlOiBPcmRlclNpZGVTY2hlbWEsXHJcbiAgICAgICAgb3JkZXJUeXBlOiBPcmRlclR5cGVTY2hlbWEuY2F0Y2goJ01BUktFVCcpLFxyXG4gICAgICAgIGVudHJ5UHJpY2U6IHoubnVtYmVyKCkuZmluaXRlKCkubm9ubmVnYXRpdmUoKSxcclxuICAgICAgICBzdG9wTG9zczogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLmNhdGNoKDApLFxyXG4gICAgICAgIGluaXRpYWxTdG9wTG9zczogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgdGFrZVByb2ZpdDogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLmNhdGNoKDApLFxyXG4gICAgICAgIGxvdHM6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoKS5jYXRjaCgwLjAxKSxcclxuICAgICAgICByaXNrQW1vdW50OiB6Lm51bWJlcigpLmZpbml0ZSgpLm5vbm5lZ2F0aXZlKCkuY2F0Y2goMCksXHJcbiAgICAgICAgcnJSYXRpbzogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLmNhdGNoKDEpLFxyXG4gICAgICAgIHNwcmVhZDogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgY29tbWlzc2lvbjogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgcGFyZW50T3JkZXJJZDogei5zdHJpbmcoKS5tYXgoOTYpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgaXNQYXJ0aWFsQ2xvc2U6IHouYm9vbGVhbigpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgc3RhdHVzOiBPcmRlclN0YXR1c1NjaGVtYS5jYXRjaCgnQ0xPU0VEJyksXHJcbiAgICAgICAgZXhpdFByaWNlOiB6Lm51bWJlcigpLmZpbml0ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgZXhpdFJlYXNvbjogRXhpdFJlYXNvblNjaGVtYS5vcHRpb25hbCgpLFxyXG4gICAgICAgIHBubDogei5udW1iZXIoKS5maW5pdGUoKS5jYXRjaCgwKSxcclxuICAgICAgICByTXVsdGlwbGU6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBtZmU6IHoucHJlcHJvY2VzcyhcclxuICAgICAgICAgICAgKHYpID0+ICh2ID09PSBudWxsID8gbnVsbCA6IHYgPT09IHVuZGVmaW5lZCA/IHVuZGVmaW5lZCA6IE1hdGguYWJzKE51bWJlcih2KSkgfHwgMCksXHJcbiAgICAgICAgICAgIHoubnVtYmVyKCkuZmluaXRlKCkubm9ubmVnYXRpdmUoKS5udWxsYWJsZSgpLm9wdGlvbmFsKClcclxuICAgICAgICApLFxyXG4gICAgICAgIG1hZTogei5wcmVwcm9jZXNzKFxyXG4gICAgICAgICAgICAodikgPT4gKHYgPT09IG51bGwgPyBudWxsIDogdiA9PT0gdW5kZWZpbmVkID8gdW5kZWZpbmVkIDogTWF0aC5hYnMoTnVtYmVyKHYpKSB8fCAwKSxcclxuICAgICAgICAgICAgei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLm51bGxhYmxlKCkub3B0aW9uYWwoKVxyXG4gICAgICAgICksXHJcbiAgICAgICAgb3BlbmVkQXQ6IHoubnVtYmVyKCkuZmluaXRlKCksXHJcbiAgICAgICAgZmlsbGVkQXQ6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBjbG9zZWRBdDogei5udW1iZXIoKS5maW5pdGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGNhbmNlbGxlZEF0OiB6Lm51bWJlcigpLmZpbml0ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgbWFudWFsQ2xvc2VBdDogei5udW1iZXIoKS5maW5pdGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIG1hbnVhbENsb3NlUHJpY2U6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBzbE1vZGlmaWVkQXQ6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBpc0ltcG9ydGVkVHJhZGU6IHouYm9vbGVhbigpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgaGlzdG9yaWNhbEV4aXRQcmljZTogei5udW1iZXIoKS5maW5pdGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGhpc3RvcmljYWxDbG9zZWRBdDogei5udW1iZXIoKS5maW5pdGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGhpc3RvcmljYWxQbmw6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBoaXN0b3JpY2FsRXhpdFJlYXNvbjogRXhpdFJlYXNvblNjaGVtYS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGpvdXJuYWxDb250ZW50OiB6LnN0cmluZygpLm1heCg2NDAwMCkub3B0aW9uYWwoKSxcclxuICAgICAgICBqb3VybmFsSW1hZ2VzOiB6LmFycmF5KHouc3RyaW5nKCkpLm1heCgyNSkub3B0aW9uYWwoKSxcclxuICAgICAgICBzZXR1cDogei5zdHJpbmcoKS5tYXgoMTIwKS5udWxsYWJsZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgcmF0aW5nOiB6Lm51bWJlcigpLm1pbigwKS5tYXgoNSkub3B0aW9uYWwoKSxcclxuICAgICAgICBwc3ljaENoZWNrOiB6LnByZXByb2Nlc3MoXHJcbiAgICAgICAgICAgICh2KSA9PiB7XHJcbiAgICAgICAgICAgICAgICBpZiAodiA9PT0gbnVsbCB8fCB2ID09PSB1bmRlZmluZWQgfHwgdiA9PT0gJycpIHJldHVybiB1bmRlZmluZWQ7XHJcbiAgICAgICAgICAgICAgICBpZiAodHlwZW9mIHYgPT09ICdzdHJpbmcnKSByZXR1cm4geyBmZWVsaW5nOiB2LnRyaW0oKS5zbGljZSgwLCAyNDApIH07XHJcbiAgICAgICAgICAgICAgICByZXR1cm4gdjtcclxuICAgICAgICAgICAgfSxcclxuICAgICAgICAgICAgT3JkZXJQc3ljaENoZWNrU2NoZW1hLm9wdGlvbmFsKClcclxuICAgICAgICApLFxyXG4gICAgICAgIGpvdXJuYWxFbW90aW9uOiB6LnN0cmluZygpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgam91cm5hbFNldHVwOiB6LnN0cmluZygpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgam91cm5hbEV4ZWN1dGlvbjogei5zdHJpbmcoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGpvdXJuYWxMZXNzb246IHouc3RyaW5nKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBqb3VybmFsUmF0aW5nOiB6Lm51bWJlcigpLm1pbigwKS5tYXgoNSkub3B0aW9uYWwoKSxcclxuICAgICAgICBqb3VybmFsTm90ZXM6IHouc3RyaW5nKCkub3B0aW9uYWwoKSxcclxuICAgIH0pXHJcbiAgICAucGFzc3Rocm91Z2goKTtcclxuXHJcbmV4cG9ydCBjb25zdCBUaWNrZXREZWZhdWx0c1NjaGVtYSA9IHoub2JqZWN0KHtcclxuICAgIG9yZGVyU2lkZTogT3JkZXJTaWRlU2NoZW1hLmNhdGNoKCdCVVknKSxcclxuICAgIG9yZGVyVHlwZTogT3JkZXJUeXBlU2NoZW1hLmNhdGNoKCdNQVJLRVQnKSxcclxuICAgIHJpc2tQZXJjZW50OiB6Lm51bWJlcigpLmZpbml0ZSgpLm1pbigwLjA1KS5tYXgoNTApLmNhdGNoKDEuMCksXHJcbiAgICBzbERpc3RhbmNlUGN0OiB6Lm51bWJlcigpLmZpbml0ZSgpLm1pbigwLjAxKS5tYXgoMjUpLmNhdGNoKDAuMyksXHJcbiAgICByclRhcmdldDogei5udW1iZXIoKS5maW5pdGUoKS5taW4oMC4xKS5tYXgoNTApLmNhdGNoKDIuMCksXHJcbiAgICBzcHJlYWQ6IHoubnVtYmVyKCkuZmluaXRlKCkubWluKDApLm1heCgxMDAwMCkuY2F0Y2goMCksXHJcbiAgICBjb21taXNzaW9uOiB6Lm51bWJlcigpLmZpbml0ZSgpLm1pbigwKS5tYXgoMTAwMDApLmNhdGNoKDApLFxyXG59KTtcclxuXHJcbmV4cG9ydCBjb25zdCBDYW5kbGVCYXJTY2hlbWEgPSB6Lm9iamVjdCh7XHJcbiAgICB0aW1lc3RhbXA6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoKSxcclxuICAgIG9wZW46IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoKSxcclxuICAgIGhpZ2g6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoKSxcclxuICAgIGxvdzogei5udW1iZXIoKS5maW5pdGUoKS5wb3NpdGl2ZSgpLFxyXG4gICAgY2xvc2U6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoKSxcclxuICAgIHZvbHVtZTogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLmRlZmF1bHQoMCksXHJcbn0pO1xyXG5cclxuZXhwb3J0IGNvbnN0IE9yZGVySW50ZW50SW5wdXRTY2hlbWEgPSB6Lm9iamVjdCh7XHJcbiAgICBzeW1ib2w6IHouc3RyaW5nKCkubWluKDEsICdBdGl2byBpbnZcdTAwRTFsaWRvJyksXHJcbiAgICBzaWRlOiBPcmRlclNpZGVTY2hlbWEsXHJcbiAgICBvcmRlclR5cGU6IE9yZGVyVHlwZVNjaGVtYSxcclxuICAgIGJpZDogei5udW1iZXIoKS5maW5pdGUoKS5wb3NpdGl2ZSgnU2VtIGNvdGFcdTAwRTdcdTAwRTNvIGF0aXZhIG5vIGdyXHUwMEUxZmljbycpLFxyXG4gICAgcmVxdWVzdGVkUHJpY2U6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoJ1ByZVx1MDBFN28gZGUgZW50cmFkYSBkZXZlIHNlciBtYWlvciBxdWUgemVybycpLm51bGxhYmxlKCkub3B0aW9uYWwoKSxcclxuICAgIGJhbGFuY2U6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoJ1NhbGRvIGRhIGNvbnRhIGRldmUgc2VyIHBvc2l0aXZvJyksXHJcbiAgICByaXNrUGVyY2VudDogei5udW1iZXIoKS5maW5pdGUoKS5taW4oMC4wNSwgJ1Jpc2NvIG1cdTAwRURuaW1vIFx1MDBFOSAwLjA1JScpLm1heCg1MCwgJ1Jpc2NvIG1cdTAwRTF4aW1vIHBlcm1pdGlkbyBwb3Igb3BlcmFcdTAwRTdcdTAwRTNvIFx1MDBFOSA1MCUnKSxcclxuICAgIHNsRGlzdGFuY2VQY3Q6IHoubnVtYmVyKCkuZmluaXRlKCkubWluKDAuMDEsICdEaXN0XHUwMEUybmNpYSBkZSBTdG9wIG1cdTAwRURuaW1hIFx1MDBFOSAwLjAxJScpLm1heCgyNSwgJ0Rpc3RcdTAwRTJuY2lhIGRlIFN0b3AgbVx1MDBFMXhpbWEgXHUwMEU5IDI1JScpLFxyXG4gICAgcnJUYXJnZXQ6IHoubnVtYmVyKCkuZmluaXRlKCkubWluKDAuMSwgJ1I6UiBtXHUwMEVEbmltbyBcdTAwRTkgMC4xJykubWF4KDUwLCAnUjpSIG1cdTAwRTF4aW1vIFx1MDBFOSA1MCcpLFxyXG4gICAgc3ByZWFkOiB6Lm51bWJlcigpLmZpbml0ZSgpLm1pbigwLCAnU3ByZWFkIG5cdTAwRTNvIHBvZGUgc2VyIG5lZ2F0aXZvJykuZGVmYXVsdCgwKSxcclxuICAgIGNvbW1pc3Npb246IHoubnVtYmVyKCkuZmluaXRlKCkubWluKDAsICdDb21pc3NcdTAwRTNvIG5cdTAwRTNvIHBvZGUgc2VyIG5lZ2F0aXZhJykuZGVmYXVsdCgwKSxcclxuICAgIGRlY2ltYWxzOiB6Lm51bWJlcigpLmludCgpLm1pbigwKS5tYXgoOCkuZGVmYXVsdCgyKSxcclxufSk7XHJcblxyXG5leHBvcnQgdHlwZSBPcmRlckludGVudElucHV0ID0gei5pbnB1dDx0eXBlb2YgT3JkZXJJbnRlbnRJbnB1dFNjaGVtYT47XHJcblxyXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XHJcbi8vIDIuIElOU1RSVU1FTlQgQ09OVFJBQ1QgU1BFQ0lGSUNBVElPTiAmIFJFQUxJU1RJQyBMT1QgU0laSU5HXHJcbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgSW5zdHJ1bWVudENvbnRyYWN0U3BlYyB7XHJcbiAgICBhc3NldENsYXNzOiAnRk9SRVgnIHwgJ01FVEFMJyB8ICdJTkRFWCcgfCAnQ1JZUFRPJyB8ICdTVE9DSyc7XHJcbiAgICBjb250cmFjdFNpemU6IG51bWJlcjtcclxuICAgIHVuaXRMYWJlbDogc3RyaW5nO1xyXG4gICAgcGlwU2l6ZTogbnVtYmVyO1xyXG59XHJcblxyXG5leHBvcnQgZnVuY3Rpb24gZ2V0SW5zdHJ1bWVudENvbnRyYWN0U3BlYyhyYXdTeW1ib2w6IHN0cmluZywgcmVmZXJlbmNlUHJpY2U6IG51bWJlcik6IEluc3RydW1lbnRDb250cmFjdFNwZWMge1xyXG4gICAgY29uc3QgY2xlYW4gPSAocmF3U3ltYm9sIHx8ICdYQVVVU0QnKS5yZXBsYWNlKC9eLio6LywgJycpLnRvVXBwZXJDYXNlKCk7XHJcblxyXG4gICAgaWYgKGNsZWFuLmluY2x1ZGVzKCdYQVUnKSB8fCBjbGVhbi5pbmNsdWRlcygnR09MRCcpKSB7XHJcbiAgICAgICAgcmV0dXJuIHsgYXNzZXRDbGFzczogJ01FVEFMJywgY29udHJhY3RTaXplOiAxMDAsIHVuaXRMYWJlbDogJzEwMCBvei9sb3RlJywgcGlwU2l6ZTogMC4xIH07XHJcbiAgICB9XHJcbiAgICBpZiAoY2xlYW4uaW5jbHVkZXMoJ1hBRycpIHx8IGNsZWFuLmluY2x1ZGVzKCdTSUxWRVInKSkge1xyXG4gICAgICAgIHJldHVybiB7IGFzc2V0Q2xhc3M6ICdNRVRBTCcsIGNvbnRyYWN0U2l6ZTogNTAwMCwgdW5pdExhYmVsOiAnNS4wMDAgb3ovbG90ZScsIHBpcFNpemU6IDAuMDEgfTtcclxuICAgIH1cclxuICAgIGlmIChjbGVhbi5pbmNsdWRlcygnQlRDJykgfHwgY2xlYW4uaW5jbHVkZXMoJ0VUSCcpIHx8IGNsZWFuLmluY2x1ZGVzKCdTT0wnKSB8fCBjbGVhbi5pbmNsdWRlcygnQk5CJykgfHwgY2xlYW4uaW5jbHVkZXMoJ1hSUCcpKSB7XHJcbiAgICAgICAgcmV0dXJuIHtcclxuICAgICAgICAgICAgYXNzZXRDbGFzczogJ0NSWVBUTycsXHJcbiAgICAgICAgICAgIGNvbnRyYWN0U2l6ZTogMSxcclxuICAgICAgICAgICAgdW5pdExhYmVsOiAnMSB1bmlkL2xvdGUnLFxyXG4gICAgICAgICAgICBwaXBTaXplOiByZWZlcmVuY2VQcmljZSA+PSAxMDAgPyAxIDogMC4wMSxcclxuICAgICAgICB9O1xyXG4gICAgfVxyXG4gICAgaWYgKFxyXG4gICAgICAgIGNsZWFuLmluY2x1ZGVzKCdOQVMnKSB8fFxyXG4gICAgICAgIGNsZWFuLmluY2x1ZGVzKCdVUzEwMCcpIHx8XHJcbiAgICAgICAgY2xlYW4uaW5jbHVkZXMoJ1VTMzAnKSB8fFxyXG4gICAgICAgIGNsZWFuLmluY2x1ZGVzKCdTUFgnKSB8fFxyXG4gICAgICAgIGNsZWFuLmluY2x1ZGVzKCdVUzUwMCcpIHx8XHJcbiAgICAgICAgY2xlYW4uaW5jbHVkZXMoJ0dFUjQwJykgfHxcclxuICAgICAgICBjbGVhbi5pbmNsdWRlcygnREFYJykgfHxcclxuICAgICAgICBjbGVhbi5pbmNsdWRlcygnSEs1MCcpIHx8XHJcbiAgICAgICAgY2xlYW4uaW5jbHVkZXMoJ1VLMTAwJylcclxuICAgICkge1xyXG4gICAgICAgIHJldHVybiB7IGFzc2V0Q2xhc3M6ICdJTkRFWCcsIGNvbnRyYWN0U2l6ZTogMSwgdW5pdExhYmVsOiAnMSBjZmQvbG90ZScsIHBpcFNpemU6IDEgfTtcclxuICAgIH1cclxuICAgIGlmICgvXltBLVpdezZ9JC8udGVzdChjbGVhbikpIHtcclxuICAgICAgICBjb25zdCBpc0pweSA9IGNsZWFuLmVuZHNXaXRoKCdKUFknKTtcclxuICAgICAgICByZXR1cm4ge1xyXG4gICAgICAgICAgICBhc3NldENsYXNzOiAnRk9SRVgnLFxyXG4gICAgICAgICAgICBjb250cmFjdFNpemU6IDEwMF8wMDAsXHJcbiAgICAgICAgICAgIHVuaXRMYWJlbDogJzEwMGsvbG90ZScsXHJcbiAgICAgICAgICAgIHBpcFNpemU6IGlzSnB5ID8gMC4wMSA6IDAuMDAwMSxcclxuICAgICAgICB9O1xyXG4gICAgfVxyXG4gICAgcmV0dXJuIHtcclxuICAgICAgICBhc3NldENsYXNzOiAnU1RPQ0snLFxyXG4gICAgICAgIGNvbnRyYWN0U2l6ZTogMSxcclxuICAgICAgICB1bml0TGFiZWw6ICcxIGFcdTAwRTdcdTAwRTNvL2xvdGUnLFxyXG4gICAgICAgIHBpcFNpemU6IDAuMDEsXHJcbiAgICB9O1xyXG59XHJcblxyXG4vKipcclxuICogQ2FsY3VsYXRlcyByZWFsaXN0aWMgYnJva2VyIGxvdCBzaXppbmcgKGAwLjAxYCB0byBgNTAwLjAwYCBsb3RzKSBmcm9tIGAkUmlza2AgYW5kIGB8RW50cnkgLSBTTHxgLlxyXG4gKi9cclxuZXhwb3J0IGZ1bmN0aW9uIHJvdW5kSGFsZlVwKHZhbDogbnVtYmVyLCBkZWNpbWFscyA9IDIpOiBudW1iZXIge1xyXG4gICAgaWYgKCFOdW1iZXIuaXNGaW5pdGUodmFsKSkgcmV0dXJuIDA7XHJcbiAgICBjb25zdCBmYWN0b3IgPSBNYXRoLnBvdygxMCwgTWF0aC5tYXgoMCwgTWF0aC5mbG9vcihkZWNpbWFscykpKTtcclxuICAgIGNvbnN0IHNpZ24gPSB2YWwgPCAwID8gLTEgOiAxO1xyXG4gICAgcmV0dXJuIChzaWduICogTWF0aC5yb3VuZCgoTWF0aC5hYnModmFsKSArIDFlLTExKSAqIGZhY3RvcikpIC8gZmFjdG9yO1xyXG59XHJcblxyXG5leHBvcnQgZnVuY3Rpb24gcm91bmRNb25leSh2YWw6IG51bWJlcik6IG51bWJlciB7XHJcbiAgICByZXR1cm4gcm91bmRIYWxmVXAodmFsLCAyKTtcclxufVxyXG5cclxuZnVuY3Rpb24gZnhVc2REaXZpc29yKGNsZWFuU3ltYm9sOiBzdHJpbmcsIHNwZWM6IEluc3RydW1lbnRDb250cmFjdFNwZWMsIGVudHJ5UHJpY2U6IG51bWJlcik6IG51bWJlciB7XHJcbiAgICBpZiAoc3BlYy5hc3NldENsYXNzID09PSAnRk9SRVgnICYmICFjbGVhblN5bWJvbC5lbmRzV2l0aCgnVVNEJykgJiYgZW50cnlQcmljZSA+IDApIHtcclxuICAgICAgICBpZiAoY2xlYW5TeW1ib2wuc3RhcnRzV2l0aCgnVVNEJykpIHJldHVybiBlbnRyeVByaWNlO1xyXG4gICAgICAgIGlmIChjbGVhblN5bWJvbC5lbmRzV2l0aCgnSlBZJykpIHJldHVybiBNYXRoLm1heChlbnRyeVByaWNlLCA4MCk7XHJcbiAgICB9XHJcbiAgICByZXR1cm4gMTtcclxufVxyXG5cclxuZXhwb3J0IGZ1bmN0aW9uIGNhbGN1bGF0ZUluc3RydW1lbnRMb3RzKFxyXG4gICAgc3ltYm9sOiBzdHJpbmcsXHJcbiAgICBlbnRyeVByaWNlOiBudW1iZXIsXHJcbiAgICBzbERpc3RhbmNlUHJpY2U6IG51bWJlcixcclxuICAgIHJpc2tBbW91bnRVc2Q6IG51bWJlclxyXG4pOiB7IGxvdHM6IG51bWJlcjsgc3BlYzogSW5zdHJ1bWVudENvbnRyYWN0U3BlYzsgcGlwc0F0UmlzazogbnVtYmVyIH0ge1xyXG4gICAgY29uc3Qgc3BlYyA9IGdldEluc3RydW1lbnRDb250cmFjdFNwZWMoc3ltYm9sLCBlbnRyeVByaWNlKTtcclxuICAgIGNvbnN0IHNhZmVTbERpc3QgPSBNYXRoLm1heChNYXRoLmFicyhzbERpc3RhbmNlUHJpY2UpLCAxZS03KTtcclxuICAgIGNvbnN0IHBpcHNBdFJpc2sgPSByb3VuZEhhbGZVcChzYWZlU2xEaXN0IC8gTWF0aC5tYXgoc3BlYy5waXBTaXplLCAxZS03KSwgMSk7XHJcblxyXG4gICAgaWYgKCFOdW1iZXIuaXNGaW5pdGUocmlza0Ftb3VudFVzZCkgfHwgcmlza0Ftb3VudFVzZCA8PSAwIHx8IGVudHJ5UHJpY2UgPD0gMCkge1xyXG4gICAgICAgIHJldHVybiB7IGxvdHM6IDAuMDEsIHNwZWMsIHBpcHNBdFJpc2sgfTtcclxuICAgIH1cclxuXHJcbiAgICBjb25zdCBjbGVhbiA9IChzeW1ib2wgfHwgJycpLnJlcGxhY2UoL14uKjovLCAnJykudG9VcHBlckNhc2UoKTtcclxuICAgIGNvbnN0IGRpdmlzb3IgPSBmeFVzZERpdmlzb3IoY2xlYW4sIHNwZWMsIGVudHJ5UHJpY2UpO1xyXG4gICAgY29uc3QgZG9sbGFyUmlza1BlclN0YW5kYXJkTG90ID0gKHNhZmVTbERpc3QgKiBzcGVjLmNvbnRyYWN0U2l6ZSkgLyBkaXZpc29yO1xyXG5cclxuICAgIGNvbnN0IHJhd0xvdHMgPSBkb2xsYXJSaXNrUGVyU3RhbmRhcmRMb3QgPiAwID8gcmlza0Ftb3VudFVzZCAvIGRvbGxhclJpc2tQZXJTdGFuZGFyZExvdCA6IDAuMDE7XHJcbiAgICBjb25zdCBjbGFtcGVkTG90cyA9IE1hdGgubWluKDUwMCwgTWF0aC5tYXgoMC4wMSwgcm91bmRIYWxmVXAocmF3TG90cywgMikpKTtcclxuXHJcbiAgICByZXR1cm4geyBsb3RzOiBjbGFtcGVkTG90cywgc3BlYywgcGlwc0F0UmlzayB9O1xyXG59XHJcblxyXG5leHBvcnQgZnVuY3Rpb24gY2FsY3VsYXRlTG90QmFzZWRQbmwoXHJcbiAgICBzeW1ib2w6IHN0cmluZyxcclxuICAgIHNpZGU6ICdCVVknIHwgJ1NFTEwnIHwgc3RyaW5nLFxyXG4gICAgZW50cnlQcmljZTogbnVtYmVyLFxyXG4gICAgZXhpdFByaWNlOiBudW1iZXIsXHJcbiAgICBsb3RzOiBudW1iZXIsXHJcbiAgICBjb21taXNzaW9uID0gMFxyXG4pOiBudW1iZXIge1xyXG4gICAgaWYgKCFOdW1iZXIuaXNGaW5pdGUobG90cykgfHwgbG90cyA8PSAwIHx8ICFOdW1iZXIuaXNGaW5pdGUoZW50cnlQcmljZSkgfHwgZW50cnlQcmljZSA8PSAwKSB7XHJcbiAgICAgICAgcmV0dXJuIHJvdW5kTW9uZXkoLU1hdGguYWJzKGNvbW1pc3Npb24gfHwgMCkpO1xyXG4gICAgfVxyXG4gICAgY29uc3Qgc3BlYyA9IGdldEluc3RydW1lbnRDb250cmFjdFNwZWMoc3ltYm9sLCBlbnRyeVByaWNlKTtcclxuICAgIGNvbnN0IGNsZWFuID0gKHN5bWJvbCB8fCAnJykucmVwbGFjZSgvXi4qOi8sICcnKS50b1VwcGVyQ2FzZSgpO1xyXG4gICAgY29uc3QgZGl2aXNvciA9IGZ4VXNkRGl2aXNvcihjbGVhbiwgc3BlYywgZW50cnlQcmljZSk7XHJcbiAgICBjb25zdCBzID0gU3RyaW5nKHNpZGUpLnRvVXBwZXJDYXNlKCk7XHJcbiAgICBjb25zdCBkZWx0YSA9IHMgPT09ICdCVVknID8gZXhpdFByaWNlIC0gZW50cnlQcmljZSA6IGVudHJ5UHJpY2UgLSBleGl0UHJpY2U7XHJcbiAgICBjb25zdCBncm9zc1VzZCA9IChkZWx0YSAqIGxvdHMgKiBzcGVjLmNvbnRyYWN0U2l6ZSkgLyBkaXZpc29yO1xyXG4gICAgcmV0dXJuIHJvdW5kTW9uZXkoZ3Jvc3NVc2QgLSBNYXRoLm1heCgwLCBjb21taXNzaW9uIHx8IDApKTtcclxufVxyXG5cclxuZXhwb3J0IGZ1bmN0aW9uIGlzQ3Jvc3NlZEltbWVkaWF0ZU9yZGVyKFxyXG4gICAgc2lkZTogJ0JVWScgfCAnU0VMTCcgfCBzdHJpbmcsXHJcbiAgICBvcmRlclR5cGU6ICdNQVJLRVQnIHwgJ0xJTUlUJyB8ICdTVE9QJyB8IHN0cmluZyxcclxuICAgIHJlcXVlc3RlZFByaWNlOiBudW1iZXIsXHJcbiAgICBiaWQ6IG51bWJlcixcclxuICAgIHNwcmVhZCA9IDBcclxuKTogYm9vbGVhbiB7XHJcbiAgICBjb25zdCBvdHlwZSA9IFN0cmluZyhvcmRlclR5cGUpLnRvVXBwZXJDYXNlKCk7XHJcbiAgICBpZiAob3R5cGUgPT09ICdNQVJLRVQnKSByZXR1cm4gdHJ1ZTtcclxuICAgIGNvbnN0IHMgPSBTdHJpbmcoc2lkZSkudG9VcHBlckNhc2UoKTtcclxuICAgIGNvbnN0IGFzayA9IGJpZCArIE1hdGgubWF4KDAsIHNwcmVhZCB8fCAwKTtcclxuICAgIGlmIChvdHlwZSA9PT0gJ0xJTUlUJykge1xyXG4gICAgICAgIHJldHVybiAocyA9PT0gJ0JVWScgJiYgcmVxdWVzdGVkUHJpY2UgPj0gYXNrKSB8fCAocyA9PT0gJ1NFTEwnICYmIHJlcXVlc3RlZFByaWNlIDw9IGJpZCk7XHJcbiAgICB9XHJcbiAgICBpZiAob3R5cGUgPT09ICdTVE9QJykge1xyXG4gICAgICAgIHJldHVybiAocyA9PT0gJ0JVWScgJiYgcmVxdWVzdGVkUHJpY2UgPD0gYXNrKSB8fCAocyA9PT0gJ1NFTEwnICYmIHJlcXVlc3RlZFByaWNlID49IGJpZCk7XHJcbiAgICB9XHJcbiAgICByZXR1cm4gZmFsc2U7XHJcbn1cclxuXHJcbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cclxuLy8gMy4gTElWRSBNQVJLRVQgRVhFQ1VUSU9OIFBSRVZJRVcgJiBWQUxJREFUSU9OXHJcbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgTWFya2V0RXhlY3V0aW9uUHJldmlldyB7XHJcbiAgICB2YWxpZDogYm9vbGVhbjtcclxuICAgIHZhbGlkYXRpb25FcnJvcjogc3RyaW5nIHwgbnVsbDtcclxuICAgIGV4ZWN1dGlvbkhpbnQ6IHN0cmluZyB8IG51bGw7XHJcbiAgICBpbW1lZGlhdGVGaWxsRXhwZWN0ZWQ6IGJvb2xlYW47XHJcbiAgICBiaWQ6IG51bWJlcjtcclxuICAgIGFzazogbnVtYmVyO1xyXG4gICAgc3ByZWFkUHJpY2U6IG51bWJlcjtcclxuICAgIGVudHJ5UHJpY2U6IG51bWJlcjtcclxuICAgIHN0b3BMb3NzOiBudW1iZXI7XHJcbiAgICB0YWtlUHJvZml0OiBudW1iZXI7XHJcbiAgICBzbERpc3RhbmNlUHJpY2U6IG51bWJlcjtcclxuICAgIHRwRGlzdGFuY2VQcmljZTogbnVtYmVyO1xyXG4gICAgcGlwc0F0UmlzazogbnVtYmVyO1xyXG4gICAgbG90czogbnVtYmVyO1xyXG4gICAgdW5pdExhYmVsOiBzdHJpbmc7XHJcbiAgICByaXNrQW1vdW50OiBudW1iZXI7XHJcbiAgICBncm9zc1Jld2FyZEF0VHA6IG51bWJlcjtcclxuICAgIG5ldFJld2FyZEF0VHA6IG51bWJlcjtcclxuICAgIG5ldExvc3NBdFNsOiBudW1iZXI7XHJcbiAgICBlZmZlY3RpdmVScjogbnVtYmVyO1xyXG59XHJcblxyXG5leHBvcnQgZnVuY3Rpb24gYnVpbGRNYXJrZXRFeGVjdXRpb25QcmV2aWV3KHJhd0lucHV0OiBPcmRlckludGVudElucHV0KTogTWFya2V0RXhlY3V0aW9uUHJldmlldyB7XHJcbiAgICBjb25zdCBwYXJzZWQgPSBPcmRlckludGVudElucHV0U2NoZW1hLnNhZmVQYXJzZShyYXdJbnB1dCk7XHJcbiAgICBjb25zdCBkZWNpbWFscyA9IHJhd0lucHV0LmRlY2ltYWxzID8/IDI7XHJcbiAgICBjb25zdCByb3VuZCA9ICh2OiBudW1iZXIpID0+IHJvdW5kSGFsZlVwKHYsIGRlY2ltYWxzKTtcclxuXHJcbiAgICBjb25zdCBzYWZlQmlkID0gTnVtYmVyLmlzRmluaXRlKHJhd0lucHV0LmJpZCkgJiYgcmF3SW5wdXQuYmlkID4gMCA/IHJhd0lucHV0LmJpZCA6IDA7XHJcbiAgICBjb25zdCBzYWZlU3ByZWFkID0gTWF0aC5tYXgoMCwgTnVtYmVyKHJhd0lucHV0LnNwcmVhZCkgfHwgMCk7XHJcbiAgICBjb25zdCBzYWZlQXNrID0gcm91bmQoc2FmZUJpZCArIHNhZmVTcHJlYWQpO1xyXG5cclxuICAgIGlmICghcGFyc2VkLnN1Y2Nlc3MpIHtcclxuICAgICAgICBjb25zdCBmaXJzdElzc3VlID0gcGFyc2VkLmVycm9yLmlzc3Vlc1swXT8ubWVzc2FnZSB8fCAnUGFyXHUwMEUybWV0cm9zIGRlIG9yZGVtIGludlx1MDBFMWxpZG9zJztcclxuICAgICAgICByZXR1cm4ge1xyXG4gICAgICAgICAgICB2YWxpZDogZmFsc2UsXHJcbiAgICAgICAgICAgIHZhbGlkYXRpb25FcnJvcjogZmlyc3RJc3N1ZSxcclxuICAgICAgICAgICAgZXhlY3V0aW9uSGludDogbnVsbCxcclxuICAgICAgICAgICAgaW1tZWRpYXRlRmlsbEV4cGVjdGVkOiBmYWxzZSxcclxuICAgICAgICAgICAgYmlkOiByb3VuZChzYWZlQmlkKSxcclxuICAgICAgICAgICAgYXNrOiBzYWZlQXNrLFxyXG4gICAgICAgICAgICBzcHJlYWRQcmljZTogc2FmZVNwcmVhZCxcclxuICAgICAgICAgICAgZW50cnlQcmljZTogcm91bmQoc2FmZUJpZCksXHJcbiAgICAgICAgICAgIHN0b3BMb3NzOiAwLFxyXG4gICAgICAgICAgICB0YWtlUHJvZml0OiAwLFxyXG4gICAgICAgICAgICBzbERpc3RhbmNlUHJpY2U6IDAsXHJcbiAgICAgICAgICAgIHRwRGlzdGFuY2VQcmljZTogMCxcclxuICAgICAgICAgICAgcGlwc0F0UmlzazogMCxcclxuICAgICAgICAgICAgbG90czogMC4wMSxcclxuICAgICAgICAgICAgdW5pdExhYmVsOiAnbG90ZScsXHJcbiAgICAgICAgICAgIHJpc2tBbW91bnQ6IDAsXHJcbiAgICAgICAgICAgIGdyb3NzUmV3YXJkQXRUcDogMCxcclxuICAgICAgICAgICAgbmV0UmV3YXJkQXRUcDogMCxcclxuICAgICAgICAgICAgbmV0TG9zc0F0U2w6IDAsXHJcbiAgICAgICAgICAgIGVmZmVjdGl2ZVJyOiAwLFxyXG4gICAgICAgIH07XHJcbiAgICB9XHJcblxyXG4gICAgY29uc3QgZCA9IHBhcnNlZC5kYXRhO1xyXG4gICAgY29uc3QgbWFya2V0RmlsbFByaWNlID0gZC5zaWRlID09PSAnQlVZJyA/IHNhZmVBc2sgOiByb3VuZChkLmJpZCk7XHJcbiAgICBjb25zdCByYXdSZXF1ZXN0ZWQgPSBkLnJlcXVlc3RlZFByaWNlICYmIGQucmVxdWVzdGVkUHJpY2UgPiAwID8gcm91bmQoZC5yZXF1ZXN0ZWRQcmljZSkgOiBtYXJrZXRGaWxsUHJpY2U7XHJcbiAgICBjb25zdCBpbW1lZGlhdGVGaWxsRXhwZWN0ZWQgPSBpc0Nyb3NzZWRJbW1lZGlhdGVPcmRlcihkLnNpZGUsIGQub3JkZXJUeXBlLCByYXdSZXF1ZXN0ZWQsIGQuYmlkLCBzYWZlU3ByZWFkKTtcclxuICAgIGNvbnN0IGVudHJ5UHJpY2UgPSBpbW1lZGlhdGVGaWxsRXhwZWN0ZWQgPyBtYXJrZXRGaWxsUHJpY2UgOiByYXdSZXF1ZXN0ZWQ7XHJcblxyXG4gICAgY29uc3Qgc2xEaXN0YW5jZVByaWNlID0gTWF0aC5tYXgoZW50cnlQcmljZSAqIChkLnNsRGlzdGFuY2VQY3QgLyAxMDApLCBNYXRoLnBvdygxMCwgLWRlY2ltYWxzKSk7XHJcbiAgICBjb25zdCB0cERpc3RhbmNlUHJpY2UgPSBzbERpc3RhbmNlUHJpY2UgKiBkLnJyVGFyZ2V0O1xyXG4gICAgY29uc3Qgc3RvcExvc3MgPSByb3VuZChkLnNpZGUgPT09ICdCVVknID8gZW50cnlQcmljZSAtIHNsRGlzdGFuY2VQcmljZSA6IGVudHJ5UHJpY2UgKyBzbERpc3RhbmNlUHJpY2UpO1xyXG4gICAgY29uc3QgdGFrZVByb2ZpdCA9IHJvdW5kKGQuc2lkZSA9PT0gJ0JVWScgPyBlbnRyeVByaWNlICsgdHBEaXN0YW5jZVByaWNlIDogZW50cnlQcmljZSAtIHRwRGlzdGFuY2VQcmljZSk7XHJcblxyXG4gICAgY29uc3Qgcmlza0Ftb3VudCA9IHJvdW5kTW9uZXkoKGQuYmFsYW5jZSAqIGQucmlza1BlcmNlbnQpIC8gMTAwKTtcclxuICAgIGNvbnN0IHsgbG90cywgc3BlYywgcGlwc0F0UmlzayB9ID0gY2FsY3VsYXRlSW5zdHJ1bWVudExvdHMoZC5zeW1ib2wsIGVudHJ5UHJpY2UsIHNsRGlzdGFuY2VQcmljZSwgcmlza0Ftb3VudCk7XHJcblxyXG4gICAgY29uc3QgZ3Jvc3NSZXdhcmRBdFRwID0gY2FsY3VsYXRlTG90QmFzZWRQbmwoZC5zeW1ib2wsIGQuc2lkZSwgZW50cnlQcmljZSwgdGFrZVByb2ZpdCwgbG90cywgMCk7XHJcbiAgICBjb25zdCBuZXRSZXdhcmRBdFRwID0gcm91bmRNb25leShncm9zc1Jld2FyZEF0VHAgLSBkLmNvbW1pc3Npb24pO1xyXG4gICAgY29uc3Qgc2xMb3NzQWJzID0gTWF0aC5hYnMoY2FsY3VsYXRlTG90QmFzZWRQbmwoZC5zeW1ib2wsIGQuc2lkZSwgZW50cnlQcmljZSwgc3RvcExvc3MsIGxvdHMsIDApKTtcclxuICAgIGNvbnN0IG5ldExvc3NBdFNsID0gcm91bmRNb25leShzbExvc3NBYnMgKyBkLmNvbW1pc3Npb24pO1xyXG4gICAgY29uc3QgZWZmZWN0aXZlUnIgPSBuZXRMb3NzQXRTbCA+IDAgPyByb3VuZEhhbGZVcChuZXRSZXdhcmRBdFRwIC8gbmV0TG9zc0F0U2wsIDIpIDogZC5yclRhcmdldDtcclxuXHJcbiAgICBsZXQgZXhlY3V0aW9uSGludDogc3RyaW5nIHwgbnVsbCA9IG51bGw7XHJcbiAgICBsZXQgdmFsaWRhdGlvbkVycm9yOiBzdHJpbmcgfCBudWxsID0gbnVsbDtcclxuXHJcbiAgICBpZiAoc3RvcExvc3MgPD0gMCB8fCB0YWtlUHJvZml0IDw9IDApIHtcclxuICAgICAgICB2YWxpZGF0aW9uRXJyb3IgPSAnTlx1MDBFRHZlaXMgZGUgU3RvcCBMb3NzIG91IFRha2UgUHJvZml0IHJlc3VsdGFyYW0gZW0gcHJlXHUwMEU3byBpbnZcdTAwRTFsaWRvICg8PSAwKS4nO1xyXG4gICAgfSBlbHNlIGlmIChkLm9yZGVyVHlwZSA9PT0gJ0xJTUlUJykge1xyXG4gICAgICAgIGlmIChpbW1lZGlhdGVGaWxsRXhwZWN0ZWQpIHtcclxuICAgICAgICAgICAgY29uc3QgY29uZCA9XHJcbiAgICAgICAgICAgICAgICBkLnNpZGUgPT09ICdCVVknXHJcbiAgICAgICAgICAgICAgICAgICAgPyBgQlVZIExJTUlUIFx1MjI2NSBBU0sgKCR7c2FmZUFzay50b0ZpeGVkKGRlY2ltYWxzKX0pYFxyXG4gICAgICAgICAgICAgICAgICAgIDogYFNFTEwgTElNSVQgXHUyMjY0IEJJRCAoJHtyb3VuZChkLmJpZCkudG9GaXhlZChkZWNpbWFscyl9KWA7XHJcbiAgICAgICAgICAgIGV4ZWN1dGlvbkhpbnQgPSBgJHtjb25kfTogcHJlZW5jaGVyXHUwMEUxIGltZWRpYXRhbWVudGUgYSBtZXJjYWRvICgke2VudHJ5UHJpY2UudG9GaXhlZChkZWNpbWFscyl9KS5gO1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIGV4ZWN1dGlvbkhpbnQgPVxyXG4gICAgICAgICAgICAgICAgZC5zaWRlID09PSAnQlVZJ1xyXG4gICAgICAgICAgICAgICAgICAgID8gYEFndWFyZGFyXHUwMEUxIHJlY3VvIGRvIEFTSyBhdFx1MDBFOSBcdTIyNjQgJHtlbnRyeVByaWNlLnRvRml4ZWQoZGVjaW1hbHMpfWBcclxuICAgICAgICAgICAgICAgICAgICA6IGBBZ3VhcmRhclx1MDBFMSBhbHRhIGRvIEJJRCBhdFx1MDBFOSBcdTIyNjUgJHtlbnRyeVByaWNlLnRvRml4ZWQoZGVjaW1hbHMpfWA7XHJcbiAgICAgICAgfVxyXG4gICAgfSBlbHNlIGlmIChkLm9yZGVyVHlwZSA9PT0gJ1NUT1AnKSB7XHJcbiAgICAgICAgaWYgKGltbWVkaWF0ZUZpbGxFeHBlY3RlZCkge1xyXG4gICAgICAgICAgICBjb25zdCBjb25kID1cclxuICAgICAgICAgICAgICAgIGQuc2lkZSA9PT0gJ0JVWSdcclxuICAgICAgICAgICAgICAgICAgICA/IGBCVVkgU1RPUCBcdTIyNjQgQVNLICgke3NhZmVBc2sudG9GaXhlZChkZWNpbWFscyl9KWBcclxuICAgICAgICAgICAgICAgICAgICA6IGBTRUxMIFNUT1AgXHUyMjY1IEJJRCAoJHtyb3VuZChkLmJpZCkudG9GaXhlZChkZWNpbWFscyl9KWA7XHJcbiAgICAgICAgICAgIGV4ZWN1dGlvbkhpbnQgPSBgJHtjb25kfTogZ2F0aWxobyBqXHUwMEUxIHJvbXBpZG8sIHByZWVuY2hlclx1MDBFMSBpbWVkaWF0YW1lbnRlICgke2VudHJ5UHJpY2UudG9GaXhlZChkZWNpbWFscyl9KS5gO1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIGV4ZWN1dGlvbkhpbnQgPVxyXG4gICAgICAgICAgICAgICAgZC5zaWRlID09PSAnQlVZJ1xyXG4gICAgICAgICAgICAgICAgICAgID8gYFJvbXBpbWVudG86IGF0aXZhclx1MDBFMSBxdWFuZG8gQVNLIHN1YmlyIGF0XHUwMEU5IFx1MjI2NSAke2VudHJ5UHJpY2UudG9GaXhlZChkZWNpbWFscyl9YFxyXG4gICAgICAgICAgICAgICAgICAgIDogYFJvbXBpbWVudG86IGF0aXZhclx1MDBFMSBxdWFuZG8gQklEIGNhaXIgYXRcdTAwRTkgXHUyMjY0ICR7ZW50cnlQcmljZS50b0ZpeGVkKGRlY2ltYWxzKX1gO1xyXG4gICAgICAgIH1cclxuICAgIH0gZWxzZSB7XHJcbiAgICAgICAgZXhlY3V0aW9uSGludCA9XHJcbiAgICAgICAgICAgIGQuc2lkZSA9PT0gJ0JVWSdcclxuICAgICAgICAgICAgICAgID8gYEV4ZWN1XHUwMEU3XHUwMEUzbyBpbWVkaWF0YSBuYSBjb3RhXHUwMEU3XHUwMEUzbyBBU0sgKCR7c2FmZUFzay50b0ZpeGVkKGRlY2ltYWxzKX0pYFxyXG4gICAgICAgICAgICAgICAgOiBgRXhlY3VcdTAwRTdcdTAwRTNvIGltZWRpYXRhIG5hIGNvdGFcdTAwRTdcdTAwRTNvIEJJRCAoJHtyb3VuZChkLmJpZCkudG9GaXhlZChkZWNpbWFscyl9KWA7XHJcbiAgICB9XHJcblxyXG4gICAgcmV0dXJuIHtcclxuICAgICAgICB2YWxpZDogdmFsaWRhdGlvbkVycm9yID09PSBudWxsLFxyXG4gICAgICAgIHZhbGlkYXRpb25FcnJvcixcclxuICAgICAgICBleGVjdXRpb25IaW50LFxyXG4gICAgICAgIGltbWVkaWF0ZUZpbGxFeHBlY3RlZCxcclxuICAgICAgICBiaWQ6IHJvdW5kKGQuYmlkKSxcclxuICAgICAgICBhc2s6IHNhZmVBc2ssXHJcbiAgICAgICAgc3ByZWFkUHJpY2U6IHNhZmVTcHJlYWQsXHJcbiAgICAgICAgZW50cnlQcmljZSxcclxuICAgICAgICBzdG9wTG9zcyxcclxuICAgICAgICB0YWtlUHJvZml0LFxyXG4gICAgICAgIHNsRGlzdGFuY2VQcmljZTogcm91bmQoc2xEaXN0YW5jZVByaWNlKSxcclxuICAgICAgICB0cERpc3RhbmNlUHJpY2U6IHJvdW5kKHRwRGlzdGFuY2VQcmljZSksXHJcbiAgICAgICAgcGlwc0F0UmlzayxcclxuICAgICAgICBsb3RzLFxyXG4gICAgICAgIHVuaXRMYWJlbDogc3BlYy51bml0TGFiZWwsXHJcbiAgICAgICAgcmlza0Ftb3VudCxcclxuICAgICAgICBncm9zc1Jld2FyZEF0VHAsXHJcbiAgICAgICAgbmV0UmV3YXJkQXRUcCxcclxuICAgICAgICBuZXRMb3NzQXRTbCxcclxuICAgICAgICBlZmZlY3RpdmVScixcclxuICAgIH07XHJcbn1cclxuXHJcbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cclxuLy8gNC4gTygxKSBERVRFUk1JTklTVElDIFNJR05BVFVSRVMgJiBTQU5JVElaRVJTIEZPUiBaVVNUQU5EICsgSURCICsgUkVESVNcclxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxyXG5cclxuLyoqXHJcbiAqIFByb2R1Y2VzIGEgY29tcGFjdCBzdHJ1Y3R1cmFsIHNpZ25hdHVyZSBvZiBhbGwgb3JkZXJzIGluIE8oTikgd2l0aG91dCBKU09OLnN0cmluZ2lmeSBvdmVyaGVhZC5cclxuICogRW5zdXJlcyBadXN0YW5kIGByZWNvcmRNb3ZlYCBBTFdBWVMgZGV0ZWN0cyBmaWxscyAoYFBFTkRJTkcgLT4gT1BFTmApLCBleGl0cyAoYE9QRU4gLT4gV0lOL0xPU1NgKSxcclxuICogU0wvVFAgZHJhZ3MsIEJyZWFrLUV2ZW4sIGFuZCBQYXJ0aWFsIENsb3NlcyBldmVuIHdoZW4gYG9yZGVycy5sZW5ndGhgIGRvZXMgbm90IGNoYW5nZS5cclxuICovXHJcbmV4cG9ydCBmdW5jdGlvbiBjb21wdXRlT3JkZXJzU2lnbmF0dXJlKG9yZGVyczogUmVwbGF5T3JkZXJbXSB8IHVuZGVmaW5lZCB8IG51bGwpOiBzdHJpbmcge1xyXG4gICAgaWYgKCFBcnJheS5pc0FycmF5KG9yZGVycykgfHwgb3JkZXJzLmxlbmd0aCA9PT0gMCkgcmV0dXJuICdlbXB0eSc7XHJcbiAgICBsZXQgb3V0ID0gYCR7b3JkZXJzLmxlbmd0aH0jYDtcclxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgb3JkZXJzLmxlbmd0aDsgaSsrKSB7XHJcbiAgICAgICAgY29uc3QgbyA9IG9yZGVyc1tpXTtcclxuICAgICAgICBpZiAoIW8pIGNvbnRpbnVlO1xyXG4gICAgICAgIG91dCArPSBgJHtvLmlkfToke28uc3RhdHVzfToke28ub3JkZXJUeXBlfToke28uZW50cnlQcmljZX06JHtvLnN0b3BMb3NzfToke28udGFrZVByb2ZpdH06JHtvLmxvdHN9OiR7by5wbmx9OiR7by5maWxsZWRBdCA/PyAnJ306JHtvLmNsb3NlZEF0ID8/ICcnfToke28ucmF0aW5nID8/ICcnfToke28uc2V0dXAgPz8gJyd9OiR7by5wc3ljaENoZWNrPy5mb2xsb3dpbmdQbGFuID8/ICcnfToke28ucHN5Y2hDaGVjaz8uZmVlbGluZyA/PyAnJ306JHtvLmpvdXJuYWxDb250ZW50ID8/ICcnfXxgO1xyXG4gICAgfVxyXG4gICAgcmV0dXJuIG91dDtcclxufVxyXG5cclxuZXhwb3J0IGZ1bmN0aW9uIHNhbml0aXplVmFsaWRhdGVkT3JkZXJzKHJhd09yZGVyczogdW5rbm93bik6IFJlcGxheU9yZGVyW10ge1xyXG4gICAgaWYgKCFBcnJheS5pc0FycmF5KHJhd09yZGVycykpIHJldHVybiBbXTtcclxuICAgIGNvbnN0IHZhbGlkOiBSZXBsYXlPcmRlcltdID0gW107XHJcbiAgICBmb3IgKGNvbnN0IGl0ZW0gb2YgcmF3T3JkZXJzKSB7XHJcbiAgICAgICAgY29uc3QgcmVzID0gUmVwbGF5T3JkZXJTY2hlbWEuc2FmZVBhcnNlKGl0ZW0pO1xyXG4gICAgICAgIGlmIChyZXMuc3VjY2Vzcykge1xyXG4gICAgICAgICAgICB2YWxpZC5wdXNoKHJlcy5kYXRhIGFzIFJlcGxheU9yZGVyKTtcclxuICAgICAgICB9IGVsc2UgaWYgKGl0ZW0gJiYgdHlwZW9mIGl0ZW0gPT09ICdvYmplY3QnICYmIHR5cGVvZiAoaXRlbSBhcyBhbnkpLmlkID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICB2YWxpZC5wdXNoKGl0ZW0gYXMgUmVwbGF5T3JkZXIpO1xyXG4gICAgICAgIH1cclxuICAgIH1cclxuICAgIHJldHVybiB2YWxpZDtcclxufVxyXG5cclxuZXhwb3J0IGZ1bmN0aW9uIHNhbml0aXplVmFsaWRDYW5kbGVzKHJhd0NhbmRsZXM6IHVua25vd24pOiBLTGluZURhdGFbXSB7XHJcbiAgICBpZiAoIUFycmF5LmlzQXJyYXkocmF3Q2FuZGxlcykpIHJldHVybiBbXTtcclxuICAgIGNvbnN0IHZhbGlkOiBLTGluZURhdGFbXSA9IFtdO1xyXG4gICAgZm9yIChjb25zdCBjIG9mIHJhd0NhbmRsZXMpIHtcclxuICAgICAgICBjb25zdCByZXMgPSBDYW5kbGVCYXJTY2hlbWEuc2FmZVBhcnNlKGMpO1xyXG4gICAgICAgIGlmIChyZXMuc3VjY2VzcyAmJiByZXMuZGF0YS5oaWdoID49IHJlcy5kYXRhLmxvdykge1xyXG4gICAgICAgICAgICB2YWxpZC5wdXNoKHJlcy5kYXRhKTtcclxuICAgICAgICB9XHJcbiAgICB9XHJcbiAgICByZXR1cm4gdmFsaWQ7XHJcbn1cclxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLE9BQU8sVUFBVTtBQUNqQixPQUFPLFlBQVk7OztBQytCWixTQUFTLCtCQUNaLGdCQUNBLGdCQUNBLFdBQ2dCO0FBQ2hCLE1BQUksQ0FBQyxPQUFPLFNBQVMsY0FBYyxLQUFLLGtCQUFrQixHQUFHO0FBQ3pELFdBQU87QUFBQSxFQUNYO0FBQ0EsTUFBSSxjQUFjLE9BQU87QUFDckIsV0FBTyxpQkFBaUIsaUJBQWlCLFNBQVM7QUFBQSxFQUN0RDtBQUNBLFNBQU8saUJBQWlCLGlCQUFpQixTQUFTO0FBQ3REO0FBRU8sU0FBUyxzQkFBc0IsUUFPWDtBQUN2QixRQUFNLEVBQUUsZ0JBQWdCLFdBQVcsV0FBVyxnQkFBZ0IsZUFBZSxTQUFTLElBQUk7QUFDMUYsTUFBSSxDQUFDLE9BQU8sU0FBUyxjQUFjLEtBQUssa0JBQWtCLEdBQUc7QUFDekQsV0FBTyxFQUFFLE9BQU8sT0FBTyxRQUFRLGtDQUE0QjtBQUFBLEVBQy9EO0FBQ0EsUUFBTSxZQUFZLE9BQU8sU0FBUyxhQUFhLEtBQUssZ0JBQWdCLElBQUksZ0JBQWdCO0FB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QVU7QUFBQSxJQUNWLFVBQVU7QUFBQSxFQUNkO0FBRUEsUUFBTSxVQUFVLHVCQUF1QixDQUFDLFNBQVMsQ0FBQztBQUVsRCxRQUFNLFFBQVEsd0JBQXdCLFdBQVcsRUFBRSxRQUFRLElBQUksQ0FBQztBQUNoRSxTQUFPLFNBQVMsT0FBTyxTQUFTO0FBQ2hDLFNBQU8sTUFBTSxVQUFVLFFBQVEsTUFBUztBQUN4QyxTQUFPLE1BQU0sTUFBTSxRQUFRLENBQUM7QUFDNUIsUUFBTSxXQUFXLHVCQUF1QixDQUFDLEtBQUssQ0FBQztBQUMvQyxTQUFPLFNBQVMsVUFBVSxPQUFPO0FBRWpDLFFBQU0sWUFBWSx3QkFBd0IsT0FBTyxFQUFFLE9BQU8sbUJBQW1CLENBQUM7QUFDOUUsU0FBTyxNQUFNLFVBQVUsT0FBTyxjQUFjO0FBQzVDLFFBQU0sV0FBVyx1QkFBdUIsQ0FBQyxTQUFTLENBQUM7QUFDbkQsU0FBTyxTQUFTLFVBQVUsUUFBUTtBQUVsQyxRQUFNLFlBQVksd0JBQXdCLFdBQVc7QUFBQSxJQUNqRCxZQUFZO0FBQUEsTUFDUixTQUFTO0FBQUEsTUFDVCxlQUFlO0FBQUEsTUFDZixhQUFhO0FBQUEsTUFDYixhQUFhO0FBQUEsSUFDakI7QUFBQSxFQUNKLENBQUM7QUFDRCxTQUFPLFVBQVUsVUFBVSxZQUFZO0FBQUEsSUFDbkMsU0FBUztBQUFBLElBQ1QsZUFBZTtBQUFBLElBQ2YsYUFBYTtBQUFBLElBQ2IsYUFBYTtBQUFBLEVBQ2pCLENBQUM7QUFDRCxRQUFNLFdBQVcsdUJBQXVCLENBQUMsU0FBUyxDQUFDO0FBQ25ELFNBQU8sU0FBUyxVQUFVLFFBQVE7QUFFbEMsUUFBTSxjQUFjLHdCQUF3QixXQUFXO0FBQUEsSUFDbkQsZ0JBQWdCO0FBQUEsRUFDcEIsQ0FBQztBQUNELFNBQU8sTUFBTSxZQUFZLGdCQUFnQixnQ0FBZ0M7QUFDekUsUUFBTSxhQUFhLHVCQUF1QixDQUFDLFdBQVcsQ0FBQztBQUN2RCxTQUFPLFNBQVMsWUFBWSxRQUFRO0FBRXBDLFFBQU0sVUFBVSx3QkFBd0IsYUFBYTtBQUFBLElBQ2pELFFBQVE7QUFBQSxJQUNSLE9BQU87QUFBQSxFQUNYLENBQUM7QUFDRCxTQUFPLE1BQU0sUUFBUSxRQUFRLE1BQVM7QUFDdEMsU0FBTyxNQUFNLFFBQVEsT0FBTyxNQUFTO0FBQ3JDLFNBQU8sTUFBTSxRQUFRLGdCQUFnQixnQ0FBZ0M7QUFDckUsU0FBTyxNQUFNLFFBQVEsWUFBWSxlQUFlLEtBQUs7QUFDekQsQ0FBQzsiLAogICJuYW1lcyI6IFtdCn0K
