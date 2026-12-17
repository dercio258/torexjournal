import { LoggerService } from '@nestjs/common';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { RedisSecurityService } from '../security/redis-security.service';
import { AdminAccountsService } from '../../admin/admin-accounts.service';
import { verifyAdminFastifyRequest } from '../queues/bull-board.setup';

export const OPENAPI_DOCS_PATH = 'api/docs';
export const OPENAPI_JSON_PATH = 'api/docs-json';

export function buildOpenApiDocument(app: NestFastifyApplication): OpenAPIObject {
    const config = new DocumentBuilder()
        .setTitle('Torex Journal API')
        .setDescription(
            'API institucional da plataforma Torex Journal (Auth, Dashboard, MT5/Deriv Sync, Pagamentos, IA, CRM e Admin).',
        )
        .setVersion('1.0.0')
        .addBearerAuth(
            {
                type: 'http',
                scheme: 'bearer',
                bearerFormat: 'JWT',
                description: 'Token JWT do utilizador',
            },
            'user-jwt',
        )
        .addBearerAuth(
            {
                type: 'http',
                scheme: 'bearer',
                bearerFormat: 'JWT',
                description: 'Token JWT administrativo (OTP verificado)',
            },
            'admin-jwt',
        )
        .build();

    return SwaggerModule.createDocument(app, config, {
        operationIdFactory: (controllerKey: string, methodKey: string) =>
            `${controllerKey.replace(/Controller$/, '')}_${methodKey}`,
    });
}

export function setupOpenApi(
    app: NestFastifyApplication,
    configService: ConfigService,
    logger: LoggerService,
): OpenAPIObject | null {
    const isProd = (configService.get<string>('NODE_ENV') ?? process.env.NODE_ENV) === 'production';
    const flagRaw = String(configService.get<string>('ENABLE_SWAGGER') ?? '').trim().toLowerCase();
    const enabled = flagRaw ? flagRaw === 'true' : !isProd;

    if (!enabled) {
        return null;
    }

    const document = buildOpenApiDocument(app);

    if (isProd) {
        const jwtService = app.get(JwtService, { strict: false });
        const redisSecurity = app.get(RedisSecurityService, { strict: false });
        let adminAccountsService: AdminAccountsService | undefined;
        try {
            adminAccountsService = app.get(AdminAccountsService, { strict: false });
        } catch {
            adminAccountsService = undefined;
        }

        const fastifyInstance = app.getHttpAdapter().getInstance();
        fastifyInstance.addHook('onRequest', async (req: any, reply: any) => {
            const cleanPath = String(req?.url || '').split('?')[0];
            if (cleanPath !== `/${OPENAPI_JSON_PATH}` && !cleanPath.startsWith(`/${OPENAPI_DOCS_PATH}`)) {
                return;
            }
            const auth = await verifyAdminFastifyRequest(req, {
                configService,
                jwtService,
                redisSecurity,
                adminAccountsService,
            });
            if (!auth.ok) {
                const status = auth.status || 401;
                reply.code(status).send({
                    statusCode: status,
                    message: auth.message || 'Não autorizado.',
                });
                return reply;
            }
        });
    }

    SwaggerModule.setup(OPENAPI_DOCS_PATH, app, document, {
        jsonDocumentUrl: OPENAPI_JSON_PATH,
        swaggerOptions: {
            persistAuthorization: true,
        },
    });

    logger.log(
        `OpenAPI Swagger mounted at /${OPENAPI_DOCS_PATH} (JSON: /${OPENAPI_JSON_PATH})`,
        'OpenAPI',
    );
    return document;
}
