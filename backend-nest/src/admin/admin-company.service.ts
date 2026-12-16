import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
    OnModuleInit,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExchangeRateService } from '../payment/exchange-rate.service';
import { CompanyMemberEntity } from './entities/company-member.entity';
import { CompanyProfitAllocationEntity } from './entities/company-profit-allocation.entity';
import { CompanyExpenseEntity } from './entities/company-expense.entity';
import { CompanyMonthlyPayoutEntity } from './entities/company-monthly-payout.entity';
import { CompanyMonthlyLogEntity } from './entities/company-monthly-log.entity';
import { FinanceMonthlySettingEntity } from './entities/finance-monthly-setting.entity';
import { AdminFinanceService } from './admin-finance.service';
import { AdminAuditService } from './admin-audit.service';
import {
    CreateMonthlyLogDto,
    GenerateMonthlyPayrollDto,
    UpdateMonthlyPayoutDto,
    UpsertCompanyExpenseDto,
    UpsertCompanyMemberDto,
    UpsertProfitAllocationDto,
} from './dto/admin-company.dto';

const round2 = (n: number) => Number((Number.isFinite(n) ? n : 0).toFixed(2));

export function getCurrentMonthKey(): string {
    const now = new Date();
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function computeCompanyWaterfallAndSplits(input: {
    grossRevenueUsd: number;
    gatewayFeePercent: number;
    expensesUsd: number;
    members: Array<{
        id: string;
        name: string;
        memberType: string;
        roleTitle: string;
        department?: string | null;
        fixedSalaryUsd: number;
        profitSharePercent: number;
        shareBase: string;
        payoutDay: number;
        preferredCurrency: string;
        isActive: boolean;
    }>;
    allocations: Array<{
        id: string;
        name: string;
        category: string;
        percentage: number;
        calculationBase: string;
        color: string;
        isActive: boolean;
    }>;
    rates: Record<string, number>;
}) {
    const grossRevenueUsd = round2(Math.max(0, input.grossRevenueUsd));
    const feePct = Math.max(0, Math.min(30, input.gatewayFeePercent || 0));
    const gatewayFeesUsd = round2(grossRevenueUsd * (feePct / 100));
    const operatingExpensesUsd = round2(Math.max(0, input.expensesUsd));

    const activeMembers = input.members.filter((m) => m.isActive);
    const totalFixedSalariesUsd = round2(
        activeMembers.reduce((sum, m) => sum + Math.max(0, Number(m.fixedSalaryUsd || 0)), 0),
    );

    const netProfitUsd = round2(
        Math.max(0, grossRevenueUsd - gatewayFeesUsd - operatingExpensesUsd - totalFixedSalariesUsd),
    );
    const rawOperatingResultUsd = round2(
        grossRevenueUsd - gatewayFeesUsd - operatingExpensesUsd - totalFixedSalariesUsd,
    );

    const activeAllocations = input.allocations.filter((a) => a.isActive);
    const computedAllocations = activeAllocations.map((a) => {
        const pct = Math.max(0, Math.min(100, Number(a.percentage || 0)));
        const baseAmt =
            a.calculationBase === 'GROSS_REVENUE' ? grossRevenueUsd : netProfitUsd;
        const amountUsd = round2(baseAmt * (pct / 100));
        return {
            ...a,
            percentage: pct,
            amountUsd,
        };
    });

    const partnerPoolAlloc = computedAllocations
        .filter((a) => a.category === 'PARTNER_POOL')
        .reduce((sum, a) => sum + a.amountUsd, 0);

    // If no explicit PARTNER_POOL bucket exists, fall back to netProfitUsd
    const hasPartnerPoolBucket = computedAllocations.some(
        (a) => a.category === 'PARTNER_POOL',
    );
    const partnerPoolUsd = round2(
        hasPartnerPoolBucket ? partnerPoolAlloc : netProfitUsd,
    );

    const computedMembers = activeMembers.map((m) => {
        const fixedUsd = round2(Math.max(0, Number(m.fixedSalaryUsd || 0)));
        const pct = Math.max(0, Math.min(100, Number(m.profitSharePercent || 0)));
        let baseUsd = netProfitUsd;
        if (m.shareBase === 'GROSS_REVENUE') baseUsd = grossRevenueUsd;
        else if (m.shareBase === 'PARTNER_POOL') baseUsd = partnerPoolUsd;

        const shareAmountUsd = round2(baseUsd * (pct / 100));
        const totalUsd = round2(fixedUsd + shareAmountUsd);
        const currency = String(m.preferredCurrency || 'USD').toUpperCase();
        const fxRate = currency === 'USD' ? 1 : Number(input.rates[currency] || 1);
        const totalLocal = round2(totalUsd * fxRate);

        return {
            ...m,
            fixedSalaryUsd: fixedUsd,
            profitSharePercent: pct,
            shareAmountUsd,
            totalUsd,
            preferredCurrency: currency,
            fxRate,
            totalLocal,
        };
    });

    const totalMemberSharesUsd = round2(
        computedMembers.reduce((s, m) => s + m.shareAmountUsd, 0),
    );
    const totalTeamPayrollUsd = round2(totalFixedSalariesUsd + totalMemberSharesUsd);

    return {
        waterfall: {
            grossRevenueUsd,
            gatewayFeePercent: feePct,
            gatewayFeesUsd,
            operatingExpensesUsd,
            totalFixedSalariesUsd,
            netProfitUsd,
            rawOperatingResultUsd,
            partnerPoolUsd,
            totalMemberSharesUsd,
            totalTeamPayrollUsd,
        },
        allocations: computedAllocations,
        members: computedMembers,
    };
}

@Injectable()
export class AdminCompanyService implements OnModuleInit {
    private readonly logger = new Logger(AdminCompanyService.name);

    constructor(
        @InjectRepository(CompanyMemberEntity)
        private readonly memberRepo: Repository<CompanyMemberEntity>,
        @InjectRepository(CompanyProfitAllocationEntity)
        private readonly allocationRepo: Repository<CompanyProfitAllocationEntity>,
        @InjectRepository(CompanyExpenseEntity)
        private readonly expenseRepo: Repository<CompanyExpenseEntity>,
        @InjectRepository(CompanyMonthlyPayoutEntity)
        private readonly payoutRepo: Repository<CompanyMonthlyPayoutEntity>,
        @InjectRepository(CompanyMonthlyLogEntity)
        private readonly logRepo: Repository<CompanyMonthlyLogEntity>,
        @InjectRepository(FinanceMonthlySettingEntity)
        private readonly settingRepo: Repository<FinanceMonthlySettingEntity>,
        private readonly exchangeRateService: ExchangeRateService,
        private readonly financeService: AdminFinanceService,
        @Optional() private readonly adminAuditService?: AdminAuditService,
    ) {}

    async onModuleInit() {
        try {
            await this.memberRepo.manager.query(`
                CREATE TABLE IF NOT EXISTS "company_members" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "name" character varying(140) NOT NULL,
                    "email" character varying(180),
                    "phone" character varying(40),
                    "member_type" character varying(24) NOT NULL DEFAULT 'EMPLOYEE',
                    "role_title" character varying(120) NOT NULL,
                    "department" character varying(80),
                    "fixed_salary_usd" numeric(12,2) NOT NULL DEFAULT 0,
                    "profit_share_percent" numeric(6,2) NOT NULL DEFAULT 0,
                    "share_base" character varying(24) NOT NULL DEFAULT 'NET_PROFIT',
                    "payout_day" integer NOT NULL DEFAULT 5,
                    "preferred_currency" character varying(10) NOT NULL DEFAULT 'USD',
                    "payment_method_label" character varying(80),
                    "payment_details" character varying(255),
                    "is_active" boolean NOT NULL DEFAULT true,
                    "joined_at" date,
                    "notes" text,
                    "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                    "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                    CONSTRAINT "PK_company_members" PRIMARY KEY ("id")
                )
            `);
            await this.allocationRepo.manager.query(`
                CREATE TABLE IF NOT EXISTS "company_profit_allocations" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "name" character varying(120) NOT NULL,
                    "category" character varying(32) NOT NULL DEFAULT 'RESERVE',
                    "percentage" numeric(6,2) NOT NULL DEFAULT 0,
                    "calculation_base" character varying(24) NOT NULL DEFAULT 'NET_PROFIT',
                    "color" character varying(24) NOT NULL DEFAULT '#10b981',
                    "description" character varying(255),
                    "is_active" boolean NOT NULL DEFAULT true,
                    "sort_order" integer NOT NULL DEFAULT 0,
                    "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                    "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                    CONSTRAINT "PK_company_profit_allocations" PRIMARY KEY ("id")
                )
            `);
            await this.expenseRepo.manager.query(`
                CREATE TABLE IF NOT EXISTS "company_expenses" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "title" character varying(160) NOT NULL,
                    "category" character varying(40) NOT NULL DEFAULT 'INFRASTRUCTURE',
                    "amount_usd" numeric(12,2) NOT NULL,
                    "recurrence" character varying(16) NOT NULL DEFAULT 'MONTHLY',
                    "month_key" character varying(7),
                    "due_day" integer NOT NULL DEFAULT 10,
                    "status" character varying(16) NOT NULL DEFAULT 'PLANNED',
                    "notes" text,
                    "is_active" boolean NOT NULL DEFAULT true,
                    "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                    "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                    CONSTRAINT "PK_company_expenses" PRIMARY KEY ("id")
                )
            `);
            await this.payoutRepo.manager.query(`
                CREATE TABLE IF NOT EXISTS "company_monthly_payouts" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "month_key" character varying(7) NOT NULL,
                    "member_id" uuid NOT NULL,
                    "member_name" character varying(140) NOT NULL,
                    "member_type" character varying(24) NOT NULL,
                    "role_title" character varying(120) NOT NULL,
                    "base_revenue_usd" numeric(12,2) NOT NULL DEFAULT 0,
                    "net_profit_usd" numeric(12,2) NOT NULL DEFAULT 0,
                    "fixed_salary_usd" numeric(12,2) NOT NULL DEFAULT 0,
                    "percentage_applied" numeric(6,2) NOT NULL DEFAULT 0,
                    "share_base" character varying(24) NOT NULL DEFAULT 'NET_PROFIT',
                    "share_amount_usd" numeric(12,2) NOT NULL DEFAULT 0,
                    "bonus_usd" numeric(12,2) NOT NULL DEFAULT 0,
                    "deduction_usd" numeric(12,2) NOT NULL DEFAULT 0,
                    "total_usd" numeric(12,2) NOT NULL DEFAULT 0,
                    "local_currency" character varying(10) NOT NULL DEFAULT 'USD',
                    "fx_rate_used" numeric(12,4) NOT NULL DEFAULT 1,
                    "total_local" numeric(14,2) NOT NULL DEFAULT 0,
                    "status" character varying(16) NOT NULL DEFAULT 'DRAFT',
                    "paid_at" TIMESTAMPTZ,
                    "payment_reference" character varying(120),
                    "notes" text,
                    "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                    "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                    CONSTRAINT "PK_company_monthly_payouts" PRIMARY KEY ("id")
                )
            `);
            await this.payoutRepo.manager.query(
                `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_company_monthly_payouts_month_member" ON "company_monthly_payouts" ("month_key", "member_id")`,
            );
            await this.logRepo.manager.query(`
                CREATE TABLE IF NOT EXISTS "company_monthly_logs" (
                    "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                    "month_key" character varying(7) NOT NULL,
                    "category" character varying(32) NOT NULL DEFAULT 'NOTE',
                    "action_type" character varying(64) NOT NULL DEFAULT 'MANUAL_NOTE',
                    "title" character varying(200) NOT NULL,
                    "description" text,
                    "author_email" character varying(160) NOT NULL DEFAULT 'admin',
                    "related_member_id" uuid,
                    "metadata" jsonb,
                    "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                    CONSTRAINT "PK_company_monthly_logs" PRIMARY KEY ("id")
                )
            `);
            await this.seedDefaultAllocations();
        } catch (err: any) {
            this.logger.warn(`AdminCompanyService DDL warning: ${err?.message || err}`);
        }
    }

    private async seedDefaultAllocations() {
        const count = await this.allocationRepo.count();
        if (count > 0) return;

        const defaults: Array<Partial<CompanyProfitAllocationEntity>> = [
            {
                name: 'Pool dos Sócios (Distribuição)',
                category: 'PARTNER_POOL',
                percentage: 50,
                calculationBase: 'NET_PROFIT',
                color: '#10b981',
                description: 'Parcela do lucro líquido destinada à distribuição entre sócios.',
                sortOrder: 1,
            },
            {
                name: 'Reserva de Caixa & Emergência',
                category: 'RESERVE',
                percentage: 20,
                calculationBase: 'NET_PROFIT',
                color: '#3b82f6',
                description: 'Reserva financeira da empresa para runway e estabilidade.',
                sortOrder: 2,
            },
            {
                name: 'Reinvestimento & Produto/IA',
                category: 'REINVESTMENT',
                percentage: 15,
                calculationBase: 'NET_PROFIT',
                color: '#8b5cf6',
                description: 'Servidores, infraestrutura quant e evolução da plataforma.',
                sortOrder: 3,
            },
            {
                name: 'Fundo de Marketing & Aquisição',
                category: 'MARKETING',
                percentage: 10,
                calculationBase: 'NET_PROFIT',
                color: '#f59e0b',
                description: 'Tráfego pago, parcerias e criadores.',
                sortOrder: 4,
            },
            {
                name: 'Impostos & Provisões Legais',
                category: 'TAX',
                percentage: 5,
                calculationBase: 'NET_PROFIT',
                color: '#64748b',
                description: 'Reserva fiscal e obrigações contábeis.',
                sortOrder: 5,
            },
        ];

        for (const item of defaults) {
            await this.allocationRepo.save(this.allocationRepo.create(item));
        }
    }

    private async recordMonthlyLog(input: {
        monthKey?: string;
        category: string;
        actionType: string;
        title: string;
        description?: string | null;
        authorEmail?: string;
        relatedMemberId?: string | null;
        metadata?: Record<string, any> | null;
    }) {
        const monthKey =
            input.monthKey && /^\d{4}-\d{2}$/.test(input.monthKey)
                ? input.monthKey
                : getCurrentMonthKey();
        const entry = this.logRepo.create({
            monthKey,
            category: input.category,
            actionType: input.actionType,
            title: input.title.slice(0, 200),
            description: input.description || null,
            authorEmail: input.authorEmail || 'admin',
            relatedMemberId: input.relatedMemberId || null,
            metadata: input.metadata || null,
        });
        return this.logRepo.save(entry);
    }

    private resolveMonthDateBounds(monthKey: string) {
        const [yStr, mStr] = monthKey.split('-');
        const year = Number(yStr);
        const month = Number(mStr);
        const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
        return {
            startDate: `${monthKey}-01`,
            endDate: `${monthKey}-${String(lastDay).padStart(2, '0')}`,
        };
    }

    private filterExpensesForMonth(expenses: CompanyExpenseEntity[], monthKey: string) {
        return expenses.filter((e) => {
            if (!e.isActive) return false;
            if (e.recurrence === 'MONTHLY') {
                return !e.monthKey || e.monthKey <= monthKey;
            }
            return e.monthKey === monthKey;
        });
    }

    async getOverview(month?: string) {
        const monthKey = month && /^\d{4}-\d{2}$/.test(month) ? month : getCurrentMonthKey();
        const { startDate, endDate } = this.resolveMonthDateBounds(monthKey);

        const [
            financeOverview,
            members,
            allocations,
            allExpenses,
            payouts,
            logs,
            rates,
            monthSetting,
            globalSetting,
        ] = await Promise.all([
            this.financeService.getOverview({ startDate, endDate }),
            this.memberRepo.find({ order: { memberType: 'ASC', name: 'ASC' } }),
            this.allocationRepo.find({ order: { sortOrder: 'ASC', createdAt: 'ASC' } }),
            this.expenseRepo.find({ order: { dueDay: 'ASC', createdAt: 'DESC' } }),
            this.payoutRepo.find({ where: { monthKey }, order: { memberType: 'ASC', memberName: 'ASC' } }),
            this.logRepo.find({ where: { monthKey }, order: { createdAt: 'DESC' }, take: 50 }),
            this.exchangeRateService.getRatesMap(),
            this.settingRepo.findOne({ where: { monthKey } }),
            this.settingRepo.findOne({ where: { monthKey: 'GLOBAL' } }),
        ]);

        const monthExpenses = this.filterExpensesForMonth(allExpenses, monthKey);
        const expensesUsd = round2(
            monthExpenses.reduce((s, e) => s + Number(e.amountUsd || 0), 0),
        );
        const gatewayFeePercent = Number(
            monthSetting?.gatewayFeePercent ?? globalSetting?.gatewayFeePercent ?? 3.5,
        );
        const grossRevenueUsd = Number(financeOverview?.kpis?.realizedRevenueUsd || 0);

        const computed = computeCompanyWaterfallAndSplits({
            grossRevenueUsd,
            gatewayFeePercent,
            expensesUsd,
            members: members.map((m) => ({
                id: m.id,
                name: m.name,
                memberType: m.memberType,
                roleTitle: m.roleTitle,
                department: m.department,
                fixedSalaryUsd: Number(m.fixedSalaryUsd || 0),
                profitSharePercent: Number(m.profitSharePercent || 0),
                shareBase: m.shareBase,
                payoutDay: m.payoutDay,
                preferredCurrency: m.preferredCurrency,
                isActive: m.isActive,
            })),
            allocations: allocations.map((a) => ({
                id: a.id,
                name: a.name,
                category: a.category,
                percentage: Number(a.percentage || 0),
                calculationBase: a.calculationBase,
                color: a.color,
                isActive: a.isActive,
            })),
            rates,
        });

        const activeAllocSumPct = round2(
            allocations
                .filter((a) => a.isActive)
                .reduce((s, a) => s + Number(a.percentage || 0), 0),
        );

        const partnerShareSumPct = round2(
            members
                .filter((m) => m.isActive && m.memberType === 'PARTNER')
                .reduce((s, m) => s + Number(m.profitSharePercent || 0), 0),
        );

        return {
            monthKey,
            currency: 'USD',
            waterfall: computed.waterfall,
            allocations: allocations.map((a) => {
                const match = computed.allocations.find((c) => c.id === a.id);
                return {
                    ...a,
                    percentage: Number(a.percentage || 0),
                    amountUsd: match?.amountUsd ?? 0,
                };
            }),
            totalAllocationPct: activeAllocSumPct,
            partnerShareSumPct,
            members: members.map((m) => {
                const match = computed.members.find((c) => c.id === m.id);
                return {
                    ...m,
                    fixedSalaryUsd: Number(m.fixedSalaryUsd || 0),
                    profitSharePercent: Number(m.profitSharePercent || 0),
                    previewShareUsd: match?.shareAmountUsd ?? 0,
                    previewTotalUsd: match?.totalUsd ?? 0,
                    previewLocal: match?.totalLocal ?? 0,
                    fxRate: match?.fxRate ?? 1,
                };
            }),
            expenses: allExpenses.map((e) => ({
                ...e,
                amountUsd: Number(e.amountUsd || 0),
                appliesToMonth: monthExpenses.some((me) => me.id === e.id),
            })),
            payouts: payouts.map((p) => ({
                ...p,
                baseRevenueUsd: Number(p.baseRevenueUsd || 0),
                netProfitUsd: Number(p.netProfitUsd || 0),
                fixedSalaryUsd: Number(p.fixedSalaryUsd || 0),
                percentageApplied: Number(p.percentageApplied || 0),
                shareAmountUsd: Number(p.shareAmountUsd || 0),
                bonusUsd: Number(p.bonusUsd || 0),
                deductionUsd: Number(p.deductionUsd || 0),
                totalUsd: Number(p.totalUsd || 0),
                fxRateUsed: Number(p.fxRateUsed || 1),
                totalLocal: Number(p.totalLocal || 0),
            })),
            recentLogs: logs,
            exchangeRates: rates,
        };
    }

    async listMembers() {
        return this.memberRepo.find({ order: { isActive: 'DESC', memberType: 'ASC', name: 'ASC' } });
    }

    async createMember(
        dto: UpsertCompanyMemberDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const entity = this.memberRepo.create({
            name: dto.name,
            email: dto.email || null,
            phone: dto.phone || null,
            memberType: dto.memberType,
            roleTitle: dto.roleTitle,
            department: dto.department || null,
            fixedSalaryUsd: round2(dto.fixedSalaryUsd),
            profitSharePercent: round2(dto.profitSharePercent),
            shareBase: dto.shareBase,
            payoutDay: dto.payoutDay ?? 5,
            preferredCurrency: (dto.preferredCurrency || 'USD').toUpperCase(),
            paymentMethodLabel: dto.paymentMethodLabel || null,
            paymentDetails: dto.paymentDetails || null,
            isActive: dto.isActive !== false,
            joinedAt: dto.joinedAt || null,
            notes: dto.notes || null,
        });
        const saved = await this.memberRepo.save(entity);

        await this.recordMonthlyLog({
            category: 'MEMBER_CHANGE',
            actionType: 'MEMBER_CREATED',
            title: `Novo membro adicionado: ${saved.name} (${saved.roleTitle})`,
            description: `Tipo: ${saved.memberType} · Salário Fixo: $${Number(saved.fixedSalaryUsd).toFixed(2)} USD · Participação: ${Number(saved.profitSharePercent)}% (${saved.shareBase})`,
            authorEmail: adminEmail,
            relatedMemberId: saved.id,
            metadata: {
                memberType: saved.memberType,
                roleTitle: saved.roleTitle,
                fixedSalaryUsd: Number(saved.fixedSalaryUsd),
                profitSharePercent: Number(saved.profitSharePercent),
                shareBase: saved.shareBase,
            },
        });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'COMPANY_CREATE_MEMBER',
            targetType: 'company_member',
            targetId: saved.id,
            ip: ip || null,
            details: { name: saved.name, memberType: saved.memberType, roleTitle: saved.roleTitle },
        });

        return saved;
    }

    async updateMember(
        id: string,
        dto: UpsertCompanyMemberDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const existing = await this.memberRepo.findOne({ where: { id } });
        if (!existing) throw new NotFoundException('Membro não encontrado.');

        const changes: Record<string, { before: any; after: any }> = {};
        const track = (key: string, beforeVal: any, afterVal: any) => {
            if (String(beforeVal) !== String(afterVal)) {
                changes[key] = { before: beforeVal, after: afterVal };
            }
        };

        track('roleTitle', existing.roleTitle, dto.roleTitle);
        track('memberType', existing.memberType, dto.memberType);
        track('fixedSalaryUsd', Number(existing.fixedSalaryUsd), round2(dto.fixedSalaryUsd));
        track('profitSharePercent', Number(existing.profitSharePercent), round2(dto.profitSharePercent));
        track('shareBase', existing.shareBase, dto.shareBase);
        track('isActive', existing.isActive, dto.isActive !== false);

        existing.name = dto.name;
        existing.email = dto.email ?? null;
        existing.phone = dto.phone ?? null;
        existing.memberType = dto.memberType;
        existing.roleTitle = dto.roleTitle;
        existing.department = dto.department ?? null;
        existing.fixedSalaryUsd = round2(dto.fixedSalaryUsd);
        existing.profitSharePercent = round2(dto.profitSharePercent);
        existing.shareBase = dto.shareBase;
        if (dto.payoutDay !== undefined) existing.payoutDay = dto.payoutDay;
        if (dto.preferredCurrency) existing.preferredCurrency = dto.preferredCurrency.toUpperCase();
        existing.paymentMethodLabel = dto.paymentMethodLabel ?? null;
        existing.paymentDetails = dto.paymentDetails ?? null;
        if (dto.isActive !== undefined) existing.isActive = dto.isActive;
        existing.joinedAt = dto.joinedAt ?? null;
        existing.notes = dto.notes ?? null;

        const saved = await this.memberRepo.save(existing);

        await this.recordMonthlyLog({
            category: 'MEMBER_CHANGE',
            actionType: 'MEMBER_UPDATED',
            title: `Cadastro atualizado: ${saved.name} (${saved.roleTitle})`,
            description:
                Object.keys(changes).length > 0
                    ? `Alterações: ${Object.entries(changes)
                          .map(([k, v]) => `${k}: ${v.before} → ${v.after}`)
                          .join(' | ')}`
                    : 'Dados cadastrais/notas atualizados.',
            authorEmail: adminEmail,
            relatedMemberId: saved.id,
            metadata: { changes },
        });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'COMPANY_UPDATE_MEMBER',
            targetType: 'company_member',
            targetId: saved.id,
            ip: ip || null,
            details: { changes },
        });

        return saved;
    }

    async removeMember(id: string, adminEmail?: string, ip?: string | null) {
        const existing = await this.memberRepo.findOne({ where: { id } });
        if (!existing) throw new NotFoundException('Membro não encontrado.');

        const payoutCount = await this.payoutRepo.count({ where: { memberId: id } });
        if (payoutCount > 0) {
            existing.isActive = false;
            await this.memberRepo.save(existing);
        } else {
            await this.memberRepo.delete(id);
        }

        await this.recordMonthlyLog({
            category: 'MEMBER_CHANGE',
            actionType: payoutCount > 0 ? 'MEMBER_DEACTIVATED' : 'MEMBER_DELETED',
            title: `Membro ${payoutCount > 0 ? 'desativado' : 'removido'}: ${existing.name}`,
            description: `Cargo: ${existing.roleTitle} (${existing.memberType})`,
            authorEmail: adminEmail,
            relatedMemberId: payoutCount > 0 ? existing.id : null,
        });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'COMPANY_REMOVE_MEMBER',
            targetType: 'company_member',
            targetId: id,
            ip: ip || null,
        });

        return { success: true, softDeactivated: payoutCount > 0 };
    }

    async listAllocations() {
        return this.allocationRepo.find({ order: { sortOrder: 'ASC', createdAt: 'ASC' } });
    }

    async createAllocation(
        dto: UpsertProfitAllocationDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const entity = this.allocationRepo.create({
            name: dto.name,
            category: dto.category,
            percentage: round2(dto.percentage),
            calculationBase: dto.calculationBase,
            color: dto.color || '#10b981',
            description: dto.description || null,
            isActive: dto.isActive !== false,
            sortOrder: dto.sortOrder ?? 10,
        });
        const saved = await this.allocationRepo.save(entity);

        await this.recordMonthlyLog({
            category: 'SPLIT_CHANGE',
            actionType: 'ALLOCATION_CREATED',
            title: `Nova regra de divisão: ${saved.name} (${Number(saved.percentage)}%)`,
            description: `Categoria: ${saved.category} · Base: ${saved.calculationBase}`,
            authorEmail: adminEmail,
            metadata: { percentage: Number(saved.percentage), calculationBase: saved.calculationBase },
        });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'COMPANY_CREATE_ALLOCATION',
            targetType: 'company_allocation',
            targetId: saved.id,
            ip: ip || null,
            details: { name: saved.name, percentage: Number(saved.percentage) },
        });

        return saved;
    }

    async updateAllocation(
        id: string,
        dto: UpsertProfitAllocationDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const existing = await this.allocationRepo.findOne({ where: { id } });
        if (!existing) throw new NotFoundException('Regra de divisão não encontrada.');

        const prevPct = Number(existing.percentage);
        existing.name = dto.name;
        existing.category = dto.category;
        existing.percentage = round2(dto.percentage);
        existing.calculationBase = dto.calculationBase;
        if (dto.color) existing.color = dto.color;
        existing.description = dto.description ?? null;
        if (dto.isActive !== undefined) existing.isActive = dto.isActive;
        if (dto.sortOrder !== undefined) existing.sortOrder = dto.sortOrder;

        const saved = await this.allocationRepo.save(existing);

        await this.recordMonthlyLog({
            category: 'SPLIT_CHANGE',
            actionType: 'ALLOCATION_UPDATED',
            title: `Regra de divisão atualizada: ${saved.name} (${prevPct}% → ${Number(saved.percentage)}%)`,
            description: `Base: ${saved.calculationBase} · Ativa: ${saved.isActive ? 'Sim' : 'Não'}`,
            authorEmail: adminEmail,
            metadata: { beforePct: prevPct, afterPct: Number(saved.percentage) },
        });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'COMPANY_UPDATE_ALLOCATION',
            targetType: 'company_allocation',
            targetId: saved.id,
            ip: ip || null,
            details: { beforePct: prevPct, afterPct: Number(saved.percentage) },
        });

        return saved;
    }

    async deleteAllocation(id: string, adminEmail?: string, ip?: string | null) {
        const existing = await this.allocationRepo.findOne({ where: { id } });
        if (!existing) throw new NotFoundException('Regra não encontrada.');
        await this.allocationRepo.delete(id);

        await this.recordMonthlyLog({
            category: 'SPLIT_CHANGE',
            actionType: 'ALLOCATION_DELETED',
            title: `Regra de divisão removida: ${existing.name}`,
            authorEmail: adminEmail,
        });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'COMPANY_DELETE_ALLOCATION',
            targetType: 'company_allocation',
            targetId: id,
            ip: ip || null,
        });

        return { success: true };
    }

    async listExpenses(month?: string) {
        const rows = await this.expenseRepo.find({ order: { dueDay: 'ASC', createdAt: 'DESC' } });
        if (!month) return rows;
        return this.filterExpensesForMonth(rows, month);
    }

    async createExpense(
        dto: UpsertCompanyExpenseDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const entity = this.expenseRepo.create({
            title: dto.title,
            category: dto.category,
            amountUsd: round2(dto.amountUsd),
            recurrence: dto.recurrence,
            monthKey: dto.monthKey || (dto.recurrence === 'ONE_TIME' ? getCurrentMonthKey() : null),
            dueDay: dto.dueDay ?? 10,
            status: dto.status || 'PLANNED',
            notes: dto.notes || null,
            isActive: dto.isActive !== false,
        });
        const saved = await this.expenseRepo.save(entity);

        await this.recordMonthlyLog({
            monthKey: saved.monthKey || getCurrentMonthKey(),
            category: 'EXPENSE',
            actionType: 'EXPENSE_CREATED',
            title: `Despesa registrada: ${saved.title} ($${Number(saved.amountUsd).toFixed(2)} USD)`,
            description: `Recorrência: ${saved.recurrence} · Categoria: ${saved.category} · Dia: ${saved.dueDay}`,
            authorEmail: adminEmail,
            metadata: { amountUsd: Number(saved.amountUsd), category: saved.category },
        });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'COMPANY_CREATE_EXPENSE',
            targetType: 'company_expense',
            targetId: saved.id,
            ip: ip || null,
            details: { title: saved.title, amountUsd: Number(saved.amountUsd) },
        });

        return saved;
    }

    async updateExpense(
        id: string,
        dto: UpsertCompanyExpenseDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const existing = await this.expenseRepo.findOne({ where: { id } });
        if (!existing) throw new NotFoundException('Despesa não encontrada.');

        existing.title = dto.title;
        existing.category = dto.category;
        existing.amountUsd = round2(dto.amountUsd);
        existing.recurrence = dto.recurrence;
        existing.monthKey = dto.monthKey ?? existing.monthKey;
        if (dto.dueDay !== undefined) existing.dueDay = dto.dueDay;
        if (dto.status) existing.status = dto.status;
        existing.notes = dto.notes ?? null;
        if (dto.isActive !== undefined) existing.isActive = dto.isActive;

        const saved = await this.expenseRepo.save(existing);

        await this.recordMonthlyLog({
            monthKey: saved.monthKey || getCurrentMonthKey(),
            category: 'EXPENSE',
            actionType: 'EXPENSE_UPDATED',
            title: `Despesa atualizada: ${saved.title} ($${Number(saved.amountUsd).toFixed(2)} USD · ${saved.status})`,
            authorEmail: adminEmail,
        });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'COMPANY_UPDATE_EXPENSE',
            targetType: 'company_expense',
            targetId: saved.id,
            ip: ip || null,
        });

        return saved;
    }

    async deleteExpense(id: string, adminEmail?: string, ip?: string | null) {
        const existing = await this.expenseRepo.findOne({ where: { id } });
        if (!existing) throw new NotFoundException('Despesa não encontrada.');
        await this.expenseRepo.delete(id);

        await this.recordMonthlyLog({
            monthKey: existing.monthKey || getCurrentMonthKey(),
            category: 'EXPENSE',
            actionType: 'EXPENSE_DELETED',
            title: `Despesa removida: ${existing.title} ($${Number(existing.amountUsd).toFixed(2)} USD)`,
            authorEmail: adminEmail,
        });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'COMPANY_DELETE_EXPENSE',
            targetType: 'company_expense',
            targetId: id,
            ip: ip || null,
        });

        return { success: true };
    }

    async listMonthlyPayouts(month?: string) {
        const monthKey = month && /^\d{4}-\d{2}$/.test(month) ? month : getCurrentMonthKey();
        return this.payoutRepo.find({
            where: { monthKey },
            order: { memberType: 'ASC', memberName: 'ASC' },
        });
    }

    async generateMonthlyPayroll(
        dto: GenerateMonthlyPayrollDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const monthKey = dto.monthKey;
        const overview = await this.getOverview(monthKey);
        const grossRevenueUsd =
            dto.revenueOverrideUsd !== undefined
                ? round2(dto.revenueOverrideUsd)
                : overview.waterfall.grossRevenueUsd;

        const allExpenses = await this.expenseRepo.find({ where: { isActive: true } });
        const monthExpenses = this.filterExpensesForMonth(allExpenses, monthKey);
        const expensesUsd = round2(
            monthExpenses.reduce((s, e) => s + Number(e.amountUsd || 0), 0),
        );

        const computed = computeCompanyWaterfallAndSplits({
            grossRevenueUsd,
            gatewayFeePercent: overview.waterfall.gatewayFeePercent,
            expensesUsd,
            members: overview.members,
            allocations: overview.allocations,
            rates: overview.exchangeRates,
        });

        const existingPayouts = await this.payoutRepo.find({ where: { monthKey } });
        const byMemberId = new Map<string, CompanyMonthlyPayoutEntity>();
        for (const p of existingPayouts) byMemberId.set(p.memberId, p);

        const savedRows: CompanyMonthlyPayoutEntity[] = [];
        for (const m of computed.members) {
            const existing = byMemberId.get(m.id);
            if (existing && existing.status === 'PAID') {
                savedRows.push(existing);
                continue;
            }

            const bonusUsd = existing ? Number(existing.bonusUsd || 0) : 0;
            const deductionUsd = existing ? Number(existing.deductionUsd || 0) : 0;
            const totalUsd = round2(Math.max(0, m.totalUsd + bonusUsd - deductionUsd));
            const totalLocal = round2(totalUsd * m.fxRate);

            const row = existing || this.payoutRepo.create({ monthKey, memberId: m.id });
            row.memberName = m.name;
            row.memberType = m.memberType;
            row.roleTitle = m.roleTitle;
            row.baseRevenueUsd = computed.waterfall.grossRevenueUsd;
            row.netProfitUsd = computed.waterfall.netProfitUsd;
            row.fixedSalaryUsd = m.fixedSalaryUsd;
            row.percentageApplied = m.profitSharePercent;
            row.shareBase = m.shareBase;
            row.shareAmountUsd = m.shareAmountUsd;
            row.bonusUsd = bonusUsd;
            row.deductionUsd = deductionUsd;
            row.totalUsd = totalUsd;
            row.localCurrency = m.preferredCurrency;
            row.fxRateUsed = m.fxRate;
            row.totalLocal = totalLocal;
            if (!existing) row.status = 'DRAFT';

            savedRows.push(await this.payoutRepo.save(row));
        }

        const totalPayrollUsd = round2(savedRows.reduce((s, r) => s + Number(r.totalUsd || 0), 0));

        await this.recordMonthlyLog({
            monthKey,
            category: 'PAYOUT',
            actionType: 'PAYROLL_GENERATED',
            title: `Folha mensal gerada/recalculada (${monthKey}) · Total $${totalPayrollUsd.toFixed(2)} USD`,
            description: `Receita base: $${computed.waterfall.grossRevenueUsd.toFixed(2)} USD · Lucro líquido: $${computed.waterfall.netProfitUsd.toFixed(2)} USD · ${savedRows.length} colaborador(es)/sócio(s).`,
            authorEmail: adminEmail,
            metadata: {
                totalPayrollUsd,
                grossRevenueUsd: computed.waterfall.grossRevenueUsd,
                netProfitUsd: computed.waterfall.netProfitUsd,
                count: savedRows.length,
            },
        });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'COMPANY_GENERATE_PAYROLL',
            targetType: 'company_payroll',
            targetId: monthKey,
            ip: ip || null,
            details: { totalPayrollUsd, count: savedRows.length },
        });

        return {
            monthKey,
            payouts: savedRows,
            totalPayrollUsd,
        };
    }

    async updateMonthlyPayout(
        id: string,
        dto: UpdateMonthlyPayoutDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const existing = await this.payoutRepo.findOne({ where: { id } });
        if (!existing) throw new NotFoundException('Lançamento de folha não encontrado.');

        const prevStatus = existing.status;
        if (dto.bonusUsd !== undefined) existing.bonusUsd = round2(dto.bonusUsd);
        if (dto.deductionUsd !== undefined) existing.deductionUsd = round2(dto.deductionUsd);
        if (dto.paymentReference !== undefined) existing.paymentReference = dto.paymentReference;
        if (dto.notes !== undefined) existing.notes = dto.notes;

        const baseSum = Number(existing.fixedSalaryUsd || 0) + Number(existing.shareAmountUsd || 0);
        existing.totalUsd = round2(
            Math.max(0, baseSum + Number(existing.bonusUsd || 0) - Number(existing.deductionUsd || 0)),
        );
        existing.totalLocal = round2(existing.totalUsd * Number(existing.fxRateUsed || 1));

        if (dto.status) {
            existing.status = dto.status;
            if (dto.status === 'PAID' && !existing.paidAt) {
                existing.paidAt = new Date();
            }
        }

        const saved = await this.payoutRepo.save(existing);

        await this.recordMonthlyLog({
            monthKey: saved.monthKey,
            category: 'PAYOUT',
            actionType: saved.status === 'PAID' && prevStatus !== 'PAID' ? 'PAYOUT_PAID' : 'PAYOUT_UPDATED',
            title: `${saved.status === 'PAID' ? 'Pagamento liquidado' : 'Folha ajustada'}: ${saved.memberName} ($${Number(saved.totalUsd).toFixed(2)} USD)`,
            description: `Status: ${prevStatus} → ${saved.status}${saved.paymentReference ? ` · Ref: ${saved.paymentReference}` : ''}${saved.notes ? ` · ${saved.notes}` : ''}`,
            authorEmail: adminEmail,
            relatedMemberId: saved.memberId,
            metadata: {
                status: saved.status,
                totalUsd: Number(saved.totalUsd),
                bonusUsd: Number(saved.bonusUsd),
                deductionUsd: Number(saved.deductionUsd),
            },
        });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'COMPANY_UPDATE_PAYOUT',
            targetType: 'company_payout',
            targetId: saved.id,
            ip: ip || null,
            details: { monthKey: saved.monthKey, status: saved.status, totalUsd: Number(saved.totalUsd) },
        });

        return saved;
    }

    async listMonthlyLogs(query: { month?: string; category?: string }) {
        const monthKey =
            query.month && /^\d{4}-\d{2}$/.test(query.month)
                ? query.month
                : getCurrentMonthKey();
        const category = String(query.category || '').trim().toUpperCase();

        const rows = await this.logRepo.find({
            where:
                category && category !== 'ALL'
                    ? { monthKey, category }
                    : { monthKey },
            order: { createdAt: 'DESC' },
            take: 200,
        });

        return { monthKey, items: rows };
    }

    async createManualMonthlyLog(
        dto: CreateMonthlyLogDto,
        adminEmail?: string,
        ip?: string | null,
    ) {
        const saved = await this.recordMonthlyLog({
            monthKey: dto.monthKey,
            category: dto.category,
            actionType: 'MANUAL_NOTE',
            title: dto.title,
            description: dto.description || null,
            authorEmail: adminEmail,
            relatedMemberId: dto.relatedMemberId || null,
        });

        void this.adminAuditService?.record({
            adminEmail,
            action: 'COMPANY_CREATE_MONTHLY_LOG',
            targetType: 'company_monthly_log',
            targetId: saved.id,
            ip: ip || null,
            details: { monthKey: dto.monthKey, category: dto.category, title: dto.title },
        });

        return saved;
    }

    async deleteManualMonthlyLog(id: string) {
        const existing = await this.logRepo.findOne({ where: { id } });
        if (!existing) throw new NotFoundException('Registro mensal não encontrado.');
        if (existing.actionType !== 'MANUAL_NOTE') {
            throw new BadRequestException(
                'Apenas notas manuais podem ser excluídas; ações auditadas do sistema são imutáveis.',
            );
        }
        await this.logRepo.delete(id);
        return { success: true };
    }
}
