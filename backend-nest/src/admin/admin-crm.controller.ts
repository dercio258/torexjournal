import {
    Body,
    Controller,
    Get,
    Param,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminCrmService } from './admin-crm.service';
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
    constructor(private readonly crmService: AdminCrmService) {}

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
