import {
    Controller,
    Post,
    Body,
    UseGuards,
    Request,
    Get,
    Patch,
    Put,
    Delete,
    Param,
    Res,
    Logger,
    Query,
    Optional,
    UseInterceptors,
    UploadedFile,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { FastifyFileInterceptor } from '../common/interceptors/fastify-file.interceptor';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { AccountService } from '../account/account.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { GoogleOauthGuard } from './google-oauth.guard';
import { isGoogleOAuthConfigured } from './google.strategy';
import { PasskeyService } from './passkey.service';
import { AdminGoogleAuthService } from '../admin/admin-google-auth.service';
import { Throttle } from '@nestjs/throttler';
import { PlanPermissionService, PlanTier } from '../payment/plan-permission.service';
import { SubscriptionService } from '../payment/subscription.service';
import { ConfigService } from '@nestjs/config';
import { extractTrustedClientIp } from '../common/security/security.config';
import { TurnstileService } from '../common/security/turnstile.service';
import { maskEmailAddress, maskPhoneNumber } from '../common/security/payload-envelope.util';
import {
    clearUserSessionCookies,
    extractUserAccessToken,
    extractUserDeviceToken,
    extractUserRefreshToken,
    isPwaClientRequest,
    setUserSessionCookies,
} from '../common/security/cookie-security.util';
import {
    LoginDto,
    RefreshTokenDto,
    SendOtpDto,
    RegisterDto,
    ForgotPasswordDto,
    ResetPasswordDto,
    Verify2faDto,
    Resend2faDto,
    UpdateProfileDto,
    UpdateContactDto,
    UpdatePreferencesDto,
    Update2faDto,
    Verify2faSetupDto,
    SendEmail2faCodeDto,
    VerifyEmail2faSetupDto,
    InitiateAccountDeletionDto,
    ConfirmAccountDeletionDto,
    OnboardingSurveyDto,
    UpdateOnboardingProgressDto,
    OAuthExchangeDto,
    RegisterInitiateDto,
    VerifyRegistrationDto,
    ResendRegistrationOtpDto,
    PasskeyRegisterVerifyDto,
    PasskeyLoginOptionsDto,
    PasskeyLoginVerifyDto,
} from './dto/auth.dto';

@Controller('auth')
export class AuthController {
    private readonly logger = new Logger(AuthController.name);
    constructor(
        private readonly authService: AuthService,
        private readonly usersService: UsersService,
        private readonly accountService: AccountService,
        private readonly planPermissionService: PlanPermissionService,
        private readonly subscriptionService: SubscriptionService,
        private readonly configService: ConfigService,
        private readonly turnstileService: TurnstileService,
        @Optional() private readonly passkeyService?: PasskeyService,
        @Optional() private readonly adminGoogleAuthService?: AdminGoogleAuthService,
    ) { }

    private getDeviceContext(req: any) {
        return {
            deviceToken: extractUserDeviceToken(req),
            isPwa: isPwaClientRequest(req),
        };
    }

    @Post('login')
    @Throttle({ default: { limit: 9, ttl: 60000 } })
    async login(
        @Body() body: LoginDto,
        @Request() req,
        @Res({ passthrough: true }) res: FastifyReply,
    ) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        await this.turnstileService.verifyOrThrow(body.turnstileToken, ip, 'login');

        const result: any = await this.authService.authenticateAndLogin(
            body.email,
            body.password,
            ip,
            userAgent,
            this.getDeviceContext(req),
        );
        if (result?.token) {
            setUserSessionCookies(res, req, {
                accessToken: result.token,
                refreshToken: result.refreshToken,
                accessMaxAgeSeconds: result.accessMaxAgeSeconds,
                refreshMaxAgeSeconds: result.refreshMaxAgeSeconds,
                deviceToken: result.deviceToken,
            });
        }
        return result;
    }

    @Post('refresh')
    @Throttle({ default: { limit: 25, ttl: 60000 } })
    async refresh(
        @Body() body: RefreshTokenDto,
        @Request() req,
        @Res({ passthrough: true }) res: FastifyReply,
    ) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        const tokenToUse = extractUserRefreshToken(req, body?.refreshToken) || '';
        const result: any = await this.authService.refresh(
            tokenToUse,
            ip,
            userAgent,
            this.getDeviceContext(req),
        );
        if (result?.token) {
            setUserSessionCookies(res, req, {
                accessToken: result.token,
                refreshToken: result.refreshToken,
                accessMaxAgeSeconds: result.accessMaxAgeSeconds,
                refreshMaxAgeSeconds: result.refreshMaxAgeSeconds,
                deviceToken: result.deviceToken,
            });
        }
        return result;
    }

    @Get('geo-hint')
    @Throttle({ default: { limit: 20, ttl: 60000 } })
    getGeoHint(@Request() req, @Query('tz') tz?: string) {
        return this.authService.getGeoHint(req.headers, tz);
    }

    @Post('register/initiate')
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    async initiateRegistration(@Body() body: RegisterInitiateDto, @Request() req) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        await this.turnstileService.verifyOrThrow(body.turnstileToken, ip, 'register');
        return this.authService.initiateRegistration(body, ip, userAgent);
    }

    @Post('register/verify')
    @Throttle({ default: { limit: 6, ttl: 60000 } })
    async verifyRegistration(
        @Body() body: VerifyRegistrationDto,
        @Request() req,
        @Res({ passthrough: true }) res: FastifyReply,
    ) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        const result: any = await this.authService.verifyRegistration(
            body.verificationToken,
            body.otp,
            ip,
            userAgent,
            this.getDeviceContext(req),
        );
        if (result?.token) {
            setUserSessionCookies(res, req, {
                accessToken: result.token,
                refreshToken: result.refreshToken,
                accessMaxAgeSeconds: result.accessMaxAgeSeconds,
                refreshMaxAgeSeconds: result.refreshMaxAgeSeconds,
                deviceToken: result.deviceToken,
            });
        }
        return result;
    }

    @Post('register/resend')
    @Throttle({ default: { limit: 3, ttl: 60000 } })
    async resendRegistrationOtp(@Body() body: ResendRegistrationOtpDto) {
        return this.authService.resendRegistrationOtp(body.verificationToken);
    }

    @Post('register')
    @Throttle({ default: { limit: 3, ttl: 60000 } }) // Limit: 3 req/min
    async register(
        @Body() body: RegisterDto,
        @Request() req,
        @Res({ passthrough: true }) res: FastifyReply,
    ) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        await this.turnstileService.verifyOrThrow(body.turnstileToken, ip, 'register');
        const result: any = await this.authService.register(
            body,
            ip,
            userAgent,
            this.getDeviceContext(req),
        );
        if (result?.token) {
            setUserSessionCookies(res, req, {
                accessToken: result.token,
                refreshToken: result.refreshToken,
                accessMaxAgeSeconds: result.accessMaxAgeSeconds,
                refreshMaxAgeSeconds: result.refreshMaxAgeSeconds,
                deviceToken: result.deviceToken,
            });
        }
        return result;
    }

    @Post('send-otp')
    @Throttle({ default: { limit: 3, ttl: 60000 } })
    async sendOtp(@Body() body: SendOtpDto, @Request() req) {
        await this.turnstileService.verifyOrThrow(
            body.turnstileToken,
            extractTrustedClientIp(req),
            'send_otp',
        );
        return this.authService.sendOtp(body.email);
    }

    @Post('forgot-password')
    @Throttle({ default: { limit: 3, ttl: 60000 } })
    async forgotPassword(@Body() body: ForgotPasswordDto, @Request() req) {
        await this.turnstileService.verifyOrThrow(
            body.turnstileToken,
            extractTrustedClientIp(req),
            'forgot_password',
        );
        return this.authService.forgotPassword(body.email);
    }

    @Post('reset-password')
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    async resetPassword(@Body() body: ResetPasswordDto) {
        return this.authService.resetPassword(body);
    }

    @UseGuards(JwtAuthGuard)
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    @Post('regenerate-token')
    async regenerateToken(@Request() req) {
        return this.authService.regenerateToken(req.user.id);
    }

    @Post('logout')
    async logout(@Request() req, @Res({ passthrough: true }) res: FastifyReply) {
        const accessToken = extractUserAccessToken(req) || '';
        const refreshToken = extractUserRefreshToken(req) || undefined;
        try {
            await this.authService.logout(accessToken, req.user?.id, refreshToken);
        } catch (err) {
            this.logger.warn(`Logout cleanup warning: ${(err as Error)?.message || err}`);
        } finally {
            clearUserSessionCookies(res, req);
        }
        return { success: true, message: 'Logged out successfully' };
    }

    @UseGuards(JwtAuthGuard)
    @Get('profile')
    async getProfile(@Request() req) {
        try {
            const user = await this.usersService.findOneById(req.user.id);
            if (!user) return null;

            const planTier = await this.planPermissionService.getUserPlan(user.id);
            const hasActivePlan = planTier !== PlanTier.FREE;

            let isConnected = false;
            if (hasActivePlan) {
                try {
                    const account = await this.accountService.findOneByUserId(user.id);
                    isConnected = account.isConnected;
                } catch (e) {
                    isConnected = false;
                }
            }

            const subscription = hasActivePlan
                ? await this.planPermissionService.getFullUserSubscription(user.id)
                : null;
            const trialEligible = hasActivePlan
                ? false
                : await this.subscriptionService.isEligibleForBasicTrial(user.id);

            // Strict zero-data isolation when user has no active plan (FREE / expired)
            // Also strips raw EA tokens, internal subscription IDs, and trial timestamps
            return {
                id: user.id,
                name: user.name,
                username: user.username,
                email: maskEmailAddress(user.email),
                emailVerified: Boolean(
                    user.emailVerifiedAt ||
                        user.googleId ||
                        user.githubId ||
                        user.isTwoFactorConfirmed,
                ),
                avatarUrl: hasActivePlan ? user.avatarUrl : null,
                whatsapp: hasActivePlan ? maskPhoneNumber(user.whatsapp) : null,
                twoFactorEnabled: Boolean(user.twoFactorEnabled),
                twoFactorMethod: user.twoFactorEnabled
                    ? user.isTwoFactorConfirmed
                        ? 'TOTP'
                        : 'EMAIL'
                    : 'NONE',
                hasPassword: Boolean(user.passwordHash),
                onboardingCompleted: Boolean(user.onboardingCompleted),
                dailyLossLimit: hasActivePlan ? user.dailyLossLimit : null,
                is_connected: hasActivePlan ? isConnected : false,
                tier: planTier,
                trialEligible,
                preferredLocale: user.preferredLocale || 'pt',
                timezone: user.timezone || null,
                subscription: subscription
                    ? {
                          status: subscription.status,
                          expiresAt: subscription.currentPeriodEnd,
                          planTier: planTier,
                      }
                    : null,
            };
        } catch (error) {
            console.error('Error in /api/auth/profile:', error);
            throw error;
        }
    }

    @UseGuards(JwtAuthGuard)
    @Throttle({ default: { limit: 6, ttl: 60000 } })
    @Get('profile/sensitive')
    async getSensitiveProfile(@Request() req) {
        const user = await this.usersService.findOneById(req.user.id);
        if (!user) return { email: '', whatsapp: null };
        return {
            email: user.email || '',
            whatsapp: user.whatsapp || null,
        };
    }

    @UseGuards(JwtAuthGuard)
    @Put('profile')
    async updateProfile(@Request() req, @Body() body: UpdateProfileDto) {
        return this.usersService.updateProfile(req.user.id, {
            name: body.name,
            username: body.username,
            avatarUrl: body.avatarUrl,
            dailyLossLimit: body.dailyLossLimit,
        });
    }

    @UseGuards(JwtAuthGuard)
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    @Post('profile/avatar')
    @UseInterceptors(new FastifyFileInterceptor('file', { allowedImageOnly: true, maxFileSizeBytes: 5 * 1024 * 1024 }))
    async uploadProfileAvatar(@Request() req, @UploadedFile() file) {
        return this.usersService.uploadAvatar(req.user.id, file);
    }

    @UseGuards(JwtAuthGuard)
    @Delete('profile/avatar')
    async deleteProfileAvatar(@Request() req) {
        return this.usersService.deleteAvatar(req.user.id);
    }

    @UseGuards(JwtAuthGuard)
    @Put('contact')
    async updateContact(@Request() req, @Body() body: UpdateContactDto) {
        return this.usersService.updateContact(req.user.id, body.whatsapp);
    }

    @UseGuards(JwtAuthGuard)
    @Put('preferences')
    async updatePreferences(@Request() req, @Body() body: UpdatePreferencesDto) {
        return this.usersService.updatePreferences(req.user.id, body);
    }

    @UseGuards(JwtAuthGuard)
    @Get('app-token')
    async getAppToken(@Request() req, @Query('accountId') queryAccountId?: string) {
        const accountId = queryAccountId || (req.headers['x-account-id'] as string) || undefined;
        return this.authService.getAppToken(req.user.id, accountId);
    }

    @Post('verify-2fa')
    @Throttle({ default: { limit: 6, ttl: 60000 } })
    async verify2fa(
        @Body() body: Verify2faDto,
        @Request() req,
        @Res({ passthrough: true }) res: FastifyReply,
    ) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        const result: any = await this.authService.verify2fa(
            body.twoFactorToken || body.userId || '',
            body.otp,
            ip,
            userAgent,
            this.getDeviceContext(req),
        );
        if (result?.token) {
            setUserSessionCookies(res, req, {
                accessToken: result.token,
                refreshToken: result.refreshToken,
                accessMaxAgeSeconds: result.accessMaxAgeSeconds,
                refreshMaxAgeSeconds: result.refreshMaxAgeSeconds,
                deviceToken: result.deviceToken,
            });
        }
        return result;
    }

    @Post('resend-2fa')
    @Throttle({ default: { limit: 3, ttl: 60000 } })
    async resend2fa(@Body() body: Resend2faDto, @Request() req) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        return this.authService.resend2fa(body.twoFactorToken || body.userId || '', ip, userAgent);
    }

    @UseGuards(JwtAuthGuard)
    @Put('2fa')
    async update2fa(
        @Request() req,
        @Body() body: Update2faDto,
        @Res({ passthrough: true }) res: FastifyReply,
    ) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        const result: any = await this.authService.setTwoFactor(
            req.user.id,
            body.enabled,
            {
                code: body.code,
                password: body.password,
            },
            ip,
            userAgent,
        );
        if (result?.token) {
            setUserSessionCookies(res, req, {
                accessToken: result.token,
                refreshToken: result.refreshToken,
            });
        }
        return result;
    }

    @UseGuards(JwtAuthGuard)
    @Post('2fa/setup')
    async setup2fa(@Request() req) {
        return this.authService.setupTwoFactor(req.user.id);
    }

    @UseGuards(JwtAuthGuard)
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    @Post('2fa/verify-setup')
    async verify2faSetup(
        @Request() req,
        @Body() body: Verify2faSetupDto,
        @Res({ passthrough: true }) res: FastifyReply,
    ) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        const result: any = await this.authService.verifyTwoFactorSetup(
            req.user.id,
            body.token,
            ip,
            userAgent,
        );
        if (result?.token) {
            setUserSessionCookies(res, req, {
                accessToken: result.token,
                refreshToken: result.refreshToken,
            });
        }
        return result;
    }

    @UseGuards(JwtAuthGuard)
    @Post('onboarding')
    async completeOnboarding(@Request() req, @Body() body: OnboardingSurveyDto) {
        return this.authService.saveOnboardingSurvey(req.user.id, body);
    }

    @UseGuards(JwtAuthGuard)
    @Get('onboarding/progress')
    async getOnboardingProgress(@Request() req) {
        return this.authService.getOnboardingProgress(req.user.id);
    }

    @UseGuards(JwtAuthGuard)
    @Patch('onboarding/progress')
    async updateOnboardingProgress(
        @Request() req,
        @Body() body: UpdateOnboardingProgressDto,
    ) {
        return this.authService.updateOnboardingProgress(req.user.id, body);
    }

    @UseGuards(JwtAuthGuard)
    @Get('devices')
    async getDevices(@Request() req) {
        return this.authService.listUserDevices(req.user.id, extractUserDeviceToken(req));
    }

    @UseGuards(JwtAuthGuard)
    @Post('devices/:id/trust')
    async trustDevice(@Request() req, @Param('id') id: string) {
        return this.authService.trustUserDevice(req.user.id, id);
    }

    @UseGuards(JwtAuthGuard)
    @Delete('devices/:id')
    async revokeDevice(@Request() req, @Param('id') id: string) {
        return this.authService.revokeUserDevice(req.user.id, id);
    }

    @UseGuards(JwtAuthGuard)
    @Get('sessions')
    async getSessions(@Request() req) {
        return this.authService.listUserSessions(
            req.user.id,
            extractUserAccessToken(req),
            extractUserRefreshToken(req),
            extractUserDeviceToken(req),
        );
    }

    @UseGuards(JwtAuthGuard)
    @Delete('sessions/:id')
    async revokeSession(
        @Request() req,
        @Param('id') id: string,
        @Res({ passthrough: true }) res: FastifyReply,
    ) {
        const result = await this.authService.revokeUserSession(
            req.user.id,
            id,
            extractUserAccessToken(req),
            extractUserRefreshToken(req),
        );
        if (result.revokedCurrent) {
            clearUserSessionCookies(res, req);
        }
        return result;
    }

    @UseGuards(JwtAuthGuard)
    @Post('sessions/revoke-others')
    async revokeOtherSessions(@Request() req) {
        return this.authService.revokeOtherUserSessions(
            req.user.id,
            extractUserAccessToken(req),
            extractUserRefreshToken(req),
        );
    }

    @UseGuards(JwtAuthGuard)
    @Throttle({ default: { limit: 4, ttl: 60000 } })
    @Post('2fa/email/send-code')
    async sendEmail2faCode(@Request() req, @Body() body: SendEmail2faCodeDto) {
        return this.authService.sendEmailTwoFactorCode(req.user.id, body.purpose);
    }

    @UseGuards(JwtAuthGuard)
    @Throttle({ default: { limit: 8, ttl: 60000 } })
    @Post('2fa/email/verify-setup')
    async verifyEmail2faSetup(
        @Request() req,
        @Body() body: VerifyEmail2faSetupDto,
        @Res({ passthrough: true }) res: FastifyReply,
    ) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        const result = await this.authService.verifyEmailTwoFactorSetup(
            req.user.id,
            body.code,
            ip,
            userAgent,
        );
        if (result?.token) {
            setUserSessionCookies(res, req, {
                accessToken: result.token,
                refreshToken: result.refreshToken,
            });
        }
        return result;
    }

    @UseGuards(JwtAuthGuard)
    @Throttle({ default: { limit: 3, ttl: 60000 } })
    @Post('account/delete/initiate')
    async initiateAccountDeletion(@Request() req, @Body() body: InitiateAccountDeletionDto) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        return this.authService.initiateAccountDeletion(
            req.user.id,
            body.password,
            body.reason,
            ip,
            userAgent,
        );
    }

    @UseGuards(JwtAuthGuard)
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    @Post('account/delete/confirm')
    async confirmAccountDeletion(
        @Request() req,
        @Body() body: ConfirmAccountDeletionDto,
        @Res({ passthrough: true }) res: FastifyReply,
    ) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        const result = await this.authService.confirmAccountDeletion(
            req.user.id,
            body,
            ip,
            userAgent,
        );
        clearUserSessionCookies(res, req);
        return result;
    }

    @Post('oauth/exchange')
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    async exchangeOAuthCode(
        @Body() body: OAuthExchangeDto,
        @Request() req,
        @Res({ passthrough: true }) res: FastifyReply,
    ) {
        const result: any = await this.authService.exchangeOAuthCode(body.code);
        if (result?.token) {
            setUserSessionCookies(res, req, {
                accessToken: result.token,
                refreshToken: result.refreshToken,
                accessMaxAgeSeconds: result.accessMaxAgeSeconds || undefined,
                refreshMaxAgeSeconds: result.refreshMaxAgeSeconds || undefined,
                deviceToken: result.deviceToken || extractUserDeviceToken(req),
            });
        }
        return result;
    }

    private resolveFrontendBaseUrl(): string {
        const configured = (
            this.configService.get<string>('FRONTEND_URL') ||
            this.configService.get<string>('BASE_URL') ||
            ''
        )
            .trim()
            .replace(/\/+$/, '');
        if (configured) return configured;

        const isProd =
            String(
                this.configService.get<string>('NODE_ENV') ?? process.env.NODE_ENV ?? '',
            ).toLowerCase() === 'production';
        return isProd ? 'https://torexjournal.com' : 'http://localhost:5173';
    }

    private redirectOAuthError(res: FastifyReply, errorCode: string) {
        const frontendUrl = this.resolveFrontendBaseUrl();
        const redirectUrl = new URL(`${frontendUrl}/login`);
        redirectUrl.searchParams.set('oauthError', errorCode);
        return res.code(302).header('Location', redirectUrl.toString()).send();
    }

    @Get('providers')
    getAuthProviders() {
        return {
            google: isGoogleOAuthConfigured(this.configService),
            passkey: Boolean(this.passkeyService),
        };
    }

    @UseGuards(JwtAuthGuard)
    @Get('passkey')
    async listPasskeys(@Request() req) {
        if (!this.passkeyService) {
            return { passkeys: [] };
        }
        const passkeys = await this.passkeyService.listUserPasskeys(req.user.id);
        return { passkeys };
    }

    @UseGuards(JwtAuthGuard)
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    @Post('passkey/register/options')
    async passkeyRegisterOptions(@Request() req) {
        const origin = typeof req.headers?.origin === 'string' ? req.headers.origin : undefined;
        return this.passkeyService!.generateRegistrationOptions(req.user.id, origin);
    }

    @UseGuards(JwtAuthGuard)
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    @Post('passkey/register/verify')
    async passkeyRegisterVerify(@Request() req, @Body() body: PasskeyRegisterVerifyDto) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        const origin = typeof req.headers?.origin === 'string' ? req.headers.origin : undefined;
        return this.passkeyService!.verifyRegistration(req.user.id, body, {
            ip,
            userAgent,
            origin,
        });
    }

    @UseGuards(JwtAuthGuard)
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    @Delete('passkey/:id')
    async deletePasskey(@Request() req, @Param('id') id: string) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        return this.passkeyService!.removePasskey(req.user.id, id, { ip, userAgent });
    }

    @Throttle({ default: { limit: 15, ttl: 60000 } })
    @Post('passkey/login/options')
    async passkeyLoginOptions(@Request() req, @Body() body: PasskeyLoginOptionsDto) {
        const origin = typeof req.headers?.origin === 'string' ? req.headers.origin : undefined;
        return this.passkeyService!.generateAuthenticationOptions(body?.email, origin);
    }

    @Throttle({ default: { limit: 15, ttl: 60000 } })
    @Post('passkey/login/verify')
    async passkeyLoginVerify(
        @Request() req,
        @Body() body: PasskeyLoginVerifyDto,
        @Res({ passthrough: true }) res: FastifyReply,
    ) {
        const ip = extractTrustedClientIp(req);
        const userAgent = req.headers['user-agent'];
        const origin = typeof req.headers?.origin === 'string' ? req.headers.origin : undefined;
        const result: any = await this.passkeyService!.verifyAuthentication(body, {
            ip,
            userAgent,
            origin,
            deviceContext: this.getDeviceContext(req),
        });
        if (result?.token) {
            setUserSessionCookies(res, req, {
                accessToken: result.token,
                refreshToken: result.refreshToken,
                accessMaxAgeSeconds: result.accessMaxAgeSeconds || undefined,
                refreshMaxAgeSeconds: result.refreshMaxAgeSeconds || undefined,
                deviceToken: result.deviceToken || extractUserDeviceToken(req),
            });
        }
        return result;
    }

    @UseGuards(GoogleOauthGuard)
    @Get('google')
    async googleAuth(@Request() req, @Res() res: FastifyReply) {
        if (req?.oauthError) {
            return this.redirectOAuthError(res, req.oauthError);
        }
        // Guard redirects to Google
    }

    @UseGuards(GoogleOauthGuard)
    @Get('google/callback')
    async googleAuthRedirect(@Request() req, @Res() res: FastifyReply) {
        if (req?.isAdminOAuthCallback) {
            if (!this.adminGoogleAuthService) {
                return res
                    .code(302)
                    .header(
                        'Location',
                        `${this.resolveFrontendBaseUrl()}/admin/login?oauthError=provider_unavailable`,
                    )
                    .send();
            }
            return this.adminGoogleAuthService.handleGoogleCallback(req, res);
        }

        if (req?.oauthError || !req?.user) {
            return this.redirectOAuthError(res, req?.oauthError || 'google_failed');
        }

        const frontendUrl = this.resolveFrontendBaseUrl();

        try {
            const ip = extractTrustedClientIp(req);
            const userAgent = req.headers['user-agent'];
            const result: any = await this.authService.validateGoogleUser(
                req.user,
                ip,
                userAgent,
                this.getDeviceContext(req),
            );

            const code = await this.authService.createOAuthExchangeCode({
                token: result.token || null,
                refreshToken: result.refreshToken || null,
                deviceToken: result.deviceToken || null,
                accessMaxAgeSeconds: result.accessMaxAgeSeconds || null,
                refreshMaxAgeSeconds: result.refreshMaxAgeSeconds || null,
                twoFactorRequired: 'twoFactorRequired' in result ? Boolean(result.twoFactorRequired) : false,
                twoFactorType: 'twoFactorType' in result ? result.twoFactorType || null : null,
                twoFactorToken: 'twoFactorToken' in result ? result.twoFactorToken || null : null,
                requiresContact: Boolean(result.requiresContact),
            });

            const redirectUrl = new URL(`${frontendUrl}/auth/callback`);
            redirectUrl.searchParams.append('code', code);
            return res.code(302).header('Location', redirectUrl.toString()).send();
        } catch (err: any) {
            const status = typeof err?.getStatus === 'function' ? err.getStatus() : err?.status;
            const msg = String(err?.message || '').toLowerCase();
            if (status === 403 || msg.includes('bloqueada')) {
                return this.redirectOAuthError(res, 'account_blocked');
            }
            if (msg.includes('verificado')) {
                return this.redirectOAuthError(res, 'email_not_verified');
            }
            this.logger.warn(`Google OAuth callback error: ${err?.message || 'unknown'}`);
            return this.redirectOAuthError(res, 'google_failed');
        }
    }
}
