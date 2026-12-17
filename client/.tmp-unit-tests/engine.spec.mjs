// tests/engine.spec.ts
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

// src/components/kline-replay/engine.ts
var round = (v, d) => roundHalfUp(v, d);
function createOrder(intent, id) {
  const { side, orderType, price, referenceBid, slDistance, rrRatio, spread, decimals } = intent;
  const safeSpread = Math.max(0, spread || 0);
  const fillNow = orderType === "MARKET" || typeof referenceBid === "number" && Number.isFinite(referenceBid) && isCrossedImmediateOrder(side, orderType, price, referenceBid, safeSpread);
  const bidRef = typeof referenceBid === "number" && Number.isFinite(referenceBid) ? referenceBid : price;
  const rawEntry = orderType === "MARKET" ? side === "BUY" ? price + safeSpread : price : fillNow ? side === "BUY" ? bidRef + safeSpread : bidRef : price;
  const entry = round(rawEntry, decimals);
  const dir = side === "BUY" ? 1 : -1;
  const slPrice = slDistance > 0 ? round(entry - dir * slDistance, decimals) : 0;
  const tpPrice = slDistance > 0 && rrRatio > 0 ? round(entry + dir * slDistance * rrRatio, decimals) : 0;
  const order = {
    id,
    symbol: intent.symbol,
    side,
    orderType,
    entryPrice: entry,
    stopLoss: slPrice,
    initialStopLoss: slPrice,
    takeProfit: tpPrice,
    lots: intent.lots,
    riskAmount: roundMoney(intent.riskAmount),
    rrRatio,
    spread: safeSpread,
    commission: roundMoney(intent.commission || 0),
    status: fillNow ? "OPEN" : "PENDING",
    pnl: 0,
    rMultiple: 0,
    mfe: 0,
    mae: 0,
    openedAt: intent.openedAt,
    filledAt: fillNow ? intent.openedAt : void 0
  };
  if (fillNow) {
    const markExit = side === "BUY" ? bidRef : bidRef + safeSpread;
    order.pnl = pnlOf(order, markExit);
    order.rMultiple = roundMoney(rOf(order, markExit));
  }
  return order;
}
var rOf = (o, exit) => {
  const baseSl = o.initialStopLoss !== void 0 ? o.initialStopLoss : o.stopLoss;
  const rawDist = baseSl > 0 ? Math.abs(o.entryPrice - baseSl) : Math.max(o.entryPrice * 5e-3, 1e-6);
  const dist = Math.max(rawDist, 1e-6);
  return (o.side === "BUY" ? exit - o.entryPrice : o.entryPrice - exit) / dist;
};
var pnlOf = (o, exit) => o.lots > 0 ? calculateLotBasedPnl(o.symbol, o.side, o.entryPrice, exit, o.lots, o.commission || 0) : roundMoney(o.riskAmount * rOf(o, exit) - (o.commission || 0));
var updateExcursions = (o, c) => {
  const s = o.spread || 0;
  const favPrice = o.side === "BUY" ? c.high : c.low + s;
  const advPrice = o.side === "BUY" ? c.low : c.high + s;
  let favUsd = 0;
  let advUsd = 0;
  if (o.lots > 0) {
    favUsd = Math.max(0, calculateLotBasedPnl(o.symbol, o.side, o.entryPrice, favPrice, o.lots, 0));
    advUsd = Math.max(0, -calculateLotBasedPnl(o.symbol, o.side, o.entryPrice, advPrice, o.lots, 0));
  } else {
    favUsd = Math.max(0, o.riskAmount * Math.max(0, rOf(o, favPrice)));
    advUsd = Math.max(0, o.riskAmount * Math.max(0, -rOf(o, advPrice)));
  }
  return {
    mfe: roundMoney(Math.max(Math.abs(o.mfe ?? 0), favUsd)),
    mae: roundMoney(Math.max(Math.abs(o.mae ?? 0), advUsd))
  };
};
var close = (o, exit, at, reason) => {
  const pnl = pnlOf(o, exit);
  return {
    ...o,
    status: pnl >= 0 ? "WIN" : "LOSS",
    exitPrice: exit,
    exitReason: reason,
    pnl,
    rMultiple: roundMoney(rOf(o, exit)),
    closedAt: at
  };
};
var reset = (o) => {
  const immediatelyFilled = o.orderType === "MARKET" || o.filledAt === o.openedAt;
  const next = {
    ...o,
    status: immediatelyFilled ? "OPEN" : "PENDING",
    pnl: 0,
    rMultiple: 0,
    mfe: 0,
    mae: 0
  };
  if (immediatelyFilled) {
    next.filledAt = o.openedAt;
  } else {
    delete next.filledAt;
  }
  delete next.exitPrice;
  delete next.exitReason;
  delete next.closedAt;
  return next;
};
function stepOrder(o, c) {
  if (o.status === "CLOSED" || o.status === "WIN" || o.status === "LOSS" || o.status === "CANCELLED") return o;
  const s = o.spread || 0;
  let cur = o;
  let justFilled = false;
  if (cur.status === "PENDING") {
    const lo = cur.side === "BUY" ? c.low + s : c.low;
    const hi = cur.side === "BUY" ? c.high + s : c.high;
    const openQuote = cur.side === "BUY" ? c.open + s : c.open;
    let triggered = false;
    if (cur.orderType === "STOP") {
      triggered = cur.side === "BUY" ? hi >= cur.entryPrice || openQuote >= cur.entryPrice : lo <= cur.entryPrice || openQuote <= cur.entryPrice;
    } else {
      triggered = cur.side === "BUY" ? lo <= cur.entryPrice || openQuote <= cur.entryPrice : hi >= cur.entryPrice || openQuote >= cur.entryPrice;
    }
    if (triggered) {
      cur = { ...cur, status: "OPEN", filledAt: c.timestamp };
      justFilled = true;
    } else {
      return cur;
    }
  }
  const exc = updateExcursions(cur, c);
  cur = { ...cur, mfe: exc.mfe, mae: exc.mae };
  if (cur.side === "BUY") {
    if (!justFilled && cur.stopLoss > 0 && c.open <= cur.stopLoss) return close(cur, c.open, c.timestamp, "SL");
    if (cur.stopLoss > 0 && c.low <= cur.stopLoss) return close(cur, cur.stopLoss, c.timestamp, "SL");
    if (cur.takeProfit > 0 && c.high >= cur.takeProfit) return close(cur, cur.takeProfit, c.timestamp, "TP");
    return { ...cur, pnl: pnlOf(cur, c.close), rMultiple: roundMoney(rOf(cur, c.close)) };
  }
  if (!justFilled && cur.stopLoss > 0 && c.open + s >= cur.stopLoss) return close(cur, c.open + s, c.timestamp, "SL");
  if (cur.stopLoss > 0 && c.high + s >= cur.stopLoss) return close(cur, cur.stopLoss, c.timestamp, "SL");
  if (cur.takeProfit > 0 && c.low + s <= cur.takeProfit) return close(cur, cur.takeProfit, c.timestamp, "TP");
  const mark = c.close + s;
  return { ...cur, pnl: pnlOf(cur, mark), rMultiple: roundMoney(rOf(cur, mark)) };
}
function lowerBoundGreaterThan(candles, targetTs) {
  let lo = 0;
  let hi = candles.length;
  while (lo < hi) {
    const mid = lo + hi >> 1;
    if (candles[mid].timestamp <= targetTs) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}
function recomputeOrders(orders, ctx) {
  const { candles, uptoTs, symbol, rewind, prevUptoTs } = ctx;
  if (candles.length === 0) return orders;
  const first = candles[0].timestamp;
  const last = candles[candles.length - 1].timestamp;
  const isAscending = first <= last;
  const canIncremental = !rewind && prevUptoTs !== void 0 && Number.isFinite(prevUptoTs) && uptoTs > prevUptoTs && isAscending;
  const deltaStartIdx = canIncremental ? lowerBoundGreaterThan(candles, prevUptoTs) : 0;
  let changed = false;
  const next = [];
  for (const o of orders) {
    if (o.isPartialClose) {
      if (rewind && o.closedAt !== void 0 && o.closedAt > uptoTs) {
        changed = true;
        continue;
      }
      next.push(o);
      continue;
    }
    if (o.symbol !== symbol || o.status === "CLOSED" && o.cancelledAt === void 0) {
      next.push(o);
      continue;
    }
    const isImported = Boolean(o.isImportedTrade) || String(o.id || "").startsWith("mt5_") || String(o.id || "").startsWith("sync-");
    if (isImported) {
      const histCloseAt = o.historicalClosedAt ?? o.closedAt;
      const histExit = o.historicalExitPrice ?? o.exitPrice ?? o.entryPrice;
      const histPnl = o.historicalPnl !== void 0 ? o.historicalPnl : o.pnl;
      const histReason = o.historicalExitReason ?? o.exitReason ?? (histPnl >= 0 ? "TP" : "SL");
      const baseImported = {
        ...o,
        isImportedTrade: true,
        historicalClosedAt: histCloseAt,
        historicalExitPrice: histExit,
        historicalPnl: histPnl,
        historicalExitReason: histReason
      };
      if (uptoTs < o.openedAt) {
        const preEntry = {
          ...baseImported,
          status: "PENDING",
          filledAt: void 0,
          closedAt: void 0,
          exitPrice: void 0,
          pnl: 0,
          rMultiple: 0
        };
        if (!sameState(preEntry, o)) changed = true;
        next.push(preEntry);
        continue;
      }
      let impCur = { ...baseImported, mfe: o.mfe ?? 0, mae: o.mae ?? 0 };
      let lastMarkCandle = null;
      const capTs = histCloseAt !== void 0 ? Math.min(uptoTs, histCloseAt) : uptoTs;
      if (canIncremental && prevUptoTs >= o.openedAt && (o.status === "WIN" || o.status === "LOSS") && histCloseAt !== void 0 && histCloseAt <= prevUptoTs) {
        next.push(o);
        continue;
      }
      const startScanIdx = canIncremental && prevUptoTs >= o.openedAt ? deltaStartIdx : 0;
      if (startScanIdx === 0) {
        impCur = { ...impCur, mfe: 0, mae: 0 };
      }
      for (let i = startScanIdx; i < candles.length; i++) {
        const c = candles[i];
        if (c.timestamp < o.openedAt) continue;
        if (c.timestamp > capTs) break;
        const exc = updateExcursions(impCur, c);
        impCur = { ...impCur, mfe: exc.mfe, mae: exc.mae };
        lastMarkCandle = c;
      }
      if (histCloseAt !== void 0 && uptoTs < histCloseAt) {
        const markPrice = lastMarkCandle ? o.side === "BUY" ? lastMarkCandle.close : lastMarkCandle.close + (o.spread || 0) : o.entryPrice;
        const liveImported = {
          ...impCur,
          status: "OPEN",
          filledAt: o.openedAt,
          closedAt: void 0,
          exitPrice: void 0,
          pnl: pnlOf(o, markPrice),
          rMultiple: Number(rOf(o, markPrice).toFixed(2))
        };
        if (!sameState(liveImported, o)) changed = true;
        next.push(liveImported);
        continue;
      }
      const closedImported = {
        ...impCur,
        status: histPnl >= 0 ? "WIN" : "LOSS",
        filledAt: o.openedAt,
        closedAt: histCloseAt ?? o.openedAt,
        exitPrice: histExit,
        exitReason: histReason,
        pnl: Number(histPnl.toFixed(2)),
        rMultiple: o.riskAmount > 0 ? Number((histPnl / o.riskAmount).toFixed(2)) : 0
      };
      if (!sameState(closedImported, o)) changed = true;
      next.push(closedImported);
      continue;
    }
    if (!rewind && (o.status === "WIN" || o.status === "LOSS" || o.status === "CANCELLED" || o.status === "CLOSED")) {
      next.push(o);
      continue;
    }
    if (o.openedAt > uptoTs) {
      if (rewind) {
        changed = true;
        continue;
      }
      next.push(o);
      continue;
    }
    if (o.openedAt < first) {
      next.push(o);
      continue;
    }
    if (canIncremental && (o.status === "WIN" || o.status === "LOSS" || o.status === "CANCELLED" || o.status === "CLOSED") && (o.closedAt === void 0 || o.closedAt <= prevUptoTs) && o.openedAt <= prevUptoTs) {
      next.push(o);
      continue;
    }
    let manualAt = o.manualCloseAt;
    let manualPrice = o.manualClosePrice;
    let cancelledAt = o.cancelledAt;
    let slModAt = o.slModifiedAt;
    let effectiveStop = o.stopLoss;
    const origStop = o.initialStopLoss !== void 0 ? o.initialStopLoss : o.stopLoss;
    if (rewind && manualAt !== void 0 && manualAt > uptoTs) {
      manualAt = void 0;
      manualPrice = void 0;
    }
    if (rewind && cancelledAt !== void 0 && cancelledAt > uptoTs) cancelledAt = void 0;
    if (rewind && slModAt !== void 0 && slModAt > uptoTs) {
      slModAt = void 0;
      effectiveStop = origStop;
    }
    const useIncrementalStep = canIncremental && o.openedAt <= prevUptoTs && (o.status === "OPEN" || o.status === "PENDING") && (slModAt === void 0 || slModAt <= prevUptoTs) && (cancelledAt === void 0 || cancelledAt > prevUptoTs) && (manualAt === void 0 || manualAt > prevUptoTs);
    let cur;
    if (useIncrementalStep) {
      cur = {
        ...o,
        initialStopLoss: origStop,
        stopLoss: effectiveStop
      };
    } else {
      cur = reset(o);
      cur.stopLoss = effectiveStop;
      cur.initialStopLoss = origStop;
      if (slModAt !== void 0) cur.slModifiedAt = slModAt;
      else delete cur.slModifiedAt;
      if (manualAt !== void 0) cur.manualCloseAt = manualAt;
      else delete cur.manualCloseAt;
      if (manualPrice !== void 0) cur.manualClosePrice = manualPrice;
      else delete cur.manualClosePrice;
      if (cancelledAt !== void 0) cur.cancelledAt = cancelledAt;
      else delete cur.cancelledAt;
    }
    const loopStart = useIncrementalStep ? deltaStartIdx : 0;
    for (let i = loopStart; i < candles.length; i++) {
      const c = candles[i];
      if (c.timestamp <= o.openedAt) continue;
      if (c.timestamp > uptoTs) break;
      if (cancelledAt !== void 0 && c.timestamp > cancelledAt) break;
      if (manualAt !== void 0 && c.timestamp > manualAt) break;
      const barStop = slModAt !== void 0 && c.timestamp <= slModAt ? origStop : effectiveStop;
      cur = stepOrder(cur.stopLoss === barStop ? cur : { ...cur, stopLoss: barStop }, c);
      if (cur.status === "WIN" || cur.status === "LOSS") break;
    }
    if (cur.status === "OPEN" || cur.status === "PENDING") {
      cur = { ...cur, stopLoss: effectiveStop };
    }
    if (cur.status === "PENDING" && cancelledAt !== void 0 && cancelledAt <= uptoTs) {
      const cancelled = { ...cur, status: "CANCELLED", cancelledAt };
      delete cancelled.closedAt;
      cur = cancelled;
    } else if (cur.status === "OPEN" && manualAt !== void 0 && manualPrice !== void 0 && manualAt <= uptoTs) {
      const exit = cur.side === "BUY" ? manualPrice : manualPrice + (cur.spread || 0);
      cur = close(cur, exit, manualAt, "MANUAL");
    }
    if (!sameState(cur, o)) changed = true;
    next.push(cur);
  }
  return changed || next.length !== orders.length ? next : orders;
}
var sameState = (a, b) => a.status === b.status && a.pnl === b.pnl && a.mfe === b.mfe && a.mae === b.mae && a.filledAt === b.filledAt && a.exitPrice === b.exitPrice && a.closedAt === b.closedAt && a.stopLoss === b.stopLoss && a.takeProfit === b.takeProfit && a.entryPrice === b.entryPrice && a.riskAmount === b.riskAmount && a.slModifiedAt === b.slModifiedAt && a.manualCloseAt === b.manualCloseAt && a.cancelledAt === b.cancelledAt;
var isClosed = (o) => o.status === "WIN" || o.status === "LOSS";
function computeStats(orders, initialBalance) {
  const closed = orders.filter(isClosed).sort((a, b) => (a.closedAt ?? a.openedAt ?? 0) - (b.closedAt ?? b.openedAt ?? 0));
  const wins = closed.filter((o) => o.pnl > 0);
  const losses = closed.filter((o) => o.pnl < 0);
  const grossProfit = wins.reduce((s, o) => s + o.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, o) => s + o.pnl, 0));
  const netProfit = grossProfit - grossLoss;
  let equity = initialBalance;
  let peak = initialBalance;
  let maxDd = 0;
  let maxDdPct = 0;
  for (const o of closed) {
    equity += o.pnl;
    peak = Math.max(peak, equity);
    const dd = peak - equity;
    if (dd > maxDd) {
      maxDd = dd;
      maxDdPct = peak > 0 ? dd / peak * 100 : 0;
    }
  }
  const r2 = (v) => roundMoney(v);
  return {
    trades: closed.length,
    wins: wins.length,
    losses: losses.length,
    winRate: closed.length ? roundHalfUp(wins.length / closed.length * 100, 1) : 0,
    grossProfit: r2(grossProfit),
    grossLoss: r2(grossLoss),
    profitFactor: grossLoss > 0 ? r2(grossProfit / grossLoss) : null,
    netProfit: r2(netProfit),
    expectancy: closed.length ? r2(netProfit / closed.length) : 0,
    avgR: closed.length ? r2(closed.reduce((s, o) => s + (o.rMultiple ?? 0), 0) / closed.length) : 0,
    maxDrawdown: r2(maxDd),
    maxDrawdownPct: r2(maxDdPct),
    realizedBalance: r2(initialBalance + netProfit)
  };
}

// tests/engine.spec.ts
var BAR_MS = 15 * 60 * 1e3;
var BASE_TS = 17e11;
function makeBar(index, open, high, low, close2) {
  return {
    timestamp: BASE_TS + index * BAR_MS,
    open,
    high,
    low,
    close: close2,
    volume: 100 + index
  };
}
test("createOrder initializes MARKET vs LIMIT/STOP orders with proper entry and initialStopLoss", () => {
  const marketBuy = createOrder(
    {
      symbol: "XAUUSD",
      side: "BUY",
      orderType: "MARKET",
      price: 2e3,
      slDistance: 10,
      rrRatio: 2,
      riskAmount: 100,
      lots: 0.1,
      spread: 0.5,
      commission: 2,
      openedAt: BASE_TS,
      decimals: 2
    },
    "m1"
  );
  assert.equal(marketBuy.status, "OPEN");
  assert.equal(marketBuy.entryPrice, 2000.5);
  assert.equal(marketBuy.stopLoss, 1990.5);
  assert.equal(marketBuy.initialStopLoss, 1990.5);
  assert.equal(marketBuy.takeProfit, 2020.5);
  assert.equal(marketBuy.filledAt, BASE_TS);
  const limitBuy = createOrder(
    {
      symbol: "XAUUSD",
      side: "BUY",
      orderType: "LIMIT",
      price: 1995,
      referenceBid: 2e3,
      slDistance: 5,
      rrRatio: 3,
      riskAmount: 100,
      lots: 0.2,
      spread: 0,
      commission: 0,
      openedAt: BASE_TS,
      decimals: 2
    },
    "l1"
  );
  assert.equal(limitBuy.status, "PENDING");
  assert.equal(limitBuy.orderType, "LIMIT");
  assert.equal(limitBuy.filledAt, void 0);
});
test("stepOrder enforces SL-before-TP conservative tie-break, gap-through exit, pending fill, and MFE/MAE", () => {
  const openBuy = createOrder(
    {
      symbol: "XAUUSD",
      side: "BUY",
      orderType: "MARKET",
      price: 2e3,
      slDistance: 10,
      rrRatio: 2,
      riskAmount: 100,
      lots: 0.1,
      spread: 0,
      commission: 0,
      openedAt: BASE_TS,
      decimals: 2
    },
    "b1"
  );
  const bothTouched = makeBar(1, 2e3, 2025, 1988, 2018);
  const resBoth = stepOrder(openBuy, bothTouched);
  assert.equal(resBoth.status, "LOSS");
  assert.equal(resBoth.exitReason, "SL");
  assert.equal(resBoth.exitPrice, 1990);
  assert.equal(resBoth.pnl, -100);
  const gapBar = makeBar(2, 1985, 1998, 1984, 1996);
  const resGap = stepOrder(openBuy, gapBar);
  assert.equal(resGap.status, "LOSS");
  assert.equal(resGap.exitPrice, 1985);
  assert.equal(resGap.pnl, -150);
  const pendingBuy = createOrder(
    {
      symbol: "XAUUSD",
      side: "BUY",
      orderType: "LIMIT",
      price: 1995,
      referenceBid: 2e3,
      slDistance: 5,
      rrRatio: 2,
      riskAmount: 100,
      lots: 0.2,
      spread: 0,
      commission: 0,
      openedAt: BASE_TS,
      decimals: 2
    },
    "p1"
  );
  const fillBar = makeBar(1, 1999, 2002, 1994, 2e3);
  const filled = stepOrder(pendingBuy, fillBar);
  assert.equal(filled.status, "OPEN");
  assert.equal(filled.filledAt, fillBar.timestamp);
  assert.equal(filled.pnl, 100);
  assert.ok((filled.mfe ?? 0) >= 100);
});
test("incremental recomputeOrders matches full replay 100% and rewind restores prior state deterministically", () => {
  const candles = [
    makeBar(0, 2e3, 2002, 1998, 2e3),
    makeBar(1, 2e3, 2004, 1999, 2003),
    makeBar(2, 2003, 2006, 1997, 2005),
    // fills BUY LIMIT @ 1998
    makeBar(3, 2005, 2011, 2004, 2010),
    // favorable move
    makeBar(4, 2010, 2012, 2001, 2002),
    makeBar(5, 2002, 2005, 1996, 1997),
    // hits modified BE stop or floats
    makeBar(6, 1997, 2001, 1991, 2e3),
    // dips near 1990 SL without touching it
    makeBar(7, 2e3, 2026, 1999, 2025),
    // hits BUY TP @ 2020
    makeBar(8, 2025, 2030, 2020, 2028),
    makeBar(9, 2028, 2032, 2022, 2024)
  ];
  const mktWin = createOrder(
    {
      symbol: "XAUUSD",
      side: "BUY",
      orderType: "MARKET",
      price: 2e3,
      slDistance: 10,
      rrRatio: 2,
      riskAmount: 100,
      lots: 0.1,
      spread: 0,
      commission: 5,
      openedAt: candles[0].timestamp,
      decimals: 2
    },
    "mkt-win"
  );
  const limitBe = {
    ...createOrder(
      {
        symbol: "XAUUSD",
        side: "BUY",
        orderType: "LIMIT",
        price: 1998,
        referenceBid: 2e3,
        slDistance: 6,
        // initialSL = 1992, TP = 2010
        rrRatio: 2,
        riskAmount: 100,
        lots: 0.15,
        spread: 0,
        commission: 0,
        openedAt: candles[1].timestamp,
        decimals: 2
      },
      "limit-be"
    ),
    stopLoss: 1998,
    initialStopLoss: 1992,
    slModifiedAt: candles[3].timestamp
  };
  const lateOrder = createOrder(
    {
      symbol: "XAUUSD",
      side: "SELL",
      orderType: "MARKET",
      price: 2e3,
      slDistance: 10,
      rrRatio: 1.5,
      riskAmount: 100,
      lots: 0.1,
      spread: 0,
      commission: 0,
      openedAt: candles[6].timestamp,
      decimals: 2
    },
    "late-sell"
  );
  const seedOrders = [mktWin, limitBe, lateOrder];
  let incOrders = seedOrders;
  for (let i = 1; i < candles.length; i++) {
    incOrders = recomputeOrders(incOrders, {
      symbol: "XAUUSD",
      candles,
      uptoTs: candles[i].timestamp,
      prevUptoTs: candles[i - 1].timestamp,
      rewind: false
    });
    const fullOrders = recomputeOrders(seedOrders, {
      symbol: "XAUUSD",
      candles,
      uptoTs: candles[i].timestamp,
      rewind: false
    });
    assert.deepEqual(incOrders, fullOrders, `Incremental diverged from full replay at bar ${i}`);
  }
  const finalMkt = incOrders.find((o) => o.id === "mkt-win");
  assert.equal(finalMkt.status, "WIN");
  assert.equal(finalMkt.exitReason, "TP");
  assert.equal(finalMkt.pnl, 195);
  const finalLate = incOrders.find((o) => o.id === "late-sell");
  assert.equal(finalLate.status, "LOSS");
  const rewound = recomputeOrders(incOrders, {
    symbol: "XAUUSD",
    candles,
    uptoTs: candles[1].timestamp,
    rewind: true
  });
  assert.equal(rewound.find((o) => o.id === "late-sell"), void 0);
  const rewoundMkt = rewound.find((o) => o.id === "mkt-win");
  assert.equal(rewoundMkt.status, "OPEN");
  assert.equal(rewoundMkt.closedAt, void 0);
  assert.equal(rewoundMkt.exitPrice, void 0);
  const rewoundLimit = rewound.find((o) => o.id === "limit-be");
  assert.equal(rewoundLimit.status, "PENDING");
  assert.equal(rewoundLimit.filledAt, void 0);
  assert.equal(rewoundLimit.stopLoss, 1992);
  assert.equal(rewoundLimit.slModifiedAt, void 0);
});
test("computeStats accurately derives winRate, profitFactor, drawdown, expectancy and avgR", () => {
  const base = {
    symbol: "EURUSD",
    side: "BUY",
    orderType: "MARKET",
    entryPrice: 1.1,
    stopLoss: 1.09,
    takeProfit: 1.12,
    lots: 0.1,
    riskAmount: 100,
    rrRatio: 2,
    openedAt: BASE_TS
  };
  const stats = computeStats(
    [
      { ...base, id: "1", status: "WIN", pnl: 200, rMultiple: 2, closedAt: BASE_TS + 1e3 },
      { ...base, id: "2", status: "LOSS", pnl: -100, rMultiple: -1, closedAt: BASE_TS + 2e3 },
      { ...base, id: "3", status: "WIN", pnl: 200, rMultiple: 2, closedAt: BASE_TS + 3e3 },
      { ...base, id: "4", status: "CLOSED", pnl: 0, rMultiple: 0, closedAt: BASE_TS + 4e3 }
      // ignored
    ],
    1e4
  );
  assert.equal(stats.trades, 3);
  assert.equal(stats.wins, 2);
  assert.equal(stats.losses, 1);
  assert.equal(stats.winRate, 66.7);
  assert.equal(stats.grossProfit, 400);
  assert.equal(stats.grossLoss, 100);
  assert.equal(stats.profitFactor, 4);
  assert.equal(stats.netProfit, 300);
  assert.equal(stats.expectancy, 100);
  assert.equal(stats.avgR, 1);
  assert.equal(stats.maxDrawdown, 100);
  assert.equal(stats.realizedBalance, 10300);
});
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vdGVzdHMvZW5naW5lLnNwZWMudHMiLCAiLi4vc3JjL3NjaGVtYXMvYmFja3Rlc3RDb250cmFjdHMudHMiLCAiLi4vc3JjL2NvbXBvbmVudHMva2xpbmUtcmVwbGF5L2VuZ2luZS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHRlc3QgZnJvbSAnbm9kZTp0ZXN0JztcclxuaW1wb3J0IGFzc2VydCBmcm9tICdub2RlOmFzc2VydC9zdHJpY3QnO1xyXG5pbXBvcnQgdHlwZSB7IEtMaW5lRGF0YSB9IGZyb20gJ2tsaW5lY2hhcnRzJztcclxuaW1wb3J0IHtcclxuICAgIGNyZWF0ZU9yZGVyLFxyXG4gICAgc3RlcE9yZGVyLFxyXG4gICAgcmVjb21wdXRlT3JkZXJzLFxyXG4gICAgY29tcHV0ZVN0YXRzLFxyXG59IGZyb20gJy4uL3NyYy9jb21wb25lbnRzL2tsaW5lLXJlcGxheS9lbmdpbmUudHMnO1xyXG5cclxuY29uc3QgQkFSX01TID0gMTUgKiA2MCAqIDEwMDA7XHJcbmNvbnN0IEJBU0VfVFMgPSAxNzAwMDAwMDAwMDAwO1xyXG5cclxuZnVuY3Rpb24gbWFrZUJhcihpbmRleDogbnVtYmVyLCBvcGVuOiBudW1iZXIsIGhpZ2g6IG51bWJlciwgbG93OiBudW1iZXIsIGNsb3NlOiBudW1iZXIpOiBLTGluZURhdGEge1xyXG4gICAgcmV0dXJuIHtcclxuICAgICAgICB0aW1lc3RhbXA6IEJBU0VfVFMgKyBpbmRleCAqIEJBUl9NUyxcclxuICAgICAgICBvcGVuLFxyXG4gICAgICAgIGhpZ2gsXHJcbiAgICAgICAgbG93LFxyXG4gICAgICAgIGNsb3NlLFxyXG4gICAgICAgIHZvbHVtZTogMTAwICsgaW5kZXgsXHJcbiAgICB9O1xyXG59XHJcblxyXG50ZXN0KCdjcmVhdGVPcmRlciBpbml0aWFsaXplcyBNQVJLRVQgdnMgTElNSVQvU1RPUCBvcmRlcnMgd2l0aCBwcm9wZXIgZW50cnkgYW5kIGluaXRpYWxTdG9wTG9zcycsICgpID0+IHtcclxuICAgIGNvbnN0IG1hcmtldEJ1eSA9IGNyZWF0ZU9yZGVyKFxyXG4gICAgICAgIHtcclxuICAgICAgICAgICAgc3ltYm9sOiAnWEFVVVNEJyxcclxuICAgICAgICAgICAgc2lkZTogJ0JVWScsXHJcbiAgICAgICAgICAgIG9yZGVyVHlwZTogJ01BUktFVCcsXHJcbiAgICAgICAgICAgIHByaWNlOiAyMDAwLFxyXG4gICAgICAgICAgICBzbERpc3RhbmNlOiAxMCxcclxuICAgICAgICAgICAgcnJSYXRpbzogMixcclxuICAgICAgICAgICAgcmlza0Ftb3VudDogMTAwLFxyXG4gICAgICAgICAgICBsb3RzOiAwLjEsXHJcbiAgICAgICAgICAgIHNwcmVhZDogMC41LFxyXG4gICAgICAgICAgICBjb21taXNzaW9uOiAyLFxyXG4gICAgICAgICAgICBvcGVuZWRBdDogQkFTRV9UUyxcclxuICAgICAgICAgICAgZGVjaW1hbHM6IDIsXHJcbiAgICAgICAgfSxcclxuICAgICAgICAnbTEnXHJcbiAgICApO1xyXG4gICAgYXNzZXJ0LmVxdWFsKG1hcmtldEJ1eS5zdGF0dXMsICdPUEVOJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwobWFya2V0QnV5LmVudHJ5UHJpY2UsIDIwMDAuNSk7XHJcbiAgICBhc3NlcnQuZXF1YWwobWFya2V0QnV5LnN0b3BMb3NzLCAxOTkwLjUpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKG1hcmtldEJ1eS5pbml0aWFsU3RvcExvc3MsIDE5OTAuNSk7XHJcbiAgICBhc3NlcnQuZXF1YWwobWFya2V0QnV5LnRha2VQcm9maXQsIDIwMjAuNSk7XHJcbiAgICBhc3NlcnQuZXF1YWwobWFya2V0QnV5LmZpbGxlZEF0LCBCQVNFX1RTKTtcclxuXHJcbiAgICBjb25zdCBsaW1pdEJ1eSA9IGNyZWF0ZU9yZGVyKFxyXG4gICAgICAgIHtcclxuICAgICAgICAgICAgc3ltYm9sOiAnWEFVVVNEJyxcclxuICAgICAgICAgICAgc2lkZTogJ0JVWScsXHJcbiAgICAgICAgICAgIG9yZGVyVHlwZTogJ0xJTUlUJyxcclxuICAgICAgICAgICAgcHJpY2U6IDE5OTUsXHJcbiAgICAgICAgICAgIHJlZmVyZW5jZUJpZDogMjAwMCxcclxuICAgICAgICAgICAgc2xEaXN0YW5jZTogNSxcclxuICAgICAgICAgICAgcnJSYXRpbzogMyxcclxuICAgICAgICAgICAgcmlza0Ftb3VudDogMTAwLFxyXG4gICAgICAgICAgICBsb3RzOiAwLjIsXHJcbiAgICAgICAgICAgIHNwcmVhZDogMCxcclxuICAgICAgICAgICAgY29tbWlzc2lvbjogMCxcclxuICAgICAgICAgICAgb3BlbmVkQXQ6IEJBU0VfVFMsXHJcbiAgICAgICAgICAgIGRlY2ltYWxzOiAyLFxyXG4gICAgICAgIH0sXHJcbiAgICAgICAgJ2wxJ1xyXG4gICAgKTtcclxuICAgIGFzc2VydC5lcXVhbChsaW1pdEJ1eS5zdGF0dXMsICdQRU5ESU5HJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwobGltaXRCdXkub3JkZXJUeXBlLCAnTElNSVQnKTtcclxuICAgIGFzc2VydC5lcXVhbChsaW1pdEJ1eS5maWxsZWRBdCwgdW5kZWZpbmVkKTtcclxufSk7XHJcblxyXG50ZXN0KCdzdGVwT3JkZXIgZW5mb3JjZXMgU0wtYmVmb3JlLVRQIGNvbnNlcnZhdGl2ZSB0aWUtYnJlYWssIGdhcC10aHJvdWdoIGV4aXQsIHBlbmRpbmcgZmlsbCwgYW5kIE1GRS9NQUUnLCAoKSA9PiB7XHJcbiAgICBjb25zdCBvcGVuQnV5ID0gY3JlYXRlT3JkZXIoXHJcbiAgICAgICAge1xyXG4gICAgICAgICAgICBzeW1ib2w6ICdYQVVVU0QnLFxyXG4gICAgICAgICAgICBzaWRlOiAnQlVZJyxcclxuICAgICAgICAgICAgb3JkZXJUeXBlOiAnTUFSS0VUJyxcclxuICAgICAgICAgICAgcHJpY2U6IDIwMDAsXHJcbiAgICAgICAgICAgIHNsRGlzdGFuY2U6IDEwLFxyXG4gICAgICAgICAgICByclJhdGlvOiAyLFxyXG4gICAgICAgICAgICByaXNrQW1vdW50OiAxMDAsXHJcbiAgICAgICAgICAgIGxvdHM6IDAuMSxcclxuICAgICAgICAgICAgc3ByZWFkOiAwLFxyXG4gICAgICAgICAgICBjb21taXNzaW9uOiAwLFxyXG4gICAgICAgICAgICBvcGVuZWRBdDogQkFTRV9UUyxcclxuICAgICAgICAgICAgZGVjaW1hbHM6IDIsXHJcbiAgICAgICAgfSxcclxuICAgICAgICAnYjEnXHJcbiAgICApO1xyXG5cclxuICAgIC8vIEJhciB0b3VjaGVzIEJPVEggU0wgKDE5OTApIGFuZCBUUCAoMjAyMCk6IFNMIHdpbnMgY29uc2VydmF0aXZlbHlcclxuICAgIGNvbnN0IGJvdGhUb3VjaGVkID0gbWFrZUJhcigxLCAyMDAwLCAyMDI1LCAxOTg4LCAyMDE4KTtcclxuICAgIGNvbnN0IHJlc0JvdGggPSBzdGVwT3JkZXIob3BlbkJ1eSwgYm90aFRvdWNoZWQpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHJlc0JvdGguc3RhdHVzLCAnTE9TUycpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHJlc0JvdGguZXhpdFJlYXNvbiwgJ1NMJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwocmVzQm90aC5leGl0UHJpY2UsIDE5OTApO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHJlc0JvdGgucG5sLCAtMTAwKTtcclxuXHJcbiAgICAvLyBHYXAgZG93biBiZWxvdyBTTCBhdCBvcGVuOiBleGl0cyBhdCBvcGVuICh3b3JzZSB0aGFuIFNMKVxyXG4gICAgY29uc3QgZ2FwQmFyID0gbWFrZUJhcigyLCAxOTg1LCAxOTk4LCAxOTg0LCAxOTk2KTtcclxuICAgIGNvbnN0IHJlc0dhcCA9IHN0ZXBPcmRlcihvcGVuQnV5LCBnYXBCYXIpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHJlc0dhcC5zdGF0dXMsICdMT1NTJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwocmVzR2FwLmV4aXRQcmljZSwgMTk4NSk7XHJcbiAgICBhc3NlcnQuZXF1YWwocmVzR2FwLnBubCwgLTE1MCk7XHJcblxyXG4gICAgLy8gUGVuZGluZyBCVVkgTElNSVQgdHJpZ2dlcnMgYXQgMTk5NSBhbmQgY2xvc2VzIHNhbWUgYmFyIGF0IG9wZW4tZmF2b3JhYmxlIG1vdmVtZW50XHJcbiAgICBjb25zdCBwZW5kaW5nQnV5ID0gY3JlYXRlT3JkZXIoXHJcbiAgICAgICAge1xyXG4gICAgICAgICAgICBzeW1ib2w6ICdYQVVVU0QnLFxyXG4gICAgICAgICAgICBzaWRlOiAnQlVZJyxcclxuICAgICAgICAgICAgb3JkZXJUeXBlOiAnTElNSVQnLFxyXG4gICAgICAgICAgICBwcmljZTogMTk5NSxcclxuICAgICAgICAgICAgcmVmZXJlbmNlQmlkOiAyMDAwLFxyXG4gICAgICAgICAgICBzbERpc3RhbmNlOiA1LFxyXG4gICAgICAgICAgICByclJhdGlvOiAyLFxyXG4gICAgICAgICAgICByaXNrQW1vdW50OiAxMDAsXHJcbiAgICAgICAgICAgIGxvdHM6IDAuMixcclxuICAgICAgICAgICAgc3ByZWFkOiAwLFxyXG4gICAgICAgICAgICBjb21taXNzaW9uOiAwLFxyXG4gICAgICAgICAgICBvcGVuZWRBdDogQkFTRV9UUyxcclxuICAgICAgICAgICAgZGVjaW1hbHM6IDIsXHJcbiAgICAgICAgfSxcclxuICAgICAgICAncDEnXHJcbiAgICApO1xyXG4gICAgY29uc3QgZmlsbEJhciA9IG1ha2VCYXIoMSwgMTk5OSwgMjAwMiwgMTk5NCwgMjAwMCk7IC8vIHRvdWNoZXMgMTk5NSwgbWlzc2VzIFNMKDE5OTApIGFuZCBUUCgyMDA1KVxyXG4gICAgY29uc3QgZmlsbGVkID0gc3RlcE9yZGVyKHBlbmRpbmdCdXksIGZpbGxCYXIpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGZpbGxlZC5zdGF0dXMsICdPUEVOJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwoZmlsbGVkLmZpbGxlZEF0LCBmaWxsQmFyLnRpbWVzdGFtcCk7XHJcbiAgICBhc3NlcnQuZXF1YWwoZmlsbGVkLnBubCwgMTAwKTsgLy8gKzFSIGF0IGNsb3NlPTIwMDBcclxuICAgIGFzc2VydC5vaygoZmlsbGVkLm1mZSA/PyAwKSA+PSAxMDApO1xyXG59KTtcclxuXHJcbnRlc3QoJ2luY3JlbWVudGFsIHJlY29tcHV0ZU9yZGVycyBtYXRjaGVzIGZ1bGwgcmVwbGF5IDEwMCUgYW5kIHJld2luZCByZXN0b3JlcyBwcmlvciBzdGF0ZSBkZXRlcm1pbmlzdGljYWxseScsICgpID0+IHtcclxuICAgIGNvbnN0IGNhbmRsZXM6IEtMaW5lRGF0YVtdID0gW1xyXG4gICAgICAgIG1ha2VCYXIoMCwgMjAwMCwgMjAwMiwgMTk5OCwgMjAwMCksXHJcbiAgICAgICAgbWFrZUJhcigxLCAyMDAwLCAyMDA0LCAxOTk5LCAyMDAzKSxcclxuICAgICAgICBtYWtlQmFyKDIsIDIwMDMsIDIwMDYsIDE5OTcsIDIwMDUpLCAvLyBmaWxscyBCVVkgTElNSVQgQCAxOTk4XHJcbiAgICAgICAgbWFrZUJhcigzLCAyMDA1LCAyMDExLCAyMDA0LCAyMDEwKSwgLy8gZmF2b3JhYmxlIG1vdmVcclxuICAgICAgICBtYWtlQmFyKDQsIDIwMTAsIDIwMTIsIDIwMDEsIDIwMDIpLFxyXG4gICAgICAgIG1ha2VCYXIoNSwgMjAwMiwgMjAwNSwgMTk5NiwgMTk5NyksIC8vIGhpdHMgbW9kaWZpZWQgQkUgc3RvcCBvciBmbG9hdHNcclxuICAgICAgICBtYWtlQmFyKDYsIDE5OTcsIDIwMDEsIDE5OTEsIDIwMDApLCAvLyBkaXBzIG5lYXIgMTk5MCBTTCB3aXRob3V0IHRvdWNoaW5nIGl0XHJcbiAgICAgICAgbWFrZUJhcig3LCAyMDAwLCAyMDI2LCAxOTk5LCAyMDI1KSwgLy8gaGl0cyBCVVkgVFAgQCAyMDIwXHJcbiAgICAgICAgbWFrZUJhcig4LCAyMDI1LCAyMDMwLCAyMDIwLCAyMDI4KSxcclxuICAgICAgICBtYWtlQmFyKDksIDIwMjgsIDIwMzIsIDIwMjIsIDIwMjQpLFxyXG4gICAgXTtcclxuXHJcbiAgICBjb25zdCBta3RXaW4gPSBjcmVhdGVPcmRlcihcclxuICAgICAgICB7XHJcbiAgICAgICAgICAgIHN5bWJvbDogJ1hBVVVTRCcsXHJcbiAgICAgICAgICAgIHNpZGU6ICdCVVknLFxyXG4gICAgICAgICAgICBvcmRlclR5cGU6ICdNQVJLRVQnLFxyXG4gICAgICAgICAgICBwcmljZTogMjAwMCxcclxuICAgICAgICAgICAgc2xEaXN0YW5jZTogMTAsXHJcbiAgICAgICAgICAgIHJyUmF0aW86IDIsXHJcbiAgICAgICAgICAgIHJpc2tBbW91bnQ6IDEwMCxcclxuICAgICAgICAgICAgbG90czogMC4xLFxyXG4gICAgICAgICAgICBzcHJlYWQ6IDAsXHJcbiAgICAgICAgICAgIGNvbW1pc3Npb246IDUsXHJcbiAgICAgICAgICAgIG9wZW5lZEF0OiBjYW5kbGVzWzBdLnRpbWVzdGFtcCxcclxuICAgICAgICAgICAgZGVjaW1hbHM6IDIsXHJcbiAgICAgICAgfSxcclxuICAgICAgICAnbWt0LXdpbidcclxuICAgICk7XHJcblxyXG4gICAgLy8gT3JkZXIgd2l0aCBTTCBtb3ZlZCB0byBCcmVhay1FdmVuICgxOTk4KSBhdCBiYXIgM1xyXG4gICAgY29uc3QgbGltaXRCZSA9IHtcclxuICAgICAgICAuLi5jcmVhdGVPcmRlcihcclxuICAgICAgICAgICAge1xyXG4gICAgICAgICAgICAgICAgc3ltYm9sOiAnWEFVVVNEJyxcclxuICAgICAgICAgICAgICAgIHNpZGU6ICdCVVknLFxyXG4gICAgICAgICAgICAgICAgb3JkZXJUeXBlOiAnTElNSVQnLFxyXG4gICAgICAgICAgICAgICAgcHJpY2U6IDE5OTgsXHJcbiAgICAgICAgICAgICAgICByZWZlcmVuY2VCaWQ6IDIwMDAsXHJcbiAgICAgICAgICAgICAgICBzbERpc3RhbmNlOiA2LCAvLyBpbml0aWFsU0wgPSAxOTkyLCBUUCA9IDIwMTBcclxuICAgICAgICAgICAgICAgIHJyUmF0aW86IDIsXHJcbiAgICAgICAgICAgICAgICByaXNrQW1vdW50OiAxMDAsXHJcbiAgICAgICAgICAgICAgICBsb3RzOiAwLjE1LFxyXG4gICAgICAgICAgICAgICAgc3ByZWFkOiAwLFxyXG4gICAgICAgICAgICAgICAgY29tbWlzc2lvbjogMCxcclxuICAgICAgICAgICAgICAgIG9wZW5lZEF0OiBjYW5kbGVzWzFdLnRpbWVzdGFtcCxcclxuICAgICAgICAgICAgICAgIGRlY2ltYWxzOiAyLFxyXG4gICAgICAgICAgICB9LFxyXG4gICAgICAgICAgICAnbGltaXQtYmUnXHJcbiAgICAgICAgKSxcclxuICAgICAgICBzdG9wTG9zczogMTk5OCxcclxuICAgICAgICBpbml0aWFsU3RvcExvc3M6IDE5OTIsXHJcbiAgICAgICAgc2xNb2RpZmllZEF0OiBjYW5kbGVzWzNdLnRpbWVzdGFtcCxcclxuICAgIH07XHJcblxyXG4gICAgLy8gT3JkZXIgcGxhY2VkIGxhdGUgKGJhciA2KVxyXG4gICAgY29uc3QgbGF0ZU9yZGVyID0gY3JlYXRlT3JkZXIoXHJcbiAgICAgICAge1xyXG4gICAgICAgICAgICBzeW1ib2w6ICdYQVVVU0QnLFxyXG4gICAgICAgICAgICBzaWRlOiAnU0VMTCcsXHJcbiAgICAgICAgICAgIG9yZGVyVHlwZTogJ01BUktFVCcsXHJcbiAgICAgICAgICAgIHByaWNlOiAyMDAwLFxyXG4gICAgICAgICAgICBzbERpc3RhbmNlOiAxMCxcclxuICAgICAgICAgICAgcnJSYXRpbzogMS41LFxyXG4gICAgICAgICAgICByaXNrQW1vdW50OiAxMDAsXHJcbiAgICAgICAgICAgIGxvdHM6IDAuMSxcclxuICAgICAgICAgICAgc3ByZWFkOiAwLFxyXG4gICAgICAgICAgICBjb21taXNzaW9uOiAwLFxyXG4gICAgICAgICAgICBvcGVuZWRBdDogY2FuZGxlc1s2XS50aW1lc3RhbXAsXHJcbiAgICAgICAgICAgIGRlY2ltYWxzOiAyLFxyXG4gICAgICAgIH0sXHJcbiAgICAgICAgJ2xhdGUtc2VsbCdcclxuICAgICk7XHJcblxyXG4gICAgY29uc3Qgc2VlZE9yZGVycyA9IFtta3RXaW4sIGxpbWl0QmUsIGxhdGVPcmRlcl07XHJcblxyXG4gICAgLy8gU3RlcCBmb3J3YXJkIGJhci1ieS1iYXIgaW5jcmVtZW50YWxseSB2cyBmdWxsIHJlcGxheSBmcm9tIHNjcmF0Y2hcclxuICAgIGxldCBpbmNPcmRlcnMgPSBzZWVkT3JkZXJzO1xyXG4gICAgZm9yIChsZXQgaSA9IDE7IGkgPCBjYW5kbGVzLmxlbmd0aDsgaSsrKSB7XHJcbiAgICAgICAgaW5jT3JkZXJzID0gcmVjb21wdXRlT3JkZXJzKGluY09yZGVycywge1xyXG4gICAgICAgICAgICBzeW1ib2w6ICdYQVVVU0QnLFxyXG4gICAgICAgICAgICBjYW5kbGVzLFxyXG4gICAgICAgICAgICB1cHRvVHM6IGNhbmRsZXNbaV0udGltZXN0YW1wLFxyXG4gICAgICAgICAgICBwcmV2VXB0b1RzOiBjYW5kbGVzW2kgLSAxXS50aW1lc3RhbXAsXHJcbiAgICAgICAgICAgIHJld2luZDogZmFsc2UsXHJcbiAgICAgICAgfSk7XHJcbiAgICAgICAgY29uc3QgZnVsbE9yZGVycyA9IHJlY29tcHV0ZU9yZGVycyhzZWVkT3JkZXJzLCB7XHJcbiAgICAgICAgICAgIHN5bWJvbDogJ1hBVVVTRCcsXHJcbiAgICAgICAgICAgIGNhbmRsZXMsXHJcbiAgICAgICAgICAgIHVwdG9UczogY2FuZGxlc1tpXS50aW1lc3RhbXAsXHJcbiAgICAgICAgICAgIHJld2luZDogZmFsc2UsXHJcbiAgICAgICAgfSk7XHJcbiAgICAgICAgYXNzZXJ0LmRlZXBFcXVhbChpbmNPcmRlcnMsIGZ1bGxPcmRlcnMsIGBJbmNyZW1lbnRhbCBkaXZlcmdlZCBmcm9tIGZ1bGwgcmVwbGF5IGF0IGJhciAke2l9YCk7XHJcbiAgICB9XHJcblxyXG4gICAgLy8gQXQgdGhlIGVuZCAoYmFyIDkpOlxyXG4gICAgY29uc3QgZmluYWxNa3QgPSBpbmNPcmRlcnMuZmluZCgobykgPT4gby5pZCA9PT0gJ21rdC13aW4nKSE7XHJcbiAgICBhc3NlcnQuZXF1YWwoZmluYWxNa3Quc3RhdHVzLCAnV0lOJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwoZmluYWxNa3QuZXhpdFJlYXNvbiwgJ1RQJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwoZmluYWxNa3QucG5sLCAxOTUpOyAvLyAkMjAwIGdyb3NzIC0gJDUgY29tbWlzc2lvblxyXG5cclxuICAgIGNvbnN0IGZpbmFsTGF0ZSA9IGluY09yZGVycy5maW5kKChvKSA9PiBvLmlkID09PSAnbGF0ZS1zZWxsJykhO1xyXG4gICAgYXNzZXJ0LmVxdWFsKGZpbmFsTGF0ZS5zdGF0dXMsICdMT1NTJyk7IC8vIGhpdCBTTCAyMDEwIGF0IGJhciA3XHJcblxyXG4gICAgLy8gUmV3aW5kIGJhY2sgdG8gYmFyIDEgKGJlZm9yZSBsaW1pdEJlIGZpbGxlZCwgYmVmb3JlIGxpbWl0QmUgc2xNb2RpZmllZEF0LCBiZWZvcmUgbGF0ZU9yZGVyIHBsYWNlZCwgYmVmb3JlIG1rdFdpbiBjbG9zZWQpXHJcbiAgICBjb25zdCByZXdvdW5kID0gcmVjb21wdXRlT3JkZXJzKGluY09yZGVycywge1xyXG4gICAgICAgIHN5bWJvbDogJ1hBVVVTRCcsXHJcbiAgICAgICAgY2FuZGxlcyxcclxuICAgICAgICB1cHRvVHM6IGNhbmRsZXNbMV0udGltZXN0YW1wLFxyXG4gICAgICAgIHJld2luZDogdHJ1ZSxcclxuICAgIH0pO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHJld291bmQuZmluZCgobykgPT4gby5pZCA9PT0gJ2xhdGUtc2VsbCcpLCB1bmRlZmluZWQpO1xyXG4gICAgY29uc3QgcmV3b3VuZE1rdCA9IHJld291bmQuZmluZCgobykgPT4gby5pZCA9PT0gJ21rdC13aW4nKSE7XHJcbiAgICBhc3NlcnQuZXF1YWwocmV3b3VuZE1rdC5zdGF0dXMsICdPUEVOJyk7XHJcbiAgICBhc3NlcnQuZXF1YWwocmV3b3VuZE1rdC5jbG9zZWRBdCwgdW5kZWZpbmVkKTtcclxuICAgIGFzc2VydC5lcXVhbChyZXdvdW5kTWt0LmV4aXRQcmljZSwgdW5kZWZpbmVkKTtcclxuXHJcbiAgICBjb25zdCByZXdvdW5kTGltaXQgPSByZXdvdW5kLmZpbmQoKG8pID0+IG8uaWQgPT09ICdsaW1pdC1iZScpITtcclxuICAgIGFzc2VydC5lcXVhbChyZXdvdW5kTGltaXQuc3RhdHVzLCAnUEVORElORycpO1xyXG4gICAgYXNzZXJ0LmVxdWFsKHJld291bmRMaW1pdC5maWxsZWRBdCwgdW5kZWZpbmVkKTtcclxuICAgIGFzc2VydC5lcXVhbChyZXdvdW5kTGltaXQuc3RvcExvc3MsIDE5OTIpOyAvLyByZXN0b3JlZCBmcm9tIGluaXRpYWxTdG9wTG9zcyBiZWNhdXNlIHNsTW9kaWZpZWRBdCA+IGJhciAxXHJcbiAgICBhc3NlcnQuZXF1YWwocmV3b3VuZExpbWl0LnNsTW9kaWZpZWRBdCwgdW5kZWZpbmVkKTtcclxufSk7XHJcblxyXG50ZXN0KCdjb21wdXRlU3RhdHMgYWNjdXJhdGVseSBkZXJpdmVzIHdpblJhdGUsIHByb2ZpdEZhY3RvciwgZHJhd2Rvd24sIGV4cGVjdGFuY3kgYW5kIGF2Z1InLCAoKSA9PiB7XHJcbiAgICBjb25zdCBiYXNlID0ge1xyXG4gICAgICAgIHN5bWJvbDogJ0VVUlVTRCcsXHJcbiAgICAgICAgc2lkZTogJ0JVWScgYXMgY29uc3QsXHJcbiAgICAgICAgb3JkZXJUeXBlOiAnTUFSS0VUJyBhcyBjb25zdCxcclxuICAgICAgICBlbnRyeVByaWNlOiAxLjEsXHJcbiAgICAgICAgc3RvcExvc3M6IDEuMDksXHJcbiAgICAgICAgdGFrZVByb2ZpdDogMS4xMixcclxuICAgICAgICBsb3RzOiAwLjEsXHJcbiAgICAgICAgcmlza0Ftb3VudDogMTAwLFxyXG4gICAgICAgIHJyUmF0aW86IDIsXHJcbiAgICAgICAgb3BlbmVkQXQ6IEJBU0VfVFMsXHJcbiAgICB9O1xyXG4gICAgY29uc3Qgc3RhdHMgPSBjb21wdXRlU3RhdHMoXHJcbiAgICAgICAgW1xyXG4gICAgICAgICAgICB7IC4uLmJhc2UsIGlkOiAnMScsIHN0YXR1czogJ1dJTicsIHBubDogMjAwLCByTXVsdGlwbGU6IDIsIGNsb3NlZEF0OiBCQVNFX1RTICsgMTAwMCB9LFxyXG4gICAgICAgICAgICB7IC4uLmJhc2UsIGlkOiAnMicsIHN0YXR1czogJ0xPU1MnLCBwbmw6IC0xMDAsIHJNdWx0aXBsZTogLTEsIGNsb3NlZEF0OiBCQVNFX1RTICsgMjAwMCB9LFxyXG4gICAgICAgICAgICB7IC4uLmJhc2UsIGlkOiAnMycsIHN0YXR1czogJ1dJTicsIHBubDogMjAwLCByTXVsdGlwbGU6IDIsIGNsb3NlZEF0OiBCQVNFX1RTICsgMzAwMCB9LFxyXG4gICAgICAgICAgICB7IC4uLmJhc2UsIGlkOiAnNCcsIHN0YXR1czogJ0NMT1NFRCcsIHBubDogMCwgck11bHRpcGxlOiAwLCBjbG9zZWRBdDogQkFTRV9UUyArIDQwMDAgfSwgLy8gaWdub3JlZFxyXG4gICAgICAgIF0sXHJcbiAgICAgICAgMTAwMDBcclxuICAgICk7XHJcblxyXG4gICAgYXNzZXJ0LmVxdWFsKHN0YXRzLnRyYWRlcywgMyk7XHJcbiAgICBhc3NlcnQuZXF1YWwoc3RhdHMud2lucywgMik7XHJcbiAgICBhc3NlcnQuZXF1YWwoc3RhdHMubG9zc2VzLCAxKTtcclxuICAgIGFzc2VydC5lcXVhbChzdGF0cy53aW5SYXRlLCA2Ni43KTtcclxuICAgIGFzc2VydC5lcXVhbChzdGF0cy5ncm9zc1Byb2ZpdCwgNDAwKTtcclxuICAgIGFzc2VydC5lcXVhbChzdGF0cy5ncm9zc0xvc3MsIDEwMCk7XHJcbiAgICBhc3NlcnQuZXF1YWwoc3RhdHMucHJvZml0RmFjdG9yLCA0KTtcclxuICAgIGFzc2VydC5lcXVhbChzdGF0cy5uZXRQcm9maXQsIDMwMCk7XHJcbiAgICBhc3NlcnQuZXF1YWwoc3RhdHMuZXhwZWN0YW5jeSwgMTAwKTtcclxuICAgIGFzc2VydC5lcXVhbChzdGF0cy5hdmdSLCAxKTtcclxuICAgIGFzc2VydC5lcXVhbChzdGF0cy5tYXhEcmF3ZG93biwgMTAwKTtcclxuICAgIGFzc2VydC5lcXVhbChzdGF0cy5yZWFsaXplZEJhbGFuY2UsIDEwMzAwKTtcclxufSk7XHJcbiIsICJpbXBvcnQgeyB6IH0gZnJvbSAnem9kJztcclxuaW1wb3J0IHsgS0xpbmVEYXRhIH0gZnJvbSAna2xpbmVjaGFydHMnO1xyXG5pbXBvcnQgeyBSZXBsYXlPcmRlciB9IGZyb20gJy4uL2NvbXBvbmVudHMva2xpbmUtcmVwbGF5L3R5cGVzJztcclxuZXhwb3J0IHR5cGUgeyBSZXBsYXlPcmRlciB9O1xyXG5cclxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxyXG4vLyAxLiBDT1JFIFpPRCBTQ0hFTUFTIEZPUiBNQVJLRVQgRVhFQ1VUSU9OLCBPUkRFUlMsIENBTkRMRVMgJiBTTkFQU0hPVFNcclxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxyXG5cclxuZXhwb3J0IGNvbnN0IE9yZGVyU2lkZVNjaGVtYSA9IHouZW51bShbJ0JVWScsICdTRUxMJ10pO1xyXG5leHBvcnQgY29uc3QgT3JkZXJUeXBlU2NoZW1hID0gei5lbnVtKFsnTUFSS0VUJywgJ0xJTUlUJywgJ1NUT1AnXSk7XHJcbmV4cG9ydCBjb25zdCBPcmRlclN0YXR1c1NjaGVtYSA9IHouZW51bShbJ1BFTkRJTkcnLCAnT1BFTicsICdXSU4nLCAnTE9TUycsICdDQU5DRUxMRUQnLCAnQ0xPU0VEJ10pO1xyXG5leHBvcnQgY29uc3QgRXhpdFJlYXNvblNjaGVtYSA9IHouZW51bShbJ1RQJywgJ1NMJywgJ01BTlVBTCddKTtcclxuXHJcbmV4cG9ydCBjb25zdCBPcmRlclBzeWNoQ2hlY2tTY2hlbWEgPSB6XHJcbiAgICAub2JqZWN0KHtcclxuICAgICAgICBmZWVsaW5nOiB6LnN0cmluZygpLm1heCgyNDApLm51bGxhYmxlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBmb2xsb3dpbmdQbGFuOiB6LnN0cmluZygpLm1heCgyNDApLm51bGxhYmxlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBlbnRyeURyaXZlcjogei5zdHJpbmcoKS5tYXgoMjQwKS5udWxsYWJsZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgcmlza0NvbWZvcnQ6IHouc3RyaW5nKCkubWF4KDI0MCkubnVsbGFibGUoKS5vcHRpb25hbCgpLFxyXG4gICAgfSlcclxuICAgIC5wYXNzdGhyb3VnaCgpO1xyXG5cclxuZXhwb3J0IGNvbnN0IFJlcGxheU9yZGVyU2NoZW1hID0gelxyXG4gICAgLm9iamVjdCh7XHJcbiAgICAgICAgaWQ6IHouc3RyaW5nKCkubWluKDEpLFxyXG4gICAgICAgIHN5bWJvbDogei5zdHJpbmcoKS5taW4oMSksXHJcbiAgICAgICAgc2lkZTogT3JkZXJTaWRlU2NoZW1hLFxyXG4gICAgICAgIG9yZGVyVHlwZTogT3JkZXJUeXBlU2NoZW1hLmNhdGNoKCdNQVJLRVQnKSxcclxuICAgICAgICBlbnRyeVByaWNlOiB6Lm51bWJlcigpLmZpbml0ZSgpLm5vbm5lZ2F0aXZlKCksXHJcbiAgICAgICAgc3RvcExvc3M6IHoubnVtYmVyKCkuZmluaXRlKCkubm9ubmVnYXRpdmUoKS5jYXRjaCgwKSxcclxuICAgICAgICBpbml0aWFsU3RvcExvc3M6IHoubnVtYmVyKCkuZmluaXRlKCkubm9ubmVnYXRpdmUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIHRha2VQcm9maXQ6IHoubnVtYmVyKCkuZmluaXRlKCkubm9ubmVnYXRpdmUoKS5jYXRjaCgwKSxcclxuICAgICAgICBsb3RzOiB6Lm51bWJlcigpLmZpbml0ZSgpLnBvc2l0aXZlKCkuY2F0Y2goMC4wMSksXHJcbiAgICAgICAgcmlza0Ftb3VudDogei5udW1iZXIoKS5maW5pdGUoKS5ub25uZWdhdGl2ZSgpLmNhdGNoKDApLFxyXG4gICAgICAgIHJyUmF0aW86IHoubnVtYmVyKCkuZmluaXRlKCkubm9ubmVnYXRpdmUoKS5jYXRjaCgxKSxcclxuICAgICAgICBzcHJlYWQ6IHoubnVtYmVyKCkuZmluaXRlKCkubm9ubmVnYXRpdmUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGNvbW1pc3Npb246IHoubnVtYmVyKCkuZmluaXRlKCkubm9ubmVnYXRpdmUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIHBhcmVudE9yZGVySWQ6IHouc3RyaW5nKCkubWF4KDk2KS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGlzUGFydGlhbENsb3NlOiB6LmJvb2xlYW4oKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIHN0YXR1czogT3JkZXJTdGF0dXNTY2hlbWEuY2F0Y2goJ0NMT1NFRCcpLFxyXG4gICAgICAgIGV4aXRQcmljZTogei5udW1iZXIoKS5maW5pdGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGV4aXRSZWFzb246IEV4aXRSZWFzb25TY2hlbWEub3B0aW9uYWwoKSxcclxuICAgICAgICBwbmw6IHoubnVtYmVyKCkuZmluaXRlKCkuY2F0Y2goMCksXHJcbiAgICAgICAgck11bHRpcGxlOiB6Lm51bWJlcigpLmZpbml0ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgbWZlOiB6LnByZXByb2Nlc3MoXHJcbiAgICAgICAgICAgICh2KSA9PiAodiA9PT0gbnVsbCA/IG51bGwgOiB2ID09PSB1bmRlZmluZWQgPyB1bmRlZmluZWQgOiBNYXRoLmFicyhOdW1iZXIodikpIHx8IDApLFxyXG4gICAgICAgICAgICB6Lm51bWJlcigpLmZpbml0ZSgpLm5vbm5lZ2F0aXZlKCkubnVsbGFibGUoKS5vcHRpb25hbCgpXHJcbiAgICAgICAgKSxcclxuICAgICAgICBtYWU6IHoucHJlcHJvY2VzcyhcclxuICAgICAgICAgICAgKHYpID0+ICh2ID09PSBudWxsID8gbnVsbCA6IHYgPT09IHVuZGVmaW5lZCA/IHVuZGVmaW5lZCA6IE1hdGguYWJzKE51bWJlcih2KSkgfHwgMCksXHJcbiAgICAgICAgICAgIHoubnVtYmVyKCkuZmluaXRlKCkubm9ubmVnYXRpdmUoKS5udWxsYWJsZSgpLm9wdGlvbmFsKClcclxuICAgICAgICApLFxyXG4gICAgICAgIG9wZW5lZEF0OiB6Lm51bWJlcigpLmZpbml0ZSgpLFxyXG4gICAgICAgIGZpbGxlZEF0OiB6Lm51bWJlcigpLmZpbml0ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgY2xvc2VkQXQ6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBjYW5jZWxsZWRBdDogei5udW1iZXIoKS5maW5pdGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIG1hbnVhbENsb3NlQXQ6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBtYW51YWxDbG9zZVByaWNlOiB6Lm51bWJlcigpLmZpbml0ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgc2xNb2RpZmllZEF0OiB6Lm51bWJlcigpLmZpbml0ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgaXNJbXBvcnRlZFRyYWRlOiB6LmJvb2xlYW4oKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGhpc3RvcmljYWxFeGl0UHJpY2U6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBoaXN0b3JpY2FsQ2xvc2VkQXQ6IHoubnVtYmVyKCkuZmluaXRlKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBoaXN0b3JpY2FsUG5sOiB6Lm51bWJlcigpLmZpbml0ZSgpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgaGlzdG9yaWNhbEV4aXRSZWFzb246IEV4aXRSZWFzb25TY2hlbWEub3B0aW9uYWwoKSxcclxuICAgICAgICBqb3VybmFsQ29udGVudDogei5zdHJpbmcoKS5tYXgoNjQwMDApLm9wdGlvbmFsKCksXHJcbiAgICAgICAgam91cm5hbEltYWdlczogei5hcnJheSh6LnN0cmluZygpKS5tYXgoMjUpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgc2V0dXA6IHouc3RyaW5nKCkubWF4KDEyMCkubnVsbGFibGUoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIHJhdGluZzogei5udW1iZXIoKS5taW4oMCkubWF4KDUpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgcHN5Y2hDaGVjazogei5wcmVwcm9jZXNzKFxyXG4gICAgICAgICAgICAodikgPT4ge1xyXG4gICAgICAgICAgICAgICAgaWYgKHYgPT09IG51bGwgfHwgdiA9PT0gdW5kZWZpbmVkIHx8IHYgPT09ICcnKSByZXR1cm4gdW5kZWZpbmVkO1xyXG4gICAgICAgICAgICAgICAgaWYgKHR5cGVvZiB2ID09PSAnc3RyaW5nJykgcmV0dXJuIHsgZmVlbGluZzogdi50cmltKCkuc2xpY2UoMCwgMjQwKSB9O1xyXG4gICAgICAgICAgICAgICAgcmV0dXJuIHY7XHJcbiAgICAgICAgICAgIH0sXHJcbiAgICAgICAgICAgIE9yZGVyUHN5Y2hDaGVja1NjaGVtYS5vcHRpb25hbCgpXHJcbiAgICAgICAgKSxcclxuICAgICAgICBqb3VybmFsRW1vdGlvbjogei5zdHJpbmcoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGpvdXJuYWxTZXR1cDogei5zdHJpbmcoKS5vcHRpb25hbCgpLFxyXG4gICAgICAgIGpvdXJuYWxFeGVjdXRpb246IHouc3RyaW5nKCkub3B0aW9uYWwoKSxcclxuICAgICAgICBqb3VybmFsTGVzc29uOiB6LnN0cmluZygpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgam91cm5hbFJhdGluZzogei5udW1iZXIoKS5taW4oMCkubWF4KDUpLm9wdGlvbmFsKCksXHJcbiAgICAgICAgam91cm5hbE5vdGVzOiB6LnN0cmluZygpLm9wdGlvbmFsKCksXHJcbiAgICB9KVxyXG4gICAgLnBhc3N0aHJvdWdoKCk7XHJcblxyXG5leHBvcnQgY29uc3QgVGlja2V0RGVmYXVsdHNTY2hlbWEgPSB6Lm9iamVjdCh7XHJcbiAgICBvcmRlclNpZGU6IE9yZGVyU2lkZVNjaGVtYS5jYXRjaCgnQlVZJyksXHJcbiAgICBvcmRlclR5cGU6IE9yZGVyVHlwZVNjaGVtYS5jYXRjaCgnTUFSS0VUJyksXHJcbiAgICByaXNrUGVyY2VudDogei5udW1iZXIoKS5maW5pdGUoKS5taW4oMC4wNSkubWF4KDUwKS5jYXRjaCgxLjApLFxyXG4gICAgc2xEaXN0YW5jZVBjdDogei5udW1iZXIoKS5maW5pdGUoKS5taW4oMC4wMSkubWF4KDI1KS5jYXRjaCgwLjMpLFxyXG4gICAgcnJUYXJnZXQ6IHoubnVtYmVyKCkuZmluaXRlKCkubWluKDAuMSkubWF4KDUwKS5jYXRjaCgyLjApLFxyXG4gICAgc3ByZWFkOiB6Lm51bWJlcigpLmZpbml0ZSgpLm1pbigwKS5tYXgoMTAwMDApLmNhdGNoKDApLFxyXG4gICAgY29tbWlzc2lvbjogei5udW1iZXIoKS5maW5pdGUoKS5taW4oMCkubWF4KDEwMDAwKS5jYXRjaCgwKSxcclxufSk7XHJcblxyXG5leHBvcnQgY29uc3QgQ2FuZGxlQmFyU2NoZW1hID0gei5vYmplY3Qoe1xyXG4gICAgdGltZXN0YW1wOiB6Lm51bWJlcigpLmZpbml0ZSgpLnBvc2l0aXZlKCksXHJcbiAgICBvcGVuOiB6Lm51bWJlcigpLmZpbml0ZSgpLnBvc2l0aXZlKCksXHJcbiAgICBoaWdoOiB6Lm51bWJlcigpLmZpbml0ZSgpLnBvc2l0aXZlKCksXHJcbiAgICBsb3c6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoKSxcclxuICAgIGNsb3NlOiB6Lm51bWJlcigpLmZpbml0ZSgpLnBvc2l0aXZlKCksXHJcbiAgICB2b2x1bWU6IHoubnVtYmVyKCkuZmluaXRlKCkubm9ubmVnYXRpdmUoKS5kZWZhdWx0KDApLFxyXG59KTtcclxuXHJcbmV4cG9ydCBjb25zdCBPcmRlckludGVudElucHV0U2NoZW1hID0gei5vYmplY3Qoe1xyXG4gICAgc3ltYm9sOiB6LnN0cmluZygpLm1pbigxLCAnQXRpdm8gaW52XHUwMEUxbGlkbycpLFxyXG4gICAgc2lkZTogT3JkZXJTaWRlU2NoZW1hLFxyXG4gICAgb3JkZXJUeXBlOiBPcmRlclR5cGVTY2hlbWEsXHJcbiAgICBiaWQ6IHoubnVtYmVyKCkuZmluaXRlKCkucG9zaXRpdmUoJ1NlbSBjb3RhXHUwMEU3XHUwMEUzbyBhdGl2YSBubyBnclx1MDBFMWZpY28nKSxcclxuICAgIHJlcXVlc3RlZFByaWNlOiB6Lm51bWJlcigpLmZpbml0ZSgpLnBvc2l0aXZlKCdQcmVcdTAwRTdvIGRlIGVudHJhZGEgZGV2ZSBzZXIgbWFpb3IgcXVlIHplcm8nKS5udWxsYWJsZSgpLm9wdGlvbmFsKCksXHJcbiAgICBiYWxhbmNlOiB6Lm51bWJlcigpLmZpbml0ZSgpLnBvc2l0aXZlKCdTYWxkbyBkYSBjb250YSBkZXZlIHNlciBwb3NpdGl2bycpLFxyXG4gICAgcmlza1BlcmNlbnQ6IHoubnVtYmVyKCkuZmluaXRlKCkubWluKDAuMDUsICdSaXNjbyBtXHUwMEVEbmltbyBcdTAwRTkgMC4wNSUnKS5tYXgoNTAsICdSaXNjbyBtXHUwMEUxeGltbyBwZXJtaXRpZG8gcG9yIG9wZXJhXHUwMEU3XHUwMEUzbyBcdTAwRTkgNTAlJyksXHJcbiAgICBzbERpc3RhbmNlUGN0OiB6Lm51bWJlcigpLmZpbml0ZSgpLm1pbigwLjAxLCAnRGlzdFx1MDBFMm5jaWEgZGUgU3RvcCBtXHUwMEVEbmltYSBcdTAwRTkgMC4wMSUnKS5tYXgoMjUsICdEaXN0XHUwMEUybmNpYSBkZSBTdG9wIG1cdTAwRTF4aW1hIFx1MDBFOSAyNSUnKSxcclxuICAgIHJyVGFyZ2V0OiB6Lm51bWJlcigpLmZpbml0ZSgpLm1pbigwLjEsICdSOlIgbVx1MDBFRG5pbW8gXHUwMEU5IDAuMScpLm1heCg1MCwgJ1I6UiBtXHUwMEUxeGltbyBcdTAwRTkgNTAnKSxcclxuICAgIHNwcmVhZDogei5udW1iZXIoKS5maW5pdGUoKS5taW4oMCwgJ1NwcmVhZCBuXHUwMEUzbyBwb2RlIHNlciBuZWdhdGl2bycpLmRlZmF1bHQoMCksXHJcbiAgICBjb21taXNzaW9uOiB6Lm51bWJlcigpLmZpbml0ZSgpLm1pbigwLCAnQ29taXNzXHUwMEUzbyBuXHUwMEUzbyBwb2RlIHNlciBuZWdhdGl2YScpLmRlZmF1bHQoMCksXHJcbiAgICBkZWNpbWFsczogei5udW1iZXIoKS5pbnQoKS5taW4oMCkubWF4KDgpLmRlZmF1bHQoMiksXHJcbn0pO1xyXG5cclxuZXhwb3J0IHR5cGUgT3JkZXJJbnRlbnRJbnB1dCA9IHouaW5wdXQ8dHlwZW9mIE9yZGVySW50ZW50SW5wdXRTY2hlbWE+O1xyXG5cclxuLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxyXG4vLyAyLiBJTlNUUlVNRU5UIENPTlRSQUNUIFNQRUNJRklDQVRJT04gJiBSRUFMSVNUSUMgTE9UIFNJWklOR1xyXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XHJcblxyXG5leHBvcnQgaW50ZXJmYWNlIEluc3RydW1lbnRDb250cmFjdFNwZWMge1xyXG4gICAgYXNzZXRDbGFzczogJ0ZPUkVYJyB8ICdNRVRBTCcgfCAnSU5ERVgnIHwgJ0NSWVBUTycgfCAnU1RPQ0snO1xyXG4gICAgY29udHJhY3RTaXplOiBudW1iZXI7XHJcbiAgICB1bml0TGFiZWw6IHN0cmluZztcclxuICAgIHBpcFNpemU6IG51bWJlcjtcclxufVxyXG5cclxuZXhwb3J0IGZ1bmN0aW9uIGdldEluc3RydW1lbnRDb250cmFjdFNwZWMocmF3U3ltYm9sOiBzdHJpbmcsIHJlZmVyZW5jZVByaWNlOiBudW1iZXIpOiBJbnN0cnVtZW50Q29udHJhY3RTcGVjIHtcclxuICAgIGNvbnN0IGNsZWFuID0gKHJhd1N5bWJvbCB8fCAnWEFVVVNEJykucmVwbGFjZSgvXi4qOi8sICcnKS50b1VwcGVyQ2FzZSgpO1xyXG5cclxuICAgIGlmIChjbGVhbi5pbmNsdWRlcygnWEFVJykgfHwgY2xlYW4uaW5jbHVkZXMoJ0dPTEQnKSkge1xyXG4gICAgICAgIHJldHVybiB7IGFzc2V0Q2xhc3M6ICdNRVRBTCcsIGNvbnRyYWN0U2l6ZTogMTAwLCB1bml0TGFiZWw6ICcxMDAgb3ovbG90ZScsIHBpcFNpemU6IDAuMSB9O1xyXG4gICAgfVxyXG4gICAgaWYgKGNsZWFuLmluY2x1ZGVzKCdYQUcnKSB8fCBjbGVhbi5pbmNsdWRlcygnU0lMVkVSJykpIHtcclxuICAgICAgICByZXR1cm4geyBhc3NldENsYXNzOiAnTUVUQUwnLCBjb250cmFjdFNpemU6IDUwMDAsIHVuaXRMYWJlbDogJzUuMDAwIG96L2xvdGUnLCBwaXBTaXplOiAwLjAxIH07XHJcbiAgICB9XHJcbiAgICBpZiAoY2xlYW4uaW5jbHVkZXMoJ0JUQycpIHx8IGNsZWFuLmluY2x1ZGVzKCdFVEgnKSB8fCBjbGVhbi5pbmNsdWRlcygnU09MJykgfHwgY2xlYW4uaW5jbHVkZXMoJ0JOQicpIHx8IGNsZWFuLmluY2x1ZGVzKCdYUlAnKSkge1xyXG4gICAgICAgIHJldHVybiB7XHJcbiAgICAgICAgICAgIGFzc2V0Q2xhc3M6ICdDUllQVE8nLFxyXG4gICAgICAgICAgICBjb250cmFjdFNpemU6IDEsXHJcbiAgICAgICAgICAgIHVuaXRMYWJlbDogJzEgdW5pZC9sb3RlJyxcclxuICAgICAgICAgICAgcGlwU2l6ZTogcmVmZXJlbmNlUHJpY2UgPj0gMTAwID8gMSA6IDAuMDEsXHJcbiAgICAgICAgfTtcclxuICAgIH1cclxuICAgIGlmIChcclxuICAgICAgICBjbGVhbi5pbmNsdWRlcygnTkFTJykgfHxcclxuICAgICAgICBjbGVhbi5pbmNsdWRlcygnVVMxMDAnKSB8fFxyXG4gICAgICAgIGNsZWFuLmluY2x1ZGVzKCdVUzMwJykgfHxcclxuICAgICAgICBjbGVhbi5pbmNsdWRlcygnU1BYJykgfHxcclxuICAgICAgICBjbGVhbi5pbmNsdWRlcygnVVM1MDAnKSB8fFxyXG4gICAgICAgIGNsZWFuLmluY2x1ZGVzKCdHRVI0MCcpIHx8XHJcbiAgICAgICAgY2xlYW4uaW5jbHVkZXMoJ0RBWCcpIHx8XHJcbiAgICAgICAgY2xlYW4uaW5jbHVkZXMoJ0hLNTAnKSB8fFxyXG4gICAgICAgIGNsZWFuLmluY2x1ZGVzKCdVSzEwMCcpXHJcbiAgICApIHtcclxuICAgICAgICByZXR1cm4geyBhc3NldENsYXNzOiAnSU5ERVgnLCBjb250cmFjdFNpemU6IDEsIHVuaXRMYWJlbDogJzEgY2ZkL2xvdGUnLCBwaXBTaXplOiAxIH07XHJcbiAgICB9XHJcbiAgICBpZiAoL15bQS1aXXs2fSQvLnRlc3QoY2xlYW4pKSB7XHJcbiAgICAgICAgY29uc3QgaXNKcHkgPSBjbGVhbi5lbmRzV2l0aCgnSlBZJyk7XHJcbiAgICAgICAgcmV0dXJuIHtcclxuICAgICAgICAgICAgYXNzZXRDbGFzczogJ0ZPUkVYJyxcclxuICAgICAgICAgICAgY29udHJhY3RTaXplOiAxMDBfMDAwLFxyXG4gICAgICAgICAgICB1bml0TGFiZWw6ICcxMDBrL2xvdGUnLFxyXG4gICAgICAgICAgICBwaXBTaXplOiBpc0pweSA/IDAuMDEgOiAwLjAwMDEsXHJcbiAgICAgICAgfTtcclxuICAgIH1cclxuICAgIHJldHVybiB7XHJcbiAgICAgICAgYXNzZXRDbGFzczogJ1NUT0NLJyxcclxuICAgICAgICBjb250cmFjdFNpemU6IDEsXHJcbiAgICAgICAgdW5pdExhYmVsOiAnMSBhXHUwMEU3XHUwMEUzby9sb3RlJyxcclxuICAgICAgICBwaXBTaXplOiAwLjAxLFxyXG4gICAgfTtcclxufVxyXG5cclxuLyoqXHJcbiAqIENhbGN1bGF0ZXMgcmVhbGlzdGljIGJyb2tlciBsb3Qgc2l6aW5nIChgMC4wMWAgdG8gYDUwMC4wMGAgbG90cykgZnJvbSBgJFJpc2tgIGFuZCBgfEVudHJ5IC0gU0x8YC5cclxuICovXHJcbmV4cG9ydCBmdW5jdGlvbiByb3VuZEhhbGZVcCh2YWw6IG51bWJlciwgZGVjaW1hbHMgPSAyKTogbnVtYmVyIHtcclxuICAgIGlmICghTnVtYmVyLmlzRmluaXRlKHZhbCkpIHJldHVybiAwO1xyXG4gICAgY29uc3QgZmFjdG9yID0gTWF0aC5wb3coMTAsIE1hdGgubWF4KDAsIE1hdGguZmxvb3IoZGVjaW1hbHMpKSk7XHJcbiAgICBjb25zdCBzaWduID0gdmFsIDwgMCA/IC0xIDogMTtcclxuICAgIHJldHVybiAoc2lnbiAqIE1hdGgucm91bmQoKE1hdGguYWJzKHZhbCkgKyAxZS0xMSkgKiBmYWN0b3IpKSAvIGZhY3RvcjtcclxufVxyXG5cclxuZXhwb3J0IGZ1bmN0aW9uIHJvdW5kTW9uZXkodmFsOiBudW1iZXIpOiBudW1iZXIge1xyXG4gICAgcmV0dXJuIHJvdW5kSGFsZlVwKHZhbCwgMik7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIGZ4VXNkRGl2aXNvcihjbGVhblN5bWJvbDogc3RyaW5nLCBzcGVjOiBJbnN0cnVtZW50Q29udHJhY3RTcGVjLCBlbnRyeVByaWNlOiBudW1iZXIpOiBudW1iZXIge1xyXG4gICAgaWYgKHNwZWMuYXNzZXRDbGFzcyA9PT0gJ0ZPUkVYJyAmJiAhY2xlYW5TeW1ib2wuZW5kc1dpdGgoJ1VTRCcpICYmIGVudHJ5UHJpY2UgPiAwKSB7XHJcbiAgICAgICAgaWYgKGNsZWFuU3ltYm9sLnN0YXJ0c1dpdGgoJ1VTRCcpKSByZXR1cm4gZW50cnlQcmljZTtcclxuICAgICAgICBpZiAoY2xlYW5TeW1ib2wuZW5kc1dpdGgoJ0pQWScpKSByZXR1cm4gTWF0aC5tYXgoZW50cnlQcmljZSwgODApO1xyXG4gICAgfVxyXG4gICAgcmV0dXJuIDE7XHJcbn1cclxuXHJcbmV4cG9ydCBmdW5jdGlvbiBjYWxjdWxhdGVJbnN0cnVtZW50TG90cyhcclxuICAgIHN5bWJvbDogc3RyaW5nLFxyXG4gICAgZW50cnlQcmljZTogbnVtYmVyLFxyXG4gICAgc2xEaXN0YW5jZVByaWNlOiBudW1iZXIsXHJcbiAgICByaXNrQW1vdW50VXNkOiBudW1iZXJcclxuKTogeyBsb3RzOiBudW1iZXI7IHNwZWM6IEluc3RydW1lbnRDb250cmFjdFNwZWM7IHBpcHNBdFJpc2s6IG51bWJlciB9IHtcclxuICAgIGNvbnN0IHNwZWMgPSBnZXRJbnN0cnVtZW50Q29udHJhY3RTcGVjKHN5bWJvbCwgZW50cnlQcmljZSk7XHJcbiAgICBjb25zdCBzYWZlU2xEaXN0ID0gTWF0aC5tYXgoTWF0aC5hYnMoc2xEaXN0YW5jZVByaWNlKSwgMWUtNyk7XHJcbiAgICBjb25zdCBwaXBzQXRSaXNrID0gcm91bmRIYWxmVXAoc2FmZVNsRGlzdCAvIE1hdGgubWF4KHNwZWMucGlwU2l6ZSwgMWUtNyksIDEpO1xyXG5cclxuICAgIGlmICghTnVtYmVyLmlzRmluaXRlKHJpc2tBbW91bnRVc2QpIHx8IHJpc2tBbW91bnRVc2QgPD0gMCB8fCBlbnRyeVByaWNlIDw9IDApIHtcclxuICAgICAgICByZXR1cm4geyBsb3RzOiAwLjAxLCBzcGVjLCBwaXBzQXRSaXNrIH07XHJcbiAgICB9XHJcblxyXG4gICAgY29uc3QgY2xlYW4gPSAoc3ltYm9sIHx8ICcnKS5yZXBsYWNlKC9eLio6LywgJycpLnRvVXBwZXJDYXNlKCk7XHJcbiAgICBjb25zdCBkaXZpc29yID0gZnhVc2REaXZpc29yKGNsZWFuLCBzcGVjLCBlbnRyeVByaWNlKTtcclxuICAgIGNvbnN0IGRvbGxhclJpc2tQZXJTdGFuZGFyZExvdCA9IChzYWZlU2xEaXN0ICogc3BlYy5jb250cmFjdFNpemUpIC8gZGl2aXNvcjtcclxuXHJcbiAgICBjb25zdCByYXdMb3RzID0gZG9sbGFyUmlza1BlclN0YW5kYXJkTG90ID4gMCA/IHJpc2tBbW91bnRVc2QgLyBkb2xsYXJSaXNrUGVyU3RhbmRhcmRMb3QgOiAwLjAxO1xyXG4gICAgY29uc3QgY2xhbXBlZExvdHMgPSBNYXRoLm1pbig1MDAsIE1hdGgubWF4KDAuMDEsIHJvdW5kSGFsZlVwKHJhd0xvdHMsIDIpKSk7XHJcblxyXG4gICAgcmV0dXJuIHsgbG90czogY2xhbXBlZExvdHMsIHNwZWMsIHBpcHNBdFJpc2sgfTtcclxufVxyXG5cclxuZXhwb3J0IGZ1bmN0aW9uIGNhbGN1bGF0ZUxvdEJhc2VkUG5sKFxyXG4gICAgc3ltYm9sOiBzdHJpbmcsXHJcbiAgICBzaWRlOiAnQlVZJyB8ICdTRUxMJyB8IHN0cmluZyxcclxuICAgIGVudHJ5UHJpY2U6IG51bWJlcixcclxuICAgIGV4aXRQcmljZTogbnVtYmVyLFxyXG4gICAgbG90czogbnVtYmVyLFxyXG4gICAgY29tbWlzc2lvbiA9IDBcclxuKTogbnVtYmVyIHtcclxuICAgIGlmICghTnVtYmVyLmlzRmluaXRlKGxvdHMpIHx8IGxvdHMgPD0gMCB8fCAhTnVtYmVyLmlzRmluaXRlKGVudHJ5UHJpY2UpIHx8IGVudHJ5UHJpY2UgPD0gMCkge1xyXG4gICAgICAgIHJldHVybiByb3VuZE1vbmV5KC1NYXRoLmFicyhjb21taXNzaW9uIHx8IDApKTtcclxuICAgIH1cclxuICAgIGNvbnN0IHNwZWMgPSBnZXRJbnN0cnVtZW50Q29udHJhY3RTcGVjKHN5bWJvbCwgZW50cnlQcmljZSk7XHJcbiAgICBjb25zdCBjbGVhbiA9IChzeW1ib2wgfHwgJycpLnJlcGxhY2UoL14uKjovLCAnJykudG9VcHBlckNhc2UoKTtcclxuICAgIGNvbnN0IGRpdmlzb3IgPSBmeFVzZERpdmlzb3IoY2xlYW4sIHNwZWMsIGVudHJ5UHJpY2UpO1xyXG4gICAgY29uc3QgcyA9IFN0cmluZyhzaWRlKS50b1VwcGVyQ2FzZSgpO1xyXG4gICAgY29uc3QgZGVsdGEgPSBzID09PSAnQlVZJyA/IGV4aXRQcmljZSAtIGVudHJ5UHJpY2UgOiBlbnRyeVByaWNlIC0gZXhpdFByaWNlO1xyXG4gICAgY29uc3QgZ3Jvc3NVc2QgPSAoZGVsdGEgKiBsb3RzICogc3BlYy5jb250cmFjdFNpemUpIC8gZGl2aXNvcjtcclxuICAgIHJldHVybiByb3VuZE1vbmV5KGdyb3NzVXNkIC0gTWF0aC5tYXgoMCwgY29tbWlzc2lvbiB8fCAwKSk7XHJcbn1cclxuXHJcbmV4cG9ydCBmdW5jdGlvbiBpc0Nyb3NzZWRJbW1lZGlhdGVPcmRlcihcclxuICAgIHNpZGU6ICdCVVknIHwgJ1NFTEwnIHwgc3RyaW5nLFxyXG4gICAgb3JkZXJUeXBlOiAnTUFSS0VUJyB8ICdMSU1JVCcgfCAnU1RPUCcgfCBzdHJpbmcsXHJcbiAgICByZXF1ZXN0ZWRQcmljZTogbnVtYmVyLFxyXG4gICAgYmlkOiBudW1iZXIsXHJcbiAgICBzcHJlYWQgPSAwXHJcbik6IGJvb2xlYW4ge1xyXG4gICAgY29uc3Qgb3R5cGUgPSBTdHJpbmcob3JkZXJUeXBlKS50b1VwcGVyQ2FzZSgpO1xyXG4gICAgaWYgKG90eXBlID09PSAnTUFSS0VUJykgcmV0dXJuIHRydWU7XHJcbiAgICBjb25zdCBzID0gU3RyaW5nKHNpZGUpLnRvVXBwZXJDYXNlKCk7XHJcbiAgICBjb25zdCBhc2sgPSBiaWQgKyBNYXRoLm1heCgwLCBzcHJlYWQgfHwgMCk7XHJcbiAgICBpZiAob3R5cGUgPT09ICdMSU1JVCcpIHtcclxuICAgICAgICByZXR1cm4gKHMgPT09ICdCVVknICYmIHJlcXVlc3RlZFByaWNlID49IGFzaykgfHwgKHMgPT09ICdTRUxMJyAmJiByZXF1ZXN0ZWRQcmljZSA8PSBiaWQpO1xyXG4gICAgfVxyXG4gICAgaWYgKG90eXBlID09PSAnU1RPUCcpIHtcclxuICAgICAgICByZXR1cm4gKHMgPT09ICdCVVknICYmIHJlcXVlc3RlZFByaWNlIDw9IGFzaykgfHwgKHMgPT09ICdTRUxMJyAmJiByZXF1ZXN0ZWRQcmljZSA+PSBiaWQpO1xyXG4gICAgfVxyXG4gICAgcmV0dXJuIGZhbHNlO1xyXG59XHJcblxyXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XHJcbi8vIDMuIExJVkUgTUFSS0VUIEVYRUNVVElPTiBQUkVWSUVXICYgVkFMSURBVElPTlxyXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XHJcblxyXG5leHBvcnQgaW50ZXJmYWNlIE1hcmtldEV4ZWN1dGlvblByZXZpZXcge1xyXG4gICAgdmFsaWQ6IGJvb2xlYW47XHJcbiAgICB2YWxpZGF0aW9uRXJyb3I6IHN0cmluZyB8IG51bGw7XHJcbiAgICBleGVjdXRpb25IaW50OiBzdHJpbmcgfCBudWxsO1xyXG4gICAgaW1tZWRpYXRlRmlsbEV4cGVjdGVkOiBib29sZWFuO1xyXG4gICAgYmlkOiBudW1iZXI7XHJcbiAgICBhc2s6IG51bWJlcjtcclxuICAgIHNwcmVhZFByaWNlOiBudW1iZXI7XHJcbiAgICBlbnRyeVByaWNlOiBudW1iZXI7XHJcbiAgICBzdG9wTG9zczogbnVtYmVyO1xyXG4gICAgdGFrZVByb2ZpdDogbnVtYmVyO1xyXG4gICAgc2xEaXN0YW5jZVByaWNlOiBudW1iZXI7XHJcbiAgICB0cERpc3RhbmNlUHJpY2U6IG51bWJlcjtcclxuICAgIHBpcHNBdFJpc2s6IG51bWJlcjtcclxuICAgIGxvdHM6IG51bWJlcjtcclxuICAgIHVuaXRMYWJlbDogc3RyaW5nO1xyXG4gICAgcmlza0Ftb3VudDogbnVtYmVyO1xyXG4gICAgZ3Jvc3NSZXdhcmRBdFRwOiBudW1iZXI7XHJcbiAgICBuZXRSZXdhcmRBdFRwOiBudW1iZXI7XHJcbiAgICBuZXRMb3NzQXRTbDogbnVtYmVyO1xyXG4gICAgZWZmZWN0aXZlUnI6IG51bWJlcjtcclxufVxyXG5cclxuZXhwb3J0IGZ1bmN0aW9uIGJ1aWxkTWFya2V0RXhlY3V0aW9uUHJldmlldyhyYXdJbnB1dDogT3JkZXJJbnRlbnRJbnB1dCk6IE1hcmtldEV4ZWN1dGlvblByZXZpZXcge1xyXG4gICAgY29uc3QgcGFyc2VkID0gT3JkZXJJbnRlbnRJbnB1dFNjaGVtYS5zYWZlUGFyc2UocmF3SW5wdXQpO1xyXG4gICAgY29uc3QgZGVjaW1hbHMgPSByYXdJbnB1dC5kZWNpbWFscyA/PyAyO1xyXG4gICAgY29uc3Qgcm91bmQgPSAodjogbnVtYmVyKSA9PiByb3VuZEhhbGZVcCh2LCBkZWNpbWFscyk7XHJcblxyXG4gICAgY29uc3Qgc2FmZUJpZCA9IE51bWJlci5pc0Zpbml0ZShyYXdJbnB1dC5iaWQpICYmIHJhd0lucHV0LmJpZCA+IDAgPyByYXdJbnB1dC5iaWQgOiAwO1xyXG4gICAgY29uc3Qgc2FmZVNwcmVhZCA9IE1hdGgubWF4KDAsIE51bWJlcihyYXdJbnB1dC5zcHJlYWQpIHx8IDApO1xyXG4gICAgY29uc3Qgc2FmZUFzayA9IHJvdW5kKHNhZmVCaWQgKyBzYWZlU3ByZWFkKTtcclxuXHJcbiAgICBpZiAoIXBhcnNlZC5zdWNjZXNzKSB7XHJcbiAgICAgICAgY29uc3QgZmlyc3RJc3N1ZSA9IHBhcnNlZC5lcnJvci5pc3N1ZXNbMF0/Lm1lc3NhZ2UgfHwgJ1Bhclx1MDBFMm1ldHJvcyBkZSBvcmRlbSBpbnZcdTAwRTFsaWRvcyc7XHJcbiAgICAgICAgcmV0dXJuIHtcclxuICAgICAgICAgICAgdmFsaWQ6IGZhbHNlLFxyXG4gICAgICAgICAgICB2YWxpZGF0aW9uRXJyb3I6IGZpcnN0SXNzdWUsXHJcbiAgICAgICAgICAgIGV4ZWN1dGlvbkhpbnQ6IG51bGwsXHJcbiAgICAgICAgICAgIGltbWVkaWF0ZUZpbGxFeHBlY3RlZDogZmFsc2UsXHJcbiAgICAgICAgICAgIGJpZDogcm91bmQoc2FmZUJpZCksXHJcbiAgICAgICAgICAgIGFzazogc2FmZUFzayxcclxuICAgICAgICAgICAgc3ByZWFkUHJpY2U6IHNhZmVTcHJlYWQsXHJcbiAgICAgICAgICAgIGVudHJ5UHJpY2U6IHJvdW5kKHNhZmVCaWQpLFxyXG4gICAgICAgICAgICBzdG9wTG9zczogMCxcclxuICAgICAgICAgICAgdGFrZVByb2ZpdDogMCxcclxuICAgICAgICAgICAgc2xEaXN0YW5jZVByaWNlOiAwLFxyXG4gICAgICAgICAgICB0cERpc3RhbmNlUHJpY2U6IDAsXHJcbiAgICAgICAgICAgIHBpcHNBdFJpc2s6IDAsXHJcbiAgICAgICAgICAgIGxvdHM6IDAuMDEsXHJcbiAgICAgICAgICAgIHVuaXRMYWJlbDogJ2xvdGUnLFxyXG4gICAgICAgICAgICByaXNrQW1vdW50OiAwLFxyXG4gICAgICAgICAgICBncm9zc1Jld2FyZEF0VHA6IDAsXHJcbiAgICAgICAgICAgIG5ldFJld2FyZEF0VHA6IDAsXHJcbiAgICAgICAgICAgIG5ldExvc3NBdFNsOiAwLFxyXG4gICAgICAgICAgICBlZmZlY3RpdmVScjogMCxcclxuICAgICAgICB9O1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IGQgPSBwYXJzZWQuZGF0YTtcclxuICAgIGNvbnN0IG1hcmtldEZpbGxQcmljZSA9IGQuc2lkZSA9PT0gJ0JVWScgPyBzYWZlQXNrIDogcm91bmQoZC5iaWQpO1xyXG4gICAgY29uc3QgcmF3UmVxdWVzdGVkID0gZC5yZXF1ZXN0ZWRQcmljZSAmJiBkLnJlcXVlc3RlZFByaWNlID4gMCA/IHJvdW5kKGQucmVxdWVzdGVkUHJpY2UpIDogbWFya2V0RmlsbFByaWNlO1xyXG4gICAgY29uc3QgaW1tZWRpYXRlRmlsbEV4cGVjdGVkID0gaXNDcm9zc2VkSW1tZWRpYXRlT3JkZXIoZC5zaWRlLCBkLm9yZGVyVHlwZSwgcmF3UmVxdWVzdGVkLCBkLmJpZCwgc2FmZVNwcmVhZCk7XHJcbiAgICBjb25zdCBlbnRyeVByaWNlID0gaW1tZWRpYXRlRmlsbEV4cGVjdGVkID8gbWFya2V0RmlsbFByaWNlIDogcmF3UmVxdWVzdGVkO1xyXG5cclxuICAgIGNvbnN0IHNsRGlzdGFuY2VQcmljZSA9IE1hdGgubWF4KGVudHJ5UHJpY2UgKiAoZC5zbERpc3RhbmNlUGN0IC8gMTAwKSwgTWF0aC5wb3coMTAsIC1kZWNpbWFscykpO1xyXG4gICAgY29uc3QgdHBEaXN0YW5jZVByaWNlID0gc2xEaXN0YW5jZVByaWNlICogZC5yclRhcmdldDtcclxuICAgIGNvbnN0IHN0b3BMb3NzID0gcm91bmQoZC5zaWRlID09PSAnQlVZJyA/IGVudHJ5UHJpY2UgLSBzbERpc3RhbmNlUHJpY2UgOiBlbnRyeVByaWNlICsgc2xEaXN0YW5jZVByaWNlKTtcclxuICAgIGNvbnN0IHRha2VQcm9maXQgPSByb3VuZChkLnNpZGUgPT09ICdCVVknID8gZW50cnlQcmljZSArIHRwRGlzdGFuY2VQcmljZSA6IGVudHJ5UHJpY2UgLSB0cERpc3RhbmNlUHJpY2UpO1xyXG5cclxuICAgIGNvbnN0IHJpc2tBbW91bnQgPSByb3VuZE1vbmV5KChkLmJhbGFuY2UgKiBkLnJpc2tQZXJjZW50KSAvIDEwMCk7XHJcbiAgICBjb25zdCB7IGxvdHMsIHNwZWMsIHBpcHNBdFJpc2sgfSA9IGNhbGN1bGF0ZUluc3RydW1lbnRMb3RzKGQuc3ltYm9sLCBlbnRyeVByaWNlLCBzbERpc3RhbmNlUHJpY2UsIHJpc2tBbW91bnQpO1xyXG5cclxuICAgIGNvbnN0IGdyb3NzUmV3YXJkQXRUcCA9IGNhbGN1bGF0ZUxvdEJhc2VkUG5sKGQuc3ltYm9sLCBkLnNpZGUsIGVudHJ5UHJpY2UsIHRha2VQcm9maXQsIGxvdHMsIDApO1xyXG4gICAgY29uc3QgbmV0UmV3YXJkQXRUcCA9IHJvdW5kTW9uZXkoZ3Jvc3NSZXdhcmRBdFRwIC0gZC5jb21taXNzaW9uKTtcclxuICAgIGNvbnN0IHNsTG9zc0FicyA9IE1hdGguYWJzKGNhbGN1bGF0ZUxvdEJhc2VkUG5sKGQuc3ltYm9sLCBkLnNpZGUsIGVudHJ5UHJpY2UsIHN0b3BMb3NzLCBsb3RzLCAwKSk7XHJcbiAgICBjb25zdCBuZXRMb3NzQXRTbCA9IHJvdW5kTW9uZXkoc2xMb3NzQWJzICsgZC5jb21taXNzaW9uKTtcclxuICAgIGNvbnN0IGVmZmVjdGl2ZVJyID0gbmV0TG9zc0F0U2wgPiAwID8gcm91bmRIYWxmVXAobmV0UmV3YXJkQXRUcCAvIG5ldExvc3NBdFNsLCAyKSA6IGQucnJUYXJnZXQ7XHJcblxyXG4gICAgbGV0IGV4ZWN1dGlvbkhpbnQ6IHN0cmluZyB8IG51bGwgPSBudWxsO1xyXG4gICAgbGV0IHZhbGlkYXRpb25FcnJvcjogc3RyaW5nIHwgbnVsbCA9IG51bGw7XHJcblxyXG4gICAgaWYgKHN0b3BMb3NzIDw9IDAgfHwgdGFrZVByb2ZpdCA8PSAwKSB7XHJcbiAgICAgICAgdmFsaWRhdGlvbkVycm9yID0gJ05cdTAwRUR2ZWlzIGRlIFN0b3AgTG9zcyBvdSBUYWtlIFByb2ZpdCByZXN1bHRhcmFtIGVtIHByZVx1MDBFN28gaW52XHUwMEUxbGlkbyAoPD0gMCkuJztcclxuICAgIH0gZWxzZSBpZiAoZC5vcmRlclR5cGUgPT09ICdMSU1JVCcpIHtcclxuICAgICAgICBpZiAoaW1tZWRpYXRlRmlsbEV4cGVjdGVkKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IGNvbmQgPVxyXG4gICAgICAgICAgICAgICAgZC5zaWRlID09PSAnQlVZJ1xyXG4gICAgICAgICAgICAgICAgICAgID8gYEJVWSBMSU1JVCBcdTIyNjUgQVNLICgke3NhZmVBc2sudG9GaXhlZChkZWNpbWFscyl9KWBcclxuICAgICAgICAgICAgICAgICAgICA6IGBTRUxMIExJTUlUIFx1MjI2NCBCSUQgKCR7cm91bmQoZC5iaWQpLnRvRml4ZWQoZGVjaW1hbHMpfSlgO1xyXG4gICAgICAgICAgICBleGVjdXRpb25IaW50ID0gYCR7Y29uZH06IHByZWVuY2hlclx1MDBFMSBpbWVkaWF0YW1lbnRlIGEgbWVyY2FkbyAoJHtlbnRyeVByaWNlLnRvRml4ZWQoZGVjaW1hbHMpfSkuYDtcclxuICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICBleGVjdXRpb25IaW50ID1cclxuICAgICAgICAgICAgICAgIGQuc2lkZSA9PT0gJ0JVWSdcclxuICAgICAgICAgICAgICAgICAgICA/IGBBZ3VhcmRhclx1MDBFMSByZWN1byBkbyBBU0sgYXRcdTAwRTkgXHUyMjY0ICR7ZW50cnlQcmljZS50b0ZpeGVkKGRlY2ltYWxzKX1gXHJcbiAgICAgICAgICAgICAgICAgICAgOiBgQWd1YXJkYXJcdTAwRTEgYWx0YSBkbyBCSUQgYXRcdTAwRTkgXHUyMjY1ICR7ZW50cnlQcmljZS50b0ZpeGVkKGRlY2ltYWxzKX1gO1xyXG4gICAgICAgIH1cclxuICAgIH0gZWxzZSBpZiAoZC5vcmRlclR5cGUgPT09ICdTVE9QJykge1xyXG4gICAgICAgIGlmIChpbW1lZGlhdGVGaWxsRXhwZWN0ZWQpIHtcclxuICAgICAgICAgICAgY29uc3QgY29uZCA9XHJcbiAgICAgICAgICAgICAgICBkLnNpZGUgPT09ICdCVVknXHJcbiAgICAgICAgICAgICAgICAgICAgPyBgQlVZIFNUT1AgXHUyMjY0IEFTSyAoJHtzYWZlQXNrLnRvRml4ZWQoZGVjaW1hbHMpfSlgXHJcbiAgICAgICAgICAgICAgICAgICAgOiBgU0VMTCBTVE9QIFx1MjI2NSBCSUQgKCR7cm91bmQoZC5iaWQpLnRvRml4ZWQoZGVjaW1hbHMpfSlgO1xyXG4gICAgICAgICAgICBleGVjdXRpb25IaW50ID0gYCR7Y29uZH06IGdhdGlsaG8galx1MDBFMSByb21waWRvLCBwcmVlbmNoZXJcdTAwRTEgaW1lZGlhdGFtZW50ZSAoJHtlbnRyeVByaWNlLnRvRml4ZWQoZGVjaW1hbHMpfSkuYDtcclxuICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICBleGVjdXRpb25IaW50ID1cclxuICAgICAgICAgICAgICAgIGQuc2lkZSA9PT0gJ0JVWSdcclxuICAgICAgICAgICAgICAgICAgICA/IGBSb21waW1lbnRvOiBhdGl2YXJcdTAwRTEgcXVhbmRvIEFTSyBzdWJpciBhdFx1MDBFOSBcdTIyNjUgJHtlbnRyeVByaWNlLnRvRml4ZWQoZGVjaW1hbHMpfWBcclxuICAgICAgICAgICAgICAgICAgICA6IGBSb21waW1lbnRvOiBhdGl2YXJcdTAwRTEgcXVhbmRvIEJJRCBjYWlyIGF0XHUwMEU5IFx1MjI2NCAke2VudHJ5UHJpY2UudG9GaXhlZChkZWNpbWFscyl9YDtcclxuICAgICAgICB9XHJcbiAgICB9IGVsc2Uge1xyXG4gICAgICAgIGV4ZWN1dGlvbkhpbnQgPVxyXG4gICAgICAgICAgICBkLnNpZGUgPT09ICdCVVknXHJcbiAgICAgICAgICAgICAgICA/IGBFeGVjdVx1MDBFN1x1MDBFM28gaW1lZGlhdGEgbmEgY290YVx1MDBFN1x1MDBFM28gQVNLICgke3NhZmVBc2sudG9GaXhlZChkZWNpbWFscyl9KWBcclxuICAgICAgICAgICAgICAgIDogYEV4ZWN1XHUwMEU3XHUwMEUzbyBpbWVkaWF0YSBuYSBjb3RhXHUwMEU3XHUwMEUzbyBCSUQgKCR7cm91bmQoZC5iaWQpLnRvRml4ZWQoZGVjaW1hbHMpfSlgO1xyXG4gICAgfVxyXG5cclxuICAgIHJldHVybiB7XHJcbiAgICAgICAgdmFsaWQ6IHZhbGlkYXRpb25FcnJvciA9PT0gbnVsbCxcclxuICAgICAgICB2YWxpZGF0aW9uRXJyb3IsXHJcbiAgICAgICAgZXhlY3V0aW9uSGludCxcclxuICAgICAgICBpbW1lZGlhdGVGaWxsRXhwZWN0ZWQsXHJcbiAgICAgICAgYmlkOiByb3VuZChkLmJpZCksXHJcbiAgICAgICAgYXNrOiBzYWZlQXNrLFxyXG4gICAgICAgIHNwcmVhZFByaWNlOiBzYWZlU3ByZWFkLFxyXG4gICAgICAgIGVudHJ5UHJpY2UsXHJcbiAgICAgICAgc3RvcExvc3MsXHJcbiAgICAgICAgdGFrZVByb2ZpdCxcclxuICAgICAgICBzbERpc3RhbmNlUHJpY2U6IHJvdW5kKHNsRGlzdGFuY2VQcmljZSksXHJcbiAgICAgICAgdHBEaXN0YW5jZVByaWNlOiByb3VuZCh0cERpc3RhbmNlUHJpY2UpLFxyXG4gICAgICAgIHBpcHNBdFJpc2ssXHJcbiAgICAgICAgbG90cyxcclxuICAgICAgICB1bml0TGFiZWw6IHNwZWMudW5pdExhYmVsLFxyXG4gICAgICAgIHJpc2tBbW91bnQsXHJcbiAgICAgICAgZ3Jvc3NSZXdhcmRBdFRwLFxyXG4gICAgICAgIG5ldFJld2FyZEF0VHAsXHJcbiAgICAgICAgbmV0TG9zc0F0U2wsXHJcbiAgICAgICAgZWZmZWN0aXZlUnIsXHJcbiAgICB9O1xyXG59XHJcblxyXG4vLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XHJcbi8vIDQuIE8oMSkgREVURVJNSU5JU1RJQyBTSUdOQVRVUkVTICYgU0FOSVRJWkVSUyBGT1IgWlVTVEFORCArIElEQiArIFJFRElTXHJcbi8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cclxuXHJcbi8qKlxyXG4gKiBQcm9kdWNlcyBhIGNvbXBhY3Qgc3RydWN0dXJhbCBzaWduYXR1cmUgb2YgYWxsIG9yZGVycyBpbiBPKE4pIHdpdGhvdXQgSlNPTi5zdHJpbmdpZnkgb3ZlcmhlYWQuXHJcbiAqIEVuc3VyZXMgWnVzdGFuZCBgcmVjb3JkTW92ZWAgQUxXQVlTIGRldGVjdHMgZmlsbHMgKGBQRU5ESU5HIC0+IE9QRU5gKSwgZXhpdHMgKGBPUEVOIC0+IFdJTi9MT1NTYCksXHJcbiAqIFNML1RQIGRyYWdzLCBCcmVhay1FdmVuLCBhbmQgUGFydGlhbCBDbG9zZXMgZXZlbiB3aGVuIGBvcmRlcnMubGVuZ3RoYCBkb2VzIG5vdCBjaGFuZ2UuXHJcbiAqL1xyXG5leHBvcnQgZnVuY3Rpb24gY29tcHV0ZU9yZGVyc1NpZ25hdHVyZShvcmRlcnM6IFJlcGxheU9yZGVyW10gfCB1bmRlZmluZWQgfCBudWxsKTogc3RyaW5nIHtcclxuICAgIGlmICghQXJyYXkuaXNBcnJheShvcmRlcnMpIHx8IG9yZGVycy5sZW5ndGggPT09IDApIHJldHVybiAnZW1wdHknO1xyXG4gICAgbGV0IG91dCA9IGAke29yZGVycy5sZW5ndGh9I2A7XHJcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IG9yZGVycy5sZW5ndGg7IGkrKykge1xyXG4gICAgICAgIGNvbnN0IG8gPSBvcmRlcnNbaV07XHJcbiAgICAgICAgaWYgKCFvKSBjb250aW51ZTtcclxuICAgICAgICBvdXQgKz0gYCR7by5pZH06JHtvLnN0YXR1c306JHtvLm9yZGVyVHlwZX06JHtvLmVudHJ5UHJpY2V9OiR7by5zdG9wTG9zc306JHtvLnRha2VQcm9maXR9OiR7by5sb3RzfToke28ucG5sfToke28uZmlsbGVkQXQgPz8gJyd9OiR7by5jbG9zZWRBdCA/PyAnJ306JHtvLnJhdGluZyA/PyAnJ306JHtvLnNldHVwID8/ICcnfToke28ucHN5Y2hDaGVjaz8uZm9sbG93aW5nUGxhbiA/PyAnJ306JHtvLnBzeWNoQ2hlY2s/LmZlZWxpbmcgPz8gJyd9OiR7by5qb3VybmFsQ29udGVudCA/PyAnJ318YDtcclxuICAgIH1cclxuICAgIHJldHVybiBvdXQ7XHJcbn1cclxuXHJcbmV4cG9ydCBmdW5jdGlvbiBzYW5pdGl6ZVZhbGlkYXRlZE9yZGVycyhyYXdPcmRlcnM6IHVua25vd24pOiBSZXBsYXlPcmRlcltdIHtcclxuICAgIGlmICghQXJyYXkuaXNBcnJheShyYXdPcmRlcnMpKSByZXR1cm4gW107XHJcbiAgICBjb25zdCB2YWxpZDogUmVwbGF5T3JkZXJbXSA9IFtdO1xyXG4gICAgZm9yIChjb25zdCBpdGVtIG9mIHJhd09yZGVycykge1xyXG4gICAgICAgIGNvbnN0IHJlcyA9IFJlcGxheU9yZGVyU2NoZW1hLnNhZmVQYXJzZShpdGVtKTtcclxuICAgICAgICBpZiAocmVzLnN1Y2Nlc3MpIHtcclxuICAgICAgICAgICAgdmFsaWQucHVzaChyZXMuZGF0YSBhcyBSZXBsYXlPcmRlcik7XHJcbiAgICAgICAgfSBlbHNlIGlmIChpdGVtICYmIHR5cGVvZiBpdGVtID09PSAnb2JqZWN0JyAmJiB0eXBlb2YgKGl0ZW0gYXMgYW55KS5pZCA9PT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgdmFsaWQucHVzaChpdGVtIGFzIFJlcGxheU9yZGVyKTtcclxuICAgICAgICB9XHJcbiAgICB9XHJcbiAgICByZXR1cm4gdmFsaWQ7XHJcbn1cclxuXHJcbmV4cG9ydCBmdW5jdGlvbiBzYW5pdGl6ZVZhbGlkQ2FuZGxlcyhyYXdDYW5kbGVzOiB1bmtub3duKTogS0xpbmVEYXRhW10ge1xyXG4gICAgaWYgKCFBcnJheS5pc0FycmF5KHJhd0NhbmRsZXMpKSByZXR1cm4gW107XHJcbiAgICBjb25zdCB2YWxpZDogS0xpbmVEYXRhW10gPSBbXTtcclxuICAgIGZvciAoY29uc3QgYyBvZiByYXdDYW5kbGVzKSB7XHJcbiAgICAgICAgY29uc3QgcmVzID0gQ2FuZGxlQmFyU2NoZW1hLnNhZmVQYXJzZShjKTtcclxuICAgICAgICBpZiAocmVzLnN1Y2Nlc3MgJiYgcmVzLmRhdGEuaGlnaCA+PSByZXMuZGF0YS5sb3cpIHtcclxuICAgICAgICAgICAgdmFsaWQucHVzaChyZXMuZGF0YSk7XHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG4gICAgcmV0dXJuIHZhbGlkO1xyXG59XHJcbiIsICJpbXBvcnQgdHlwZSB7IEtMaW5lRGF0YSB9IGZyb20gJ2tsaW5lY2hhcnRzJztcclxuaW1wb3J0IHR5cGUgeyBSZXBsYXlPcmRlciB9IGZyb20gJy4vdHlwZXMnO1xyXG5pbXBvcnQge1xyXG4gICAgY2FsY3VsYXRlTG90QmFzZWRQbmwsXHJcbiAgICBpc0Nyb3NzZWRJbW1lZGlhdGVPcmRlcixcclxuICAgIHJvdW5kSGFsZlVwLFxyXG4gICAgcm91bmRNb25leSxcclxufSBmcm9tICcuLi8uLi9zY2hlbWFzL2JhY2t0ZXN0Q29udHJhY3RzJztcclxuXHJcbi8qKlxyXG4gKiBQdXJlIHJlcGxheSBleGVjdXRpb24gZW5naW5lIFx1MjAxNCBubyBSZWFjdCwgbm8gc2lkZSBlZmZlY3RzLlxyXG4gKlxyXG4gKiBQcmljZSBjb252ZW50aW9uOiB0aGUgY2hhcnQgc2hvd3MgQklEIHByaWNlcy4gQlVZIGZpbGxzIGF0IEFTSyAoYmlkICsgc3ByZWFkKVxyXG4gKiBhbmQgZXhpdHMgYXQgQklEOyBTRUxMIGZpbGxzIGF0IEJJRCBhbmQgZXhpdHMgYXQgQVNLLiBQJkwgaXMgZXhwcmVzc2VkIGluXHJcbiAqIFIgbXVsdGlwbGVzIG9mIHRoZSBvcmRlcidzIGZpeGVkIHJpc2sgYW1vdW50LCBtaW51cyBjb21taXNzaW9uLlxyXG4gKlxyXG4gKiBPcmRlciBzdGF0ZSBpcyBhbHdheXMgREVSSVZFRCBieSByZXBsYXlpbmcgdGhlIG9yZGVyJ3MgaW50ZW50IG92ZXIgdGhlXHJcbiAqIGNhbmRsZXMgYmV0d2VlbiBpdHMgb3BlbmluZyB0aW1lIGFuZCB0aGUgY3VycmVudCByZXBsYXkgY3V0b2ZmLCBzbyBqdW1waW5nXHJcbiAqIGZvcndhcmQgZXZhbHVhdGVzIGV2ZXJ5IHNraXBwZWQgYmFyIGFuZCByZXdpbmRpbmcgdW5kb2VzIHRoZSBmdXR1cmUuXHJcbiAqL1xyXG5cclxuZXhwb3J0IGludGVyZmFjZSBPcmRlckludGVudCB7XHJcbiAgICBzeW1ib2w6IHN0cmluZztcclxuICAgIHNpZGU6ICdCVVknIHwgJ1NFTEwnO1xyXG4gICAgb3JkZXJUeXBlOiAnTUFSS0VUJyB8ICdMSU1JVCcgfCAnU1RPUCc7XHJcbiAgICAvKiogQmlkIHByaWNlIHNob3duIGF0IHBsYWNlbWVudCAoTUFSS0VUKSBvciB0YXJnZXQgcGVuZGluZyBwcmljZSAoTElNSVQvU1RPUCkuICovXHJcbiAgICBwcmljZTogbnVtYmVyO1xyXG4gICAgLyoqIE9wdGlvbmFsIGN1cnJlbnQgQmlkIGF0IHBsYWNlbWVudCBzbyBwZW5kaW5nIG9yZGVycyBhYm92ZS9iZWxvdyBtYXJrZXQgYXV0by1yZXNvbHZlIExJTUlUIHZzIFNUT1AuICovXHJcbiAgICByZWZlcmVuY2VCaWQ/OiBudW1iZXI7XHJcbiAgICBzbERpc3RhbmNlOiBudW1iZXI7XHJcbiAgICByclJhdGlvOiBudW1iZXI7XHJcbiAgICByaXNrQW1vdW50OiBudW1iZXI7XHJcbiAgICBsb3RzOiBudW1iZXI7XHJcbiAgICBzcHJlYWQ6IG51bWJlcjtcclxuICAgIGNvbW1pc3Npb246IG51bWJlcjtcclxuICAgIG9wZW5lZEF0OiBudW1iZXI7XHJcbiAgICBkZWNpbWFsczogbnVtYmVyO1xyXG59XHJcblxyXG5jb25zdCByb3VuZCA9ICh2OiBudW1iZXIsIGQ6IG51bWJlcikgPT4gcm91bmRIYWxmVXAodiwgZCk7XHJcblxyXG4vKiogQnVpbGRzIGEgbmV3IG9yZGVyIGZyb20gdGhlIHRpY2tldC4gUHJlc2VydmVzIG9yZGVyVHlwZSAoJ0xJTUlUJy8nU1RPUCcpIHdoaWxlIGZpbGxpbmcgY3Jvc3NlZCBvcmRlcnMgaW1tZWRpYXRlbHkgYXQgbWFya2V0LiAqL1xyXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlT3JkZXIoaW50ZW50OiBPcmRlckludGVudCwgaWQ6IHN0cmluZyk6IFJlcGxheU9yZGVyIHtcclxuICAgIGNvbnN0IHsgc2lkZSwgb3JkZXJUeXBlLCBwcmljZSwgcmVmZXJlbmNlQmlkLCBzbERpc3RhbmNlLCByclJhdGlvLCBzcHJlYWQsIGRlY2ltYWxzIH0gPSBpbnRlbnQ7XHJcbiAgICBjb25zdCBzYWZlU3ByZWFkID0gTWF0aC5tYXgoMCwgc3ByZWFkIHx8IDApO1xyXG4gICAgY29uc3QgZmlsbE5vdyA9XHJcbiAgICAgICAgb3JkZXJUeXBlID09PSAnTUFSS0VUJyB8fFxyXG4gICAgICAgICh0eXBlb2YgcmVmZXJlbmNlQmlkID09PSAnbnVtYmVyJyAmJlxyXG4gICAgICAgICAgICBOdW1iZXIuaXNGaW5pdGUocmVmZXJlbmNlQmlkKSAmJlxyXG4gICAgICAgICAgICBpc0Nyb3NzZWRJbW1lZGlhdGVPcmRlcihzaWRlLCBvcmRlclR5cGUsIHByaWNlLCByZWZlcmVuY2VCaWQsIHNhZmVTcHJlYWQpKTtcclxuXHJcbiAgICBjb25zdCBiaWRSZWYgPSB0eXBlb2YgcmVmZXJlbmNlQmlkID09PSAnbnVtYmVyJyAmJiBOdW1iZXIuaXNGaW5pdGUocmVmZXJlbmNlQmlkKSA/IHJlZmVyZW5jZUJpZCA6IHByaWNlO1xyXG4gICAgY29uc3QgcmF3RW50cnkgPVxyXG4gICAgICAgIG9yZGVyVHlwZSA9PT0gJ01BUktFVCdcclxuICAgICAgICAgICAgPyBzaWRlID09PSAnQlVZJ1xyXG4gICAgICAgICAgICAgICAgPyBwcmljZSArIHNhZmVTcHJlYWRcclxuICAgICAgICAgICAgICAgIDogcHJpY2VcclxuICAgICAgICAgICAgOiBmaWxsTm93XHJcbiAgICAgICAgICAgICAgPyBzaWRlID09PSAnQlVZJ1xyXG4gICAgICAgICAgICAgICAgICA/IGJpZFJlZiArIHNhZmVTcHJlYWRcclxuICAgICAgICAgICAgICAgICAgOiBiaWRSZWZcclxuICAgICAgICAgICAgICA6IHByaWNlO1xyXG5cclxuICAgIGNvbnN0IGVudHJ5ID0gcm91bmQocmF3RW50cnksIGRlY2ltYWxzKTtcclxuICAgIGNvbnN0IGRpciA9IHNpZGUgPT09ICdCVVknID8gMSA6IC0xO1xyXG4gICAgY29uc3Qgc2xQcmljZSA9IHNsRGlzdGFuY2UgPiAwID8gcm91bmQoZW50cnkgLSBkaXIgKiBzbERpc3RhbmNlLCBkZWNpbWFscykgOiAwO1xyXG4gICAgY29uc3QgdHBQcmljZSA9IHNsRGlzdGFuY2UgPiAwICYmIHJyUmF0aW8gPiAwID8gcm91bmQoZW50cnkgKyBkaXIgKiBzbERpc3RhbmNlICogcnJSYXRpbywgZGVjaW1hbHMpIDogMDtcclxuICAgIGNvbnN0IG9yZGVyOiBSZXBsYXlPcmRlciA9IHtcclxuICAgICAgICBpZCxcclxuICAgICAgICBzeW1ib2w6IGludGVudC5zeW1ib2wsXHJcbiAgICAgICAgc2lkZSxcclxuICAgICAgICBvcmRlclR5cGUsXHJcbiAgICAgICAgZW50cnlQcmljZTogZW50cnksXHJcbiAgICAgICAgc3RvcExvc3M6IHNsUHJpY2UsXHJcbiAgICAgICAgaW5pdGlhbFN0b3BMb3NzOiBzbFByaWNlLFxyXG4gICAgICAgIHRha2VQcm9maXQ6IHRwUHJpY2UsXHJcbiAgICAgICAgbG90czogaW50ZW50LmxvdHMsXHJcbiAgICAgICAgcmlza0Ftb3VudDogcm91bmRNb25leShpbnRlbnQucmlza0Ftb3VudCksXHJcbiAgICAgICAgcnJSYXRpbyxcclxuICAgICAgICBzcHJlYWQ6IHNhZmVTcHJlYWQsXHJcbiAgICAgICAgY29tbWlzc2lvbjogcm91bmRNb25leShpbnRlbnQuY29tbWlzc2lvbiB8fCAwKSxcclxuICAgICAgICBzdGF0dXM6IGZpbGxOb3cgPyAnT1BFTicgOiAnUEVORElORycsXHJcbiAgICAgICAgcG5sOiAwLFxyXG4gICAgICAgIHJNdWx0aXBsZTogMCxcclxuICAgICAgICBtZmU6IDAsXHJcbiAgICAgICAgbWFlOiAwLFxyXG4gICAgICAgIG9wZW5lZEF0OiBpbnRlbnQub3BlbmVkQXQsXHJcbiAgICAgICAgZmlsbGVkQXQ6IGZpbGxOb3cgPyBpbnRlbnQub3BlbmVkQXQgOiB1bmRlZmluZWQsXHJcbiAgICB9O1xyXG4gICAgaWYgKGZpbGxOb3cpIHtcclxuICAgICAgICBjb25zdCBtYXJrRXhpdCA9IHNpZGUgPT09ICdCVVknID8gYmlkUmVmIDogYmlkUmVmICsgc2FmZVNwcmVhZDtcclxuICAgICAgICBvcmRlci5wbmwgPSBwbmxPZihvcmRlciwgbWFya0V4aXQpO1xyXG4gICAgICAgIG9yZGVyLnJNdWx0aXBsZSA9IHJvdW5kTW9uZXkock9mKG9yZGVyLCBtYXJrRXhpdCkpO1xyXG4gICAgfVxyXG4gICAgcmV0dXJuIG9yZGVyO1xyXG59XHJcblxyXG5jb25zdCByT2YgPSAobzogUmVwbGF5T3JkZXIsIGV4aXQ6IG51bWJlcikgPT4ge1xyXG4gICAgY29uc3QgYmFzZVNsID0gby5pbml0aWFsU3RvcExvc3MgIT09IHVuZGVmaW5lZCA/IG8uaW5pdGlhbFN0b3BMb3NzIDogby5zdG9wTG9zcztcclxuICAgIGNvbnN0IHJhd0Rpc3QgPSBiYXNlU2wgPiAwID8gTWF0aC5hYnMoby5lbnRyeVByaWNlIC0gYmFzZVNsKSA6IE1hdGgubWF4KG8uZW50cnlQcmljZSAqIDAuMDA1LCAxZS02KTtcclxuICAgIGNvbnN0IGRpc3QgPSBNYXRoLm1heChyYXdEaXN0LCAxZS02KTtcclxuICAgIHJldHVybiAoby5zaWRlID09PSAnQlVZJyA/IGV4aXQgLSBvLmVudHJ5UHJpY2UgOiBvLmVudHJ5UHJpY2UgLSBleGl0KSAvIGRpc3Q7XHJcbn07XHJcblxyXG5jb25zdCBwbmxPZiA9IChvOiBSZXBsYXlPcmRlciwgZXhpdDogbnVtYmVyKSA9PlxyXG4gICAgby5sb3RzID4gMFxyXG4gICAgICAgID8gY2FsY3VsYXRlTG90QmFzZWRQbmwoby5zeW1ib2wsIG8uc2lkZSwgby5lbnRyeVByaWNlLCBleGl0LCBvLmxvdHMsIG8uY29tbWlzc2lvbiB8fCAwKVxyXG4gICAgICAgIDogcm91bmRNb25leShvLnJpc2tBbW91bnQgKiByT2YobywgZXhpdCkgLSAoby5jb21taXNzaW9uIHx8IDApKTtcclxuXHJcbmNvbnN0IHVwZGF0ZUV4Y3Vyc2lvbnMgPSAobzogUmVwbGF5T3JkZXIsIGM6IEtMaW5lRGF0YSk6IHsgbWZlOiBudW1iZXI7IG1hZTogbnVtYmVyIH0gPT4ge1xyXG4gICAgY29uc3QgcyA9IG8uc3ByZWFkIHx8IDA7XHJcbiAgICAvLyBCVVkgbWFya3MgZXhpdHMgb24gQklEIChoaWdoL2xvdyk7IFNFTEwgbWFya3MgZXhpdHMgb24gQVNLIChsb3crcyAvIGhpZ2grcykuXHJcbiAgICBjb25zdCBmYXZQcmljZSA9IG8uc2lkZSA9PT0gJ0JVWScgPyBjLmhpZ2ggOiBjLmxvdyArIHM7XHJcbiAgICBjb25zdCBhZHZQcmljZSA9IG8uc2lkZSA9PT0gJ0JVWScgPyBjLmxvdyA6IGMuaGlnaCArIHM7XHJcbiAgICBsZXQgZmF2VXNkID0gMDtcclxuICAgIGxldCBhZHZVc2QgPSAwO1xyXG4gICAgaWYgKG8ubG90cyA+IDApIHtcclxuICAgICAgICBmYXZVc2QgPSBNYXRoLm1heCgwLCBjYWxjdWxhdGVMb3RCYXNlZFBubChvLnN5bWJvbCwgby5zaWRlLCBvLmVudHJ5UHJpY2UsIGZhdlByaWNlLCBvLmxvdHMsIDApKTtcclxuICAgICAgICBhZHZVc2QgPSBNYXRoLm1heCgwLCAtY2FsY3VsYXRlTG90QmFzZWRQbmwoby5zeW1ib2wsIG8uc2lkZSwgby5lbnRyeVByaWNlLCBhZHZQcmljZSwgby5sb3RzLCAwKSk7XHJcbiAgICB9IGVsc2Uge1xyXG4gICAgICAgIGZhdlVzZCA9IE1hdGgubWF4KDAsIG8ucmlza0Ftb3VudCAqIE1hdGgubWF4KDAsIHJPZihvLCBmYXZQcmljZSkpKTtcclxuICAgICAgICBhZHZVc2QgPSBNYXRoLm1heCgwLCBvLnJpc2tBbW91bnQgKiBNYXRoLm1heCgwLCAtck9mKG8sIGFkdlByaWNlKSkpO1xyXG4gICAgfVxyXG4gICAgcmV0dXJuIHtcclxuICAgICAgICBtZmU6IHJvdW5kTW9uZXkoTWF0aC5tYXgoTWF0aC5hYnMoby5tZmUgPz8gMCksIGZhdlVzZCkpLFxyXG4gICAgICAgIG1hZTogcm91bmRNb25leShNYXRoLm1heChNYXRoLmFicyhvLm1hZSA/PyAwKSwgYWR2VXNkKSksXHJcbiAgICB9O1xyXG59O1xyXG5cclxuY29uc3QgY2xvc2UgPSAobzogUmVwbGF5T3JkZXIsIGV4aXQ6IG51bWJlciwgYXQ6IG51bWJlciwgcmVhc29uOiAnU0wnIHwgJ1RQJyB8ICdNQU5VQUwnKTogUmVwbGF5T3JkZXIgPT4ge1xyXG4gICAgY29uc3QgcG5sID0gcG5sT2YobywgZXhpdCk7XHJcbiAgICByZXR1cm4ge1xyXG4gICAgICAgIC4uLm8sXHJcbiAgICAgICAgc3RhdHVzOiBwbmwgPj0gMCA/ICdXSU4nIDogJ0xPU1MnLFxyXG4gICAgICAgIGV4aXRQcmljZTogZXhpdCxcclxuICAgICAgICBleGl0UmVhc29uOiByZWFzb24sXHJcbiAgICAgICAgcG5sLFxyXG4gICAgICAgIHJNdWx0aXBsZTogcm91bmRNb25leShyT2YobywgZXhpdCkpLFxyXG4gICAgICAgIGNsb3NlZEF0OiBhdCxcclxuICAgIH07XHJcbn07XHJcblxyXG4vKiogUmVzZXRzIGFuIG9yZGVyIHRvIGl0cyBqdXN0LXBsYWNlZCBzdGF0ZSAoa2VlcHMgdGhlIGludGVudCwgam91cm5hbCBhbm5vdGF0aW9ucywgYW5kIGFueSBtYW51YWwgY2xvc2UgcmVxdWVzdCkuICovXHJcbmNvbnN0IHJlc2V0ID0gKG86IFJlcGxheU9yZGVyKTogUmVwbGF5T3JkZXIgPT4ge1xyXG4gICAgY29uc3QgaW1tZWRpYXRlbHlGaWxsZWQgPSBvLm9yZGVyVHlwZSA9PT0gJ01BUktFVCcgfHwgby5maWxsZWRBdCA9PT0gby5vcGVuZWRBdDtcclxuICAgIGNvbnN0IG5leHQ6IFJlcGxheU9yZGVyID0ge1xyXG4gICAgICAgIC4uLm8sXHJcbiAgICAgICAgc3RhdHVzOiBpbW1lZGlhdGVseUZpbGxlZCA/ICdPUEVOJyA6ICdQRU5ESU5HJyxcclxuICAgICAgICBwbmw6IDAsXHJcbiAgICAgICAgck11bHRpcGxlOiAwLFxyXG4gICAgICAgIG1mZTogMCxcclxuICAgICAgICBtYWU6IDAsXHJcbiAgICB9O1xyXG4gICAgaWYgKGltbWVkaWF0ZWx5RmlsbGVkKSB7XHJcbiAgICAgICAgbmV4dC5maWxsZWRBdCA9IG8ub3BlbmVkQXQ7XHJcbiAgICB9IGVsc2Uge1xyXG4gICAgICAgIGRlbGV0ZSBuZXh0LmZpbGxlZEF0O1xyXG4gICAgfVxyXG4gICAgZGVsZXRlIG5leHQuZXhpdFByaWNlO1xyXG4gICAgZGVsZXRlIG5leHQuZXhpdFJlYXNvbjtcclxuICAgIGRlbGV0ZSBuZXh0LmNsb3NlZEF0O1xyXG4gICAgcmV0dXJuIG5leHQ7XHJcbn07XHJcblxyXG4vKipcclxuICogQXBwbGllcyBPTkUgY2FuZGxlLiBDb25zZXJ2YXRpdmUgaW50cmFiYXIgcnVsZTogaWYgYSBiYXIgdG91Y2hlcyBib3RoIFNMIGFuZFxyXG4gKiBUUCwgdGhlIHN0b3Agd2lucy4gQSBiYXIgdGhhdCBnYXBzIHRocm91Z2ggdGhlIHN0b3AgZXhpdHMgYXQgaXRzIG9wZW4uXHJcbiAqL1xyXG5leHBvcnQgZnVuY3Rpb24gc3RlcE9yZGVyKG86IFJlcGxheU9yZGVyLCBjOiBLTGluZURhdGEpOiBSZXBsYXlPcmRlciB7XHJcbiAgICBpZiAoby5zdGF0dXMgPT09ICdDTE9TRUQnIHx8IG8uc3RhdHVzID09PSAnV0lOJyB8fCBvLnN0YXR1cyA9PT0gJ0xPU1MnIHx8IG8uc3RhdHVzID09PSAnQ0FOQ0VMTEVEJykgcmV0dXJuIG87XHJcbiAgICBjb25zdCBzID0gby5zcHJlYWQgfHwgMDtcclxuICAgIGxldCBjdXIgPSBvO1xyXG4gICAgbGV0IGp1c3RGaWxsZWQgPSBmYWxzZTtcclxuXHJcbiAgICBpZiAoY3VyLnN0YXR1cyA9PT0gJ1BFTkRJTkcnKSB7XHJcbiAgICAgICAgLy8gQlVZIHBlbmRpbmcgdHJpZ2dlcnMgb24gdGhlIEFTSywgU0VMTCBwZW5kaW5nIG9uIHRoZSBCSUQuXHJcbiAgICAgICAgY29uc3QgbG8gPSBjdXIuc2lkZSA9PT0gJ0JVWScgPyBjLmxvdyArIHMgOiBjLmxvdztcclxuICAgICAgICBjb25zdCBoaSA9IGN1ci5zaWRlID09PSAnQlVZJyA/IGMuaGlnaCArIHMgOiBjLmhpZ2g7XHJcbiAgICAgICAgY29uc3Qgb3BlblF1b3RlID0gY3VyLnNpZGUgPT09ICdCVVknID8gYy5vcGVuICsgcyA6IGMub3BlbjtcclxuXHJcbiAgICAgICAgbGV0IHRyaWdnZXJlZCA9IGZhbHNlO1xyXG4gICAgICAgIGlmIChjdXIub3JkZXJUeXBlID09PSAnU1RPUCcpIHtcclxuICAgICAgICAgICAgdHJpZ2dlcmVkID0gY3VyLnNpZGUgPT09ICdCVVknID8gaGkgPj0gY3VyLmVudHJ5UHJpY2UgfHwgb3BlblF1b3RlID49IGN1ci5lbnRyeVByaWNlIDogbG8gPD0gY3VyLmVudHJ5UHJpY2UgfHwgb3BlblF1b3RlIDw9IGN1ci5lbnRyeVByaWNlO1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIC8vIExJTUlUIG9yZGVyXHJcbiAgICAgICAgICAgIHRyaWdnZXJlZCA9IGN1ci5zaWRlID09PSAnQlVZJyA/IGxvIDw9IGN1ci5lbnRyeVByaWNlIHx8IG9wZW5RdW90ZSA8PSBjdXIuZW50cnlQcmljZSA6IGhpID49IGN1ci5lbnRyeVByaWNlIHx8IG9wZW5RdW90ZSA+PSBjdXIuZW50cnlQcmljZTtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICh0cmlnZ2VyZWQpIHtcclxuICAgICAgICAgICAgY3VyID0geyAuLi5jdXIsIHN0YXR1czogJ09QRU4nLCBmaWxsZWRBdDogYy50aW1lc3RhbXAgfTtcclxuICAgICAgICAgICAganVzdEZpbGxlZCA9IHRydWU7XHJcbiAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgcmV0dXJuIGN1cjtcclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG4gICAgY29uc3QgZXhjID0gdXBkYXRlRXhjdXJzaW9ucyhjdXIsIGMpO1xyXG4gICAgY3VyID0geyAuLi5jdXIsIG1mZTogZXhjLm1mZSwgbWFlOiBleGMubWFlIH07XHJcblxyXG4gICAgaWYgKGN1ci5zaWRlID09PSAnQlVZJykge1xyXG4gICAgICAgIC8vIEV4aXRzIG9uIHRoZSBCSUQuXHJcbiAgICAgICAgaWYgKCFqdXN0RmlsbGVkICYmIGN1ci5zdG9wTG9zcyA+IDAgJiYgYy5vcGVuIDw9IGN1ci5zdG9wTG9zcykgcmV0dXJuIGNsb3NlKGN1ciwgYy5vcGVuLCBjLnRpbWVzdGFtcCwgJ1NMJyk7XHJcbiAgICAgICAgaWYgKGN1ci5zdG9wTG9zcyA+IDAgJiYgYy5sb3cgPD0gY3VyLnN0b3BMb3NzKSByZXR1cm4gY2xvc2UoY3VyLCBjdXIuc3RvcExvc3MsIGMudGltZXN0YW1wLCAnU0wnKTtcclxuICAgICAgICBpZiAoY3VyLnRha2VQcm9maXQgPiAwICYmIGMuaGlnaCA+PSBjdXIudGFrZVByb2ZpdCkgcmV0dXJuIGNsb3NlKGN1ciwgY3VyLnRha2VQcm9maXQsIGMudGltZXN0YW1wLCAnVFAnKTtcclxuICAgICAgICByZXR1cm4geyAuLi5jdXIsIHBubDogcG5sT2YoY3VyLCBjLmNsb3NlKSwgck11bHRpcGxlOiByb3VuZE1vbmV5KHJPZihjdXIsIGMuY2xvc2UpKSB9O1xyXG4gICAgfVxyXG5cclxuICAgIC8vIFNFTEwgZXhpdHMgb24gdGhlIEFTSy5cclxuICAgIGlmICghanVzdEZpbGxlZCAmJiBjdXIuc3RvcExvc3MgPiAwICYmIGMub3BlbiArIHMgPj0gY3VyLnN0b3BMb3NzKSByZXR1cm4gY2xvc2UoY3VyLCBjLm9wZW4gKyBzLCBjLnRpbWVzdGFtcCwgJ1NMJyk7XHJcbiAgICBpZiAoY3VyLnN0b3BMb3NzID4gMCAmJiBjLmhpZ2ggKyBzID49IGN1ci5zdG9wTG9zcykgcmV0dXJuIGNsb3NlKGN1ciwgY3VyLnN0b3BMb3NzLCBjLnRpbWVzdGFtcCwgJ1NMJyk7XHJcbiAgICBpZiAoY3VyLnRha2VQcm9maXQgPiAwICYmIGMubG93ICsgcyA8PSBjdXIudGFrZVByb2ZpdCkgcmV0dXJuIGNsb3NlKGN1ciwgY3VyLnRha2VQcm9maXQsIGMudGltZXN0YW1wLCAnVFAnKTtcclxuICAgIGNvbnN0IG1hcmsgPSBjLmNsb3NlICsgcztcclxuICAgIHJldHVybiB7IC4uLmN1ciwgcG5sOiBwbmxPZihjdXIsIG1hcmspLCByTXVsdGlwbGU6IHJvdW5kTW9uZXkock9mKGN1ciwgbWFyaykpIH07XHJcbn1cclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgUmVjb21wdXRlQ29udGV4dCB7XHJcbiAgICBzeW1ib2w6IHN0cmluZztcclxuICAgIC8qKiBGdWxsIGxvYWRlZCBoaXN0b3J5IGZvciBgc3ltYm9sYCwgYXNjZW5kaW5nLiAqL1xyXG4gICAgY2FuZGxlczogS0xpbmVEYXRhW107XHJcbiAgICAvKiogTGFzdCB2aXNpYmxlIGJhciB0aW1lc3RhbXAgKHJlcGxheSBjdXRvZmYsIG9yIGxhc3QgYmFyIHdoZW4gbGl2ZSkuICovXHJcbiAgICB1cHRvVHM6IG51bWJlcjtcclxuICAgIC8qKiBUcnVlIHdoZW4gdGhlIGN1dG9mZiBtb3ZlZCBiYWNrd2FyZHMgb24gdGhlIHNhbWUgc3ltYm9sL3RpbWVmcmFtZS4gKi9cclxuICAgIHJld2luZDogYm9vbGVhbjtcclxuICAgIC8qKiBQcmV2aW91cyBjdXRvZmYgdGltZXN0YW1wOyB3aGVuIG1vdmluZyBmb3J3YXJkIHdpdGhvdXQgcmV3aW5kLCBlbmFibGVzIE8oYWN0aXZlT3JkZXJzKSBpbmNyZW1lbnRhbCBzdGVwLiAqL1xyXG4gICAgcHJldlVwdG9Ucz86IG51bWJlcjtcclxufVxyXG5cclxuLyoqIEJpbmFyeSBzZWFyY2ggZm9yIHRoZSBmaXJzdCBjYW5kbGUgaW5kZXggd2hvc2UgYHRpbWVzdGFtcCA+IHRhcmdldFRzYCBpbiBhc2NlbmRpbmcgY2FuZGxlcy4gKi9cclxuZnVuY3Rpb24gbG93ZXJCb3VuZEdyZWF0ZXJUaGFuKGNhbmRsZXM6IEtMaW5lRGF0YVtdLCB0YXJnZXRUczogbnVtYmVyKTogbnVtYmVyIHtcclxuICAgIGxldCBsbyA9IDA7XHJcbiAgICBsZXQgaGkgPSBjYW5kbGVzLmxlbmd0aDtcclxuICAgIHdoaWxlIChsbyA8IGhpKSB7XHJcbiAgICAgICAgY29uc3QgbWlkID0gKGxvICsgaGkpID4+IDE7XHJcbiAgICAgICAgaWYgKGNhbmRsZXNbbWlkXS50aW1lc3RhbXAgPD0gdGFyZ2V0VHMpIHtcclxuICAgICAgICAgICAgbG8gPSBtaWQgKyAxO1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIGhpID0gbWlkO1xyXG4gICAgICAgIH1cclxuICAgIH1cclxuICAgIHJldHVybiBsbztcclxufVxyXG5cclxuLyoqXHJcbiAqIFJlLWRlcml2ZXMgZXZlcnkgb3JkZXIgb2YgYGN0eC5zeW1ib2xgIGZyb20gaXRzIGludGVudC4gT3JkZXJzIG9uIG90aGVyXHJcbiAqIHN5bWJvbHMsIG9yIG9wZW5lZCBiZWZvcmUgdGhlIGxvYWRlZCBoaXN0b3J5IHN0YXJ0cywgYXJlIGxlZnQgdW50b3VjaGVkLlxyXG4gKiBPbiByZXdpbmQsIG9yZGVycyBwbGFjZWQgYWZ0ZXIgdGhlIGN1dG9mZiBhcmUgcmVtb3ZlZCAodGhleSBoYXZlbid0IGhhcHBlbmVkKVxyXG4gKiBhbmQgbWFudWFsIGNsb3NlcyBhZnRlciB0aGUgY3V0b2ZmIGFyZSB1bmRvbmUuXHJcbiAqIFdoZW4gYWR2YW5jaW5nIGZvcndhcmQgKGAhcmV3aW5kICYmIHByZXZVcHRvVHMgPCB1cHRvVHNgKSwgcnVucyBhbiBpbmNyZW1lbnRhbFxyXG4gKiBPKGFjdGl2ZU9yZGVycyBcdTAwRDcgZGVsdGFDYW5kbGVzKSBwYXNzIHdob3NlIG91dHB1dCBtYXRjaGVzIGZ1bGwgcmVwbGF5IGlkZW50aWNhbGx5LlxyXG4gKi9cclxuZXhwb3J0IGZ1bmN0aW9uIHJlY29tcHV0ZU9yZGVycyhvcmRlcnM6IFJlcGxheU9yZGVyW10sIGN0eDogUmVjb21wdXRlQ29udGV4dCk6IFJlcGxheU9yZGVyW10ge1xyXG4gICAgY29uc3QgeyBjYW5kbGVzLCB1cHRvVHMsIHN5bWJvbCwgcmV3aW5kLCBwcmV2VXB0b1RzIH0gPSBjdHg7XHJcbiAgICBpZiAoY2FuZGxlcy5sZW5ndGggPT09IDApIHJldHVybiBvcmRlcnM7XHJcbiAgICBjb25zdCBmaXJzdCA9IGNhbmRsZXNbMF0udGltZXN0YW1wO1xyXG4gICAgY29uc3QgbGFzdCA9IGNhbmRsZXNbY2FuZGxlcy5sZW5ndGggLSAxXS50aW1lc3RhbXA7XHJcbiAgICBjb25zdCBpc0FzY2VuZGluZyA9IGZpcnN0IDw9IGxhc3Q7XHJcbiAgICBjb25zdCBjYW5JbmNyZW1lbnRhbCA9XHJcbiAgICAgICAgIXJld2luZCAmJlxyXG4gICAgICAgIHByZXZVcHRvVHMgIT09IHVuZGVmaW5lZCAmJlxyXG4gICAgICAgIE51bWJlci5pc0Zpbml0ZShwcmV2VXB0b1RzKSAmJlxyXG4gICAgICAgIHVwdG9UcyA+IHByZXZVcHRvVHMgJiZcclxuICAgICAgICBpc0FzY2VuZGluZztcclxuXHJcbiAgICBjb25zdCBkZWx0YVN0YXJ0SWR4ID0gY2FuSW5jcmVtZW50YWwgPyBsb3dlckJvdW5kR3JlYXRlclRoYW4oY2FuZGxlcywgcHJldlVwdG9UcyEpIDogMDtcclxuXHJcbiAgICBsZXQgY2hhbmdlZCA9IGZhbHNlO1xyXG4gICAgY29uc3QgbmV4dDogUmVwbGF5T3JkZXJbXSA9IFtdO1xyXG5cclxuICAgIGZvciAoY29uc3QgbyBvZiBvcmRlcnMpIHtcclxuICAgICAgICAvLyBSZWFsaXplZCBwYXJ0aWFsLWNsb3NlIGxlZ3Mgc3RheSBmcm96ZW4gdXAgdG8gdGhlaXIgY2xvc2UgdGltZTsgb24gcmV3aW5kIHBhc3QgY2xvc2UsIHVuZG8gdGhlIGxlZy5cclxuICAgICAgICBpZiAoby5pc1BhcnRpYWxDbG9zZSkge1xyXG4gICAgICAgICAgICBpZiAocmV3aW5kICYmIG8uY2xvc2VkQXQgIT09IHVuZGVmaW5lZCAmJiBvLmNsb3NlZEF0ID4gdXB0b1RzKSB7XHJcbiAgICAgICAgICAgICAgICBjaGFuZ2VkID0gdHJ1ZTtcclxuICAgICAgICAgICAgICAgIGNvbnRpbnVlO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIG5leHQucHVzaChvKTtcclxuICAgICAgICAgICAgY29udGludWU7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIC8vIE90aGVyIHN5bWJvbHMgYW5kIGxlZ2FjeSBjbG9zZWQgb3JkZXJzIHdpdGhvdXQgYW4gaW50ZW50IHRyYWlsIHN0YXkgZnJvemVuLlxyXG4gICAgICAgIGlmIChvLnN5bWJvbCAhPT0gc3ltYm9sIHx8IChvLnN0YXR1cyA9PT0gJ0NMT1NFRCcgJiYgby5jYW5jZWxsZWRBdCA9PT0gdW5kZWZpbmVkKSkge1xyXG4gICAgICAgICAgICBuZXh0LnB1c2gobyk7XHJcbiAgICAgICAgICAgIGNvbnRpbnVlO1xyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3QgaXNJbXBvcnRlZCA9XHJcbiAgICAgICAgICAgIEJvb2xlYW4oby5pc0ltcG9ydGVkVHJhZGUpIHx8XHJcbiAgICAgICAgICAgIFN0cmluZyhvLmlkIHx8ICcnKS5zdGFydHNXaXRoKCdtdDVfJykgfHxcclxuICAgICAgICAgICAgU3RyaW5nKG8uaWQgfHwgJycpLnN0YXJ0c1dpdGgoJ3N5bmMtJyk7XHJcblxyXG4gICAgICAgIGlmIChpc0ltcG9ydGVkKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IGhpc3RDbG9zZUF0ID0gby5oaXN0b3JpY2FsQ2xvc2VkQXQgPz8gby5jbG9zZWRBdDtcclxuICAgICAgICAgICAgY29uc3QgaGlzdEV4aXQgPSBvLmhpc3RvcmljYWxFeGl0UHJpY2UgPz8gby5leGl0UHJpY2UgPz8gby5lbnRyeVByaWNlO1xyXG4gICAgICAgICAgICBjb25zdCBoaXN0UG5sID0gby5oaXN0b3JpY2FsUG5sICE9PSB1bmRlZmluZWQgPyBvLmhpc3RvcmljYWxQbmwgOiBvLnBubDtcclxuICAgICAgICAgICAgY29uc3QgaGlzdFJlYXNvbiA9IG8uaGlzdG9yaWNhbEV4aXRSZWFzb24gPz8gby5leGl0UmVhc29uID8/IChoaXN0UG5sID49IDAgPyAnVFAnIDogJ1NMJyk7XHJcbiAgICAgICAgICAgIGNvbnN0IGJhc2VJbXBvcnRlZDogUmVwbGF5T3JkZXIgPSB7XHJcbiAgICAgICAgICAgICAgICAuLi5vLFxyXG4gICAgICAgICAgICAgICAgaXNJbXBvcnRlZFRyYWRlOiB0cnVlLFxyXG4gICAgICAgICAgICAgICAgaGlzdG9yaWNhbENsb3NlZEF0OiBoaXN0Q2xvc2VBdCxcclxuICAgICAgICAgICAgICAgIGhpc3RvcmljYWxFeGl0UHJpY2U6IGhpc3RFeGl0LFxyXG4gICAgICAgICAgICAgICAgaGlzdG9yaWNhbFBubDogaGlzdFBubCxcclxuICAgICAgICAgICAgICAgIGhpc3RvcmljYWxFeGl0UmVhc29uOiBoaXN0UmVhc29uLFxyXG4gICAgICAgICAgICB9O1xyXG5cclxuICAgICAgICAgICAgLy8gQmVmb3JlIHRoZSBpbXBvcnRlZCB0cmFkZSdzIG9wZW4gdGltZToga2VlcCBpdCBzYWZlbHkgaW4gcHJlLWVudHJ5IHN0YXRlIChuZXZlciBkZWxldGUgb24gcmV3aW5kISlcclxuICAgICAgICAgICAgaWYgKHVwdG9UcyA8IG8ub3BlbmVkQXQpIHtcclxuICAgICAgICAgICAgICAgIGNvbnN0IHByZUVudHJ5OiBSZXBsYXlPcmRlciA9IHtcclxuICAgICAgICAgICAgICAgICAgICAuLi5iYXNlSW1wb3J0ZWQsXHJcbiAgICAgICAgICAgICAgICAgICAgc3RhdHVzOiAnUEVORElORycsXHJcbiAgICAgICAgICAgICAgICAgICAgZmlsbGVkQXQ6IHVuZGVmaW5lZCxcclxuICAgICAgICAgICAgICAgICAgICBjbG9zZWRBdDogdW5kZWZpbmVkLFxyXG4gICAgICAgICAgICAgICAgICAgIGV4aXRQcmljZTogdW5kZWZpbmVkLFxyXG4gICAgICAgICAgICAgICAgICAgIHBubDogMCxcclxuICAgICAgICAgICAgICAgICAgICByTXVsdGlwbGU6IDAsXHJcbiAgICAgICAgICAgICAgICB9O1xyXG4gICAgICAgICAgICAgICAgaWYgKCFzYW1lU3RhdGUocHJlRW50cnksIG8pKSBjaGFuZ2VkID0gdHJ1ZTtcclxuICAgICAgICAgICAgICAgIG5leHQucHVzaChwcmVFbnRyeSk7XHJcbiAgICAgICAgICAgICAgICBjb250aW51ZTtcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgLy8gQ29tcHV0ZSBNRkUvTUFFIGFjcm9zcyBsb2FkZWQgY2FuZGxlcyBpbiBbby5vcGVuZWRBdCwgbWluKHVwdG9UcywgaGlzdENsb3NlQXQpXVxyXG4gICAgICAgICAgICAvLyBJbmNyZW1lbnRhbCBmYXN0LXBhdGggb25seSBhcHBlbmRzIGNhbmRsZXMgYWZ0ZXIgcHJldlVwdG9UcyBpZiB0cmFkZSB3YXMgYWxyZWFkeSBhY3RpdmUvY2xvc2VkIGJlZm9yZSBwcmV2VXB0b1RzLlxyXG4gICAgICAgICAgICBsZXQgaW1wQ3VyOiBSZXBsYXlPcmRlciA9IHsgLi4uYmFzZUltcG9ydGVkLCBtZmU6IG8ubWZlID8/IDAsIG1hZTogby5tYWUgPz8gMCB9O1xyXG4gICAgICAgICAgICBsZXQgbGFzdE1hcmtDYW5kbGU6IEtMaW5lRGF0YSB8IG51bGwgPSBudWxsO1xyXG4gICAgICAgICAgICBjb25zdCBjYXBUcyA9IGhpc3RDbG9zZUF0ICE9PSB1bmRlZmluZWQgPyBNYXRoLm1pbih1cHRvVHMsIGhpc3RDbG9zZUF0KSA6IHVwdG9UcztcclxuXHJcbiAgICAgICAgICAgIGlmIChjYW5JbmNyZW1lbnRhbCAmJiBwcmV2VXB0b1RzISA+PSBvLm9wZW5lZEF0ICYmIChvLnN0YXR1cyA9PT0gJ1dJTicgfHwgby5zdGF0dXMgPT09ICdMT1NTJykgJiYgaGlzdENsb3NlQXQgIT09IHVuZGVmaW5lZCAmJiBoaXN0Q2xvc2VBdCA8PSBwcmV2VXB0b1RzISkge1xyXG4gICAgICAgICAgICAgICAgbmV4dC5wdXNoKG8pO1xyXG4gICAgICAgICAgICAgICAgY29udGludWU7XHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGNvbnN0IHN0YXJ0U2NhbklkeCA9XHJcbiAgICAgICAgICAgICAgICBjYW5JbmNyZW1lbnRhbCAmJiBwcmV2VXB0b1RzISA+PSBvLm9wZW5lZEF0XHJcbiAgICAgICAgICAgICAgICAgICAgPyBkZWx0YVN0YXJ0SWR4XHJcbiAgICAgICAgICAgICAgICAgICAgOiAwO1xyXG4gICAgICAgICAgICBpZiAoc3RhcnRTY2FuSWR4ID09PSAwKSB7XHJcbiAgICAgICAgICAgICAgICBpbXBDdXIgPSB7IC4uLmltcEN1ciwgbWZlOiAwLCBtYWU6IDAgfTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICBmb3IgKGxldCBpID0gc3RhcnRTY2FuSWR4OyBpIDwgY2FuZGxlcy5sZW5ndGg7IGkrKykge1xyXG4gICAgICAgICAgICAgICAgY29uc3QgYyA9IGNhbmRsZXNbaV07XHJcbiAgICAgICAgICAgICAgICBpZiAoYy50aW1lc3RhbXAgPCBvLm9wZW5lZEF0KSBjb250aW51ZTtcclxuICAgICAgICAgICAgICAgIGlmIChjLnRpbWVzdGFtcCA+IGNhcFRzKSBicmVhaztcclxuICAgICAgICAgICAgICAgIGNvbnN0IGV4YyA9IHVwZGF0ZUV4Y3Vyc2lvbnMoaW1wQ3VyLCBjKTtcclxuICAgICAgICAgICAgICAgIGltcEN1ciA9IHsgLi4uaW1wQ3VyLCBtZmU6IGV4Yy5tZmUsIG1hZTogZXhjLm1hZSB9O1xyXG4gICAgICAgICAgICAgICAgbGFzdE1hcmtDYW5kbGUgPSBjO1xyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICAvLyBCZXR3ZWVuIG9wZW5UaW1lIGFuZCBjbG9zZVRpbWU6IGxpdmUgZmxvYXRpbmcgUCZMIGR1cmluZyBiYXItYnktYmFyIHJlcGxheVxyXG4gICAgICAgICAgICBpZiAoaGlzdENsb3NlQXQgIT09IHVuZGVmaW5lZCAmJiB1cHRvVHMgPCBoaXN0Q2xvc2VBdCkge1xyXG4gICAgICAgICAgICAgICAgY29uc3QgbWFya1ByaWNlID0gbGFzdE1hcmtDYW5kbGVcclxuICAgICAgICAgICAgICAgICAgICA/IG8uc2lkZSA9PT0gJ0JVWSdcclxuICAgICAgICAgICAgICAgICAgICAgICAgPyBsYXN0TWFya0NhbmRsZS5jbG9zZVxyXG4gICAgICAgICAgICAgICAgICAgICAgICA6IGxhc3RNYXJrQ2FuZGxlLmNsb3NlICsgKG8uc3ByZWFkIHx8IDApXHJcbiAgICAgICAgICAgICAgICAgICAgOiBvLmVudHJ5UHJpY2U7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBsaXZlSW1wb3J0ZWQ6IFJlcGxheU9yZGVyID0ge1xyXG4gICAgICAgICAgICAgICAgICAgIC4uLmltcEN1cixcclxuICAgICAgICAgICAgICAgICAgICBzdGF0dXM6ICdPUEVOJyxcclxuICAgICAgICAgICAgICAgICAgICBmaWxsZWRBdDogby5vcGVuZWRBdCxcclxuICAgICAgICAgICAgICAgICAgICBjbG9zZWRBdDogdW5kZWZpbmVkLFxyXG4gICAgICAgICAgICAgICAgICAgIGV4aXRQcmljZTogdW5kZWZpbmVkLFxyXG4gICAgICAgICAgICAgICAgICAgIHBubDogcG5sT2YobywgbWFya1ByaWNlKSxcclxuICAgICAgICAgICAgICAgICAgICByTXVsdGlwbGU6IE51bWJlcihyT2YobywgbWFya1ByaWNlKS50b0ZpeGVkKDIpKSxcclxuICAgICAgICAgICAgICAgIH07XHJcbiAgICAgICAgICAgICAgICBpZiAoIXNhbWVTdGF0ZShsaXZlSW1wb3J0ZWQsIG8pKSBjaGFuZ2VkID0gdHJ1ZTtcclxuICAgICAgICAgICAgICAgIG5leHQucHVzaChsaXZlSW1wb3J0ZWQpO1xyXG4gICAgICAgICAgICAgICAgY29udGludWU7XHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIC8vIEF0IG9yIHBhc3QgY2xvc2VUaW1lOiBleGFjdCBicm9rZXIgZXhlY3V0aW9uIChlbnRyeVByaWNlLCBleGl0UHJpY2UsIGNsb3NlZEF0LCBwbmwpXHJcbiAgICAgICAgICAgIGNvbnN0IGNsb3NlZEltcG9ydGVkOiBSZXBsYXlPcmRlciA9IHtcclxuICAgICAgICAgICAgICAgIC4uLmltcEN1cixcclxuICAgICAgICAgICAgICAgIHN0YXR1czogaGlzdFBubCA+PSAwID8gJ1dJTicgOiAnTE9TUycsXHJcbiAgICAgICAgICAgICAgICBmaWxsZWRBdDogby5vcGVuZWRBdCxcclxuICAgICAgICAgICAgICAgIGNsb3NlZEF0OiBoaXN0Q2xvc2VBdCA/PyBvLm9wZW5lZEF0LFxyXG4gICAgICAgICAgICAgICAgZXhpdFByaWNlOiBoaXN0RXhpdCxcclxuICAgICAgICAgICAgICAgIGV4aXRSZWFzb246IGhpc3RSZWFzb24sXHJcbiAgICAgICAgICAgICAgICBwbmw6IE51bWJlcihoaXN0UG5sLnRvRml4ZWQoMikpLFxyXG4gICAgICAgICAgICAgICAgck11bHRpcGxlOiBvLnJpc2tBbW91bnQgPiAwID8gTnVtYmVyKChoaXN0UG5sIC8gby5yaXNrQW1vdW50KS50b0ZpeGVkKDIpKSA6IDAsXHJcbiAgICAgICAgICAgIH07XHJcbiAgICAgICAgICAgIGlmICghc2FtZVN0YXRlKGNsb3NlZEltcG9ydGVkLCBvKSkgY2hhbmdlZCA9IHRydWU7XHJcbiAgICAgICAgICAgIG5leHQucHVzaChjbG9zZWRJbXBvcnRlZCk7XHJcbiAgICAgICAgICAgIGNvbnRpbnVlO1xyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gUDAtMSBDUklUSUNBTDogTm9uLXJld2luZCByZWxvYWRzL3RpY2tzL3N0ZXBzIE5FVkVSIG11dGF0ZSBhbHJlYWR5LWZpbmFsaXplZCBvcmRlcnMhXHJcbiAgICAgICAgaWYgKCFyZXdpbmQgJiYgKG8uc3RhdHVzID09PSAnV0lOJyB8fCBvLnN0YXR1cyA9PT0gJ0xPU1MnIHx8IG8uc3RhdHVzID09PSAnQ0FOQ0VMTEVEJyB8fCBvLnN0YXR1cyA9PT0gJ0NMT1NFRCcpKSB7XHJcbiAgICAgICAgICAgIG5leHQucHVzaChvKTtcclxuICAgICAgICAgICAgY29udGludWU7XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoby5vcGVuZWRBdCA+IHVwdG9Ucykge1xyXG4gICAgICAgICAgICBpZiAocmV3aW5kKSB7IGNoYW5nZWQgPSB0cnVlOyBjb250aW51ZTsgfVxyXG4gICAgICAgICAgICBuZXh0LnB1c2gobyk7IC8vIGUuZy4gY29hcnNlciB0aW1lZnJhbWU6IGJhciBjb250YWluaW5nIHRoZSBvcmRlciBub3QgdmlzaWJsZSB5ZXRcclxuICAgICAgICAgICAgY29udGludWU7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIGlmIChvLm9wZW5lZEF0IDwgZmlyc3QpIHtcclxuICAgICAgICAgICAgbmV4dC5wdXNoKG8pOyAvLyBoaXN0b3J5IGRvZXNuJ3QgY292ZXIgaXQ6IGtlZXAgbGFzdCBrbm93biBzdGF0ZVxyXG4gICAgICAgICAgICBjb250aW51ZTtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIEluY3JlbWVudGFsIE8oYWN0aXZlT3JkZXJzKSBmYXN0LXBhdGggd2hlbiBhZHZhbmNpbmcgc3RyaWN0bHkgZm9yd2FyZDpcclxuICAgICAgICAvLyBPcmRlcnMgYWxyZWFkeSBmaW5hbGl6ZWQgYmVmb3JlIHByZXZVcHRvVHMsIGFuZCB3aXRob3V0IG5ldyBTTC9tYW51YWwvY2FuY2VsIGVkaXRzIGluIChwcmV2VXB0b1RzLCB1cHRvVHNdLCBzdGF5IGZyb3plbi5cclxuICAgICAgICBpZiAoXHJcbiAgICAgICAgICAgIGNhbkluY3JlbWVudGFsICYmXHJcbiAgICAgICAgICAgIChvLnN0YXR1cyA9PT0gJ1dJTicgfHwgby5zdGF0dXMgPT09ICdMT1NTJyB8fCBvLnN0YXR1cyA9PT0gJ0NBTkNFTExFRCcgfHwgby5zdGF0dXMgPT09ICdDTE9TRUQnKSAmJlxyXG4gICAgICAgICAgICAoby5jbG9zZWRBdCA9PT0gdW5kZWZpbmVkIHx8IG8uY2xvc2VkQXQgPD0gcHJldlVwdG9UcyEpICYmXHJcbiAgICAgICAgICAgIG8ub3BlbmVkQXQgPD0gcHJldlVwdG9UcyFcclxuICAgICAgICApIHtcclxuICAgICAgICAgICAgbmV4dC5wdXNoKG8pO1xyXG4gICAgICAgICAgICBjb250aW51ZTtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGxldCBtYW51YWxBdCA9IG8ubWFudWFsQ2xvc2VBdDtcclxuICAgICAgICBsZXQgbWFudWFsUHJpY2UgPSBvLm1hbnVhbENsb3NlUHJpY2U7XHJcbiAgICAgICAgbGV0IGNhbmNlbGxlZEF0ID0gby5jYW5jZWxsZWRBdDtcclxuICAgICAgICBsZXQgc2xNb2RBdCA9IG8uc2xNb2RpZmllZEF0O1xyXG4gICAgICAgIGxldCBlZmZlY3RpdmVTdG9wID0gby5zdG9wTG9zcztcclxuICAgICAgICBjb25zdCBvcmlnU3RvcCA9IG8uaW5pdGlhbFN0b3BMb3NzICE9PSB1bmRlZmluZWQgPyBvLmluaXRpYWxTdG9wTG9zcyA6IG8uc3RvcExvc3M7XHJcblxyXG4gICAgICAgIGlmIChyZXdpbmQgJiYgbWFudWFsQXQgIT09IHVuZGVmaW5lZCAmJiBtYW51YWxBdCA+IHVwdG9UcykgeyBtYW51YWxBdCA9IHVuZGVmaW5lZDsgbWFudWFsUHJpY2UgPSB1bmRlZmluZWQ7IH1cclxuICAgICAgICBpZiAocmV3aW5kICYmIGNhbmNlbGxlZEF0ICE9PSB1bmRlZmluZWQgJiYgY2FuY2VsbGVkQXQgPiB1cHRvVHMpIGNhbmNlbGxlZEF0ID0gdW5kZWZpbmVkO1xyXG4gICAgICAgIGlmIChyZXdpbmQgJiYgc2xNb2RBdCAhPT0gdW5kZWZpbmVkICYmIHNsTW9kQXQgPiB1cHRvVHMpIHtcclxuICAgICAgICAgICAgc2xNb2RBdCA9IHVuZGVmaW5lZDtcclxuICAgICAgICAgICAgZWZmZWN0aXZlU3RvcCA9IG9yaWdTdG9wO1xyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3QgdXNlSW5jcmVtZW50YWxTdGVwID1cclxuICAgICAgICAgICAgY2FuSW5jcmVtZW50YWwgJiZcclxuICAgICAgICAgICAgby5vcGVuZWRBdCA8PSBwcmV2VXB0b1RzISAmJlxyXG4gICAgICAgICAgICAoby5zdGF0dXMgPT09ICdPUEVOJyB8fCBvLnN0YXR1cyA9PT0gJ1BFTkRJTkcnKSAmJlxyXG4gICAgICAgICAgICAoc2xNb2RBdCA9PT0gdW5kZWZpbmVkIHx8IHNsTW9kQXQgPD0gcHJldlVwdG9UcyEpICYmXHJcbiAgICAgICAgICAgIChjYW5jZWxsZWRBdCA9PT0gdW5kZWZpbmVkIHx8IGNhbmNlbGxlZEF0ID4gcHJldlVwdG9UcyEpICYmXHJcbiAgICAgICAgICAgIChtYW51YWxBdCA9PT0gdW5kZWZpbmVkIHx8IG1hbnVhbEF0ID4gcHJldlVwdG9UcyEpO1xyXG5cclxuICAgICAgICBsZXQgY3VyOiBSZXBsYXlPcmRlcjtcclxuICAgICAgICBpZiAodXNlSW5jcmVtZW50YWxTdGVwKSB7XHJcbiAgICAgICAgICAgIGN1ciA9IHtcclxuICAgICAgICAgICAgICAgIC4uLm8sXHJcbiAgICAgICAgICAgICAgICBpbml0aWFsU3RvcExvc3M6IG9yaWdTdG9wLFxyXG4gICAgICAgICAgICAgICAgc3RvcExvc3M6IGVmZmVjdGl2ZVN0b3AsXHJcbiAgICAgICAgICAgIH07XHJcbiAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgY3VyID0gcmVzZXQobyk7XHJcbiAgICAgICAgICAgIGN1ci5zdG9wTG9zcyA9IGVmZmVjdGl2ZVN0b3A7XHJcbiAgICAgICAgICAgIGN1ci5pbml0aWFsU3RvcExvc3MgPSBvcmlnU3RvcDtcclxuICAgICAgICAgICAgaWYgKHNsTW9kQXQgIT09IHVuZGVmaW5lZCkgY3VyLnNsTW9kaWZpZWRBdCA9IHNsTW9kQXQ7XHJcbiAgICAgICAgICAgIGVsc2UgZGVsZXRlIGN1ci5zbE1vZGlmaWVkQXQ7XHJcbiAgICAgICAgICAgIGlmIChtYW51YWxBdCAhPT0gdW5kZWZpbmVkKSBjdXIubWFudWFsQ2xvc2VBdCA9IG1hbnVhbEF0O1xyXG4gICAgICAgICAgICBlbHNlIGRlbGV0ZSBjdXIubWFudWFsQ2xvc2VBdDtcclxuICAgICAgICAgICAgaWYgKG1hbnVhbFByaWNlICE9PSB1bmRlZmluZWQpIGN1ci5tYW51YWxDbG9zZVByaWNlID0gbWFudWFsUHJpY2U7XHJcbiAgICAgICAgICAgIGVsc2UgZGVsZXRlIGN1ci5tYW51YWxDbG9zZVByaWNlO1xyXG4gICAgICAgICAgICBpZiAoY2FuY2VsbGVkQXQgIT09IHVuZGVmaW5lZCkgY3VyLmNhbmNlbGxlZEF0ID0gY2FuY2VsbGVkQXQ7XHJcbiAgICAgICAgICAgIGVsc2UgZGVsZXRlIGN1ci5jYW5jZWxsZWRBdDtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IGxvb3BTdGFydCA9IHVzZUluY3JlbWVudGFsU3RlcCA/IGRlbHRhU3RhcnRJZHggOiAwO1xyXG4gICAgICAgIGZvciAobGV0IGkgPSBsb29wU3RhcnQ7IGkgPCBjYW5kbGVzLmxlbmd0aDsgaSsrKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IGMgPSBjYW5kbGVzW2ldO1xyXG4gICAgICAgICAgICBpZiAoYy50aW1lc3RhbXAgPD0gby5vcGVuZWRBdCkgY29udGludWU7XHJcbiAgICAgICAgICAgIGlmIChjLnRpbWVzdGFtcCA+IHVwdG9UcykgYnJlYWs7XHJcbiAgICAgICAgICAgIGlmIChjYW5jZWxsZWRBdCAhPT0gdW5kZWZpbmVkICYmIGMudGltZXN0YW1wID4gY2FuY2VsbGVkQXQpIGJyZWFrO1xyXG4gICAgICAgICAgICBpZiAobWFudWFsQXQgIT09IHVuZGVmaW5lZCAmJiBjLnRpbWVzdGFtcCA+IG1hbnVhbEF0KSBicmVhaztcclxuICAgICAgICAgICAgY29uc3QgYmFyU3RvcCA9IHNsTW9kQXQgIT09IHVuZGVmaW5lZCAmJiBjLnRpbWVzdGFtcCA8PSBzbE1vZEF0ID8gb3JpZ1N0b3AgOiBlZmZlY3RpdmVTdG9wO1xyXG4gICAgICAgICAgICBjdXIgPSBzdGVwT3JkZXIoY3VyLnN0b3BMb3NzID09PSBiYXJTdG9wID8gY3VyIDogeyAuLi5jdXIsIHN0b3BMb3NzOiBiYXJTdG9wIH0sIGMpO1xyXG4gICAgICAgICAgICBpZiAoY3VyLnN0YXR1cyA9PT0gJ1dJTicgfHwgY3VyLnN0YXR1cyA9PT0gJ0xPU1MnKSBicmVhaztcclxuICAgICAgICB9XHJcbiAgICAgICAgaWYgKGN1ci5zdGF0dXMgPT09ICdPUEVOJyB8fCBjdXIuc3RhdHVzID09PSAnUEVORElORycpIHtcclxuICAgICAgICAgICAgY3VyID0geyAuLi5jdXIsIHN0b3BMb3NzOiBlZmZlY3RpdmVTdG9wIH07XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoY3VyLnN0YXR1cyA9PT0gJ1BFTkRJTkcnICYmIGNhbmNlbGxlZEF0ICE9PSB1bmRlZmluZWQgJiYgY2FuY2VsbGVkQXQgPD0gdXB0b1RzKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IGNhbmNlbGxlZDogUmVwbGF5T3JkZXIgPSB7IC4uLmN1ciwgc3RhdHVzOiAnQ0FOQ0VMTEVEJywgY2FuY2VsbGVkQXQgfTtcclxuICAgICAgICAgICAgZGVsZXRlIGNhbmNlbGxlZC5jbG9zZWRBdDtcclxuICAgICAgICAgICAgY3VyID0gY2FuY2VsbGVkO1xyXG4gICAgICAgIH0gZWxzZSBpZiAoY3VyLnN0YXR1cyA9PT0gJ09QRU4nICYmIG1hbnVhbEF0ICE9PSB1bmRlZmluZWQgJiYgbWFudWFsUHJpY2UgIT09IHVuZGVmaW5lZCAmJiBtYW51YWxBdCA8PSB1cHRvVHMpIHtcclxuICAgICAgICAgICAgY29uc3QgZXhpdCA9IGN1ci5zaWRlID09PSAnQlVZJyA/IG1hbnVhbFByaWNlIDogbWFudWFsUHJpY2UgKyAoY3VyLnNwcmVhZCB8fCAwKTtcclxuICAgICAgICAgICAgY3VyID0gY2xvc2UoY3VyLCBleGl0LCBtYW51YWxBdCwgJ01BTlVBTCcpO1xyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKCFzYW1lU3RhdGUoY3VyLCBvKSkgY2hhbmdlZCA9IHRydWU7XHJcbiAgICAgICAgbmV4dC5wdXNoKGN1cik7XHJcbiAgICB9XHJcbiAgICByZXR1cm4gY2hhbmdlZCB8fCBuZXh0Lmxlbmd0aCAhPT0gb3JkZXJzLmxlbmd0aCA/IG5leHQgOiBvcmRlcnM7XHJcbn1cclxuXHJcbmNvbnN0IHNhbWVTdGF0ZSA9IChhOiBSZXBsYXlPcmRlciwgYjogUmVwbGF5T3JkZXIpID0+XHJcbiAgICBhLnN0YXR1cyA9PT0gYi5zdGF0dXMgJiZcclxuICAgIGEucG5sID09PSBiLnBubCAmJlxyXG4gICAgYS5tZmUgPT09IGIubWZlICYmXHJcbiAgICBhLm1hZSA9PT0gYi5tYWUgJiZcclxuICAgIGEuZmlsbGVkQXQgPT09IGIuZmlsbGVkQXQgJiZcclxuICAgIGEuZXhpdFByaWNlID09PSBiLmV4aXRQcmljZSAmJlxyXG4gICAgYS5jbG9zZWRBdCA9PT0gYi5jbG9zZWRBdCAmJlxyXG4gICAgYS5zdG9wTG9zcyA9PT0gYi5zdG9wTG9zcyAmJlxyXG4gICAgYS50YWtlUHJvZml0ID09PSBiLnRha2VQcm9maXQgJiZcclxuICAgIGEuZW50cnlQcmljZSA9PT0gYi5lbnRyeVByaWNlICYmXHJcbiAgICBhLnJpc2tBbW91bnQgPT09IGIucmlza0Ftb3VudCAmJlxyXG4gICAgYS5zbE1vZGlmaWVkQXQgPT09IGIuc2xNb2RpZmllZEF0ICYmXHJcbiAgICBhLm1hbnVhbENsb3NlQXQgPT09IGIubWFudWFsQ2xvc2VBdCAmJlxyXG4gICAgYS5jYW5jZWxsZWRBdCA9PT0gYi5jYW5jZWxsZWRBdDtcclxuXHJcbmV4cG9ydCBpbnRlcmZhY2UgUmVwbGF5U3RhdHMge1xyXG4gICAgdHJhZGVzOiBudW1iZXI7XHJcbiAgICB3aW5zOiBudW1iZXI7XHJcbiAgICBsb3NzZXM6IG51bWJlcjtcclxuICAgIHdpblJhdGU6IG51bWJlcjtcclxuICAgIGdyb3NzUHJvZml0OiBudW1iZXI7XHJcbiAgICBncm9zc0xvc3M6IG51bWJlcjtcclxuICAgIC8qKiBudWxsIHdoZW4gdGhlcmUgYXJlIG5vIGxvc2luZyB0cmFkZXMuICovXHJcbiAgICBwcm9maXRGYWN0b3I6IG51bWJlciB8IG51bGw7XHJcbiAgICBuZXRQcm9maXQ6IG51bWJlcjtcclxuICAgIGV4cGVjdGFuY3k6IG51bWJlcjtcclxuICAgIGF2Z1I6IG51bWJlcjtcclxuICAgIG1heERyYXdkb3duOiBudW1iZXI7XHJcbiAgICBtYXhEcmF3ZG93blBjdDogbnVtYmVyO1xyXG4gICAgcmVhbGl6ZWRCYWxhbmNlOiBudW1iZXI7XHJcbn1cclxuXHJcbmNvbnN0IGlzQ2xvc2VkID0gKG86IFJlcGxheU9yZGVyKSA9PiBvLnN0YXR1cyA9PT0gJ1dJTicgfHwgby5zdGF0dXMgPT09ICdMT1NTJztcclxuXHJcbmV4cG9ydCBmdW5jdGlvbiBjb21wdXRlU3RhdHMob3JkZXJzOiBSZXBsYXlPcmRlcltdLCBpbml0aWFsQmFsYW5jZTogbnVtYmVyKTogUmVwbGF5U3RhdHMge1xyXG4gICAgY29uc3QgY2xvc2VkID0gb3JkZXJzXHJcbiAgICAgICAgLmZpbHRlcihpc0Nsb3NlZClcclxuICAgICAgICAuc29ydCgoYSwgYikgPT4gKGEuY2xvc2VkQXQgPz8gYS5vcGVuZWRBdCA/PyAwKSAtIChiLmNsb3NlZEF0ID8/IGIub3BlbmVkQXQgPz8gMCkpO1xyXG4gICAgY29uc3Qgd2lucyA9IGNsb3NlZC5maWx0ZXIobyA9PiBvLnBubCA+IDApO1xyXG4gICAgY29uc3QgbG9zc2VzID0gY2xvc2VkLmZpbHRlcihvID0+IG8ucG5sIDwgMCk7XHJcbiAgICBjb25zdCBncm9zc1Byb2ZpdCA9IHdpbnMucmVkdWNlKChzLCBvKSA9PiBzICsgby5wbmwsIDApO1xyXG4gICAgY29uc3QgZ3Jvc3NMb3NzID0gTWF0aC5hYnMobG9zc2VzLnJlZHVjZSgocywgbykgPT4gcyArIG8ucG5sLCAwKSk7XHJcbiAgICBjb25zdCBuZXRQcm9maXQgPSBncm9zc1Byb2ZpdCAtIGdyb3NzTG9zcztcclxuXHJcbiAgICBsZXQgZXF1aXR5ID0gaW5pdGlhbEJhbGFuY2U7XHJcbiAgICBsZXQgcGVhayA9IGluaXRpYWxCYWxhbmNlO1xyXG4gICAgbGV0IG1heERkID0gMDtcclxuICAgIGxldCBtYXhEZFBjdCA9IDA7XHJcbiAgICBmb3IgKGNvbnN0IG8gb2YgY2xvc2VkKSB7XHJcbiAgICAgICAgZXF1aXR5ICs9IG8ucG5sO1xyXG4gICAgICAgIHBlYWsgPSBNYXRoLm1heChwZWFrLCBlcXVpdHkpO1xyXG4gICAgICAgIGNvbnN0IGRkID0gcGVhayAtIGVxdWl0eTtcclxuICAgICAgICBpZiAoZGQgPiBtYXhEZCkge1xyXG4gICAgICAgICAgICBtYXhEZCA9IGRkO1xyXG4gICAgICAgICAgICBtYXhEZFBjdCA9IHBlYWsgPiAwID8gKGRkIC8gcGVhaykgKiAxMDAgOiAwO1xyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICBjb25zdCByMiA9ICh2OiBudW1iZXIpID0+IHJvdW5kTW9uZXkodik7XHJcbiAgICByZXR1cm4ge1xyXG4gICAgICAgIHRyYWRlczogY2xvc2VkLmxlbmd0aCxcclxuICAgICAgICB3aW5zOiB3aW5zLmxlbmd0aCxcclxuICAgICAgICBsb3NzZXM6IGxvc3Nlcy5sZW5ndGgsXHJcbiAgICAgICAgd2luUmF0ZTogY2xvc2VkLmxlbmd0aCA/IHJvdW5kSGFsZlVwKCh3aW5zLmxlbmd0aCAvIGNsb3NlZC5sZW5ndGgpICogMTAwLCAxKSA6IDAsXHJcbiAgICAgICAgZ3Jvc3NQcm9maXQ6IHIyKGdyb3NzUHJvZml0KSxcclxuICAgICAgICBncm9zc0xvc3M6IHIyKGdyb3NzTG9zcyksXHJcbiAgICAgICAgcHJvZml0RmFjdG9yOiBncm9zc0xvc3MgPiAwID8gcjIoZ3Jvc3NQcm9maXQgLyBncm9zc0xvc3MpIDogbnVsbCxcclxuICAgICAgICBuZXRQcm9maXQ6IHIyKG5ldFByb2ZpdCksXHJcbiAgICAgICAgZXhwZWN0YW5jeTogY2xvc2VkLmxlbmd0aCA/IHIyKG5ldFByb2ZpdCAvIGNsb3NlZC5sZW5ndGgpIDogMCxcclxuICAgICAgICBhdmdSOiBjbG9zZWQubGVuZ3RoID8gcjIoY2xvc2VkLnJlZHVjZSgocywgbykgPT4gcyArIChvLnJNdWx0aXBsZSA/PyAwKSwgMCkgLyBjbG9zZWQubGVuZ3RoKSA6IDAsXHJcbiAgICAgICAgbWF4RHJhd2Rvd246IHIyKG1heERkKSxcclxuICAgICAgICBtYXhEcmF3ZG93blBjdDogcjIobWF4RGRQY3QpLFxyXG4gICAgICAgIHJlYWxpemVkQmFsYW5jZTogcjIoaW5pdGlhbEJhbGFuY2UgKyBuZXRQcm9maXQpLFxyXG4gICAgfTtcclxufVxyXG4iXSwKICAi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
