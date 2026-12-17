import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AdminMailService } from './admin-mail.service';

function makeQueryBuilderMock(rows: any[] = [], rawRows: any[] = []) {
    const qb: any = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([rows, rows.length]),
        getRawMany: jest.fn().mockResolvedValue(rawRows),
    };
    return qb;
}

describe('AdminMailService', () => {
    let inboundRepo: any;
    let trackingRepo: any;
    let broadcastRepo: any;
    let emailService: any;
    let broadcastingService: any;
    let configService: any;
    let service: AdminMailService;

    beforeEach(() => {
        inboundRepo = {
            create: jest.fn((v) => ({ id: 'inb-1', createdAt: new Date('2026-12-17T08:00:00Z'), ...v })),
            save: jest.fn(async (v) => v),
            findOne: jest.fn(),
            count: jest.fn().mockResolvedValue(0),
            createQueryBuilder: jest.fn(() => makeQueryBuilderMock()),
        };
        trackingRepo = {
            count: jest.fn().mockResolvedValue(0),
            find: jest.fn().mockResolvedValue([]),
            createQueryBuilder: jest.fn(() => makeQueryBuilderMock()),
        };
        broadcastRepo = {
            find: jest.fn().mockResolvedValue([]),
            delete: jest.fn().mockResolvedValue({ affected: 1 }),
        };
        emailService = {
            sendEmail: jest.fn().mockResolvedValue(true),
        };
        broadcastingService = {
            createBroadcast: jest.fn(),
            executeBroadcast: jest.fn(),
            deleteBroadcast: jest.fn().mockResolvedValue({ success: true, id: 'camp-1' }),
        };
        configService = {
            get: jest.fn((key: string) =>
                key === 'INBOUND_EMAIL_WEBHOOK_SECRET' ? 'super-secret-token' : undefined,
            ),
        };

        service = new AdminMailService(
            inboundRepo,
            trackingRepo,
            broadcastRepo,
            emailService,
            broadcastingService,
            configService,
        );
    });

    it('persists public contact submissions into INBOX and rejects short messages', async () => {
        await expect(
            service.receivePublicContact({
                name: 'João',
                email: 'joao@torex.com',
                message: 'curta',
            }),
        ).rejects.toThrow(BadRequestException);

        const res = await service.receivePublicContact({
            name: 'João Trader',
            email: 'JOAO@TOREX.COM',
            topic: 'Suporte MT5',
            message: 'Preciso de ajuda para ligar o terminal MT5 ao meu diário.',
            locale: 'pt',
            ip: '127.0.0.1',
        });

        expect(res).toEqual({
            ok: true,
            id: 'inb-1',
            receivedAt: new Date('2026-12-17T08:00:00Z'),
        });
        expect(inboundRepo.create).toHaveBeenCalledWith(
            expect.objectContaining({
                fromName: 'João Trader',
                fromEmail: 'joao@torex.com',
                topic: 'Suporte MT5',
                source: 'CONTACT_FORM',
                folder: 'INBOX',
                isRead: false,
            }),
        );
        expect(inboundRepo.save).toHaveBeenCalled();
    });

    it('validates webhook secret on receiveInboundWebhook and parses sender header', async () => {
        await expect(
            service.receiveInboundWebhook(
                { from: 'Ana <ana@broker.com>', subject: 'Parceria', text: 'Olá equipa' },
                'wrong-secret',
            ),
        ).rejects.toThrow(ForbiddenException);

        const res = await service.receiveInboundWebhook(
            {
                from: '"Ana Silva" <ana@broker.com>',
                to: 'info@torexjournal.com',
                subject: 'Integração Corretagem',
                text: 'Gostaríamos de listar a nossa corretora.',
            },
            'super-secret-token',
        );

        expect(res).toEqual({ ok: true, id: 'inb-1' });
        expect(inboundRepo.create).toHaveBeenCalledWith(
            expect.objectContaining({
                fromName: 'Ana Silva',
                fromEmail: 'ana@broker.com',
                subject: 'Integração Corretagem',
                source: 'INBOUND_WEBHOOK',
            }),
        );
    });

    it('sends SMTP reply and records thread metadata on replyToInboxMessage', async () => {
        inboundRepo.findOne.mockResolvedValueOnce(null);
        await expect(
            service.replyToInboxMessage('missing', { message: 'Resposta' }),
        ).rejects.toThrow(NotFoundException);

        inboundRepo.findOne.mockResolvedValueOnce({
            id: 'inb-9',
            fromEmail: 'cliente@torex.com',
            subject: 'Dúvida Faturação',
            bodyText: 'Quando renova o meu plano?',
            isRead: false,
            replyCount: 0,
            metadata: { locale: 'pt' },
        });

        const updated = await service.replyToInboxMessage('inb-9', {
            message: 'O seu plano renova no dia 20.',
            adminEmail: 'ceo@torexjournal.com',
        });

        expect(emailService.sendEmail).toHaveBeenCalledWith(
            'cliente@torex.com',
            'Re: Dúvida Faturação',
            'O seu plano renova no dia 20.',
            expect.stringContaining('Quando renova o meu plano?'),
            expect.objectContaining({
                templateName: 'ADMIN_INBOX_REPLY',
                channelClass: 'transactional',
                throwOnError: true,
            }),
        );
        expect(updated.isRead).toBe(true);
        expect(updated.replyCount).toBe(1);
        expect(updated.repliedBy).toBe('ceo@torexjournal.com');
        expect(updated.metadata.replies).toHaveLength(1);
    });

    it('maps sent tracking logs statuses (CLICKED, OPENED, SENT)', async () => {
        const listQb = makeQueryBuilderMock([
            {
                id: 's1',
                recipientEmail: 'a@torex.com',
                subject: 'Bem-vindo',
                template: 'WELCOME',
                broadcastId: null,
                utmCampaign: null,
                sentAt: '2026-12-17T07:00:00Z',
                openedAt: '2026-12-17T07:05:00Z',
                openCount: 1,
                firstClickedAt: '2026-12-17T07:06:00Z',
                clickCount: 1,
            },
            {
                id: 's2',
                recipientEmail: 'b@torex.com',
                subject: 'Retenção 7d',
                template: 'RETENTION_7D',
                broadcastId: null,
                utmCampaign: null,
                sentAt: '2026-12-17T06:00:00Z',
                openedAt: '2026-12-17T06:10:00Z',
                openCount: 2,
                firstClickedAt: null,
                clickCount: 0,
            },
            {
                id: 's3',
                recipientEmail: 'c@torex.com',
                subject: 'Aviso',
                template: 'SYSTEM_ALERT',
                broadcastId: null,
                utmCampaign: null,
                sentAt: '2026-12-17T05:00:00Z',
                openedAt: null,
                openCount: 0,
                firstClickedAt: null,
                clickCount: 0,
            },
        ]);
        const tplQb = makeQueryBuilderMock([], [{ template: 'WELCOME' }, { template: 'RETENTION_7D' }]);
        trackingRepo.createQueryBuilder
            .mockReturnValueOnce(listQb)
            .mockReturnValueOnce(tplQb);

        const res = await service.listSent({ status: 'ALL', template: 'ALL' });

        expect(res.total).toBe(3);
        expect(res.items.map((i) => i.status)).toEqual(['CLICKED', 'OPENED', 'SENT']);
        expect(res.templates).toEqual(['WELCOME', 'RETENTION_7D']);
    });

    it('aggregates open and click rates per campaign in listCampaigns', async () => {
        broadcastRepo.find.mockResolvedValueOnce([
            {
                id: 'camp-1',
                title: 'Release Backtest IA',
                message: 'Experimente agora o novo motor de backtesting.',
                category: 'all',
                channels: ['email', 'in_app'],
                status: 'sent',
            },
        ]);
        const metricsQb = makeQueryBuilderMock([], [
            { broadcastId: 'camp-1', sentCount: 20, openedCount: 10, clickedCount: 5 },
        ]);
        trackingRepo.createQueryBuilder.mockReturnValueOnce(metricsQb);

        const res = await service.listCampaigns();
        expect(res.campaigns).toHaveLength(1);
        expect(res.campaigns[0]).toMatchObject({
            id: 'camp-1',
            sentCount: 20,
            openedCount: 10,
            clickedCount: 5,
            openRatePct: 50,
            clickRatePct: 25,
        });
    });
});
