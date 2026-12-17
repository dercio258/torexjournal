import {
    Body,
    Controller,
    Get,
    Param,
    Patch,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminFinanceService } from './admin-finance.service';
import { extractTrustedClientIp } from '../common/security/security.config';
import {
    ReconcileTransactionDto,
    UpdateExchangeRateDto,
    UpdateFinanceSettingsDto,
} from './dto/admin-finance.dto';

@UseGuards(AdminAuthGuard)
@Controller('admin/finance')
export class AdminFinanceController {
    constructor(private readonly financeService: AdminFinanceService) {}

    @Get('overview')
    getOverview(
        @Query('range') range?: string,
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
    ) {
        return this.financeService.getOverview({ range, startDate, endDate });
    }

    @Get('transactions')
    listTransactions(
        @Query('page') page?: string,
        @Query('limit') limit?: string,
        @Query('search') search?: string,
        @Query('status') status?: string,
        @Query('method') method?: string,
        @Query('gateway') gateway?: string,
        @Query('tier') tier?: string,
        @Query('type') type?: string,
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
    ) {
        return this.financeService.listTransactions({
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
            search,
            status,
            method,
            gateway,
            tier,
            type,
            startDate,
            endDate,
        });
    }

    @Get('ledger')
    listImmutableLedger(
        @Query('page') page?: string,
        @Query('limit') limit?: string,
        @Query('search') search?: string,
        @Query('eventType') eventType?: string,
        @Query('billingCategory') billingCategory?: string,
        @Query('gateway') gateway?: string,
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
    ) {
        return this.financeService.listImmutableLedger({
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
            search,
            eventType,
            billingCategory,
            gateway,
            startDate,
            endDate,
        });
    }

    @Post('transactions/:subscriptionId/verify')
    verifyTransaction(@Param('subscriptionId') subscriptionId: string) {
        return this.financeService.verifySubscriptionTransaction(subscriptionId);
    }

    @Post('transactions/:subscriptionId/reconcile')
    reconcileTransaction(
        @Param('subscriptionId') subscriptionId: string,
        @Body() body: ReconcileTransactionDto,
        @Req() req: any,
    ) {
        return this.financeService.reconcileSubscriptionTransaction(
            subscriptionId,
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Post('transactions/:subscriptionId/cancel')
    cancelTransaction(
        @Param('subscriptionId') subscriptionId: string,
        @Body() body: { reason?: string },
        @Req() req: any,
    ) {
        return this.financeService.cancelSubscriptionTransaction(
            subscriptionId,
            body?.reason,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Post('transactions/:subscriptionId/refund')
    refundTransaction(
        @Param('subscriptionId') subscriptionId: string,
        @Body() body: { reason?: string },
        @Req() req: any,
    ) {
        return this.financeService.refundSubscriptionTransaction(
            subscriptionId,
            body?.reason,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Get('calendar')
    getCalendar(@Query('month') month?: string) {
        return this.financeService.getEarningsCalendar(month);
    }

    @Patch('settings')
    updateSettings(@Body() body: UpdateFinanceSettingsDto, @Req() req: any) {
        return this.financeService.updateSettings(
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Get('exchange-rates')
    getExchangeRates() {
        return this.financeService.getExchangeRatesAndPriceMatrix();
    }

    @Patch('exchange-rates/:code')
    updateExchangeRate(
        @Param('code') code: string,
        @Body() body: UpdateExchangeRateDto,
        @Req() req: any,
    ) {
        return this.financeService.updateExchangeRate(
            code,
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Post('exchange-rates/sync')
    syncExchangeRates(@Req() req: any) {
        return this.financeService.syncExchangeRates(
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Post('sanitize-trials')
    sanitizeTrialData(@Req() req: any) {
        return this.financeService.sanitizeTrialAndFinancialData(
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Post('reset-kpis')
    resetKpis(@Req() req: any) {
        return this.financeService.resetFinanceKpis(
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Post('restore-kpis')
    restoreKpis(@Req() req: any) {
        return this.financeService.restoreFinanceKpis(
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }
}
