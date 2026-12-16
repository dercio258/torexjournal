import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Patch,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminCompanyService } from './admin-company.service';
import { extractTrustedClientIp } from '../common/security/security.config';
import {
    CreateMonthlyLogDto,
    GenerateMonthlyPayrollDto,
    UpdateMonthlyPayoutDto,
    UpsertCompanyExpenseDto,
    UpsertCompanyMemberDto,
    UpsertProfitAllocationDto,
} from './dto/admin-company.dto';

@UseGuards(AdminAuthGuard)
@Controller('admin/company')
export class AdminCompanyController {
    constructor(private readonly companyService: AdminCompanyService) {}

    @Get('overview')
    getOverview(@Query('month') month?: string) {
        return this.companyService.getOverview(month);
    }

    @Get('members')
    listMembers() {
        return this.companyService.listMembers();
    }

    @Post('members')
    createMember(@Body() body: UpsertCompanyMemberDto, @Req() req: any) {
        return this.companyService.createMember(
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Patch('members/:id')
    updateMember(
        @Param('id') id: string,
        @Body() body: UpsertCompanyMemberDto,
        @Req() req: any,
    ) {
        return this.companyService.updateMember(
            id,
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Delete('members/:id')
    removeMember(@Param('id') id: string, @Req() req: any) {
        return this.companyService.removeMember(
            id,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Get('allocations')
    listAllocations() {
        return this.companyService.listAllocations();
    }

    @Post('allocations')
    createAllocation(@Body() body: UpsertProfitAllocationDto, @Req() req: any) {
        return this.companyService.createAllocation(
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Patch('allocations/:id')
    updateAllocation(
        @Param('id') id: string,
        @Body() body: UpsertProfitAllocationDto,
        @Req() req: any,
    ) {
        return this.companyService.updateAllocation(
            id,
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Delete('allocations/:id')
    deleteAllocation(@Param('id') id: string, @Req() req: any) {
        return this.companyService.deleteAllocation(
            id,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Get('expenses')
    listExpenses(@Query('month') month?: string) {
        return this.companyService.listExpenses(month);
    }

    @Post('expenses')
    createExpense(@Body() body: UpsertCompanyExpenseDto, @Req() req: any) {
        return this.companyService.createExpense(
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Patch('expenses/:id')
    updateExpense(
        @Param('id') id: string,
        @Body() body: UpsertCompanyExpenseDto,
        @Req() req: any,
    ) {
        return this.companyService.updateExpense(
            id,
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Delete('expenses/:id')
    deleteExpense(@Param('id') id: string, @Req() req: any) {
        return this.companyService.deleteExpense(
            id,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Get('payouts')
    listPayouts(@Query('month') month?: string) {
        return this.companyService.listMonthlyPayouts(month);
    }

    @Post('payouts/generate')
    generatePayroll(@Body() body: GenerateMonthlyPayrollDto, @Req() req: any) {
        return this.companyService.generateMonthlyPayroll(
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Patch('payouts/:id')
    updatePayout(
        @Param('id') id: string,
        @Body() body: UpdateMonthlyPayoutDto,
        @Req() req: any,
    ) {
        return this.companyService.updateMonthlyPayout(
            id,
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Get('logs')
    listMonthlyLogs(
        @Query('month') month?: string,
        @Query('category') category?: string,
    ) {
        return this.companyService.listMonthlyLogs({ month, category });
    }

    @Post('logs')
    createManualLog(@Body() body: CreateMonthlyLogDto, @Req() req: any) {
        return this.companyService.createManualMonthlyLog(
            body,
            req?.admin?.email,
            extractTrustedClientIp(req),
        );
    }

    @Delete('logs/:id')
    deleteManualLog(@Param('id') id: string) {
        return this.companyService.deleteManualMonthlyLog(id);
    }
}
