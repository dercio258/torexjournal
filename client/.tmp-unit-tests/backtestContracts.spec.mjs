// tests/backtestContracts.spec.ts
import test from "node:test";
import assert from "node:assert/strict";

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
function getInstrumentContractSpec(rawSymbol, referencePrice) {
  const clean = (rawSymbol || "XAUUSD").replace(/^.*:/, "").toUpperCase();
  if (clean.includes("XAU") || clean.includes("GOLD")) {
    return { assetClass: "METAL", contractSize: 100, unitLabel: "100 oz/lote", pipSize: 0.1 };
  }
  if (clean.includes("XAG") || clean.includes("SILVER")) {
    return { assetClass: "METAL", contractSize: 5e3, unitLabel: "5.000 oz/lote", pipSize: 0.01 };
  }
  if (clean.includes("BTC") || clean.includes("ETH") || clean.includes("SOL") || clean.includes("BNB") || clean.includes("XRP")) {
    return {
      assetClass: "CRYPTO",
      contractSize: 1,
      unitLabel: "1 unid/lote",
      pipSize: referencePrice >= 100 ? 1 : 0.01
    };
  }
  if (clean.includes("NAS") || clean.includes("US100") || clean.includes("US30") || clean.includes("SPX") || clean.includes("US500") || clean.includes("GER40") || clean.includes("DAX") || clean.includes("HK50") || clean.includes("UK100")) {
    return { assetClass: "INDEX", contractSize: 1, unitLabel: "1 cfd/lote", pipSize: 1 };
  }
  if (/^[A-Z]{6}$/.test(clean)) {
    const isJpy = clean.endsWith("JPY");
    return {
      assetClass: "FOREX",
      contractSize: 1e5,
      unitLabel: "100k/lote",
      pipSize: isJpy ? 0.01 : 1e-4
    };
  }
  return {
    assetClass: "STOCK",
    contractSize: 1,
    unitLabel: "1 a\xE7\xE3o/lote",
    pipSize: 0.01
  };
}
function roundHalfUp(val, decimals = 2) {
  if (!Number.isFinite(val)) return 0;
  const factor = Math.pow(10, Math.max(0, Math.floor(decimals)));
  const sign = val < 0 ? -1 : 1;
  return sign * Math.round((Math.abs(val) + 1e-11) * factor) / factor;
}
function roundMoney(val) {
  return roundHalfUp(val, 2);
}
function fxUsdDivisor(cleanSymbol, spec, entryPrice) {
  if (spec.assetClass === "FOREX" && !cleanSymbol.endsWith("USD") && entryPrice > 0) {
    if (cleanSymbol.startsWith("USD")) return entryPrice;
    if (cleanSymbol.endsWith("JPY")) return Math.max(entryPrice, 80);
  }
  return 1;
}
function calculateInstrumentLots(symbol, entryPrice, slDistancePrice, riskAmountUsd) {
  const spec = getInstrumentContractSpec(symbol, entryPrice);
  const safeSlDist = Math.max(Math.abs(slDistancePrice), 1e-7);
  const pipsAtRisk = roundHalfUp(safeSlDist / Math.max(spec.pipSize, 1e-7), 1);
  if (!Number.isFinite(riskAmountUsd) || riskAmountUsd <= 0 || entryPrice <= 0) {
    return { lots: 0.01, spec, pipsAtRisk };
  }
  const clean = (symbol || "").replace(/^.*:/, "").toUpperCase();
  const divisor = fxUsdDivisor(clean, spec, entryPrice);
  const dollarRiskPerStandardLot = safeSlDist * spec.contractSize / divisor;
  const rawLots = dollarRiskPerStandardLot > 0 ? riskAmountUsd / dollarRiskPerStandardLot : 0.01;
  const clampedLots = Math.min(500, Math.max(0.01, roundHalfUp(rawLots, 2)));
  return { lots: clampedLots, spec, pipsAtRisk };
}
function calculateLotBasedPnl(symbol, side, entryPrice, exitPrice, lots, commission = 0) {
  if (!Number.isFinite(lots) || lots <= 0 || !Number.isFinite(entryPrice) || entryPrice <= 0) {
    return roundMoney(-Math.abs(commission || 0));
  }
  const spec = getInstrumentContractSpec(symbol, entryPrice);
  const clean = (symbol || "").replace(/^.*:/, "").toUpperCase();
  const divisor = fxUsdDivisor(clean, spec, entryPrice);
  const s = String(side).toUpperCase();
  const delta = s === "BUY" ? exitPrice - entryPrice : entryPrice - exitPrice;
  const grossUsd = delta * lots * spec.contractSize / divisor;
  return roundMoney(grossUsd - Math.max(0, commission || 0));
}
function isCrossedImmediateOrder(side, orderType, requestedPrice, bid, spread = 0) {
  const otype = String(orderType).toUpperCase();
  if (otype === "MARKET") return true;
  const s = String(side).toUpperCase();
  const ask = bid + Math.max(0, spread || 0);
  if (otype === "LIMIT") {
    return s === "BUY" && requestedPrice >= ask || s === "SELL" && requestedPrice <= bid;
  }
  if (otype === "STOP") {
    return s === "BUY" && requestedPrice <= ask || s === "SELL" && requestedPrice >= bid;
  }
  return false;
}
function buildMarketExecutionPreview(rawInput) {
  const parsed = OrderIntentInputSchema.safeParse(rawInput);
  const decimals = rawInput.decimals ?? 2;
  const round = (v) => roundHalfUp(v, decimals);
  const safeBid = Number.isFinite(rawInput.bid) && rawInput.bid > 0 ? rawInput.bid : 0;
  const safeSpread = Math.max(0, Number(rawInput.spread) || 0);
  const safeAsk = round(safeBid + safeSpread);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Par\xE2metros de ordem inv\xE1lidos";
    return {
      valid: false,
      validationError: firstIssue,
      executionHint: null,
      immediateFillExpected: false,
      bid: round(safeBid),
      ask: safeAsk,
      spreadPrice: safeSpread,
      entryPrice: round(safeBid),
      stopLoss: 0,
      takeProfit: 0,
      slDistancePrice: 0,
      tpDistancePrice: 0,
      pipsAtRisk: 0,
      lots: 0.01,
      unitLabel: "lote",
      riskAmount: 0,
      grossRewardAtTp: 0,
      netRewardAtTp: 0,
      netLossAtSl: 0,
      effectiveRr: 0
    };
  }
  const d = parsed.data;
  const marketFillPrice = d.side === "BUY" ? safeAsk : round(d.bid);
  const rawRequested = d.requestedPrice && d.requestedPrice > 0 ? round(d.requestedPrice) : marketFillPrice;
  const immediateFillExpected = isCrossedImmediateOrder(d.side, d.orderType, rawRequested, d.bid, safeSpread);
  const entryPrice = immediateFillExpected ? marketFillPrice : rawRequested;
  const slDistancePrice = Math.max(entryPrice * (d.slDistancePct / 100), Math.pow(10, -decimals));
  const tpDistancePrice = slDistancePrice * d.rrTarget;
  const stopLoss = round(d.side === "BUY" ? entryPrice - slDistancePrice : entryPrice + slDistancePrice);
  const takeProfit = round(d.side === "BUY" ? entryPrice + tpDistancePrice : entryPrice - tpDistancePrice);
  const riskAmount = roundMoney(d.balance * d.riskPercent / 100);
  const { lots, spec, pipsAtRisk } = calculateInstrumentLots(d.symbol, entryPrice, slDistancePrice, riskAmount);
  const grossRewardAtTp = calculateLotBasedPnl(d.symbol, d.side, entryPrice, takeProfit, lots, 0);
  const netRewardAtTp = roundMoney(grossRewardAtTp - d.commission);
  const slLossAbs = Math.abs(calculateLotBasedPnl(d.symbol, d.side, entryPrice, stopLoss, lots, 0));
  const netLossAtSl = roundMoney(slLossAbs + d.commission);
  const effectiveRr = netLossAtSl > 0 ? roundHalfUp(netRewardAtTp / netLossAtSl, 2) : d.rrTarget;
  let executionHint = null;
  let validationError = null;
  if (stopLoss <= 0 || takeProfit <= 0) {
    validationError = "N\xEDveis de Stop Loss ou Take Profit resultaram em pre\xE7o inv\xE1lido (<= 0).";
  } else if (d.orderType === "LIMIT") {
    if (immediateFillExpected) {
      const cond = d.side === "BUY" ? `BUY LIMIT \u2265 ASK (${safeAsk.toFixed(decimals)})` : `SELL LIMIT \u2264 BID (${round(d.bid).toFixed(decimals)})`;
      executionHint = `${cond}: preencher\xE1 imediatamente a mercado (${entryPrice.toFixed(decimals)}).`;
    } else {
      executionHint = d.side === "BUY" ? `Aguardar\xE1 recuo do ASK at\xE9 \u2264 ${entryPrice.toFixed(decimals)}` : `Aguardar\xE1 alta do BID at\xE9 \u2265 ${entryPrice.toFixed(decimals)}`;
    }
  } else if (d.orderType === "STOP") {
    if (immediateFillExpected) {
      const cond = d.side === "BUY" ? `BUY STOP \u2264 ASK (${safeAsk.toFixed(decimals)})` : `SELL STOP \u2265 BID (${round(d.bid).toFixed(decimals)})`;
      executionHint = `${cond}: gatilho j\xE1 rompido, preencher\xE1 imediatamente (${entryPrice.toFixed(decimals)}).`;
    } else {
      executionHint = d.side === "BUY" ? `Rompimento: ativar\xE1 quando ASK subir at\xE9 \u2265 ${entryPrice.toFixed(decimals)}` : `Rompimento: ativar\xE1 quando BID cair at\xE9 \u2264 ${entryPrice.toFixed(decimals)}`;
    }
  } else {
    executionHint = d.side === "BUY" ? `Execu\xE7\xE3o imediata na cota\xE7\xE3o ASK (${safeAsk.toFixed(decimals)})` : `Execu\xE7\xE3o imediata na cota\xE7\xE3o BID (${round(d.bid).toFixed(decimals)})`;
  }
  return {
    valid: validationError === null,
    validationError,
    executionHint,
    immediateFillExpected,
    bid: round(d.bid),
    ask: safeAsk,
    spreadPrice: safeSpread,
    entryPrice,
    stopLoss,
    takeProfit,
    slDistancePrice: round(slDistancePrice),
    tpDistancePrice: round(tpDistancePrice),
    pipsAtRisk,
    lots,
    unitLabel: spec.unitLabel,
    riskAmount,
    grossRewardAtTp,
    netRewardAtTp,
    netLossAtSl,
    effectiveRr
  };
}
function sanitizeValidatedOrders(rawOrders) {
  if (!Array.isArray(rawOrders)) return [];
  const valid = [];
  for (const item of rawOrders) {
    const res = ReplayOrderSchema.safeParse(item);
    if (res.success) {
      valid.push(res.data);
    } else if (item && typeof item === "object" && typeof item.id === "string") {
      valid.push(item);
    }
  }
  return valid;
}

// tests/backtestContracts.spec.ts
test("OrderStatusSchema accepts PENDING/OPEN/WIN/LOSS/CANCELLED/CLOSED and ReplayOrderSchema falls back unknown status to CLOSED", () => {
  assert.equal(OrderStatusSchema.parse("OPEN"), "OPEN");
  assert.equal(OrderStatusSchema.parse("WIN"), "WIN");
  assert.equal(OrderStatusSchema.parse("LOSS"), "LOSS");
  assert.equal(OrderStatusSchema.parse("PENDING"), "PENDING");
  assert.equal(OrderStatusSchema.parse("CLOSED"), "CLOSED");
  assert.equal(OrderStatusSchema.parse("CANCELLED"), "CANCELLED");
  assert.equal(ReplayOrderSchema.shape.status.parse("unexpected_status"), "CLOSED");
});
test("sanitizeValidatedOrders preserves journal, psychCheck, nullable MFE/MAE, and SL/partial metadata without corrupting CLOSED orders", () => {
  const raw = [
    {
      id: "ord-cancelled-1",
      symbol: "XAUUSD",
      side: "BUY",
      orderType: "LIMIT",
      entryPrice: 2650,
      stopLoss: 2645,
      initialStopLoss: 2640,
      takeProfit: 2670,
      lots: 0.2,
      riskAmount: 100,
      rrRatio: 2,
      status: "CANCELLED",
      pnl: 0,
      mfe: null,
      mae: null,
      openedAt: 17e11,
      slModifiedAt: 17000003e5,
      parentOrderId: "parent-1",
      isPartialClose: false,
      journalContent: "<p>Clean pullback setup</p>",
      journalImages: ["/uploads/backtest-screenshots/u1/shot1.png"],
      setup: "London Sweep",
      rating: 5,
      psychCheck: {
        feeling: "Calmo",
        followingPlan: "Sim",
        entryDriver: "Gatilho t\xE9cnico",
        riskComfort: "Confort\xE1vel"
      },
      customExtraField: "kept-by-passthrough"
    },
    {
      id: "ord-closed-2",
      symbol: "EURUSD",
      side: "SELL",
      orderType: "MARKET",
      entryPrice: 1.085,
      stopLoss: 1.087,
      takeProfit: 1.081,
      lots: 0.5,
      riskAmount: 100,
      rrRatio: 2,
      status: "CLOSED",
      pnl: 0,
      openedAt: 1700001e6,
      closedAt: 1700002e6
    }
  ];
  const sanitized = sanitizeValidatedOrders(raw);
  assert.equal(sanitized.length, 2);
  const first = sanitized[0];
  assert.equal(first.status, "CANCELLED");
  assert.equal(first.mfe, null);
  assert.equal(first.mae, null);
  assert.equal(first.initialStopLoss, 2640);
  assert.equal(first.slModifiedAt, 17000003e5);
  assert.equal(first.parentOrderId, "parent-1");
  assert.equal(first.isPartialClose, false);
  assert.equal(first.journalContent, "<p>Clean pullback setup</p>");
  assert.deepEqual(first.journalImages, ["/uploads/backtest-screenshots/u1/shot1.png"]);
  assert.equal(first.setup, "London Sweep");
  assert.equal(first.rating, 5);
  assert.equal(first.psychCheck?.feeling, "Calmo");
  assert.equal(first.customExtraField, "kept-by-passthrough");
  assert.equal(sanitized[1].status, "CLOSED");
});
test("calculateInstrumentLots & buildMarketExecutionPreview size risk accurately for XAUUSD and EURUSD", () => {
  const goldLots = calculateInstrumentLots("XAUUSD", 2650, 10, 100);
  assert.equal(goldLots.spec.assetClass, "METAL");
  assert.equal(goldLots.spec.contractSize, 100);
  assert.equal(goldLots.lots, 0.1);
  const eurLots = calculateInstrumentLots("EURUSD", 1.085, 2e-3, 100);
  assert.equal(eurLots.spec.assetClass, "FOREX");
  assert.equal(eurLots.lots, 0.5);
  const buyPreview = buildMarketExecutionPreview({
    symbol: "XAUUSD",
    side: "BUY",
    orderType: "MARKET",
    bid: 2650,
    balance: 1e4,
    riskPercent: 1,
    slDistancePct: 0.5,
    rrTarget: 2,
    spread: 0.5,
    commission: 4,
    decimals: 2
  });
  assert.equal(buyPreview.valid, true);
  assert.equal(buyPreview.ask, 2650.5);
  assert.equal(buyPreview.entryPrice, 2650.5);
  assert.ok(buyPreview.stopLoss < buyPreview.entryPrice);
  assert.ok(buyPreview.takeProfit > buyPreview.entryPrice);
  assert.equal(buyPreview.riskAmount, 100);
  assert.equal(buyPreview.lots, 0.08);
  assert.equal(buyPreview.netRewardAtTp, 208.08);
  assert.equal(buyPreview.netLossAtSl, 110);
});
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vdGVzdHMvYmFja3Rlc3RDb250cmFjdHMuc3BlYy50cyIsICIuLi9zcmMvc2NoZW1hcy9iYWNrdGVzdENvbnRyYWN0cy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHRlc3QgZnJvbSAnbm9kZTp0ZXN0JztcclxuaW1wb3J0IGFzc2VydCBmcm9tICdub2RlOmFzc2VydC9zdHJpY3QnO1xyXG5pbXBvcnQge1xyXG4gICAgT3JkZXJTdGF0dXNTY2hlbWEsXHJcbiAgICBSZXBsYXlPcmRlclNjaGVtYSxcclxuICAgIHNhbml0aXplVmFsaWRhdGVkT3JkZXJzLFxyXG4gICAgY2FsY3VsYXRlSW5zdHJ1bWVudExvdHMsXHJcbiAgICBidWlsZE1hcmtldEV4ZWN1dGlvblByZXZpZXcsXHJcbn0gZnJvbSAnLi4vc3JjL3NjaGVtYXMvYmFja3Rlc3RDb250cmFjdHMudHMnO1xyXG5cclxudGVzdCgnT3JkZXJTdGF0dXNTY2hlbWEgYWNjZXB0cyBQRU5ESU5HL09QRU4vV0lOL0xPU1MvQ0FOQ0VMTEVEL0NMT1NFRCBhbmQgUmVwbGF5T3JkZXJTY2hlbWEgZmFsbHMgYmFjayB1bmtub3duIHN0YXR1cyB0byBDTE9TRUQnLCAoKSA9PiB7XHJcbiAgICBhc3NlcnQuZXF1YWwoT3JkZXJTdGF0dXNTY2hlbWEucGFyc2UoJ09QRU4nKSwgJ09QRU4nKTtcclxuICAgIGFzc2VydC5lcXVhbChPcmRlclN0YXR1c1NjaGVtYS5wYXJzZSgnV0lOJyksICdXSU4nKTtcclxuICAgIGFzc2VydC5lcXVhbChPcmRlclN0YXR1c1NjaGVtYS5wYXJzZSgnTE9TUycpLCAnTE9TUycpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKE9yZGVyU3RhdHVzU2NoZW1hLnBhcnNlKCdQRU5ESU5HJyksICdQRU5ESU5HJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwoT3JkZXJTdGF0dXNTY2hlbWEucGFyc2UoJ0NMT1NFRCcpLCAnQ0xPU0VEJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwoT3JkZXJTdGF0dXNTY2hlbWEucGFyc2UoJ0NBTkNFTExFRCcpLCAnQ0FOQ0VMTEVEJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwoUmVwbGF5T3JkZXJTY2hlbWEuc2hhcGUuc3RhdHVzLnBhcnNlKCd1bmV4cGVjdGVkX3N0YXR1cycpLCAnQ0xPU0VEJyk7XHJcbn0pO1xyXG5cclxudGVzdCgnc2FuaXRpemVWYWxpZGF0ZWRPcmRlcnMgcHJlc2VydmVzIGpvdXJuYWwsIHBzeWNoQ2hlY2ssIG51bGxhYmxlIE1GRS9NQUUsIGFuZCBTTC9wYXJ0aWFsIG1ldGFkYXRhIHdpdGhvdXQgY29ycnVwdGluZyBDTE9TRUQgb3JkZXJzJywgKCkgPT4ge1xyXG4gICAgY29uc3QgcmF3ID0gW1xyXG4gICAgICAgIHtcclxuICAgICAgICAgICAgaWQ6ICdvcmQtY2FuY2VsbGVkLTEnLFxyXG4gICAgICAgICAgICBzeW1ib2w6ICdYQVVVU0QnLFxyXG4gICAgICAgICAgICBzaWRlOiAnQlVZJyxcclxuICAgICAgICAgICAgb3JkZXJUeXBlOiAnTElNSVQnLFxyXG4gICAgICAgICAgICBlbnRyeVByaWNlOiAyNjUwLFxyXG4gICAgICAgICAgICBzdG9wTG9zczogMjY0NSxcclxuICAgICAgICAgICAgaW5pdGlhbFN0b3BMb3NzOiAyNjQwLFxyXG4gICAgICAgICAgICB0YWtlUHJvZml0OiAyNjcwLFxyXG4gICAgICAgICAgICBsb3RzOiAwLjIsXHJcbiAgICAgICAgICAgIHJpc2tBbW91bnQ6IDEwMCxcclxuICAgICAgICAgICAgcnJSYXRpbzogMixcclxuICAgICAgICAgICAgc3RhdHVzOiAnQ0FOQ0VMTEVEJyxcclxuICAgICAgICAgICAgcG5sOiAwLFxyXG4gICAgICAgICAgICBtZmU6IG51bGwsXHJcbiAgICAgICAgICAgIG1hZTogbnVsbCxcclxuICAgICAgICAgICAgb3BlbmVkQXQ6IDE3MDAwMDAwMDAwMDAsXHJcbiAgICAgICAgICAgIHNsTW9kaWZpZWRBdDogMTcwMDAwMDMwMDAwMCxcclxuICAgICAgICAgICAgcGFyZW50T3JkZXJJZDogJ3BhcmVudC0xJyxcclxuICAgICAgICAgICAgaXNQYXJ0aWFsQ2xvc2U6IGZhbHNlLFxyXG4gICAgICAgICAgICBqb3VybmFsQ29udGVudDogJzxwPkNsZWFuIHB1bGxiYWNrIHNldHVwPC9wPicsXHJcbiAgICAgICAgICAgIGpvdXJuYWxJbWFnZXM6IFsnL3VwbG9hZHMvYmFja3Rlc3Qtc2NyZWVuc2hvdHMvdTEvc2hvdDEucG5nJ10sXHJcbiAgICAgICAgICAgIHNldHVwOiAnTG9uZG9uIFN3ZWVwJyxcclxuICAgICAgICAgICAgcmF0aW5nOiA1LFxyXG4gICAgICAgICAgICBwc3ljaENoZWNrOiB7XHJcbiAgICAgICAgICAgICAgICBmZWVsaW5nOiAnQ2FsbW8nLFxyXG4gICAgICAgICAgICAgICAgZm9sbG93aW5nUGxhbjogJ1NpbScsXHJcbiAgICAgICAgICAgICAgICBlbnRyeURyaXZlcjogJ0dhdGlsaG8gdFx1MDBFOWNuaWNvJyxcclxuICAgICAgICAgICAgICAgIHJpc2tDb21mb3J0OiAnQ29uZm9ydFx1MDBFMXZlbCcsXHJcbiAgICAgICAgICAgIH0sXHJcbiAgICAgICAgICAgIGN1c3RvbUV4dHJhRmllbGQ6ICdrZXB0LWJ5LXBhc3N0aHJvdWdoJyxcclxuICAgICAgICB9LFxyXG4gICAgICAgIHtcclxuICAgICAgICAgICAgaWQ6ICdvcmQtY2xvc2VkLTInLFxyXG4gICAgICAgICAgICBzeW1ib2w6ICdFVVJVU0QnLFxyXG4gICAgICAgICAgICBzaWRlOiAnU0VMTCcsXHJcbiAgICAgICAgICAgIG9yZGVyVHlwZTogJ01BUktFVCcsXHJcbiAgICAgICAgICAgIGVudHJ5UHJpY2U6IDEuMDg1LFxyXG4gICAgICAgICAgICBzdG9wTG9zczogMS4wODcsXHJcbiAgICAgICAgICAgIHRha2VQcm9maXQ6IDEuMDgxLFxyXG4gICAgICAgICAgICBsb3RzOiAwLjUsXHJcbiAgICAgICAgICAgIHJpc2tBbW91bnQ6IDEwMCxcclxuICAgICAgICAgICAgcnJSYXRpbzogMixcclxuICAgICAgICAgICAgc3RhdHVzOiAnQ0xPU0VEJyxcclxuICAgICAgICAgICAgcG5sOiAwLFxyXG4gICAgICAgICAgICBvcGVuZWRBdDogMTcwMDAwMTAwMDAwMCxcclxuICAgICAgICAgICAgY2xvc2VkQXQ6IDE3MDAwMDIwMDAwMDAsXHJcbiAgICAgICAgfSxcclxuICAgIF07XHJcblxyXG4gICAgY29uc3Qgc2FuaXRpemVkID0gc2FuaXRpemVWYWxpZGF0ZWRPcmRlcnMocmF3KTtcclxuICAgIGFzc2VydC5lcXVhbChzYW5pdGl6ZWQubGVuZ3RoLCAyKTtcclxuXHJcbiAgICBjb25zdCBmaXJzdCA9IHNhbml0aXplZFswXSBhcyBhbnk7XHJcbiAgICBhc3NlcnQuZXF1YWwoZmlyc3Quc3RhdHVzLCAnQ0FOQ0VMTEVEJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwoZmlyc3QubWZlLCBudWxsKTtcclxuICAgIGFzc2VydC5lcXVhbChmaXJzdC5tYWUsIG51bGwpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGZpcnN0LmluaXRpYWxTdG9wTG9zcywgMjY0MCk7XHJcbiAgICBhc3NlcnQuZXF1YWwoZmlyc3Quc2xNb2RpZmllZEF0LCAxNzAwMDAwMzAwMDAwKTtcclxuICAgIGFzc2VydC5lcXVhbChmaXJzdC5wYXJlbnRPcmRlcklkLCAncGFyZW50LTEnKTtcclxuICAgIGFzc2VydC5lcXVhbChmaXJzdC5pc1BhcnRpYWxDbG9zZSwgZmFsc2UpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGZpcnN0LmpvdXJuYWxDb250ZW50LCAnPHA+Q2xlYW4gcHVsbGJhY2sgc2V0dXA8L3A+Jyk7XHJcbiAgICBhc3NlcnQuZGVlcEVxdWFsKGZpcnN0LmpvdXJuYWxJbWFnZXMsIFsnL3VwbG9hZHMvYmFja3Rlc3Qtc2NyZWVuc2hvdHMvdTEvc2hvdDEucG5nJ10pO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGZpcnN0LnNldHVwLCAnTG9uZG9uIFN3ZWVwJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwoZmlyc3QucmF0aW5nLCA1KTtcclxuICAgIGFzc2VydC5lcXVhbChmaXJzdC5wc3ljaENoZWNrPy5mZWVsaW5nLCAnQ2FsbW8nKTtcclxuICAgIGFzc2VydC5lcXVhbChmaXJzdC5jdXN0b21FeHRyYUZpZWxkLCAna2VwdC1ieS1wYXNzdGhyb3VnaCcpO1xyXG5cclxuICAgIGFzc2VydC5lcXVhbChzYW5pdGl6ZWRbMV0uc3RhdHVzLCAnQ0xPU0VEJyk7XHJcbn0pO1xyXG5cclxudGVzdCgnY2FsY3VsYXRlSW5zdHJ1bWVudExvdHMgJiBidWlsZE1hcmtldEV4ZWN1dGlvblByZXZpZXcgc2l6ZSByaXNrIGFjY3VyYXRlbHkgZm9yIFhBVVVTRCBhbmQgRVVSVVNEJywgKCkgPT4ge1xyXG4gICAgLy8gMTAwIG96L2xvdCBvbiBYQVVVU0QsICQxMCBTTCBkaXN0YW5jZSA9PiAkMSwwMDAgcGVyIHN0YW5kYXJkIGxvdDsgJDEwMCByaXNrID0+IDAuMTAgbG90c1xyXG4gICAgY29uc3QgZ29sZExvdHMgPSBjYWxjdWxhdGVJbnN0cnVtZW50TG90cygnWEFVVVNEJywgMjY1MCwgMTAsIDEwMCk7XHJcbiAgICBhc3NlcnQuZXF1YWwoZ29sZExvdHMuc3BlYy5hc3NldENsYXNzLCAnTUVUQUwnKTtcclxuICAgIGFzc2VydC5lcXVhbChnb2xkTG90cy5zcGVjLmNvbnRyYWN0U2l6ZSwgMTAwKTtcclxuICAgIGFzc2VydC5lcXVhbChnb2xkTG90cy5sb3RzLCAwLjEpO1xyXG5cclxuICAgIC8vIDEwMGsvbG90IG9uIEVVUlVTRCwgMC4wMDIwIFNMIGRpc3RhbmNlICgyMCBwaXBzKSA9PiAkMjAwIHBlciBsb3Q7ICQxMDAgcmlzayA9PiAwLjUwIGxvdHNcclxuICAgIGNvbnN0IGV1ckxvdHMgPSBjYWxjdWxhdGVJbnN0cnVtZW50TG90cygnRVVSVVNEJywgMS4wODUsIDAuMDAyLCAxMDApO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGV1ckxvdHMuc3BlYy5hc3NldENsYXNzLCAnRk9SRVgnKTtcclxuICAgIGFzc2VydC5lcXVhbChldXJMb3RzLmxvdHMsIDAuNSk7XHJcblxyXG4gICAgY29uc3QgYnV5UHJldmlldyA9IGJ1aWxkTWFya2V0RXhlY3V0aW9uUHJldmlldyh7XHJcbiAgICAgICAgc3ltYm9sOiAnWEFVVVNEJyxcclxuICAgICAgICBzaWRlOiAnQlVZJyxcclxuICAgICAgICBvcmRlclR5cGU6ICdNQVJLRVQnLFxyXG4gICAgICAgIGJpZDogMjY1MCxcclxuICAgICAgICBiYWxhbmNlOiAxMDAwMCxcclxuICAgICAgICByaXNrUGVyY2VudDogMSxcclxuICAgICAgICBzbERpc3RhbmNlUGN0OiAwLjUsXHJcbiAgICAgICAgcnJUYXJnZXQ6IDIsXHJcbiAgICAgICAgc3ByZWFkOiAwLjUsXHJcbiAgICAgICAgY29tbWlzc2lvbjogNCxcclxuICAgICAgICBkZWNpbWFsczogMixcclxuICAgIH0pO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGJ1eVByZXZpZXcudmFsaWQsIHRydWUpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGJ1eVByZXZpZXcuYXNrLCAyNjUwLjUpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGJ1eVByZXZpZXcuZW50cnlQcmljZSwgMjY1MC41KTtcclxuICAgIGFzc2VydC5vayhidXlQcmV2aWV3LnN0b3BMb3NzIDwgYnV5UHJldmlldy5lbnRyeVByaWNlKTtcclxuICAgIGFzc2VydC5vayhidXlQcmV2aWV3LnRha2VQcm9maXQgPiBidXlQcmV2aWV3LmVudHJ5UHJpY2UpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGJ1eVByZXZpZXcucmlza0Ftb3VudCwgMTAwKTtcclxuICAgIC8vIFNMIGRpc3RhbmNlID0gMjY1MC41ICogMC41JSA9IDEzLjI1MjUgPT4gJDEwMCAvICQxLDMyNS4yNS9sb3QgPSAwLjA4IGxvdHMgPT4gZ3Jvc3NSZXdhcmRAVFAgPSAyMTIuMDggLSA0IGNvbW0gPSAyMDguMDhcclxuICAgIGFzc2VydC5lcXVhbChidXlQcmV2aWV3LmxvdHMsIDAuMDgpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGJ1eVByZXZpZXcubmV0UmV3YXJkQXRUcCwgMjA4LjA4KTtcclxuICAgIGFzc2VydC5lcXVhbChidXlQcmV2aWV3Lm5ldExvc3NBdFNsLCAxMTApO1xyXG59KTtcclxuIiwgImltcG9ydCB7IHogfSBmcm9tICd6b2QnO1xyXG5pbXBvcnQgeyBLTGluZURhdGEgfSBmcm9tICdrbGluZWNoYXJ0cyc7XHJcbmltcG9ydCB7IFJlcGxheU9yZGVyIH0gZnJvbSAnLi4vY29tcG9uZW50cy9rbGluZS1yZXBsYXkvdHlwZXMnO1xyXG5leHBvcnQgdHlwZSB7IFJlcGxheU9yZGVyIH07XHJcblxyXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XHJcbi8vIDEuIENPUkUgWk9EIFNDSEVNQVMgRk9SIE1BUktFVCBFWEVDVVRJT04sIE9SREVSUywgQ0FORExFUyAmIFNOQVBTSE9UU1xyXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XHJcblxyXG5leHBvcnQgY29uc3QgT3JkZXJTaWRlU2NoZW1hID0gei5lbnVtKFsnQlVZJywgJ1NFTEwnXSk7XHJcbmV4cG9ydCBjb25zdCBPcmRlclR5cGVTY2hlbWEgPSB6LmVudW0oWydNQVJLRVQnLCAnTElNSVQnLCAnU1RPUCddKTtcclxuZXhwb3J0IGNvbnN0IE9yZGVyU3RhdHVzU2NoZW1hID0gei5lbnVtKFsnUEVORElORycsICdPUEVOJywgJ1dJTicsICdMT1NTJywgJ0NBTkNFTExFRCcsICdDTE9TRUQnXSk7XHJcbmV4cG9ydCBjb25zdCBFeGl0UmVhc29uU2NoZW1hID0gei5lbnVtKFsnVFAnLCAnU0wnLCAnTUFOVUFMJ10pO1xyXG5cclxuZXhwb3J0IGNvbnN0IE9yZGVyUHN5Y2hDaGVja1NjaGVtYSA9IHpcclxuICAgIC5vYmplY3Qoe1xyXG4gICAgICAgIGZlZWxpbmc6IHouc3RyaW5nKCkubWF4KDI0MCkubnVsbGFibGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGZvbGxvd2luZ1BsYW46IHouc3RyaW5nKCkubWF4KDI0MCkubnVsbGFibGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGVudHJ5RHJpdmVyOiB6LnN0cmluZygpLm1heCgyNDApLm51bGxhYmxlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICByaXNrQ29tZm9ydDogei5zdHJpbmcoKS5tYXgoMjQwKS5udWxsYWJsZSgpLm9wdGlvbmFsKCksXHJcbiAgICB9KVxyXG4gICAgLnBhc3N0aHJvdWdoKCk7XHJcblxyXG5leHBvcnQgY29uc3QgUmVwbGF5T3JkZXJTY2hlbWEgPSB6XHJcbiAgICAub2JqZWN0KHtcclxuICAgICAgICBpZDogei5zdHJpbmcoKS5taW4oMSksXHJcbiAgICAgICAgc3ltYm9sOiB6LnN0cmluZygpLm1pbigxKSxcclxuICAgICAgICBzaWRlOiBPcmRlclNpZGVTY2hlbWEsXHJcbiAgICAgICAgb3JkZXJUeXBlOiBPcmRlclR5cGVTY2hlbWEuY2F0Y2goJ01BUktFVCcpLFxyXG4gICAgICAgIGVudHJ5UHJpY2U6IHoubnVtYmVyKCkuZmluaXRlKCkubm9ubmVnYXRpdmUoKSxcclxuICAgICAgICBzdG9wTG9zczogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLmNhdGNoKDApLFxyXG4gICAgICAgIGluaXRpYWxTdG9wTG9zczogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgdGFrZVByb2ZpdDogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLmNhdGNoKDApLFxyXG4gICAgICAgIGxvdHM6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoKS5jYXRjaCgwLjAxKSxcclxuICAgICAgICByaXNrQW1vdW50OiB6Lm51bWJlcigpLmZpbml0ZSgpLm5vbm5lZ2F0aXZlKCkuY2F0Y2goMCksXHJcbiAgICAgICAgcnJSYXRpbzogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLmNhdGNoKDEpLFxyXG4gICAgICAgIHNwcmVhZDogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgY29tbWlzc2lvbjogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgcGFyZW50T3JkZXJJZDogei5zdHJpbmcoKS5tYXgoOTYpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgaXNQYXJ0aWFsQ2xvc2U6IHouYm9vbGVhbigpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgc3RhdHVzOiBPcmRlclN0YXR1c1NjaGVtYS5jYXRjaCgnQ0xPU0VEJyksXHJcbiAgICAgICAgZXhpdFByaWNlOiB6Lm51bWJlcigpLmZpbml0ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgZXhpdFJlYXNvbjogRXhpdFJlYXNvblNjaGVtYS5vcHRpb25hbCgpLFxyXG4gICAgICAgIHBubDogei5udW1iZXIoKS5maW5pdGUoKS5jYXRjaCgwKSxcclxuICAgICAgICByTXVsdGlwbGU6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBtZmU6IHoucHJlcHJvY2VzcyhcclxuICAgICAgICAgICAgKHYpID0+ICh2ID09PSBudWxsID8gbnVsbCA6IHYgPT09IHVuZGVmaW5lZCA/IHVuZGVmaW5lZCA6IE1hdGguYWJzKE51bWJlcih2KSkgfHwgMCksXHJcbiAgICAgICAgICAgIHoubnVtYmVyKCkuZmluaXRlKCkubm9ubmVnYXRpdmUoKS5udWxsYWJsZSgpLm9wdGlvbmFsKClcclxuICAgICAgICApLFxyXG4gICAgICAgIG1hZTogei5wcmVwcm9jZXNzKFxyXG4gICAgICAgICAgICAodikgPT4gKHYgPT09IG51bGwgPyBudWxsIDogdiA9PT0gdW5kZWZpbmVkID8gdW5kZWZpbmVkIDogTWF0aC5hYnMoTnVtYmVyKHYpKSB8fCAwKSxcclxuICAgICAgICAgICAgei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLm51bGxhYmxlKCkub3B0aW9uYWwoKVxyXG4gICAgICAgICksXHJcbiAgICAgICAgb3BlbmVkQXQ6IHoubnVtYmVyKCkuZmluaXRlKCksXHJcbiAgICAgICAgZmlsbGVkQXQ6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBjbG9zZWRBdDogei5udW1iZXIoKS5maW5pdGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGNhbmNlbGxlZEF0OiB6Lm51bWJlcigpLmZpbml0ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgbWFudWFsQ2xvc2VBdDogei5udW1iZXIoKS5maW5pdGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIG1hbnVhbENsb3NlUHJpY2U6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBzbE1vZGlmaWVkQXQ6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBpc0ltcG9ydGVkVHJhZGU6IHouYm9vbGVhbigpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgaGlzdG9yaWNhbEV4aXRQcmljZTogei5udW1iZXIoKS5maW5pdGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGhpc3RvcmljYWxDbG9zZWRBdDogei5udW1iZXIoKS5maW5pdGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGhpc3RvcmljYWxQbmw6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBoaXN0b3JpY2FsRXhpdFJlYXNvbjogRXhpdFJlYXNvblNjaGVtYS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGpvdXJuYWxDb250ZW50OiB6LnN0cmluZygpLm1heCg2NDAwMCkub3B0aW9uYWwoKSxcclxuICAgICAgICBqb3VybmFsSW1hZ2VzOiB6LmFycmF5KHouc3RyaW5nKCkpLm1heCgyNSkub3B0aW9uYWwoKSxcclxuICAgICAgICBzZXR1cDogei5zdHJpbmcoKS5tYXgoMTIwKS5udWxsYWJsZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgcmF0aW5nOiB6Lm51bWJlcigpLm1pbigwKS5tYXgoNSkub3B0aW9uYWwoKSxcclxuICAgICAgICBwc3ljaENoZWNrOiB6LnByZXByb2Nlc3MoXHJcbiAgICAgICAgICAgICh2KSA9PiB7XHJcbiAgICAgICAgICAgICAgICBpZiAodiA9PT0gbnVsbCB8fCB2ID09PSB1bmRlZmluZWQgfHwgdiA9PT0gJycpIHJldHVybiB1bmRlZmluZWQ7XHJcbiAgICAgICAgICAgICAgICBpZiAodHlwZW9mIHYgPT09ICdzdHJpbmcnKSByZXR1cm4geyBmZWVsaW5nOiB2LnRyaW0oKS5zbGljZSgwLCAyNDApIH07XHJcbiAgICAgICAgICAgICAgICByZXR1cm4gdjtcclxuICAgICAgICAgICAgfSxcclxuICAgICAgICAgICAgT3JkZXJQc3ljaENoZWNrU2NoZW1hLm9wdGlvbmFsKClcclxuICAgICAgICApLFxyXG4gICAgICAgIGpvdXJuYWxFbW90aW9uOiB6LnN0cmluZygpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgam91cm5hbFNldHVwOiB6LnN0cmluZygpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgam91cm5hbEV4ZWN1dGlvbjogei5zdHJpbmcoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGpvdXJuYWxMZXNzb246IHouc3RyaW5nKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBqb3VybmFsUmF0aW5nOiB6Lm51bWJlcigpLm1pbigwKS5tYXgoNSkub3B0aW9uYWwoKSxcclxuICAgICAgICBqb3VybmFsTm90ZXM6IHouc3RyaW5nKCkub3B0aW9uYWwoKSxcclxuICAgIH0pXHJcbiAgICAucGFzc3Rocm91Z2goKTtcclxuXHJcbmV4cG9ydCBjb25zdCBUaWNrZXREZWZhdWx0c1NjaGVtYSA9IHoub2JqZWN0KHtcclxuICAgIG9yZGVyU2lkZTogT3JkZXJTaWRlU2NoZW1hLmNhdGNoKCdCVVknKSxcclxuICAgIG9yZGVyVHlwZTogT3JkZXJUeXBlU2NoZW1hLmNhdGNoKCdNQVJLRVQnKSxcclxuICAgIHJpc2tQZXJjZW50OiB6Lm51bWJlcigpLmZpbml0ZSgpLm1pbigwLjA1KS5tYXgoNTApLmNhdGNoKDEuMCksXHJcbiAgICBzbERpc3RhbmNlUGN0OiB6Lm51bWJlcigpLmZpbml0ZSgpLm1pbigwLjAxKS5tYXgoMjUpLmNhdGNoKDAuMyksXHJcbiAgICByclRhcmdldDogei5udW1iZXIoKS5maW5pdGUoKS5taW4oMC4xKS5tYXgoNTApLmNhdGNoKDIuMCksXHJcbiAgICBzcHJlYWQ6IHoubnVtYmVyKCkuZmluaXRlKCkubWluKDApLm1heCgxMDAwMCkuY2F0Y2goMCksXHJcbiAgICBjb21taXNzaW9uOiB6Lm51bWJlcigpLmZpbml0ZSgpLm1pbigwKS5tYXgoMTAwMDApLmNhdGNoKDApLFxyXG59KTtcclxuXHJcbmV4cG9ydCBjb25zdCBDYW5kbGVCYXJTY2hlbWEgPSB6Lm9iamVjdCh7XHJcbiAgICB0aW1lc3RhbXA6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoKSxcclxuICAgIG9wZW46IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoKSxcclxuICAgIGhpZ2g6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoKSxcclxuICAgIGxvdzogei5udW1iZXIoKS5maW5pdGUoKS5wb3NpdGl2ZSgpLFxyXG4gICAgY2xvc2U6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoKSxcclxuICAgIHZvbHVtZTogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLmRlZmF1bHQoMCksXHJcbn0pO1xyXG5cclxuZXhwb3J0IGNvbnN0IE9yZGVySW50ZW50SW5wdXRTY2hlbWEgPSB6Lm9iamVjdCh7XHJcbiAgICBzeW1ib2w6IHouc3RyaW5nKCkubWluKDEsICdBdGl2byBpbnZcdTAwRTFsaWRvJyksXHJcbiAgICBzaWRlOiBPcmRlclNpZGVTY2hlbWEsXHJcbiAgICBvcmRlclR5cGU6IE9yZGVyVHlwZVNjaGVtYSxcclxuICAgIGJpZDogei5udW1iZXIoKS5maW5pdGUoKS5wb3NpdGl2ZSgnU2VtIGNvdGFcdTAwRTdcdTAwRTNvIGF0aXZhIG5vIGdyXHUwMEUxZmljbycpLFxyXG4gICAgcmVxdWVzdGVkUHJpY2U6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoJ1ByZVx1MDBFN28gZGUgZW50cmFkYSBkZXZlIHNlciBtYWlvciBxdWUgemVybycpLm51bGxhYmxlKCkub3B0aW9uYWwoKSxcclxuICAgIGJhbGFuY2U6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoJ1NhbGRvIGRhIGNvbnRhIGRldmUgc2VyIHBvc2l0aXZvJyksXHJcbiAgICByaXNrUGVyY2VudDogei5udW1iZXIoKS5maW5pdGUoKS5taW4oMC4wNSwgJ1Jpc2NvIG1cdTAwRURuaW1vIFx1MDBFOSAwLjA1JScpLm1heCg1MCwgJ1Jpc2NvIG1cdTAwRTF4aW1vIHBlcm1pdGlkbyBwb3Igb3BlcmFcdTAwRTdcdTAwRTNvIFx1MDBFOSA1MCUnKSxcclxuICAgIHNsRGlzdGFuY2VQY3Q6IHoubnVtYmVyKCkuZmluaXRlKCkubWluKDAuMDEsICdEaXN0XHUwMEUybmNpYSBkZSBTdG9wIG1cdTAwRURuaW1hIFx1MDBFOSAwLjAxJScpLm1heCgyNSwgJ0Rpc3RcdTAwRTJuY2lhIGRlIFN0b3AgbVx1MDBFMXhpbWEgXHUwMEU5IDI1JScpLFxyXG4gICAgcnJUYXJnZXQ6IHoubnVtYmVyKCkuZmluaXRlKCkubWluKDAuMSwgJ1I6UiBtXHUwMEVEbmltbyBcdTAwRTkgMC4xJykubWF4KDUwLCAnUjpSIG1cdTAwRTF4aW1vIFx1MDBFOSA1MCcpLFxyXG4gICAgc3ByZWFkOiB6Lm51bWJlcigpLmZpbml0ZSgpLm1pbigwLCAnU3ByZWFkIG5cdTAwRTNvIHBvZGUgc2VyIG5lZ2F0aXZvJykuZGVmYXVsdCgwKSxcclxuICAgIGNvbW1pc3Npb246IHoubnVtYmVyKCkuZmluaXRlKCkubWluKDAsICdDb21pc3NcdTAwRTNvIG5cdTAwRTNvIHBvZGUgc2VyIG5lZ2F0aXZhJykuZGVmYXVsdCgwKSxcclxuICAgIGRlY2ltYWxzOiB6Lm51bWJlcigpLmludCgpLm1pbigwKS5tYXgoOCkuZGVmYXVsdCgyKSxcclxufSk7XHJcblxyXG5leHBvcnQgdHlwZSBPcmRlckludGVudElucHV0ID0gei5pbnB1dDx0eXBlb2YgT3JkZXJJbnRlbnRJbnB1dFNjaGVtYT47XHJcblxyXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XHJcbi8vIDIuIElOU1RSVU1FTlQgQ09OVFJBQ1QgU1BFQ0lGSUNBVElPTiAmIFJFQUxJU1RJQyBMT1QgU0laSU5HXHJcbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgSW5zdHJ1bWVudENvbnRyYWN0U3BlYyB7XHJcbiAgICBhc3NldENsYXNzOiAnRk9SRVgnIHwgJ01FVEFMJyB8ICdJTkRFWCcgfCAnQ1JZUFRPJyB8ICdTVE9DSyc7XHJcbiAgICBjb250cmFjdFNpemU6IG51bWJlcjtcclxuICAgIHVuaXRMYWJlbDogc3RyaW5nO1xyXG4gICAgcGlwU2l6ZTogbnVtYmVyO1xyXG59XHJcblxyXG5leHBvcnQgZnVuY3Rpb24gZ2V0SW5zdHJ1bWVudENvbnRyYWN0U3BlYyhyYXdTeW1ib2w6IHN0cmluZywgcmVmZXJlbmNlUHJpY2U6IG51bWJlcik6IEluc3RydW1lbnRDb250cmFjdFNwZWMge1xyXG4gICAgY29uc3QgY2xlYW4gPSAocmF3U3ltYm9sIHx8ICdYQVVVU0QnKS5yZXBsYWNlKC9eLio6LywgJycpLnRvVXBwZXJDYXNlKCk7XHJcblxyXG4gICAgaWYgKGNsZWFuLmluY2x1ZGVzKCdYQVUnKSB8fCBjbGVhbi5pbmNsdWRlcygnR09MRCcpKSB7XHJcbiAgICAgICAgcmV0dXJuIHsgYXNzZXRDbGFzczogJ01FVEFMJywgY29udHJhY3RTaXplOiAxMDAsIHVuaXRMYWJlbDogJzEwMCBvei9sb3RlJywgcGlwU2l6ZTogMC4xIH07XHJcbiAgICB9XHJcbiAgICBpZiAoY2xlYW4uaW5jbHVkZXMoJ1hBRycpIHx8IGNsZWFuLmluY2x1ZGVzKCdTSUxWRVInKSkge1xyXG4gICAgICAgIHJldHVybiB7IGFzc2V0Q2xhc3M6ICdNRVRBTCcsIGNvbnRyYWN0U2l6ZTogNTAwMCwgdW5pdExhYmVsOiAnNS4wMDAgb3ovbG90ZScsIHBpcFNpemU6IDAuMDEgfTtcclxuICAgIH1cclxuICAgIGlmIChjbGVhbi5pbmNsdWRlcygnQlRDJykgfHwgY2xlYW4uaW5jbHVkZXMoJ0VUSCcpIHx8IGNsZWFuLmluY2x1ZGVzKCdTT0wnKSB8fCBjbGVhbi5pbmNsdWRlcygnQk5CJykgfHwgY2xlYW4uaW5jbHVkZXMoJ1hSUCcpKSB7XHJcbiAgICAgICAgcmV0dXJuIHtcclxuICAgICAgICAgICAgYXNzZXRDbGFzczogJ0NSWVBUTycsXHJcbiAgICAgICAgICAgIGNvbnRyYWN0U2l6ZTogMSxcclxuICAgICAgICAgICAgdW5pdExhYmVsOiAnMSB1bmlkL2xvdGUnLFxyXG4gICAgICAgICAgICBwaXBTaXplOiByZWZlcmVuY2VQcmljZSA+PSAxMDAgPyAxIDogMC4wMSxcclxuICAgICAgICB9O1xyXG4gICAgfVxyXG4gICAgaWYgKFxyXG4gICAgICAgIGNsZWFuLmluY2x1ZGVzKCdOQVMnKSB8fFxyXG4gICAgICAgIGNsZWFuLmluY2x1ZGVzKCdVUzEwMCcpIHx8XHJcbiAgICAgICAgY2xlYW4uaW5jbHVkZXMoJ1VTMzAnKSB8fFxyXG4gICAgICAgIGNsZWFuLmluY2x1ZGVzKCdTUFgnKSB8fFxyXG4gICAgICAgIGNsZWFuLmluY2x1ZGVzKCdVUzUwMCcpIHx8XHJcbiAgICAgICAgY2xlYW4uaW5jbHVkZXMoJ0dFUjQwJykgfHxcclxuICAgICAgICBjbGVhbi5pbmNsdWRlcygnREFYJykgfHxcclxuICAgICAgICBjbGVhbi5pbmNsdWRlcygnSEs1MCcpIHx8XHJcbiAgICAgICAgY2xlYW4uaW5jbHVkZXMoJ1VLMTAwJylcclxuICAgICkge1xyXG4gICAgICAgIHJldHVybiB7IGFzc2V0Q2xhc3M6ICdJTkRFWCcsIGNvbnRyYWN0U2l6ZTogMSwgdW5pdExhYmVsOiAnMSBjZmQvbG90ZScsIHBpcFNpemU6IDEgfTtcclxuICAgIH1cclxuICAgIGlmICgvXltBLVpdezZ9JC8udGVzdChjbGVhbikpIHtcclxuICAgICAgICBjb25zdCBpc0pweSA9IGNsZWFuLmVuZHNXaXRoKCdKUFknKTtcclxuICAgICAgICByZXR1cm4ge1xyXG4gICAgICAgICAgICBhc3NldENsYXNzOiAnRk9SRVgnLFxyXG4gICAgICAgICAgICBjb250cmFjdFNpemU6IDEwMF8wMDAsXHJcbiAgICAgICAgICAgIHVuaXRMYWJlbDogJzEwMGsvbG90ZScsXHJcbiAgICAgICAgICAgIHBpcFNpemU6IGlzSnB5ID8gMC4wMSA6IDAuMDAwMSxcclxuICAgICAgICB9O1xyXG4gICAgfVxyXG4gICAgcmV0dXJuIHtcclxuICAgICAgICBhc3NldENsYXNzOiAnU1RPQ0snLFxyXG4gICAgICAgIGNvbnRyYWN0U2l6ZTogMSxcclxuICAgICAgICB1bml0TGFiZWw6ICcxIGFcdTAwRTdcdTAwRTNvL2xvdGUnLFxyXG4gICAgICAgIHBpcFNpemU6IDAuMDEsXHJcbiAgICB9O1xyXG59XHJcblxyXG4vKipcclxuICogQ2FsY3VsYXRlcyByZWFsaXN0aWMgYnJva2VyIGxvdCBzaXppbmcgKGAwLjAxYCB0byBgNTAwLjAwYCBsb3RzKSBmcm9tIGAkUmlza2AgYW5kIGB8RW50cnkgLSBTTHxgLlxyXG4gKi9cclxuZXhwb3J0IGZ1bmN0aW9uIHJvdW5kSGFsZlVwKHZhbDogbnVtYmVyLCBkZWNpbWFscyA9IDIpOiBudW1iZXIge1xyXG4gICAgaWYgKCFOdW1iZXIuaXNGaW5pdGUodmFsKSkgcmV0dXJuIDA7XHJcbiAgICBjb25zdCBmYWN0b3IgPSBNYXRoLnBvdygxMCwgTWF0aC5tYXgoMCwgTWF0aC5mbG9vcihkZWNpbWFscykpKTtcclxuICAgIGNvbnN0IHNpZ24gPSB2YWwgPCAwID8gLTEgOiAxO1xyXG4gICAgcmV0dXJuIChzaWduICogTWF0aC5yb3VuZCgoTWF0aC5hYnModmFsKSArIDFlLTExKSAqIGZhY3RvcikpIC8gZmFjdG9yO1xyXG59XHJcblxyXG5leHBvcnQgZnVuY3Rpb24gcm91bmRNb25leSh2YWw6IG51bWJlcik6IG51bWJlciB7XHJcbiAgICByZXR1cm4gcm91bmRIYWxmVXAodmFsLCAyKTtcclxufVxyXG5cclxuZnVuY3Rpb24gZnhVc2REaXZpc29yKGNsZWFuU3ltYm9sOiBzdHJpbmcsIHNwZWM6IEluc3RydW1lbnRDb250cmFjdFNwZWMsIGVudHJ5UHJpY2U6IG51bWJlcik6IG51bWJlciB7XHJcbiAgICBpZiAoc3BlYy5hc3NldENsYXNzID09PSAnRk9SRVgnICYmICFjbGVhblN5bWJvbC5lbmRzV2l0aCgnVVNEJykgJiYgZW50cnlQcmljZSA+IDApIHtcclxuICAgICAgICBpZiAoY2xlYW5TeW1ib2wuc3RhcnRzV2l0aCgnVVNEJykpIHJldHVybiBlbnRyeVByaWNlO1xyXG4gICAgICAgIGlmIChjbGVhblN5bWJvbC5lbmRzV2l0aCgnSlBZJykpIHJldHVybiBNYXRoLm1heChlbnRyeVByaWNlLCA4MCk7XHJcbiAgICB9XHJcbiAgICByZXR1cm4gMTtcclxufVxyXG5cclxuZXhwb3J0IGZ1bmN0aW9uIGNhbGN1bGF0ZUluc3RydW1lbnRMb3RzKFxyXG4gICAgc3ltYm9sOiBzdHJpbmcsXHJcbiAgICBlbnRyeVByaWNlOiBudW1iZXIsXHJcbiAgICBzbERpc3RhbmNlUHJpY2U6IG51bWJlcixcclxuICAgIHJpc2tBbW91bnRVc2Q6IG51bWJlclxyXG4pOiB7IGxvdHM6IG51bWJlcjsgc3BlYzogSW5zdHJ1bWVudENvbnRyYWN0U3BlYzsgcGlwc0F0UmlzazogbnVtYmVyIH0ge1xyXG4gICAgY29uc3Qgc3BlYyA9IGdldEluc3RydW1lbnRDb250cmFjdFNwZWMoc3ltYm9sLCBlbnRyeVByaWNlKTtcclxuICAgIGNvbnN0IHNhZmVTbERpc3QgPSBNYXRoLm1heChNYXRoLmFicyhzbERpc3RhbmNlUHJpY2UpLCAxZS03KTtcclxuICAgIGNvbnN0IHBpcHNBdFJpc2sgPSByb3VuZEhhbGZVcChzYWZlU2xEaXN0IC8gTWF0aC5tYXgoc3BlYy5waXBTaXplLCAxZS03KSwgMSk7XHJcblxyXG4gICAgaWYgKCFOdW1iZXIuaXNGaW5pdGUocmlza0Ftb3VudFVzZCkgfHwgcmlza0Ftb3VudFVzZCA8PSAwIHx8IGVudHJ5UHJpY2UgPD0gMCkge1xyXG4gICAgICAgIHJldHVybiB7IGxvdHM6IDAuMDEsIHNwZWMsIHBpcHNBdFJpc2sgfTtcclxuICAgIH1cclxuXHJcbiAgICBjb25zdCBjbGVhbiA9IChzeW1ib2wgfHwgJycpLnJlcGxhY2UoL14uKjovLCAnJykudG9VcHBlckNhc2UoKTtcclxuICAgIGNvbnN0IGRpdmlzb3IgPSBmeFVzZERpdmlzb3IoY2xlYW4sIHNwZWMsIGVudHJ5UHJpY2UpO1xyXG4gICAgY29uc3QgZG9sbGFyUmlza1BlclN0YW5kYXJkTG90ID0gKHNhZmVTbERpc3QgKiBzcGVjLmNvbnRyYWN0U2l6ZSkgLyBkaXZpc29yO1xyXG5cclxuICAgIGNvbnN0IHJhd0xvdHMgPSBkb2xsYXJSaXNrUGVyU3RhbmRhcmRMb3QgPiAwID8gcmlza0Ftb3VudFVzZCAvIGRvbGxhclJpc2tQZXJTdGFuZGFyZExvdCA6IDAuMDE7XHJcbiAgICBjb25zdCBjbGFtcGVkTG90cyA9IE1hdGgubWluKDUwMCwgTWF0aC5tYXgoMC4wMSwgcm91bmRIYWxmVXAocmF3TG90cywgMikpKTtcclxuXHJcbiAgICByZXR1cm4geyBsb3RzOiBjbGFtcGVkTG90cywgc3BlYywgcGlwc0F0UmlzayB9O1xyXG59XHJcblxyXG5leHBvcnQgZnVuY3Rpb24gY2FsY3VsYXRlTG90QmFzZWRQbmwoXHJcbiAgICBzeW1ib2w6IHN0cmluZyxcclxuICAgIHNpZGU6ICdCVVknIHwgJ1NFTEwnIHwgc3RyaW5nLFxyXG4gICAgZW50cnlQcmljZTogbnVtYmVyLFxyXG4gICAgZXhpdFByaWNlOiBudW1iZXIsXHJcbiAgICBsb3RzOiBudW1iZXIsXHJcbiAgICBjb21taXNzaW9uID0gMFxyXG4pOiBudW1iZXIge1xyXG4gICAgaWYgKCFOdW1iZXIuaXNGaW5pdGUobG90cykgfHwgbG90cyA8PSAwIHx8ICFOdW1iZXIuaXNGaW5pdGUoZW50cnlQcmljZSkgfHwgZW50cnlQcmljZSA8PSAwKSB7XHJcbiAgICAgICAgcmV0dXJuIHJvdW5kTW9uZXkoLU1hdGguYWJzKGNvbW1pc3Npb24gfHwgMCkpO1xyXG4gICAgfVxyXG4gICAgY29uc3Qgc3BlYyA9IGdldEluc3RydW1lbnRDb250cmFjdFNwZWMoc3ltYm9sLCBlbnRyeVByaWNlKTtcclxuICAgIGNvbnN0IGNsZWFuID0gKHN5bWJvbCB8fCAnJykucmVwbGFjZSgvXi4qOi8sICcnKS50b1VwcGVyQ2FzZSgpO1xyXG4gICAgY29uc3QgZGl2aXNvciA9IGZ4VXNkRGl2aXNvcihjbGVhbiwgc3BlYywgZW50cnlQcmljZSk7XHJcbiAgICBjb25zdCBzID0gU3RyaW5nKHNpZGUpLnRvVXBwZXJDYXNlKCk7XHJcbiAgICBjb25zdCBkZWx0YSA9IHMgPT09ICdCVVknID8gZXhpdFByaWNlIC0gZW50cnlQcmljZSA6IGVudHJ5UHJpY2UgLSBleGl0UHJpY2U7XHJcbiAgICBjb25zdCBncm9zc1VzZCA9IChkZWx0YSAqIGxvdHMgKiBzcGVjLmNvbnRyYWN0U2l6ZSkgLyBkaXZpc29yO1xyXG4gICAgcmV0dXJuIHJvdW5kTW9uZXkoZ3Jvc3NVc2QgLSBNYXRoLm1heCgwLCBjb21taXNzaW9uIHx8IDApKTtcclxufVxyXG5cclxuZXhwb3J0IGZ1bmN0aW9uIGlzQ3Jvc3NlZEltbWVkaWF0ZU9yZGVyKFxyXG4gICAgc2lkZTogJ0JVWScgfCAnU0VMTCcgfCBzdHJpbmcsXHJcbiAgICBvcmRlclR5cGU6ICdNQVJLRVQnIHwgJ0xJTUlUJyB8ICdTVE9QJyB8IHN0cmluZyxcclxuICAgIHJlcXVlc3RlZFByaWNlOiBudW1iZXIsXHJcbiAgICBiaWQ6IG51bWJlcixcclxuICAgIHNwcmVhZCA9IDBcclxuKTogYm9vbGVhbiB7XHJcbiAgICBjb25zdCBvdHlwZSA9IFN0cmluZyhvcmRlclR5cGUpLnRvVXBwZXJDYXNlKCk7XHJcbiAgICBpZiAob3R5cGUgPT09ICdNQVJLRVQnKSByZXR1cm4gdHJ1ZTtcclxuICAgIGNvbnN0IHMgPSBTdHJpbmcoc2lkZSkudG9VcHBlckNhc2UoKTtcclxuICAgIGNvbnN0IGFzayA9IGJpZCArIE1hdGgubWF4KDAsIHNwcmVhZCB8fCAwKTtcclxuICAgIGlmIChvdHlwZSA9PT0gJ0xJTUlUJykge1xyXG4gICAgICAgIHJldHVybiAocyA9PT0gJ0JVWScgJiYgcmVxdWVzdGVkUHJpY2UgPj0gYXNrKSB8fCAocyA9PT0gJ1NFTEwnICYmIHJlcXVlc3RlZFByaWNlIDw9IGJpZCk7XHJcbiAgICB9XHJcbiAgICBpZiAob3R5cGUgPT09ICdTVE9QJykge1xyXG4gICAgICAgIHJldHVybiAocyA9PT0gJ0JVWScgJiYgcmVxdWVzdGVkUHJpY2UgPD0gYXNrKSB8fCAocyA9PT0gJ1NFTEwnICYmIHJlcXVlc3RlZFByaWNlID49IGJpZCk7XHJcbiAgICB9XHJcbiAgICByZXR1cm4gZmFsc2U7XHJcbn1cclxuXHJcbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cclxuLy8gMy4gTElWRSBNQVJLRVQgRVhFQ1VUSU9OIFBSRVZJRVcgJiBWQUxJREFUSU9OXHJcbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgTWFya2V0RXhlY3V0aW9uUHJldmlldyB7XHJcbiAgICB2YWxpZDogYm9vbGVhbjtcclxuICAgIHZhbGlkYXRpb25FcnJvcjogc3RyaW5nIHwgbnVsbDtcclxuICAgIGV4ZWN1dGlvbkhpbnQ6IHN0cmluZyB8IG51bGw7XHJcbiAgICBpbW1lZGlhdGVGaWxsRXhwZWN0ZWQ6IGJvb2xlYW47XHJcbiAgICBiaWQ6IG51bWJlcjtcclxuICAgIGFzazogbnVtYmVyO1xyXG4gICAgc3ByZWFkUHJpY2U6IG51bWJlcjtcclxuICAgIGVudHJ5UHJpY2U6IG51bWJlcjtcclxuICAgIHN0b3BMb3NzOiBudW1iZXI7XHJcbiAgICB0YWtlUHJvZml0OiBudW1iZXI7XHJcbiAgICBzbERpc3RhbmNlUHJpY2U6IG51bWJlcjtcclxuICAgIHRwRGlzdGFuY2VQcmljZTogbnVtYmVyO1xyXG4gICAgcGlwc0F0UmlzazogbnVtYmVyO1xyXG4gICAgbG90czogbnVtYmVyO1xyXG4gICAgdW5pdExhYmVsOiBzdHJpbmc7XHJcbiAgICByaXNrQW1vdW50OiBudW1iZXI7XHJcbiAgICBncm9zc1Jld2FyZEF0VHA6IG51bWJlcjtcclxuICAgIG5ldFJld2FyZEF0VHA6IG51bWJlcjtcclxuICAgIG5ldExvc3NBdFNsOiBudW1iZXI7XHJcbiAgICBlZmZlY3RpdmVScjogbnVtYmVyO1xyXG59XHJcblxyXG5leHBvcnQgZnVuY3Rpb24gYnVpbGRNYXJrZXRFeGVjdXRpb25QcmV2aWV3KHJhd0lucHV0OiBPcmRlckludGVudElucHV0KTogTWFya2V0RXhlY3V0aW9uUHJldmlldyB7XHJcbiAgICBjb25zdCBwYXJzZWQgPSBPcmRlckludGVudElucHV0U2NoZW1hLnNhZmVQYXJzZShyYXdJbnB1dCk7XHJcbiAgICBjb25zdCBkZWNpbWFscyA9IHJhd0lucHV0LmRlY2ltYWxzID8/IDI7XHJcbiAgICBjb25zdCByb3VuZCA9ICh2OiBudW1iZXIpID0+IHJvdW5kSGFsZlVwKHYsIGRlY2ltYWxzKTtcclxuXHJcbiAgICBjb25zdCBzYWZlQmlkID0gTnVtYmVyLmlzRmluaXRlKHJhd0lucHV0LmJpZCkgJiYgcmF3SW5wdXQuYmlkID4gMCA/IHJhd0lucHV0LmJpZCA6IDA7XHJcbiAgICBjb25zdCBzYWZlU3ByZWFkID0gTWF0aC5tYXgoMCwgTnVtYmVyKHJhd0lucHV0LnNwcmVhZCkgfHwgMCk7XHJcbiAgICBjb25zdCBzYWZlQXNrID0gcm91bmQoc2FmZUJpZCArIHNhZmVTcHJlYWQpO1xyXG5cclxuICAgIGlmICghcGFyc2VkLnN1Y2Nlc3MpIHtcclxuICAgICAgICBjb25zdCBmaXJzdElzc3VlID0gcGFyc2VkLmVycm9yLmlzc3Vlc1swXT8ubWVzc2FnZSB8fCAnUGFyXHUwMEUybWV0cm9zIGRlIG9yZGVtIGludlx1MDBFMWxpZG9zJztcclxuICAgICAgICByZXR1cm4ge1xyXG4gICAgICAgICAgICB2YWxpZDogZmFsc2UsXHJcbiAgICAgICAgICAgIHZhbGlkYXRpb25FcnJvcjogZmlyc3RJc3N1ZSxcclxuICAgICAgICAgICAgZXhlY3V0aW9uSGludDogbnVsbCxcclxuICAgICAgICAgICAgaW1tZWRpYXRlRmlsbEV4cGVjdGVkOiBmYWxzZSxcclxuICAgICAgICAgICAgYmlkOiByb3VuZChzYWZlQmlkKSxcclxuICAgICAgICAgICAgYXNrOiBzYWZlQXNrLFxyXG4gICAgICAgICAgICBzcHJlYWRQcmljZTogc2FmZVNwcmVhZCxcclxuICAgICAgICAgICAgZW50cnlQcmljZTogcm91bmQoc2FmZUJpZCksXHJcbiAgICAgICAgICAgIHN0b3BMb3NzOiAwLFxyXG4gICAgICAgICAgICB0YWtlUHJvZml0OiAwLFxyXG4gICAgICAgICAgICBzbERpc3RhbmNlUHJpY2U6IDAsXHJcbiAgICAgICAgICAgIHRwRGlzdGFuY2VQcmljZTogMCxcclxuICAgICAgICAgICAgcGlwc0F0UmlzazogMCxcclxuICAgICAgICAgICAgbG90czogMC4wMSxcclxuICAgICAgICAgICAgdW5pdExhYmVsOiAnbG90ZScsXHJcbiAgICAgICAgICAgIHJpc2tBbW91bnQ6IDAsXHJcbiAgICAgICAgICAgIGdyb3NzUmV3YXJkQXRUcDogMCxcclxuICAgICAgICAgICAgbmV0UmV3YXJkQXRUcDogMCxcclxuICAgICAgICAgICAgbmV0TG9zc0F0U2w6IDAsXHJcbiAgICAgICAgICAgIGVmZmVjdGl2ZVJyOiAwLFxyXG4gICAgICAgIH07XHJcbiAgICB9XHJcblxyXG4gICAgY29uc3QgZCA9IHBhcnNlZC5kYXRhO1xyXG4gICAgY29uc3QgbWFya2V0RmlsbFByaWNlID0gZC5zaWRlID09PSAnQlVZJyA/IHNhZmVBc2sgOiByb3VuZChkLmJpZCk7XHJcbiAgICBjb25zdCByYXdSZXF1ZXN0ZWQgPSBkLnJlcXVlc3RlZFByaWNlICYmIGQucmVxdWVzdGVkUHJpY2UgPiAwID8gcm91bmQoZC5yZXF1ZXN0ZWRQcmljZSkgOiBtYXJrZXRGaWxsUHJpY2U7XHJcbiAgICBjb25zdCBpbW1lZGlhdGVGaWxsRXhwZWN0ZWQgPSBpc0Nyb3NzZWRJbW1lZGlhdGVPcmRlcihkLnNpZGUsIGQub3JkZXJUeXBlLCByYXdSZXF1ZXN0ZWQsIGQuYmlkLCBzYWZlU3ByZWFkKTtcclxuICAgIGNvbnN0IGVudHJ5UHJpY2UgPSBpbW1lZGlhdGVGaWxsRXhwZWN0ZWQgPyBtYXJrZXRGaWxsUHJpY2UgOiByYXdSZXF1ZXN0ZWQ7XHJcblxyXG4gICAgY29uc3Qgc2xEaXN0YW5jZVByaWNlID0gTWF0aC5tYXgoZW50cnlQcmljZSAqIChkLnNsRGlzdGFuY2VQY3QgLyAxMDApLCBNYXRoLnBvdygxMCwgLWRlY2ltYWxzKSk7XHJcbiAgICBjb25zdCB0cERpc3RhbmNlUHJpY2UgPSBzbERpc3RhbmNlUHJpY2UgKiBkLnJyVGFyZ2V0O1xyXG4gICAgY29uc3Qgc3RvcExvc3MgPSByb3VuZChkLnNpZGUgPT09ICdCVVknID8gZW50cnlQcmljZSAtIHNsRGlzdGFuY2VQcmljZSA6IGVudHJ5UHJpY2UgKyBzbERpc3RhbmNlUHJpY2UpO1xyXG4gICAgY29uc3QgdGFrZVByb2ZpdCA9IHJvdW5kKGQuc2lkZSA9PT0gJ0JVWScgPyBlbnRyeVByaWNlICsgdHBEaXN0YW5jZVByaWNlIDogZW50cnlQcmljZSAtIHRwRGlzdGFuY2VQcmljZSk7XHJcblxyXG4gICAgY29uc3Qgcmlza0Ftb3VudCA9IHJvdW5kTW9uZXkoKGQuYmFsYW5jZSAqIGQucmlza1BlcmNlbnQpIC8gMTAwKTtcclxuICAgIGNvbnN0IHsgbG90cywgc3BlYywgcGlwc0F0UmlzayB9ID0gY2FsY3VsYXRlSW5zdHJ1bWVudExvdHMoZC5zeW1ib2wsIGVudHJ5UHJpY2UsIHNsRGlzdGFuY2VQcmljZSwgcmlza0Ftb3VudCk7XHJcblxyXG4gICAgY29uc3QgZ3Jvc3NSZXdhcmRBdFRwID0gY2FsY3VsYXRlTG90QmFzZWRQbmwoZC5zeW1ib2wsIGQuc2lkZSwgZW50cnlQcmljZSwgdGFrZVByb2ZpdCwgbG90cywgMCk7XHJcbiAgICBjb25zdCBuZXRSZXdhcmRBdFRwID0gcm91bmRNb25leShncm9zc1Jld2FyZEF0VHAgLSBkLmNvbW1pc3Npb24pO1xyXG4gICAgY29uc3Qgc2xMb3NzQWJzID0gTWF0aC5hYnMoY2FsY3VsYXRlTG90QmFzZWRQbmwoZC5zeW1ib2wsIGQuc2lkZSwgZW50cnlQcmljZSwgc3RvcExvc3MsIGxvdHMsIDApKTtcclxuICAgIGNvbnN0IG5ldExvc3NBdFNsID0gcm91bmRNb25leShzbExvc3NBYnMgKyBkLmNvbW1pc3Npb24pO1xyXG4gICAgY29uc3QgZWZmZWN0aXZlUnIgPSBuZXRMb3NzQXRTbCA+IDAgPyByb3VuZEhhbGZVcChuZXRSZXdhcmRBdFRwIC8gbmV0TG9zc0F0U2wsIDIpIDogZC5yclRhcmdldDtcclxuXHJcbiAgICBsZXQgZXhlY3V0aW9uSGludDogc3RyaW5nIHwgbnVsbCA9IG51bGw7XHJcbiAgICBsZXQgdmFsaWRhdGlvbkVycm9yOiBzdHJpbmcgfCBudWxsID0gbnVsbDtcclxuXHJcbiAgICBpZiAoc3RvcExvc3MgPD0gMCB8fCB0YWtlUHJvZml0IDw9IDApIHtcclxuICAgICAgICB2YWxpZGF0aW9uRXJyb3IgPSAnTlx1MDBFRHZlaXMgZGUgU3RvcCBMb3NzIG91IFRha2UgUHJvZml0IHJlc3VsdGFyYW0gZW0gcHJlXHUwMEU3byBpbnZcdTAwRTFsaWRvICg8PSAwKS4nO1xyXG4gICAgfSBlbHNlIGlmIChkLm9yZGVyVHlwZSA9PT0gJ0xJTUlUJykge1xyXG4gICAgICAgIGlmIChpbW1lZGlhdGVGaWxsRXhwZWN0ZWQpIHtcclxuICAgICAgICAgICAgY29uc3QgY29uZCA9XHJcbiAgICAgICAgICAgICAgICBkLnNpZGUgPT09ICdCVVknXHJcbiAgICAgICAgICAgICAgICAgICAgPyBgQlVZIExJTUlUIFx1MjI2NSBBU0sgKCR7c2FmZUFzay50b0ZpeGVkKGRlY2ltYWxzKX0pYFxyXG4gICAgICAgICAgICAgICAgICAgIDogYFNFTEwgTElNSVQgXHUyMjY0IEJJRCAoJHtyb3VuZChkLmJpZCkudG9GaXhlZChkZWNpbWFscyl9KWA7XHJcbiAgICAgICAgICAgIGV4ZWN1dGlvbkhpbnQgPSBgJHtjb25kfTogcHJlZW5jaGVyXHUwMEUxIGltZWRpYXRhbWVudGUgYSBtZXJjYWRvICgke2VudHJ5UHJpY2UudG9GaXhlZChkZWNpbWFscyl9KS5gO1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIGV4ZWN1dGlvbkhpbnQgPVxyXG4gICAgICAgICAgICAgICAgZC5zaWRlID09PSAnQlVZJ1xyXG4gICAgICAgICAgICAgICAgICAgID8gYEFndWFyZGFyXHUwMEUxIHJlY3VvIGRvIEFTSyBhdFx1MDBFOSBcdTIyNjQgJHtlbnRyeVByaWNlLnRvRml4ZWQoZGVjaW1hbHMpfWBcclxuICAgICAgICAgICAgICAgICAgICA6IGBBZ3VhcmRhclx1MDBFMSBhbHRhIGRvIEJJRCBhdFx1MDBFOSBcdTIyNjUgJHtlbnRyeVByaWNlLnRvRml4ZWQoZGVjaW1hbHMpfWA7XHJcbiAgICAgICAgfVxyXG4gICAgfSBlbHNlIGlmIChkLm9yZGVyVHlwZSA9PT0gJ1NUT1AnKSB7XHJcbiAgICAgICAgaWYgKGltbWVkaWF0ZUZpbGxFeHBlY3RlZCkge1xyXG4gICAgICAgICAgICBjb25zdCBjb25kID1cclxuICAgICAgICAgICAgICAgIGQuc2lkZSA9PT0gJ0JVWSdcclxuICAgICAgICAgICAgICAgICAgICA/IGBCVVkgU1RPUCBcdTIyNjQgQVNLICgke3NhZmVBc2sudG9GaXhlZChkZWNpbWFscyl9KWBcclxuICAgICAgICAgICAgICAgICAgICA6IGBTRUxMIFNUT1AgXHUyMjY1IEJJRCAoJHtyb3VuZChkLmJpZCkudG9GaXhlZChkZWNpbWFscyl9KWA7XHJcbiAgICAgICAgICAgIGV4ZWN1dGlvbkhpbnQgPSBgJHtjb25kfTogZ2F0aWxobyBqXHUwMEUxIHJvbXBpZG8sIHByZWVuY2hlclx1MDBFMSBpbWVkaWF0YW1lbnRlICgke2VudHJ5UHJpY2UudG9GaXhlZChkZWNpbWFscyl9KS5gO1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIGV4ZWN1dGlvbkhpbnQgPVxyXG4gICAgICAgICAgICAgICAgZC5zaWRlID09PSAnQlVZJ1xyXG4gICAgICAgICAgICAgICAgICAgID8gYFJvbXBpbWVudG86IGF0aXZhclx1MDBFMSBxdWFuZG8gQVNLIHN1YmlyIGF0XHUwMEU5IFx1MjI2NSAke2VudHJ5UHJpY2UudG9GaXhlZChkZWNpbWFscyl9YFxyXG4gICAgICAgICAgICAgICAgICAgIDogYFJvbXBpbWVudG86IGF0aXZhclx1MDBFMSBxdWFuZG8gQklEIGNhaXIgYXRcdTAwRTkgXHUyMjY0ICR7ZW50cnlQcmljZS50b0ZpeGVkKGRlY2ltYWxzKX1gO1xyXG4gICAgICAgIH1cclxuICAgIH0gZWxzZSB7XHJcbiAgICAgICAgZXhlY3V0aW9uSGludCA9XHJcbiAgICAgICAgICAgIGQuc2lkZSA9PT0gJ0JVWSdcclxuICAgICAgICAgICAgICAgID8gYEV4ZWN1XHUwMEU3XHUwMEUzbyBpbWVkaWF0YSBuYSBjb3RhXHUwMEU3XHUwMEUzbyBBU0sgKCR7c2FmZUFzay50b0ZpeGVkKGRlY2ltYWxzKX0pYFxyXG4gICAgICAgICAgICAgICAgOiBgRXhlY3VcdTAwRTdcdTAwRTNvIGltZWRpYXRhIG5hIGNvdGFcdTAwRTdcdTAwRTNvIEJJRCAoJHtyb3VuZChkLmJpZCkudG9GaXhlZChkZWNpbWFscyl9KWA7XHJcbiAgICB9XHJcblxyXG4gICAgcmV0dXJuIHtcclxuICAgICAgICB2YWxpZDogdmFsaWRhdGlvbkVycm9yID09PSBudWxsLFxyXG4gICAgICAgIHZhbGlkYXRpb25FcnJvcixcclxuICAgICAgICBleGVjdXRpb25IaW50LFxyXG4gICAgICAgIGltbWVkaWF0ZUZpbGxFeHBlY3RlZCxcclxuICAgICAgICBiaWQ6IHJvdW5kKGQuYmlkKSxcclxuICAgICAgICBhc2s6IHNhZmVBc2ssXHJcbiAgICAgICAgc3ByZWFkUHJpY2U6IHNhZmVTcHJlYWQsXHJcbiAgICAgICAgZW50cnlQcmljZSxcclxuICAgICAgICBzdG9wTG9zcyxcclxuICAgICAgICB0YWtlUHJvZml0LFxyXG4gICAgICAgIHNsRGlzdGFuY2VQcmljZTogcm91bmQoc2xEaXN0YW5jZVByaWNlKSxcclxuICAgICAgICB0cERpc3RhbmNlUHJpY2U6IHJvdW5kKHRwRGlzdGFuY2VQcmljZSksXHJcbiAgICAgICAgcGlwc0F0UmlzayxcclxuICAgICAgICBsb3RzLFxyXG4gICAgICAgIHVuaXRMYWJlbDogc3BlYy51bml0TGFiZWwsXHJcbiAgICAgICAgcmlza0Ftb3VudCxcclxuICAgICAgICBncm9zc1Jld2FyZEF0VHAsXHJcbiAgICAgICAgbmV0UmV3YXJkQXRUcCxcclxuICAgICAgICBuZXRMb3NzQXRTbCxcclxuICAgICAgICBlZmZlY3RpdmVScixcclxuICAgIH07XHJcbn1cclxuXHJcbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cclxuLy8gNC4gTygxKSBERVRFUk1JTklTVElDIFNJR05BVFVSRVMgJiBTQU5JVElaRVJTIEZPUiBaVVNUQU5EICsgSURCICsgUkVESVNcclxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxyXG5cclxuLyoqXHJcbiAqIFByb2R1Y2VzIGEgY29tcGFjdCBzdHJ1Y3R1cmFsIHNpZ25hdHVyZSBvZiBhbGwgb3JkZXJzIGluIE8oTikgd2l0aG91dCBKU09OLnN0cmluZ2lmeSBvdmVyaGVhZC5cclxuICogRW5zdXJlcyBadXN0YW5kIGByZWNvcmRNb3ZlYCBBTFdBWVMgZGV0ZWN0cyBmaWxscyAoYFBFTkRJTkcgLT4gT1BFTmApLCBleGl0cyAoYE9QRU4gLT4gV0lOL0xPU1NgKSxcclxuICogU0wvVFAgZHJhZ3MsIEJyZWFrLUV2ZW4sIGFuZCBQYXJ0aWFsIENsb3NlcyBldmVuIHdoZW4gYG9yZGVycy5sZW5ndGhgIGRvZXMgbm90IGNoYW5nZS5cclxuICovXHJcbmV4cG9ydCBmdW5jdGlvbiBjb21wdXRlT3JkZXJzU2lnbmF0dXJlKG9yZGVyczogUmVwbGF5T3JkZXJbXSB8IHVuZGVmaW5lZCB8IG51bGwpOiBzdHJpbmcge1xyXG4gICAgaWYgKCFBcnJheS5pc0FycmF5KG9yZGVycykgfHwgb3JkZXJzLmxlbmd0aCA9PT0gMCkgcmV0dXJuICdlbXB0eSc7XHJcbiAgICBsZXQgb3V0ID0gYCR7b3JkZXJzLmxlbmd0aH0jYDtcclxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgb3JkZXJzLmxlbmd0aDsgaSsrKSB7XHJcbiAgICAgICAgY29uc3QgbyA9IG9yZGVyc1tpXTtcclxuICAgICAgICBpZiAoIW8pIGNvbnRpbnVlO1xyXG4gICAgICAgIG91dCArPSBgJHtvLmlkfToke28uc3RhdHVzfToke28ub3JkZXJUeXBlfToke28uZW50cnlQcmljZX06JHtvLnN0b3BMb3NzfToke28udGFrZVByb2ZpdH06JHtvLmxvdHN9OiR7by5wbmx9OiR7by5maWxsZWRBdCA/PyAnJ306JHtvLmNsb3NlZEF0ID8/ICcnfToke28ucmF0aW5nID8/ICcnfToke28uc2V0dXAgPz8gJyd9OiR7by5wc3ljaENoZWNrPy5mb2xsb3dpbmdQbGFuID8/ICcnfToke28ucHN5Y2hDaGVjaz8uZmVlbGluZyA/PyAnJ306JHtvLmpvdXJuYWxDb250ZW50ID8/ICcnfXxgO1xyXG4gICAgfVxyXG4gICAgcmV0dXJuIG91dDtcclxufVxyXG5cclxuZXhwb3J0IGZ1bmN0aW9uIHNhbml0aXplVmFsaWRhdGVkT3JkZXJzKHJhd09yZGVyczogdW5rbm93bik6IFJlcGxheU9yZGVyW10ge1xyXG4gICAgaWYgKCFBcnJheS5pc0FycmF5KHJhd09yZGVycykpIHJldHVybiBbXTtcclxuICAgIGNvbnN0IHZhbGlkOiBSZXBsYXlPcmRlcltdID0gW107XHJcbiAgICBmb3IgKGNvbnN0IGl0ZW0gb2YgcmF3T3JkZXJzKSB7XHJcbiAgICAgICAgY29uc3QgcmVzID0gUmVwbGF5T3JkZXJTY2hlbWEuc2FmZVBhcnNlKGl0ZW0pO1xyXG4gICAgICAgIGlmIChyZXMuc3VjY2Vzcykge1xyXG4gICAgICAgICAgICB2YWxpZC5wdXNoKHJlcy5kYXRhIGFzIFJlcGxheU9yZGVyKTtcclxuICAgICAgICB9IGVsc2UgaWYgKGl0ZW0gJiYgdHlwZW9mIGl0ZW0gPT09ICdvYmplY3QnICYmIHR5cGVvZiAoaXRlbSBhcyBhbnkpLmlkID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICB2YWxpZC5wdXNoKGl0ZW0gYXMgUmVwbGF5T3JkZXIpO1xyXG4gICAgICAgIH1cclxuICAgIH1cclxuICAgIHJldHVybiB2YWxpZDtcclxufVxyXG5cclxuZXhwb3J0IGZ1bmN0aW9uIHNhbml0aXplVmFsaWRDYW5kbGVzKHJhd0NhbmRsZXM6IHVua25vd24pOiBLTGluZURhdGFbXSB7XHJcbiAgICBpZiAoIUFycmF5LmlzQXJyYXkocmF3Q2FuZGxlcykpIHJldHVybiBbXTtcclxuICAgIGNvbnN0IHZhbGlkOiBLTGluZURhdGFbXSA9IFtdO1xyXG4gICAgZm9yIChjb25zdCBjIG9mIHJhd0NhbmRsZXMpIHtcclxuICAgICAgICBjb25zdCByZXMgPSBDYW5kbGVCYXJTY2hlbWEuc2FmZVBhcnNlKGMpO1xyXG4gICAgICAgIGlmIChyZXMuc3VjY2VzcyAmJiByZXMuZGF0YS5oaWdoID49IHJlcy5kYXRhLmxvdykge1xyXG4gICAgICAgICAgICB2YWxpZC5wdXNoKHJlcy5kYXRhKTtcclxuICAgICAgICB9XHJcbiAgICB9XHJcbiAgICByZXR1cm4gdmFsaWQ7XHJcbn1cclxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLE9BQU8sVUFBVTtBQUNqQixPQUFPLFlBQVk7OztBQ0RuQixTQUFTLFNBQVM7QUFTWCxJQUFNLGtCQUFrQixFQUFFLEtBQUssQ0FBQyxPQUFPLE1BQU0sQ0FBQztBQUM5QyxJQUFNLGtCQUFrQixFQUFFLEtBQUssQ0FBQyxVQUFVLFNBQVMsTUFBTSxDQUFDO0FBQzFELElBQU0sb0JBQW9CLEVBQUUsS0FBSyxDQUFDLFdBQVcsUUFBUSxPQUFPLFFBQVEsYUFBYSxRQUFRLENBQUM7QUFDMUYsSUFBTSxtQkFBbUIsRUFBRSxLQUFLLENBQUMsTUFBTSxNQUFNLFFBQVEsQ0FBQztBQUV0RCxJQUFNLHdCQUF3QixFQUNoQyxPQUFPO0FBQUEsRUFDSixTQUFTLEVBQUUsT0FBTyxFQUFFLElBQUksR0FBRyxFQUFFLFNBQVMsRUFBRSxTQUFTO0FBQUEsRUFDakQsZUFBZSxFQUFFLE9BQU8sRUFBRSxJQUFJLEdBQUcsRUFBRSxTQUFTLEVBQUUsU0FBUztBQUFBLEVBQ3ZELGFBQWEsRUFBRSxPQUFPLEVBQUUsSUFBSSxHQUFHLEVBQUUsU0FBUyxFQUFFLFNBQVM7QUFBQSxFQUNyRCxhQUFhLEVBQUUsT0FBTyxFQUFFLElBQUksR0FBRyxFQUFFLFNBQVMsRUFBRSxTQUFTO0FBQ3pELENBQUMsRUFDQSxZQUFZO0FBRVYsSUFBTSxvQkFBb0IsRUFDNUIsT0FBTztBQUFBLEVBQ0osSUFBSSxFQUFFLE9BQU8sRUFBRSxJQUFJLENBQUM7QUFBQSxFQUNwQixRQUFRLEVBQUUsT0FBTyxFQUFFLElBQUksQ0FBQztBQUFBLEVBQ3hCLE1BQU07QUFBQSxFQUNOLFdBQVcsZ0JBQWdCLE1BQU0sUUFBUTtBQUFBLEVBQ3pDLFlBQVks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
