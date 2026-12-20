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
import { AdminAuditService } from './admin-audit.service';
import { CouponService, UpsertAdminCouponDto } from '../payment/coupon.service';
import { extractTrustedClientIp } from '../common/security/security.config';

@UseGuards(AdminAuthGuard)
@Controller('admin/coupons')
export class AdminCouponsController {
    constructor(
        private readonly couponService: CouponService,
        private readonly adminAudit: AdminAuditService,
    ) {}

    @Get()
    listCoupons(@Req() req: any) {
        const isSuperAdmin = req?.admin?.adminType === 'SUPER_ADMIN';
        return this.couponService.listAdminCoupons(isSuperAdmin);
    }

    @Get('generate-code')
    generateCode(@Query('prefix') prefix?: string) {
        return { code: this.couponService.generateRandomCode(prefix || 'TOREX') };
    }

    @Get(':id/redemptions')
    getRedemptions(@Param('id') id: string) {
        return this.couponService.getCouponRedemptions(id);
    }

    @Post()
    async createCoupon(@Body() body: UpsertAdminCouponDto, @Req() req: any) {
        const created = await this.couponService.createAdminCoupon(body, req?.admin?.email);
        await this.adminAudit
            .record({
                adminEmail: req?.admin?.email || 'admin',
                action: 'COUPON_CREATED',
                targetType: 'DISCOUNT_COUPON',
                targetId: created.id,
                details: {
                    codeMasked: created.codeMasked,
                    discountType: created.discountType,
                    discountValue: created.discountValue,
                    maxTotalRedemptions: created.maxTotalRedemptions,
                    allowedAudiences: created.allowedAudiences,
                },
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return created;
    }

    @Patch(':id')
    async updateCoupon(
        @Param('id') id: string,
        @Body() body: Partial<UpsertAdminCouponDto>,
        @Req() req: any,
    ) {
        const updated = await this.couponService.updateAdminCoupon(id, body);
        await this.adminAudit
            .record({
                adminEmail: req?.admin?.email || 'admin',
                action: 'COUPON_UPDATED',
                targetType: 'DISCOUNT_COUPON',
                targetId: updated.id,
                details: {
                    codeMasked: updated.codeMasked,
                    status: updated.status,
                    discountValue: updated.discountValue,
                    maxTotalRedemptions: updated.maxTotalRedemptions,
                },
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return updated;
    }

    @Delete(':id')
    async deleteCoupon(@Param('id') id: string, @Req() req: any) {
        const result = await this.couponService.deleteOrArchiveAdminCoupon(id);
        await this.adminAudit
            .record({
                adminEmail: req?.admin?.email || 'admin',
                action: result.deleted ? 'COUPON_DELETED' : 'COUPON_PAUSED',
                targetType: 'DISCOUNT_COUPON',
                targetId: id,
                details: result,
                ip: extractTrustedClientIp(req),
            })
            .catch(() => {});
        return result;
    }
}
