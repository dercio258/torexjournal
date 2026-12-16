import {
    Body,
    Controller,
    Get,
    Optional,
    Param,
    Patch,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminCrmService } from './admin-crm.service';
import { AdminAuditService } from './admin-audit.service';
import { LifecycleAutomationService } from '../notifications/lifecycle-automation.service';
import { extractTrustedClientIp } from '../common/security/security.config';
import {
    CreateCrmActivityDto,
    CreateManualInvoiceDto,
    MarkInvoicePaidDto,
    SendInvoiceReminderDto,
} from './dto/admin-crm.dto';

@UseGuards(AdminAuthGuard)
@Controller('admin/crm')
export class AdminCrmController {
    constructor(
        private readonly crmService: AdminCrmService,
        @Optional() private readonly lifecycleAutomation?: LifecycleAutomationService,
        @Optional() private readonly adminAuditService?: AdminAuditService,
    ) {}

    @Get('templates')
    listSystemTemplates() {
        if (!this.lifecycleAutomation) {
            return { templates: [], summary: null };
        }
        return this.lifecycleAutomation.listTemplatesWithTelemetry();
    }

    @Patch('templates/:key')
    async updateSystemTemplate(
        @Param('key') key: string,
        @Body() body: Record<string, any>,
        @Req() req: any,
    ) {
        if (!this.lifecycleAutomation) {
            return { ok: false };
        }
        const updated = await this.lifecycleAutomation.updateTemplate(
            key,
            body || {},
            req?.admin?.email,
        );
        await this.adminAuditService
            ?.record({
                adminEmail: req?.admin?.email || 'admin',
                action: 'CRM_TEMPLATE_UPDATED',
                targetType: 'crm_template',
                targetId: key,
                details: { enabled: updated.enabled, triggerValue: updated.triggerValue },
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return updated;
    }

    @Post('templates/:key/reset')
    resetSystemTemplate(@Param('key') key: string, @Req() req: any) {
        return this.lifecycleAutomation?.resetTemplate(key, req?.admin?.email);
    }

    @Post('templates/:key/preview')
    previewSystemTemplate(
        @Param('key') key: string,
        @Body() body?: { variables?: Record<string, string | number>; locale?: 'pt' | 'en' },
    ) {
        return this.lifecycleAutomation?.previewTemplate(key, body?.variables, body?.locale);
    }

    @Post('templates/:key/test')
    sendSystemTemplateTest(
        @Param('key') key: string,
        @Body() body: { email: string; locale?: 'pt' | 'en' },
        @Req() req: any,
    ) {
        return this.lifecycleAutomation?.sendTestTemplate(
            key,
            body?.email,
            req?.admin?.email,
            body?.locale,
        );
    }

    @Post('templates/run-sweep')
    async runRetentionSweep(@Req() req: any) {
        if (!this.lifecycleAutomation) {
            return { evaluatedUsers: 0, totalDispatched: 0, dispatchedByTrigger: {} };
        }
        const res = await this.lifecycleAutomation.runDailyRetentionAndSyncSweep();
        await this.adminAuditService
            ?.record({
                adminEmail: req?.admin?.email || 'admin',
                action: 'CRM_RETENTION_SWEEP_RUN',
                targetType: 'crm_template',
                targetId: 'sweep',
                details: res,
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return res;
    }

    @Get('users/search')
    searchUsers(@Query('q') q?: string) {
        return this.crmService.searchUsersForCrm(q || '');
    }

    @Get('pipeline')
    getPipeline(
        @Query('stage') stage?: string,
        @Query('search') search?: string,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        return this.crmService.getPipeline({
            stage,
            search,
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
        });
    }

    @Get('invoices')
    listInvoices(
        @Query('status') status?: string,
        @Query('search') search?: string,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        return this.crmService.listInvoices({
            status,
            search,
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
        });
    }

    @Post('invoices')
    createInvoice(@Body() body: CreateManualInvoiceDto, @Req() req: any) {
        return this.crmService.createManualInvoice(
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Post('invoices/:id/remind')
    remindInvoice(
        @Param('id') id: string,
        @Body() body: SendInvoiceReminderDto,
        @Req() req: any,
    ) {
        return this.crmService.sendInvoiceReminder(
            id,
            body || {},
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Post('invoices/:id/mark-paid')
    markInvoicePaid(
        @Param('id') id: string,
        @Body() body: MarkInvoicePaidDto,
        @Req() req: any,
    ) {
        return this.crmService.markInvoicePaid(
            id,
            body || {},
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Post('invoices/:id/cancel')
    cancelInvoice(@Param('id') id: string, @Req() req: any) {
        return this.crmService.cancelInvoice(
            id,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Post('invoices/:id/reissue')
    reissueInvoice(@Param('id') id: string, @Req() req: any) {
        return this.crmService.reissueInvoice(
            id,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Get('customers/:userId')
    getCustomer360(@Param('userId') userId: string) {
        return this.crmService.getCustomer360(userId);
    }

    @Post('customers/:userId/activities')
    addActivity(
        @Param('userId') userId: string,
        @Body() body: CreateCrmActivityDto,
        @Req() req: any,
    ) {
        return this.crmService.addCustomerActivity(
            userId,
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }
}
