import {
    BadRequestException,
    Inject,
    Injectable,
    Logger,
    OnModuleInit,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import axios from 'axios';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import {
    ExchangeRateMode,
    FinanceExchangeRateEntity,
} from './finance-exchange-rate.entity';

export interface DefaultCurrencySpec {
    code: 'MZN' | 'BRL' | 'ZAR' | 'EUR';
    name: string;
    symbol: string;
    fallbackRate: number;
    defaultMode: ExchangeRateMode;
    minRate: number;
    maxRate: number;
}

export const SUPPORTED_EXCHANGE_CURRENCIES: DefaultCurrencySpec[] = [
    {
        code: 'MZN',
        name: 'Metical Moçambicano',
        symbol: 'MT',
        fallbackRate: 74.0,
        defaultMode: 'MANUAL',
        minRate: 20,
        maxRate: 200,
    },
    {
        code: 'BRL',
        name: 'Real Brasileiro',
        symbol: 'R$',
        fallbackRate: 5.8,
        defaultMode: 'AUTO',
        minRate: 2,
        maxRate: 15,
    },
    {
        code: 'ZAR',
        name: 'Rand Sul-Africano',
        symbol: 'R',
        fallbackRate: 18.2,
        defaultMode: 'AUTO',
        minRate: 5,
        maxRate: 40,
    },
    {
        code: 'EUR',
        name: 'Euro',
        symbol: '€',
        fallbackRate: 0.92,
        defaultMode: 'AUTO',
        minRate: 0.4,
        maxRate: 2.5,
    },
];

const CURRENCY_SPEC_MAP = new Map<string, DefaultCurrencySpec>(
    SUPPORTED_EXCHANGE_CURRENCIES.map((c) => [c.code, c]),
);

export function computeEffectiveExchangeRate(input: {
    mode: ExchangeRateMode | string;
    manualRate?: number | null;
    marketRate?: number | null;
    spreadPercent?: number | null;
    fallbackRate: number;
}): { effectiveRate: number; source: 'admin_manual' | 'live_market' | 'fallback' } {
    const mode = String(input.mode || 'AUTO').toUpperCase() === 'MANUAL' ? 'MANUAL' : 'AUTO';
    const spreadPct = Math.max(-25, Math.min(50, Number(input.spreadPercent ?? 0) || 0));
    const spreadMultiplier = 1 + spreadPct / 100;

    if (mode === 'MANUAL') {
        const manual = Number(input.manualRate || 0);
        if (Number.isFinite(manual) && manual > 0) {
            return {
                effectiveRate: Number(manual.toFixed(4)),
                source: 'admin_manual',
            };
        }
    }

    const market = Number(input.marketRate || 0);
    if (Number.isFinite(market) && market > 0) {
        return {
            effectiveRate: Number((market * spreadMultiplier).toFixed(4)),
            source: 'live_market',
        };
    }

    const fallback = Number(input.fallbackRate || 1);
    return {
        effectiveRate: Number((fallback * spreadMultiplier).toFixed(4)),
        source: 'fallback',
    };
}

@Injectable()
export class ExchangeRateService implements OnModuleInit {
    private readonly logger = new Logger(ExchangeRateService.name);
    private readonly memoryRates = new Map<string, FinanceExchangeRateEntity>();

    constructor(
        @InjectRepository(FinanceExchangeRateEntity)
        private readonly rateRepo: Repository<FinanceExchangeRateEntity>,
        @Optional() @Inject(CACHE_MANAGER) private readonly cacheManager?: Cache,
    ) {}

    async onModuleInit() {
        try {
            await this.rateRepo.manager.query(`
                CREATE TABLE IF NOT EXISTS "finance_exchange_rates" (
                    "code" character varying(10) NOT NULL,
                    "name" character varying(80) NOT NULL,
                    "symbol" character varying(12) NOT NULL DEFAULT '',
                    "mode" character varying(16) NOT NULL DEFAULT 'AUTO',
                    "manual_rate" numeric(12,4),
                    "market_rate" numeric(12,4),
                    "spread_percent" numeric(6,2) NOT NULL DEFAULT 0,
                    "effective_rate" numeric(12,4) NOT NULL,
                    "source" character varying(32) NOT NULL DEFAULT 'fallback',
                    "notes" character varying(255),
                    "is_active" boolean NOT NULL DEFAULT true,
                    "last_synced_at" TIMESTAMPTZ,
                    "updated_by" character varying(160),
                    "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                    "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                    CONSTRAINT "PK_finance_exchange_rates" PRIMARY KEY ("code")
                )
            `);
            await this.seedAndWarmMemoryCache();
        } catch (err: any) {
            this.logger.warn(`ExchangeRateService bootstrap warning: ${err?.message || err}`);
        }
    }

    private async seedAndWarmMemoryCache() {
        const existing = await this.rateRepo.find();
        const existingCodes = new Set(existing.map((r) => r.code.toUpperCase()));

        for (const spec of SUPPORTED_EXCHANGE_CURRENCIES) {
            if (!existingCodes.has(spec.code)) {
                const { effectiveRate, source } = computeEffectiveExchangeRate({
                    mode: spec.defaultMode,
                    manualRate: spec.defaultMode === 'MANUAL' ? spec.fallbackRate : null,
                    marketRate: null,
                    spreadPercent: 0,
                    fallbackRate: spec.fallbackRate,
                });
                const entity = this.rateRepo.create({
                    code: spec.code,
                    name: spec.name,
                    symbol: spec.symbol,
                    mode: spec.defaultMode,
                    manualRate: spec.defaultMode === 'MANUAL' ? spec.fallbackRate : null,
                    marketRate: null,
                    spreadPercent: 0,
                    effectiveRate,
                    source,
                    notes:
                        spec.code === 'MZN'
                            ? 'Taxa comercial padrão para M-Pesa / e-Mola / Cartão em Moçambique'
                            : 'Taxa automática via mercado FX',
                    isActive: true,
                    lastSyncedAt: null,
                    updatedBy: 'system_seed',
                });
                await this.rateRepo.save(entity);
            }
        }

        const all = await this.rateRepo.find({ order: { code: 'ASC' } });
        this.memoryRates.clear();
        for (const row of all) {
            this.memoryRates.set(row.code.toUpperCase(), row);
        }
    }

    getCachedRowSync(code: string): FinanceExchangeRateEntity | null {
        return this.memoryRates.get(String(code || '').trim().toUpperCase()) || null;
    }

    getCachedRateSync(code: string, fallback: number): number {
        const upper = String(code || '').trim().toUpperCase();
        if (upper === 'USD') return 1;
        const row = this.memoryRates.get(upper);
        if (!row || !row.isActive) return fallback;
        const rate = Number(row.effectiveRate);
        return Number.isFinite(rate) && rate > 0 ? rate : fallback;
    }

    async listRates(): Promise<FinanceExchangeRateEntity[]> {
        const rows = await this.rateRepo.find({ order: { code: 'ASC' } });
        this.memoryRates.clear();
        for (const row of rows) {
            this.memoryRates.set(row.code.toUpperCase(), row);
        }
        return rows;
    }

    async getRatesMap(): Promise<Record<string, number>> {
        if (this.memoryRates.size === 0) {
            await this.listRates().catch(() => []);
        }
        const map: Record<string, number> = { USD: 1 };
        for (const spec of SUPPORTED_EXCHANGE_CURRENCIES) {
            map[spec.code] = this.getCachedRateSync(spec.code, spec.fallbackRate);
        }
        for (const [code, row] of this.memoryRates.entries()) {
            if (row.isActive && Number(row.effectiveRate) > 0) {
                map[code] = Number(row.effectiveRate);
            }
        }
        return map;
    }

    async getRateQuote(
        code: string,
        fallback: number,
    ): Promise<{
        rate: number;
        source: 'configured' | 'live_market' | 'fallback';
        updatedAt: string;
        mode: ExchangeRateMode;
    } | null> {
        const upper = String(code || '').trim().toUpperCase();
        let row = this.memoryRates.get(upper) || null;
        if (!row) {
            row = await this.rateRepo.findOne({ where: { code: upper } }).catch(() => null);
            if (row) this.memoryRates.set(upper, row);
        }
        if (!row || !row.isActive) return null;

        const rate = Number(row.effectiveRate || fallback);
        if (!Number.isFinite(rate) || rate <= 0) return null;

        const mappedSource: 'configured' | 'live_market' | 'fallback' =
            row.mode === 'MANUAL' || row.source === 'admin_manual'
                ? 'configured'
                : row.source === 'live_market'
                  ? 'live_market'
                  : 'fallback';

        return {
            rate: Number(rate.toFixed(4)),
            source: mappedSource,
            updatedAt: (row.lastSyncedAt || row.updatedAt || new Date()).toISOString(),
            mode: row.mode,
        };
    }

    async updateRate(
        code: string,
        dto: {
            mode?: ExchangeRateMode;
            manualRate?: number | null;
            spreadPercent?: number;
            isActive?: boolean;
            notes?: string | null;
        },
        adminEmail?: string,
    ): Promise<FinanceExchangeRateEntity> {
        const upper = String(code || '').trim().toUpperCase();
        const row = await this.rateRepo.findOne({ where: { code: upper } });
        if (!row) {
            throw new BadRequestException(`Moeda "${upper}" não configurada.`);
        }
        const spec = CURRENCY_SPEC_MAP.get(upper);

        const nextMode: ExchangeRateMode =
            dto.mode === 'MANUAL' || dto.mode === 'AUTO' ? dto.mode : row.mode;
        const nextManual =
            dto.manualRate !== undefined
                ? dto.manualRate === null
                    ? null
                    : Number(dto.manualRate)
                : row.manualRate !== null
                  ? Number(row.manualRate)
                  : null;
        const nextSpread =
            dto.spreadPercent !== undefined
                ? Math.max(-25, Math.min(50, Number(dto.spreadPercent)))
                : Number(row.spreadPercent || 0);

        if (nextMode === 'MANUAL') {
            if (!nextManual || !Number.isFinite(nextManual) || nextManual <= 0) {
                throw new BadRequestException(
                    `Informe uma taxa manual positiva para ${upper}.`,
                );
            }
            if (spec && (nextManual < spec.minRate * 0.25 || nextManual > spec.maxRate * 4)) {
                throw new BadRequestException(
                    `Taxa manual de ${upper} fora do intervalo seguro (${spec.minRate * 0.25} – ${spec.maxRate * 4}).`,
                );
            }
        }

        const { effectiveRate, source } = computeEffectiveExchangeRate({
            mode: nextMode,
            manualRate: nextManual,
            marketRate: row.marketRate !== null ? Number(row.marketRate) : null,
            spreadPercent: nextSpread,
            fallbackRate: spec?.fallbackRate ?? Number(row.effectiveRate || 1),
        });

        row.mode = nextMode;
        row.manualRate = nextManual;
        row.spreadPercent = Number(nextSpread.toFixed(2));
        row.effectiveRate = effectiveRate;
        row.source = source;
        if (dto.isActive !== undefined) row.isActive = Boolean(dto.isActive);
        if (dto.notes !== undefined) {
            row.notes = dto.notes ? String(dto.notes).trim().slice(0, 255) : null;
        }
        row.updatedBy = adminEmail || 'admin';

        const saved = await this.rateRepo.save(row);
        this.memoryRates.set(upper, saved);
        await this.invalidateFxCaches();
        return saved;
    }

    async syncMarketRates(adminEmail?: string): Promise<{
        syncedAt: string;
        provider: string;
        rates: FinanceExchangeRateEntity[];
    }> {
        let fetchedRates: Record<string, number> = {};
        let provider = 'open.er-api.com';

        try {
            const res = await axios.get('https://open.er-api.com/v6/latest/USD', {
                timeout: 4500,
            });
            const rates = res.data?.rates || {};
            for (const spec of SUPPORTED_EXCHANGE_CURRENCIES) {
                const v = Number(rates[spec.code]);
                if (Number.isFinite(v) && v >= spec.minRate && v <= spec.maxRate) {
                    fetchedRates[spec.code] = v;
                }
            }
        } catch {
            // Fallback to AwesomeAPI for BRL and ZAR
        }

        if (!fetchedRates.BRL || !fetchedRates.ZAR) {
            try {
                const res = await axios.get(
                    'https://economia.awesomeapi.com.br/json/last/USD-BRL,USD-ZAR,USD-EUR',
                    { timeout: 4500 },
                );
                const brl = Number(res.data?.USDBRL?.ask || res.data?.USDBRL?.bid);
                const zar = Number(res.data?.USDZAR?.ask || res.data?.USDZAR?.bid);
                const eur = Number(res.data?.USDEUR?.ask || res.data?.USDEUR?.bid);
                if (!fetchedRates.BRL && Number.isFinite(brl) && brl >= 2 && brl <= 15) {
                    fetchedRates.BRL = brl;
                }
                if (!fetchedRates.ZAR && Number.isFinite(zar) && zar >= 5 && zar <= 40) {
                    fetchedRates.ZAR = zar;
                }
                if (!fetchedRates.EUR && Number.isFinite(eur) && eur >= 0.4 && eur <= 2.5) {
                    fetchedRates.EUR = eur;
                }
                if (Object.keys(fetchedRates).length > 0 && provider === 'open.er-api.com') {
                    provider = 'open.er-api.com + awesomeapi';
                }
            } catch {
                // Keep partial results
            }
        }

        const now = new Date();
        const existingRows = await this.rateRepo.find({ order: { code: 'ASC' } });
        for (const row of existingRows) {
            const spec = CURRENCY_SPEC_MAP.get(row.code.toUpperCase());
            const marketVal = fetchedRates[row.code.toUpperCase()];
            if (marketVal && Number.isFinite(marketVal)) {
                row.marketRate = Number(marketVal.toFixed(4));
                row.lastSyncedAt = now;
            }
            const { effectiveRate, source } = computeEffectiveExchangeRate({
                mode: row.mode,
                manualRate: row.manualRate !== null ? Number(row.manualRate) : null,
                marketRate: row.marketRate !== null ? Number(row.marketRate) : null,
                spreadPercent: Number(row.spreadPercent || 0),
                fallbackRate: spec?.fallbackRate ?? Number(row.effectiveRate || 1),
            });
            row.effectiveRate = effectiveRate;
            row.source = source;
            if (adminEmail) row.updatedBy = adminEmail;
            const saved = await this.rateRepo.save(row);
            this.memoryRates.set(saved.code.toUpperCase(), saved);
        }

        await this.invalidateFxCaches();
        const rates = await this.listRates();
        return {
            syncedAt: now.toISOString(),
            provider,
            rates,
        };
    }

    private async invalidateFxCaches() {
        await this.cacheManager?.del?.('fx:usd_brl:v1').catch?.(() => {});
        await this.cacheManager?.del?.('fx:usd_zar:v1').catch?.(() => {});
        await this.cacheManager?.del?.('admin:financial_stats').catch?.(() => {});
    }
}
