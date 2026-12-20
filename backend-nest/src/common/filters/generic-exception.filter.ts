import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger, NotFoundException } from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import { join, resolve, extname, basename, sep } from 'path';
import * as fs from 'fs';
import { getCorrelationId } from '../observability/correlation.context';
import { TelemetryService } from '../observability/telemetry.service';
import { formatErrorDetails } from '../observability/error-formatter';
import { captureBackendException } from '../observability/sentry.bootstrap';
import {
    SUPPORT_EMAIL,
    sanitizePublicErrorResponse,
} from '../observability/error-sanitizer.util';
import type { ReferralService } from '../../users/referral.service';

const MIME_TYPES: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.txt': 'text/plain; charset=utf-8',
    '.xml': 'application/xml; charset=utf-8',
};

function escapeHtmlAttr(value: string): string {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function replaceMetaContent(
    html: string,
    attrName: 'name' | 'property',
    attrValue: string,
    nextContent: string,
): string {
    const escapedAttr = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedContent = escapeHtmlAttr(nextContent);
    const pattern = new RegExp(
        `(<meta\\s+[^>]*${attrName}=["']${escapedAttr}["'][^>]*\\scontent=)["'][^"']*["']([^>]*>)`,
        'i',
    );
    if (pattern.test(html)) {
        return html.replace(pattern, `$1"${escapedContent}"$2`);
    }
    const reversePattern = new RegExp(
        `(<meta\\s+[^>]*content=)["'][^"']*["']([^>]*${attrName}=["']${escapedAttr}["'][^>]*>)`,
        'i',
    );
    if (reversePattern.test(html)) {
        return html.replace(reversePattern, `$1"${escapedContent}"$2`);
    }
    return html;
}

@Catch()
export class GenericExceptionFilter implements ExceptionFilter {
    private readonly logger = new Logger(GenericExceptionFilter.name);
    private cachedIndexHtml: { path: string; mtimeMs: number; content: string } | null = null;

    constructor(
        private readonly telemetry?: TelemetryService,
        private readonly referralService?: ReferralService,
    ) {}
    private readonly clientDist = [
        join(process.cwd(), '..', 'client', 'dist'),
        join(process.cwd(), 'client', 'dist'),
        join(__dirname, '..', '..', '..', '..', 'client', 'dist'),
        join(__dirname, '..', '..', '..', 'client', 'dist'),
    ].find(p => fs.existsSync(p)) || join(process.cwd(), '..', 'client', 'dist');

    private extractInviteDescriptor(
        rawUrl: string,
        cleanPath: string,
    ): { code: string; isEn: boolean; canonicalPath: string } | null {
        const normalizedPath = (cleanPath || '/').replace(/\/+$/, '') || '/';
        const isEn = normalizedPath === '/en' || normalizedPath.startsWith('/en/');

        // Match /invite/:code, /pt/invite/:code, /en/invite/:code
        const inviteMatch = normalizedPath.match(/^\/(?:(?:pt|en)\/)?invite\/([A-Za-z0-9_-]{4,32})$/i);
        if (inviteMatch) {
            const code = inviteMatch[1].toUpperCase();
            return {
                code,
                isEn,
                canonicalPath: `${normalizedPath}`,
            };
        }

        // Match /register, /pt/register, /en/register with ?ref=CODE or ?referral=CODE
        if (/^\/(?:(?:pt|en)\/)?register$/i.test(normalizedPath)) {
            const qIndex = rawUrl.indexOf('?');
            if (qIndex === -1) return null;
            try {
                const params = new URLSearchParams(rawUrl.slice(qIndex + 1));
                const rawCode = (params.get('ref') || params.get('referral') || '').trim();
                if (!/^[A-Za-z0-9_-]{4,32}$/.test(rawCode)) return null;
                const code = rawCode.toUpperCase();
                return {
                    code,
                    isEn,
                    canonicalPath: `${normalizedPath}?ref=${encodeURIComponent(code)}`,
                };
            } catch {
                return null;
            }
        }

        return null;
    }

    private readIndexHtmlCached(indexPath: string): string | null {
        try {
            const stat = fs.statSync(indexPath);
            if (
                this.cachedIndexHtml &&
                this.cachedIndexHtml.path === indexPath &&
                this.cachedIndexHtml.mtimeMs === stat.mtimeMs
            ) {
                return this.cachedIndexHtml.content;
            }
            const content = fs.readFileSync(indexPath, 'utf8');
            this.cachedIndexHtml = { path: indexPath, mtimeMs: stat.mtimeMs, content };
            return content;
        } catch {
            return null;
        }
    }

    private async resolveInviteMetaHtml(
        indexPath: string,
        rawUrl: string,
        cleanPath: string,
    ): Promise<string | null> {
        const descriptor = this.extractInviteDescriptor(rawUrl, cleanPath);
        if (!descriptor) return null;

        const baseHtml = this.readIndexHtmlCached(indexPath);
        if (!baseHtml) return null;

        let inviterLabel: string | null = null;
        if (this.referralService?.resolvePublicInviterLabel) {
            try {
                const lookupPromise = this.referralService
                    .resolvePublicInviterLabel(descriptor.code)
                    .catch(() => null);
                const timeoutPromise = new Promise<null>((resolveTimeout) =>
                    setTimeout(() => resolveTimeout(null), 400),
                );
                const info = await Promise.race([lookupPromise, timeoutPromise]);
                if (info?.inviterLabel) {
                    inviterLabel = info.inviterLabel;
                }
            } catch {
                inviterLabel = null;
            }
        }

        const baseUrl = String(
            process.env.FRONTEND_URL || process.env.BASE_URL || 'https://torexjournal.com',
        )
            .trim()
            .replace(/\/+$/, '');

        const title = descriptor.isEn
            ? inviterLabel
                ? `VIP Invite from ${inviterLabel} — Try Torex Journal Free`
                : `Exclusive Invite — Try Torex Journal Free (Code ${descriptor.code})`
            : inviterLabel
              ? `Convite VIP de ${inviterLabel} — Teste o Torex Journal Grátis`
              : `Convite Exclusivo — Teste o Torex Journal Grátis (Código ${descriptor.code})`;

        const description = descriptor.isEn
            ? `Automated trading journal, Torex AI Coach, Market Replay Backtesting & MT5/Deriv sync. Start free with invite code ${descriptor.code}.`
            : `Diário de trading automático, Torex AI Coach, Backtesting com Replay e sincronização MT5/Deriv. Crie sua conta grátis com o código ${descriptor.code}.`;

        const bannerUrl = `${baseUrl}/og-invite-banner.jpg`;
        const ogUrl = `${baseUrl}${descriptor.canonicalPath}`;

        let html = baseHtml.replace(
            /<title>[\s\S]*?<\/title>/i,
            `<title>${escapeHtmlAttr(title)}</title>`,
        );
        html = replaceMetaContent(html, 'name', 'description', description);
        html = replaceMetaContent(html, 'property', 'og:title', title);
        html = replaceMetaContent(html, 'property', 'og:description', description);
        html = replaceMetaContent(html, 'property', 'og:url', ogUrl);
        html = replaceMetaContent(html, 'property', 'og:image', bannerUrl);
        html = replaceMetaContent(html, 'property', 'og:image:alt', title);
        html = replaceMetaContent(html, 'name', 'twitter:card', 'summary_large_image');
        html = replaceMetaContent(html, 'name', 'twitter:title', title);
        html = replaceMetaContent(html, 'name', 'twitter:description', description);
        html = replaceMetaContent(html, 'name', 'twitter:image', bannerUrl);
        return html;
    }

    private findFallbackBundle(cleanPath: string): string | null {
        try {
            // Se o navegador/Cloudflare pedir um hash antigo de index-*.js ou index-*.css após novo build,
            // entrega o bundle atual do disco com no-store para evitar tela branca
            const assetMatch = cleanPath.match(/^\/assets\/(index|workbox-window\.prod\.es5)-[a-zA-Z0-9_-]+\.(js|css)$/);
            if (assetMatch) {
                const [, prefix, ext] = assetMatch;
                const assetsDir = join(this.clientDist, 'assets');
                if (fs.existsSync(assetsDir)) {
                    const files = fs.readdirSync(assetsDir);
                    const replacement = files.find(f => f.startsWith(`${prefix}-`) && f.endsWith(`.${ext}`));
                    if (replacement) {
                        return join(assetsDir, replacement);
                    }
                }
            }

            // Fallback para workbox-*.js na raiz do client/dist
            const workboxRootMatch = cleanPath.match(/^\/(workbox-[a-zA-Z0-9_-]+\.js)$/);
            if (workboxRootMatch && fs.existsSync(this.clientDist)) {
                const files = fs.readdirSync(this.clientDist);
                const replacement = files.find(f => /^workbox-[a-zA-Z0-9_-]+\.js$/.test(f));
                if (replacement) {
                    return join(this.clientDist, replacement);
                }
            }
        } catch (err) {
            this.logger.warn(`Fallback bundle lookup error: ${err?.message || err}`);
        }
        return null;
    }

    catch(exception: any, host: ArgumentsHost) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse<FastifyReply>();
        const request = ctx.getRequest<FastifyRequest>();

        const url = request.raw?.url || request.url || '';
        let cleanPath = '/';
        try {
            cleanPath = decodeURIComponent(url.split('?')[0]);
        } catch {
            cleanPath = url.split('?')[0] || '/';
        }

        const isReadNavigation = request.method === 'GET' || request.method === 'HEAD';
        if (
            isReadNavigation &&
            exception instanceof NotFoundException &&
            !cleanPath.startsWith('/api') &&
            !cleanPath.startsWith('/uploads')
        ) {
            const resolvedDist = resolve(this.clientDist);
            const candidateFile = resolve(this.clientDist, '.' + cleanPath);

            // 1. Se o arquivo estático existe no disco (mesmo gerado após o boot do NestJS), serve diretamente
            if (
                (candidateFile === resolvedDist || candidateFile.startsWith(resolvedDist + sep)) &&
                fs.existsSync(candidateFile) &&
                fs.statSync(candidateFile).isFile()
            ) {
                const ext = extname(candidateFile).toLowerCase();
                const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
                const fileName = basename(candidateFile);
                const isMutableEntry =
                    ext === '.html' ||
                    ext === '.webmanifest' ||
                    fileName === 'sw.js' ||
                    fileName === 'registerSW.js' ||
                    /^workbox-[a-zA-Z0-9_-]+\.js$/.test(fileName);

                response.header(
                    'Cache-Control',
                    isMutableEntry
                        ? 'no-cache, no-store, must-revalidate'
                        : 'public, max-age=31536000, immutable'
                );
                return response.status(HttpStatus.OK).type(mimeType).send(fs.createReadStream(candidateFile));
            }

            // 2. Se pediu um hash antigo de /assets/index-*.js ou /assets/index-*.css, serve o bundle atual sem cachear o nome antigo
            const fallbackBundle = this.findFallbackBundle(cleanPath);
            if (fallbackBundle && fs.existsSync(fallbackBundle)) {
                const ext = extname(fallbackBundle).toLowerCase();
                const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
                response.header('Cache-Control', 'no-cache, no-store, must-revalidate');
                return response.status(HttpStatus.OK).type(mimeType).send(fs.createReadStream(fallbackBundle));
            }

            // 3. SPA Fallback: rotas de navegação GET sem extensão entregam o index.html
            if (!/\.[a-zA-Z0-9]+$/.test(cleanPath)) {
                const indexPath = join(this.clientDist, 'index.html');
                if (fs.existsSync(indexPath)) {
                    response.header('Cache-Control', 'no-cache, no-store, must-revalidate');
                    response.header('Pragma', 'no-cache');
                    response.header('Expires', '0');

                    if (this.extractInviteDescriptor(url, cleanPath)) {
                        return this.resolveInviteMetaHtml(indexPath, url, cleanPath)
                            .then((inviteHtml) => {
                                if (inviteHtml) {
                                    return response
                                        .status(HttpStatus.OK)
                                        .type('text/html; charset=utf-8')
                                        .send(inviteHtml);
                                }
                                return response
                                    .status(HttpStatus.OK)
                                    .type('text/html; charset=utf-8')
                                    .send(fs.createReadStream(indexPath));
                            })
                            .catch(() =>
                                response
                                    .status(HttpStatus.OK)
                                    .type('text/html; charset=utf-8')
                                    .send(fs.createReadStream(indexPath)),
                            );
                    }

                    return response.status(HttpStatus.OK).type('text/html; charset=utf-8').send(fs.createReadStream(indexPath));
                }
            }
        }

        let status = HttpStatus.INTERNAL_SERVER_ERROR;
        let rawMessage = '';
        let detailedTechnicalReason = '';
        let exceptionName: string | null = null;
        let errorCode: string | null = null;
        let stackTrace: string | null = null;
        let structuredMeta: Record<string, unknown> = {};

        const correlationId =
            (request.headers?.['x-correlation-id'] as string) || getCorrelationId();
        const reqUserId =
            (request as any)?.user?.id ||
            (request as any)?.user?.userId ||
            (request as any)?.admin?.email ||
            null;

        if (exception instanceof HttpException) {
            status = exception.getStatus();
            exceptionName = exception.name || 'HttpException';
            const resObj: any = exception.getResponse();
            if (typeof resObj === 'string') {
                rawMessage = resObj;
                detailedTechnicalReason = resObj;
            } else if (typeof resObj === 'object' && resObj !== null) {
                if (Array.isArray(resObj.message)) {
                    rawMessage = String(resObj.message[0] || '');
                    detailedTechnicalReason = resObj.message.join('; ');
                } else {
                    rawMessage = String(resObj.message || '');
                    detailedTechnicalReason = rawMessage;
                }
                if (typeof resObj.code === 'string' && resObj.code.trim()) {
                    structuredMeta.code = resObj.code.trim();
                }
                if (typeof resObj.requiredPlan === 'string' && resObj.requiredPlan.trim()) {
                    structuredMeta.requiredPlan = resObj.requiredPlan.trim();
                }
                if (typeof resObj.monthlyLimit === 'number' && Number.isFinite(resObj.monthlyLimit)) {
                    structuredMeta.monthlyLimit = resObj.monthlyLimit;
                }
                if (typeof resObj.credits === 'number' && Number.isFinite(resObj.credits)) {
                    structuredMeta.credits = resObj.credits;
                }
            }
            if (exception.cause) {
                const causeText = formatErrorDetails(exception.cause);
                detailedTechnicalReason = detailedTechnicalReason
                    ? `${detailedTechnicalReason} | cause: ${causeText}`
                    : causeText;
                const causeObj = exception.cause as any;
                if (causeObj?.code) errorCode = String(causeObj.code);
                if (causeObj?.stack) stackTrace = String(causeObj.stack);
            }
            if (!stackTrace && exception.stack) {
                stackTrace = String(exception.stack);
            }
        } else {
            exceptionName =
                typeof exception?.name === 'string' ? exception.name : 'UnhandledError';
            if (exception?.code !== undefined && exception?.code !== null) {
                errorCode = String(exception.code);
            }
            detailedTechnicalReason = formatErrorDetails(exception);
            stackTrace = typeof exception?.stack === 'string' ? exception.stack : null;
        }

        const sanitized = sanitizePublicErrorResponse({
            status,
            rawMessage,
            path: cleanPath,
            correlationId,
        });

        const isApiRoute = cleanPath.startsWith('/api');
        const shouldRecordInAdmin =
            status >= 500 ||
            (isApiRoute && sanitized.wasSanitized) ||
            (isApiRoute &&
                status >= 400 &&
                status !== HttpStatus.UNAUTHORIZED &&
                status !== HttpStatus.NOT_FOUND);

        if (status >= 500) {
            this.logger.error(
                `[${sanitized.errorRef}] HTTP ${status} em ${request.method} ${cleanPath}: ${detailedTechnicalReason || rawMessage}`,
                stackTrace || undefined,
            );
        } else if (sanitized.wasSanitized && isApiRoute) {
            this.logger.warn(
                `[${sanitized.errorRef}] HTTP ${status} sanitizado em ${request.method} ${cleanPath}: ${detailedTechnicalReason || rawMessage}`,
            );
        } else if (
            status >= 400 &&
            isApiRoute &&
            status !== HttpStatus.UNAUTHORIZED &&
            status !== HttpStatus.NOT_FOUND
        ) {
            this.logger.warn(
                `[${sanitized.errorRef}] HTTP ${status} em ${request.method} ${cleanPath}: ${detailedTechnicalReason || rawMessage}`,
            );
        }

        if (shouldRecordInAdmin) {
            this.telemetry?.recordTechnicalError({
                errorRef: sanitized.errorRef,
                domain: sanitized.domainCode,
                severity:
                    status >= 500
                        ? 'critical'
                        : sanitized.wasSanitized
                          ? 'error'
                          : 'warning',
                statusCode: status,
                method: request.method,
                path: cleanPath,
                userId: reqUserId ? String(reqUserId) : null,
                exceptionName,
                errorCode,
                technicalMessage: detailedTechnicalReason || rawMessage || sanitized.publicError,
                publicMessage: sanitized.publicMessage,
                wasSanitized: sanitized.wasSanitized,
                stack: status >= 500 || sanitized.wasSanitized ? stackTrace : null,
                correlationId,
                meta: {
                    domainLabel: sanitized.domainLabel,
                },
            });
        }

        if (status >= 500 || (isApiRoute && sanitized.wasSanitized)) {
            captureBackendException(exception, {
                errorRef: sanitized.errorRef,
                domain: sanitized.domainCode,
                severity: status >= 500 ? 'critical' : 'error',
                statusCode: status,
                method: request.method,
                path: cleanPath,
                userId: reqUserId ? String(reqUserId) : null,
                correlationId,
                meta: {
                    domainLabel: sanitized.domainLabel,
                    errorCode,
                },
            });
        }

        // Impede que CDNs (como Cloudflare) façam cache de respostas 404/500
        response.header('Cache-Control', 'no-store, no-cache, must-revalidate');
        response.header('X-Error-Ref', sanitized.errorRef);
        if (correlationId) {
            response.header('X-Correlation-Id', correlationId);
        }
        response.status(status).send({
            statusCode: status,
            message: sanitized.publicMessage,
            error: sanitized.publicError,
            errorRef: sanitized.errorRef,
            supportEmail: SUPPORT_EMAIL,
            ...structuredMeta,
        });
    }
}

