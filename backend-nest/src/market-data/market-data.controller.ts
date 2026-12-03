import { Controller, Get, Query, UseGuards, Post, UseInterceptors, UploadedFile, BadRequestException, HttpException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { MarketDataParserService } from './market-data-parser.service';
import { TradingViewService } from '../tradingview/tradingview.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { FastifyFileInterceptor } from '../common/interceptors/fastify-file.interceptor';
import { PlanGuard, RequirePlan } from '../payment/plan.guard';
import { PlanTier } from '../payment/plan-permission.service';
import { validateImportFileMagicBytes } from '../import/report-parser.service';

const LEGACY_GRANULARITY_MAP: Record<string, string> = {
    M1: '1m',
    M5: '5m',
    M15: '15m',
    M30: '30m',
    H1: '1h',
    H2: '2h',
    H4: '4h',
    D: '1D',
    D1: '1D',
    W: '1W',
    M: '1M',
};

function parseOptionalTimestamp(value?: string): number | undefined {
    if (!value) return undefined;
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
        const num = Number(trimmed);
        return Number.isFinite(num) && num > 0 ? (num < 1e12 ? num * 1000 : num) : undefined;
    }
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

@Controller('market-data')
@UseGuards(JwtAuthGuard, PlanGuard)
@RequirePlan(PlanTier.BASIC)
export class MarketDataController {
    constructor(
        private readonly tradingViewService: TradingViewService,
        private readonly marketDataParser: MarketDataParserService
    ) { }

    @Get('candles')
    @RequirePlan(PlanTier.PRO)
    async getCandles(
        @Query('symbol') symbol: string,
        @Query('from') from: string,
        @Query('to') to: string,
        @Query('granularity') granularity: string = 'M5',
    ) {
        const normalizedKey = (granularity || 'M5').trim().toUpperCase();
        const tf = LEGACY_GRANULARITY_MAP[normalizedKey] || granularity || '5m';
        const fromTs = parseOptionalTimestamp(from);
        const toTs = parseOptionalTimestamp(to);

        const batch = await this.tradingViewService.getCandlesBatch(symbol || 'XAUUSD', tf, {
            fromTs,
            toTs,
            chunkSize: 500,
        });

        return batch.candles.map((c) => ({
            timestamp: c.timestamp,
            time: new Date(c.timestamp).toISOString(),
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
            volume: c.volume,
        }));
    }

    @Throttle({ default: { limit: 10, ttl: 60000 } })
    @Post('upload-mt5')
    @UseInterceptors(
        new FastifyFileInterceptor('file', {
            allowedImageOnly: false,
            maxFileSizeBytes: 10 * 1024 * 1024,
        }),
    )
    async uploadMt5Csv(@UploadedFile() file: any) {
        if (!file || !Buffer.isBuffer(file.buffer)) {
            throw new BadRequestException('Nenhum arquivo enviado.');
        }
        const originalName = String(file.originalname || 'mt5.csv').trim();
        const lower = originalName.toLowerCase();
        if (
            !lower.endsWith('.csv') &&
            !lower.endsWith('.txt') &&
            !lower.endsWith('.tsv')
        ) {
            throw new BadRequestException(
                'Formato de arquivo não suportado. Envie um arquivo .csv válido.',
            );
        }

        const validationFilename = lower.endsWith('.tsv') ? `${originalName}.txt` : originalName;
        validateImportFileMagicBytes(file.buffer, validationFilename, file.mimetype);

        try {
            const content =
                file.buffer.length >= 2 && file.buffer[0] === 0xff && file.buffer[1] === 0xfe
                    ? file.buffer.toString('utf16le')
                    : file.buffer.toString('utf-8');
            return this.marketDataParser.parseMt5Csv(content);
        } catch (e: any) {
            if (e instanceof HttpException) {
                throw e;
            }
            throw new BadRequestException(
                'Não foi possível ler o arquivo CSV enviado. Verifique se está no formato correto.',
                { cause: e },
            );
        }
    }
}
