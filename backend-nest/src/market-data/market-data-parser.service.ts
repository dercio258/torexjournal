import { BadRequestException, Injectable, Logger } from '@nestjs/common';

export const MAX_MT5_CSV_CANDLES = 50_000;

export interface Candle {
    time: number; // Unix timestamp in seconds (UTC)
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}

@Injectable()
export class MarketDataParserService {
    private readonly logger = new Logger(MarketDataParserService.name);

    /**
     * Parse MT5 OHLC CSV/TSV content safely with deterministic UTC timestamps,
     * OHLC invariants, and a hard candle ceiling.
     * Format: Date Time, Open, High, Low, Close, TickVol, Vol, Spread
     */
    parseMt5Csv(content: string): Candle[] {
        this.logger.log('Parsing MT5 OHLC CSV...');
        const candles: Candle[] = [];
        const lines = String(content || '').replace(/^\uFEFF/, '').split(/\r?\n/);

        for (const line of lines) {
            const cleanLine = line.trim();
            if (!cleanLine || cleanLine.startsWith('#')) continue;

            const cols = cleanLine.split(/[,;\t]/).map((c) => c.trim());
            if (cols.length < 5) continue;

            // Support both "YYYY.MM.DD HH:mm,O,H,L,C,..." and "<DATE>\t<TIME>\t<O>\t<H>\t<L>\t<C>..."
            const hasSplitDateTime = /^\d{4}[./-]\d{1,2}[./-]\d{1,2}$/.test(cols[0]) && /^\d{1,2}:\d{2}/.test(cols[1] || '');
            const timeStr = hasSplitDateTime ? `${cols[0]} ${cols[1]}` : cols[0];
            const offset = hasSplitDateTime ? 1 : 0;
            if (cols.length < 5 + offset) continue;

            const open = parseFloat(cols[1 + offset]);
            const high = parseFloat(cols[2 + offset]);
            const low = parseFloat(cols[3 + offset]);
            const close = parseFloat(cols[4 + offset]);
            const volume = Math.max(0, parseFloat(cols[5 + offset]) || 0);

            if (
                !Number.isFinite(open) ||
                !Number.isFinite(high) ||
                !Number.isFinite(low) ||
                !Number.isFinite(close) ||
                open <= 0 ||
                high <= 0 ||
                low <= 0 ||
                close <= 0 ||
                high < Math.max(open, close) ||
                low > Math.min(open, close) ||
                high < low
            ) {
                continue;
            }

            const timestamp = this.parseMt5Date(timeStr);
            if (!timestamp) {
                continue;
            }

            if (candles.length >= MAX_MT5_CSV_CANDLES) {
                throw new BadRequestException(
                    `O arquivo CSV excede o limite máximo de ${MAX_MT5_CSV_CANDLES.toLocaleString('en-US')} velas por importação.`,
                );
            }

            candles.push({
                time: timestamp,
                open,
                high,
                low,
                close,
                volume,
            });
        }

        this.logger.log(`Successfully parsed ${candles.length} candles from CSV.`);
        return candles;
    }

    /**
     * Converts MT5 date string (YYYY.MM.DD HH:mm[:ss] or ISO) deterministically in UTC seconds.
     */
    private parseMt5Date(dateStr: string): number | null {
        try {
            const trimmed = String(dateStr || '').replace(/"/g, '').trim();
            if (!trimmed) return null;

            if (/[Zz]$|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
                const isoMs = Date.parse(trimmed);
                return Number.isFinite(isoMs) && isoMs > 0 ? Math.floor(isoMs / 1000) : null;
            }

            const m = trimmed.match(
                /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/,
            );
            if (m) {
                const year = parseInt(m[1], 10);
                const month = parseInt(m[2], 10);
                const day = parseInt(m[3], 10);
                const hour = m[4] ? parseInt(m[4], 10) : 0;
                const minute = m[5] ? parseInt(m[5], 10) : 0;
                const second = m[6] ? parseInt(m[6], 10) : 0;
                if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
                    return null;
                }
                const utcMs = Date.UTC(year, month - 1, day, hour, minute, second);
                return Number.isFinite(utcMs) && utcMs > 0 ? Math.floor(utcMs / 1000) : null;
            }

            return null;
        } catch {
            return null;
        }
    }
}
