export type TradeTelemetrySource =
    | 'MT5_SYNC'
    | 'FILE_IMPORT_WITH_SL'
    | 'FILE_IMPORT_NO_SL_DATA'
    | 'MANUAL_WITH_SL'
    | 'MANUAL_NO_SL_DATA';

export interface InferTradeExecutionInput {
    source: 'MANUAL' | 'FILE_IMPORT' | 'MT5_SYNC';
    type?: string | null;
    openPrice?: number | null;
    closePrice?: number | null;
    sl?: number | null;
    tp?: number | null;
    initialSl?: number | null;
    initialTp?: number | null;
    closeReason?: string | null;
    rMultiple?: number | null;
    qualityFlags?: Record<string, any> | null;
}

export interface InferredTradeExecutionOutput {
    sl: number | null;
    tp: number | null;
    initialSl: number | null;
    initialTp: number | null;
    closeReason: string | null;
    rMultiple: number | null;
    qualityFlags: Record<string, any>;
}

const VALID_CLOSE_REASONS = new Set([
    'TP',
    'SL',
    'MANUAL',
    'STOP_OUT',
    'MOBILE',
    'EXPERT',
    'WEB',
]);

function toPositiveNumber(val: unknown): number | null {
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? n : null;
}

function normalizeCloseReason(raw?: string | null): string | null {
    if (!raw || typeof raw !== 'string') return null;
    const clean = raw.trim().toUpperCase().slice(0, 32);
    if (!clean) return null;
    if (clean === 'TAKE_PROFIT' || clean === 'TAKEPROFIT') return 'TP';
    if (clean === 'STOP_LOSS' || clean === 'STOPLOSS') return 'SL';
    return VALID_CLOSE_REASONS.has(clean) ? clean : clean;
}

/**
 * Infers initial SL/TP, closeReason (TP / SL / MANUAL), R-Multiple, and telemetry metadata
 * for manual trades and static file imports (CSV / HTML / XLSX / PDF) without falsely penalizing
 * trades whose upload format did not include Stop Loss columns.
 */
export function inferTradeExecutionMetadata(
    input: InferTradeExecutionInput
): InferredTradeExecutionOutput {
    const openPrice = toPositiveNumber(input.openPrice);
    const closePrice = toPositiveNumber(input.closePrice);
    const sl = toPositiveNumber(input.sl);
    const tp = toPositiveNumber(input.tp);
    const initialSl = toPositiveNumber(input.initialSl) ?? sl;
    const initialTp = toPositiveNumber(input.initialTp) ?? tp;

    const isSell = String(input.type || '').toUpperCase().includes('SELL');
    const explicitReason = normalizeCloseReason(input.closeReason);

    let closeReason: string | null = explicitReason;
    if (!closeReason && openPrice !== null && closePrice !== null && (sl !== null || tp !== null)) {
        // 0.05% tolerance absorbs broker spread/slippage around exact SL/TP fill
        const tol = Math.max(openPrice * 0.0005, 1e-5);
        if (!isSell) {
            if (tp !== null && closePrice >= tp - tol) closeReason = 'TP';
            else if (sl !== null && closePrice <= sl + tol) closeReason = 'SL';
            else closeReason = 'MANUAL';
        } else {
            if (tp !== null && closePrice <= tp + tol) closeReason = 'TP';
            else if (sl !== null && closePrice >= sl - tol) closeReason = 'SL';
            else closeReason = 'MANUAL';
        }
    }

    let rMultiple: number | null =
        input.rMultiple !== null && input.rMultiple !== undefined && Number.isFinite(Number(input.rMultiple))
            ? Number(input.rMultiple)
            : null;

    if (rMultiple === null && openPrice !== null && closePrice !== null && initialSl !== null) {
        const riskDist = Math.abs(openPrice - initialSl);
        if (riskDist > 1e-8) {
            const rawR = (!isSell ? closePrice - openPrice : openPrice - closePrice) / riskDist;
            if (Number.isFinite(rawR)) {
                const clamped = Math.max(-20, Math.min(50, rawR));
                rMultiple = Number(clamped.toFixed(2));
            }
        }
    }

    const baseFlags =
        input.qualityFlags && typeof input.qualityFlags === 'object'
            ? { ...input.qualityFlags }
            : {};

    let telemetrySource: TradeTelemetrySource = 'MT5_SYNC';
    let hasSlTelemetry = true;

    if (input.source === 'MANUAL') {
        if (sl !== null || initialSl !== null) {
            telemetrySource = 'MANUAL_WITH_SL';
            hasSlTelemetry = true;
        } else {
            telemetrySource = 'MANUAL_NO_SL_DATA';
            hasSlTelemetry = false;
        }
    } else if (input.source === 'FILE_IMPORT') {
        if (sl !== null || initialSl !== null) {
            telemetrySource = 'FILE_IMPORT_WITH_SL';
            hasSlTelemetry = true;
        } else {
            telemetrySource = 'FILE_IMPORT_NO_SL_DATA';
            hasSlTelemetry = false;
        }
    }

    const qualityFlags: Record<string, any> = {
        ...baseFlags,
        telemetrySource,
        hasSlTelemetry,
    };

    return {
        sl,
        tp,
        initialSl,
        initialTp,
        closeReason,
        rMultiple,
        qualityFlags,
    };
}

/**
 * Returns false when a trade came from a manual/CSV upload that had no SL data,
 * preventing false "operated without Stop Loss" penalties in Consistency Score & Reports.
 */
export function hasSlTelemetryForTrade(trade: {
    sl?: number | null;
    initialSl?: number | null;
    qualityFlags?: Record<string, any> | null;
}): boolean {
    if ((trade.initialSl && Number(trade.initialSl) > 0) || (trade.sl && Number(trade.sl) > 0)) {
        return true;
    }
    const flags = trade.qualityFlags;
    if (flags && typeof flags === 'object') {
        if (flags.hasSlTelemetry === false) return false;
        if (
            flags.telemetrySource === 'MANUAL_NO_SL_DATA' ||
            flags.telemetrySource === 'FILE_IMPORT_NO_SL_DATA'
        ) {
            return false;
        }
    }
    return true;
}
