import { Controller, Get, Post, Patch, Param, Body, Query, UseGuards, Request } from '@nestjs/common';
import { AlertsService } from './alerts.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ScoringService } from './scoring.service';
import { PlanGuard, RequirePlan } from '../payment/plan.guard';
import { PlanTier } from '../payment/plan-permission.service';

@Controller('alerts')
@UseGuards(JwtAuthGuard, PlanGuard)
@RequirePlan(PlanTier.BASIC)
export class AlertsController {
    constructor(
        private readonly alertsService: AlertsService,
        private readonly scoringService: ScoringService
    ) { }

    @Get()
    findAll(@Request() req) {
        return this.alertsService.findAll(req.user.id);
    }

    @Get('stats')
    getStats(@Request() req) {
        return this.alertsService.getStats(req.user.id);
    }

    @Get('score')
    getScore(
        @Request() req,
        @Query('accountId') accountId?: string,
        @Query('days') daysRaw?: string,
    ) {
        const parsedDays = daysRaw ? parseInt(daysRaw, 10) : 14;
        const days = Number.isFinite(parsedDays) ? Math.max(7, Math.min(90, parsedDays)) : 14;
        return this.scoringService.calculateHealthScore(req.user.id, { accountId, days });
    }

    @Patch(':id/resolve')
    resolve(@Param('id') id: string, @Request() req) {
        return this.alertsService.resolve(id, req.user.id);
    }
}
