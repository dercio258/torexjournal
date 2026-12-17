import {
    Body,
    Controller,
    Delete,
    Get,
    Headers,
    Optional,
    Param,
    Patch,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminAuditService } from './admin-audit.service';
import { AdminMailService } from './admin-mail.service';
import { extractTrustedClientIp } from '../common/security/security.config';

@UseGuards(AdminAuthGuard)
@Controller('admin/mail')
export class AdminMailController {
    constructor(
        private readonly mailService: AdminMailService,
        @Optional() private readonly adminAuditService?: AdminAuditService,
    ) {}

    @Get('overview')
    getOverview(@Query('days') days?: string) {
        return this.mailService.getOverview(days ? Number(days) : 14);
    }

    @Get('inbox')
    listInbox(
        @Query('folder') folder?: string,
        @Query('unreadOnly') unreadOnly?: string,
        @Query('starredOnly') starredOnly?: string,
        @Query('search') search?: string,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        return this.mailService.listInbox({
            folder,
            unreadOnly: unreadOnly === 'true' || unreadOnly === '1',
            starredOnly: starredOnly === 'true' || starredOnly === '1',
            search,
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
        });
    }

    @Patch('inbox/:id')
    updateInboxMessage(
        @Param('id') id: string,
        @Body() body: { isRead?: boolean; isStarred?: boolean; folder?: string },
    ) {
        return this.mailService.updateInboxMessage(id, body || {});
    }

    @Post('inbox/:id/reply')
    async replyToInboxMessage(
        @Param('id') id: string,
        @Body() body: { subject?: string; message: string },
        @Req() req: any,
    ) {
        const res = await this.mailService.replyToInboxMessage(id, {
            subject: body?.subject,
            message: body?.message,
            adminEmail: req?.admin?.email,
        });
        await this.adminAuditService
            ?.record({
                adminEmail: req?.admin?.email || 'admin',
                action: 'ADMIN_MAIL_REPLY',
                targetType: 'admin_inbound_email',
                targetId: id,
                details: { to: res.fromEmail, subject: res.subject },
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return res;
    }

    @Post('send')
    async sendDirectEmail(
        @Body() body: { to: string; subject: string; message: string },
        @Req() req: any,
    ) {
        const res = await this.mailService.sendDirectEmail({
            to: body?.to,
            subject: body?.subject,
            message: body?.message,
            adminEmail: req?.admin?.email,
        });
        await this.adminAuditService
            ?.record({
                adminEmail: req?.admin?.email || 'admin',
                action: 'ADMIN_MAIL_SEND',
                targetType: 'email',
                targetId: res.to,
                details: { subject: res.subject },
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return res;
    }

    @Get('sent')
    listSent(
        @Query('search') search?: string,
        @Query('template') template?: string,
        @Query('status') status?: string,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        return this.mailService.listSent({
            search,
            template,
            status,
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
        });
    }

    @Get('campaigns')
    listCampaigns() {
        return this.mailService.listCampaigns();
    }

    @Post('campaigns')
    async createCampaign(@Body() body: Record<string, any>, @Req() req: any) {
        const res = await this.mailService.createCampaign(body || {});
        await this.adminAuditService
            ?.record({
                adminEmail: req?.admin?.email || 'admin',
                action: 'ADMIN_CAMPAIGN_CREATED',
                targetType: 'broadcast_notification',
                targetId: res?.id || null,
                details: { title: res?.title, channels: res?.channels },
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return res;
    }

    @Post('campaigns/:id/send')
    async sendCampaignNow(@Param('id') id: string, @Req() req: any) {
        const res = await this.mailService.sendCampaignNow(id);
        await this.adminAuditService
            ?.record({
                adminEmail: req?.admin?.email || 'admin',
                action: 'ADMIN_CAMPAIGN_SENT',
                targetType: 'broadcast_notification',
                targetId: id,
                details: res,
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return res;
    }

    @Delete('campaigns/:id')
    async deleteCampaign(@Param('id') id: string, @Req() req: any) {
        const res = await this.mailService.deleteCampaign(id);
        await this.adminAuditService
            ?.record({
                adminEmail: req?.admin?.email || 'admin',
                action: 'ADMIN_CAMPAIGN_DELETED',
                targetType: 'broadcast_notification',
                targetId: id,
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return res;
    }
}

@Controller('public')
export class PublicContactController {
    constructor(private readonly mailService: AdminMailService) {}

    @Throttle({ default: { limit: 6, ttl: 60000 } })
    @Post('contact')
    receivePublicContact(
        @Body()
        body: {
            name?: string;
            email?: string;
            topic?: string;
            message?: string;
            locale?: string;
        },
        @Req() req: any,
    ) {
        return this.mailService.receivePublicContact({
            ...body,
            ip: extractTrustedClientIp(req),
        });
    }

    @Post('inbound-email')
    receiveInboundWebhook(
        @Body() body: Record<string, any>,
        @Headers('x-inbound-secret') headerSecret?: string,
        @Query('secret') querySecret?: string,
    ) {
        return this.mailService.receiveInboundWebhook(
            body || {},
            headerSecret || querySecret,
        );
    }
}
