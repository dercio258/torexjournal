import {
    BadRequestException,
    Body,
    Controller,
    Delete,
    Get,
    Optional,
    Param,
    Patch,
    Post,
    Put,
    Query,
    Req,
    Res,
    UseGuards,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { AdminAuditService } from '../admin/admin-audit.service';
import { AdminAuthGuard } from '../admin/admin-auth.guard';
import { AdminMailService } from '../admin/admin-mail.service';
import { extractTrustedClientIp } from '../common/security/security.config';
import { EmailSuppressionService } from '../email/email-suppression.service';
import {
    EmailSuppressionReason,
    EmailSuppressionScope,
} from './entities/email-suppression.entity';
import { MailAccountCategory } from './entities/mail-account.entity';
import { MailPermissionRole } from './entities/mail-account-permission.entity';
import { MailThreadFolder, MailThreadStatus } from './entities/mail-thread.entity';
import { ImapSyncService } from './imap-sync.service';
import { MailAccountsService } from './mail-accounts.service';
import { MailCenterService } from './mail-center.service';
import { MAX_MAIL_ATTACHMENTS_TOTAL_BYTES } from './mail-center.util';
import { MailSmtpService } from './mail-smtp.service';

@UseGuards(AdminAuthGuard)
@Controller('admin/mail')
export class MailCenterController {
    constructor(
        private readonly mailAccountsService: MailAccountsService,
        private readonly mailCenterService: MailCenterService,
        private readonly imapSyncService: ImapSyncService,
        private readonly mailSmtpService: MailSmtpService,
        @Optional() private readonly suppressionService?: EmailSuppressionService,
        @Optional() private readonly legacyMailService?: AdminMailService,
        @Optional() private readonly adminAuditService?: AdminAuditService,
    ) {}

    private actorFromReq(req: any) {
        return {
            email: String(req?.admin?.email || '').trim().toLowerCase(),
            adminType: String(req?.admin?.adminType || 'AUDITOR'),
        };
    }

    @Get('overview')
    async getOverview(@Req() req: any, @Query('days') days?: string) {
        const actor = this.actorFromReq(req);
        const [modern, legacy] = await Promise.all([
            this.mailCenterService.getOverview(actor),
            this.legacyMailService
                ? this.legacyMailService.getOverview(days ? Number(days) : 30).catch(() => null)
                : Promise.resolve(null),
        ]);
        return {
            ...(legacy || {}),
            ...modern,
            inboxUnread:
                Number(modern.myBoxesUnread || 0) +
                Number(modern.sharedInboxUnread || 0) +
                Number(legacy?.inboxUnread || 0),
        };
    }

    // --- Accounts & RBAC ---

    @Get('accounts')
    listAccounts(@Req() req: any) {
        return this.mailAccountsService.getAccessibleAccounts(this.actorFromReq(req));
    }

    @Patch('accounts/:id')
    async updateAccount(
        @Param('id') id: string,
        @Body() body: Record<string, any>,
        @Req() req: any,
    ) {
        const actor = this.actorFromReq(req);
        const updated = await this.mailAccountsService.updateAccountConfig(actor, id, body || {});
        this.mailSmtpService.invalidateAccountTransporter(id);
        await this.adminAuditService
            ?.record({
                adminEmail: actor.email,
                action: 'MAIL_ACCOUNT_UPDATED',
                targetType: 'mail_account',
                targetId: id,
                details: {
                    address: updated.address,
                    passwordChanged: Boolean(body?.imapPassword || body?.smtpPassword),
                },
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return updated;
    }

    @Post('sync-all')
    async syncAllAccessible(@Req() req: any) {
        const accounts = await this.mailAccountsService.getAccessibleAccounts(
            this.actorFromReq(req),
        );
        return this.imapSyncService.syncAccessibleAccounts(accounts.map((a) => a.id));
    }

    @Post('accounts/:id/sync')
    async syncAccount(@Param('id') id: string, @Req() req: any) {
        const account = await this.mailAccountsService.assertAccountAccess(
            this.actorFromReq(req),
            id,
            'read',
        );
        if (!account.canReceiveImap) {
            throw new BadRequestException(`A caixa ${account.address} não recebe IMAP.`);
        }
        return this.imapSyncService.syncAccount(account);
    }

    @Post('accounts/:id/test')
    async testAccountConnections(@Param('id') id: string, @Req() req: any) {
        const account = await this.mailAccountsService.assertAccountAccess(
            this.actorFromReq(req),
            id,
            'manage',
        );
        const [imap, smtp] = await Promise.all([
            account.canReceiveImap
                ? this.imapSyncService.testConnection(account)
                : Promise.resolve({ ok: true, detail: 'IMAP desativado (envio apenas).' }),
            account.canSendSmtp
                ? this.mailSmtpService.testConnection(account)
                : Promise.resolve({ ok: true, detail: 'SMTP desativado (receção apenas).' }),
        ]);
        return { address: account.address, imap, smtp };
    }

    @Get('accounts/:id/permissions')
    listPermissions(@Param('id') id: string, @Req() req: any) {
        return this.mailAccountsService.listPermissions(this.actorFromReq(req), id);
    }

    @Put('accounts/:id/permissions')
    async upsertPermission(
        @Param('id') id: string,
        @Body()
        body: {
            adminEmail: string;
            role: MailPermissionRole;
            canRead?: boolean;
            canSend?: boolean;
            canAssign?: boolean;
            canManage?: boolean;
        },
        @Req() req: any,
    ) {
        const actor = this.actorFromReq(req);
        const saved = await this.mailAccountsService.upsertPermission(actor, id, body);
        await this.adminAuditService
            ?.record({
                adminEmail: actor.email,
                action: 'MAIL_PERMISSION_UPSERT',
                targetType: 'mail_account_permission',
                targetId: saved.id,
                details: { accountId: id, targetEmail: saved.adminEmail, role: saved.role },
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return saved;
    }

    @Delete('accounts/:id/permissions/:permId')
    deletePermission(
        @Param('id') id: string,
        @Param('permId') permId: string,
        @Req() req: any,
    ) {
        return this.mailAccountsService.deletePermission(this.actorFromReq(req), id, permId);
    }

    // --- Threads & Messages ---

    @Get('threads')
    listThreads(
        @Req() req: any,
        @Query('accountId') accountId?: string,
        @Query('category') category?: MailAccountCategory,
        @Query('folder') folder?: MailThreadFolder | 'ALL',
        @Query('status') status?: MailThreadStatus | 'ALL',
        @Query('assignedToEmail') assignedToEmail?: string,
        @Query('unreadOnly') unreadOnly?: string,
        @Query('starredOnly') starredOnly?: string,
        @Query('search') search?: string,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        return this.mailCenterService.listThreads(this.actorFromReq(req), {
            accountId,
            category,
            folder,
            status,
            assignedToEmail,
            unreadOnly: unreadOnly === 'true' || unreadOnly === '1',
            starredOnly: starredOnly === 'true' || starredOnly === '1',
            search,
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
        });
    }

    @Get('threads/:id')
    getThreadDetail(@Param('id') id: string, @Req() req: any) {
        return this.mailCenterService.getThreadDetail(this.actorFromReq(req), id);
    }

    @Patch('threads/:id')
    updateThread(
        @Param('id') id: string,
        @Body()
        body: {
            status?: MailThreadStatus;
            assignedToEmail?: string | null;
            folder?: MailThreadFolder;
            isStarred?: boolean;
            isRead?: boolean;
            tags?: string[];
        },
        @Req() req: any,
    ) {
        return this.mailCenterService.updateThread(this.actorFromReq(req), id, body || {});
    }

    @Post('messages/send')
    async sendMessage(@Body() body: Record<string, any>, @Req() req: any) {
        const actor = this.actorFromReq(req);
        const res = await this.mailCenterService.sendMessage(actor, {
            mode: body?.mode || 'NEW',
            accountId: body?.accountId,
            threadId: body?.threadId,
            replyToMessageId: body?.replyToMessageId,
            to: body?.to,
            cc: body?.cc,
            bcc: body?.bcc,
            subject: body?.subject,
            bodyText: body?.bodyText || '',
            bodyHtml: body?.bodyHtml,
            stagedAttachmentIds: body?.stagedAttachmentIds,
            forwardAttachmentIds: body?.forwardAttachmentIds,
        });
        await this.adminAuditService
            ?.record({
                adminEmail: actor.email,
                action: 'MAIL_MESSAGE_SENT',
                targetType: 'mail_message',
                targetId: res.messageId,
                details: { mode: body?.mode || 'NEW', accountId: body?.accountId },
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return res;
    }

    // --- Attachments (RBAC-protected, max 25 MB) ---

    @Post('attachments/upload')
    async uploadAttachment(@Req() req: any) {
        if (typeof req.isMultipart !== 'function' || !req.isMultipart()) {
            throw new BadRequestException('Requisição deve ser multipart/form-data.');
        }

        let accountId = '';
        let fileData: { filename: string; mimeType: string; buffer: Buffer } | null = null;

        const parts = req.parts();
        for await (const part of parts) {
            if (part.file) {
                const chunks: Buffer[] = [];
                let total = 0;
                for await (const chunk of part.file) {
                    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
                    total += buf.length;
                    if (total > MAX_MAIL_ATTACHMENTS_TOTAL_BYTES) {
                        part.file.resume();
                        throw new BadRequestException('Anexo excede o limite máximo de 25 MB.');
                    }
                    chunks.push(buf);
                }
                fileData = {
                    filename: part.filename || 'attachment.bin',
                    mimeType: part.mimetype || 'application/octet-stream',
                    buffer: Buffer.concat(chunks, total),
                };
            } else if (part.fieldname === 'accountId') {
                accountId = String(part.value || '').trim();
            }
        }

        if (!accountId) {
            throw new BadRequestException('Informe accountId para anexar o ficheiro.');
        }
        if (!fileData || fileData.buffer.length === 0) {
            throw new BadRequestException('Nenhum ficheiro enviado.');
        }

        return this.mailCenterService.stageAttachment(this.actorFromReq(req), accountId, fileData);
    }

    @Get('attachments/:id/download')
    async downloadAttachment(
        @Param('id') id: string,
        @Req() req: any,
        @Res() reply: FastifyReply,
    ) {
        const file = await this.mailCenterService.downloadAttachment(this.actorFromReq(req), id);
        const disposition = file.isInline ? 'inline' : 'attachment';
        const encodedName = encodeURIComponent(file.filename);
        reply
            .header('Content-Type', file.mimeType)
            .header(
                'Content-Disposition',
                `${disposition}; filename="${file.filename.replace(/"/g, '')}"; filename*=UTF-8''${encodedName}`,
            )
            .header('Content-Length', String(file.size))
            .header('X-Content-Type-Options', 'nosniff')
            .header('Cache-Control', 'private, no-store')
            .send(file.buffer);
    }

    // --- Quick Replies ---

    @Get('quick-replies')
    listQuickReplies(@Req() req: any) {
        return this.mailCenterService.listQuickReplies(this.actorFromReq(req));
    }

    @Post('quick-replies')
    createQuickReply(
        @Body()
        body: { title: string; shortcut?: string; category?: string; body: string; accountId?: string | null },
        @Req() req: any,
    ) {
        return this.mailCenterService.createQuickReply(this.actorFromReq(req), body || ({} as any));
    }

    @Delete('quick-replies/:id')
    deleteQuickReply(@Param('id') id: string) {
        return this.mailCenterService.deleteQuickReply(id);
    }

    // --- Masked Auth / System Logs & Queues ---

    @Get('logs')
    listSystemLogs(
        @Req() req: any,
        @Query('category') category?: string,
        @Query('status') status?: string,
        @Query('search') search?: string,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        return this.mailCenterService.listSystemLogs(this.actorFromReq(req), {
            category,
            status,
            search,
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
        });
    }

    // --- Email Suppression List ---

    @Get('suppressions')
    listSuppressions(
        @Query('search') search?: string,
        @Query('reason') reason?: string,
        @Query('activeOnly') activeOnly?: string,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        if (!this.suppressionService) {
            return { items: [], total: 0, page: 1, limit: 25 };
        }
        return this.suppressionService.list({
            search,
            reason,
            activeOnly: activeOnly !== 'false' && activeOnly !== '0',
            page: page ? Number(page) : undefined,
            limit: limit ? Number(limit) : undefined,
        });
    }

    @Post('suppressions')
    async addSuppression(
        @Body()
        body: {
            email: string;
            reason?: EmailSuppressionReason;
            scope?: EmailSuppressionScope;
            diagnosticMessage?: string;
        },
        @Req() req: any,
    ) {
        if (!this.suppressionService) {
            throw new BadRequestException('Serviço de supressão indisponível.');
        }
        const actor = this.actorFromReq(req);
        const email = String(body?.email || '').trim().toLowerCase();
        if (!email || !email.includes('@')) {
            throw new BadRequestException('E-mail inválido.');
        }
        return this.suppressionService.recordSuppression({
            email,
            reason: body?.reason || 'MANUAL_BLOCK',
            scope: body?.scope || 'ALL',
            source: 'ADMIN_MANUAL',
            diagnosticMessage: body?.diagnosticMessage || null,
            createdBy: actor.email,
        });
    }

    @Delete('suppressions/:id')
    removeSuppression(@Param('id') id: string) {
        if (!this.suppressionService) {
            throw new BadRequestException('Serviço de supressão indisponível.');
        }
        return this.suppressionService.deactivateById(id);
    }

    // --- Backward-Compatible Legacy Endpoints (Campaigns / Tracking Logs / Contact Inbox) ---

    @Get('inbox')
    listLegacyInbox(@Query() query: Record<string, string>) {
        if (!this.legacyMailService) return { items: [], total: 0, unreadCount: 0, page: 1, limit: 25 };
        return this.legacyMailService.listInbox({
            folder: query.folder,
            unreadOnly: query.unreadOnly === 'true' || query.unreadOnly === '1',
            starredOnly: query.starredOnly === 'true' || query.starredOnly === '1',
            search: query.search,
            page: query.page ? Number(query.page) : undefined,
            limit: query.limit ? Number(query.limit) : undefined,
        });
    }

    @Patch('inbox/:id')
    updateLegacyInbox(
        @Param('id') id: string,
        @Body() body: { isRead?: boolean; isStarred?: boolean; folder?: string },
    ) {
        if (!this.legacyMailService) throw new BadRequestException('Serviço indisponível.');
        return this.legacyMailService.updateInboxMessage(id, body || {});
    }

    @Post('inbox/:id/reply')
    replyLegacyInbox(
        @Param('id') id: string,
        @Body() body: { subject?: string; message: string },
        @Req() req: any,
    ) {
        if (!this.legacyMailService) throw new BadRequestException('Serviço indisponível.');
        return this.legacyMailService.replyToInboxMessage(id, {
            subject: body?.subject,
            message: body?.message,
            adminEmail: req?.admin?.email,
        });
    }

    @Post('send')
    sendLegacyDirect(
        @Body() body: { to: string; subject: string; message: string },
        @Req() req: any,
    ) {
        if (!this.legacyMailService) throw new BadRequestException('Serviço indisponível.');
        return this.legacyMailService.sendDirectEmail({
            to: body?.to,
            subject: body?.subject,
            message: body?.message,
            adminEmail: req?.admin?.email,
        });
    }

    @Get('sent')
    listSent(@Query() query: Record<string, string>) {
        if (!this.legacyMailService) return { items: [], total: 0, page: 1, limit: 25, templates: [] };
        return this.legacyMailService.listSent({
            search: query.search,
            template: query.template,
            status: query.status,
            page: query.page ? Number(query.page) : undefined,
            limit: query.limit ? Number(query.limit) : undefined,
        });
    }

    @Get('campaigns')
    listCampaigns() {
        if (!this.legacyMailService) return { campaigns: [] };
        return this.legacyMailService.listCampaigns();
    }

    @Post('campaigns')
    createCampaign(@Body() body: Record<string, any>) {
        if (!this.legacyMailService) throw new BadRequestException('Serviço indisponível.');
        return this.legacyMailService.createCampaign(body || {});
    }

    @Post('campaigns/:id/send')
    sendCampaignNow(@Param('id') id: string) {
        if (!this.legacyMailService) throw new BadRequestException('Serviço indisponível.');
        return this.legacyMailService.sendCampaignNow(id);
    }

    @Delete('campaigns/:id')
    deleteCampaign(@Param('id') id: string) {
        if (!this.legacyMailService) throw new BadRequestException('Serviço indisponível.');
        return this.legacyMailService.deleteCampaign(id);
    }
}
