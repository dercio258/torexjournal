import {
    BadRequestException,
    Body,
    Controller,
    Get,
    HttpCode,
    Post,
    Query,
    Req,
    Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { EmailUnsubscribeService } from './email-unsubscribe.service';
import { resolveFrontendUrl } from './templates';

export class UpdateEmailPreferencesByTokenDto {
    @IsString()
    token: string;

    @IsOptional()
    @IsBoolean()
    marketingEmails?: boolean;

    @IsOptional()
    @IsBoolean()
    digestEmails?: boolean;

    @IsOptional()
    @IsBoolean()
    allNonEssentialEmails?: boolean;
}

@Controller('email')
export class EmailUnsubscribeController {
    constructor(
        private readonly unsubscribeService: EmailUnsubscribeService,
        private readonly configService: ConfigService,
    ) {}

    /**
     * RFC 8058 One-Click List-Unsubscribe POST handler.
     * Reads `req.body` directly to accept `application/x-www-form-urlencoded`
     * (`List-Unsubscribe=One-Click`) cleanly alongside global ValidationPipe.
     */
    @Throttle({ default: { limit: 30, ttl: 60000 } })
    @Post('unsubscribe')
    @HttpCode(200)
    async handleOneClickUnsubscribe(
        @Query('token') queryToken?: string,
        @Req() req?: any,
    ) {
        const bodyToken =
            req?.body && typeof req.body === 'object' && typeof req.body.token === 'string'
                ? req.body.token
                : '';
        const token = String(queryToken || bodyToken || '').trim();
        if (!token) {
            throw new BadRequestException('Missing unsubscribe token.');
        }
        return this.unsubscribeService.processOneClickUnsubscribe(token);
    }

    /**
     * Browser GET landing handler: validates token without mutating state
     * and redirects safely to the bilingual `/unsubscribe` or `/en/unsubscribe` UI.
     */
    @Throttle({ default: { limit: 30, ttl: 60000 } })
    @Get('unsubscribe')
    async redirectToUnsubscribePage(
        @Query('token') token: string,
        @Res() reply: any,
    ) {
        const frontendBase = resolveFrontendUrl(
            this.configService.get<string>('FRONTEND_URL'),
        );
        const cleanToken = String(token || '').trim();
        const verified = this.unsubscribeService.verifyToken(cleanToken);

        if (!verified) {
            return reply.status(302).redirect(`${frontendBase}/unsubscribe?invalid=1`);
        }

        const prefix = verified.locale === 'en' ? '/en' : '';
        return reply
            .status(302)
            .redirect(
                `${frontendBase}${prefix}/unsubscribe?token=${encodeURIComponent(cleanToken)}`,
            );
    }

    @Throttle({ default: { limit: 30, ttl: 60000 } })
    @Get('unsubscribe/status')
    async getStatus(@Query('token') token: string) {
        const cleanToken = String(token || '').trim();
        if (!cleanToken) {
            throw new BadRequestException('Missing unsubscribe token.');
        }
        return this.unsubscribeService.getPreferenceStatus(cleanToken);
    }

    @Throttle({ default: { limit: 30, ttl: 60000 } })
    @Post('unsubscribe/preferences')
    @HttpCode(200)
    async updatePreferencesByToken(@Body() body: UpdateEmailPreferencesByTokenDto) {
        return this.unsubscribeService.updatePreferencesByToken(body.token, {
            marketingEmails: body.marketingEmails,
            digestEmails: body.digestEmails,
            allNonEssentialEmails: body.allNonEssentialEmails,
        });
    }
}
