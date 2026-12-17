import * as dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: '../.env' });
dotenv.config({ path: 'backend-nest/.env' });

import * as fs from 'fs';
import * as path from 'path';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../app.module';
import { buildOpenApiDocument } from '../common/openapi/openapi.setup';

async function exportOpenApi() {
    const app = await NestFactory.create<NestFastifyApplication>(
        AppModule,
        new FastifyAdapter(),
        { logger: ['error', 'warn'] },
    );

    try {
        app.setGlobalPrefix('api');
        const document = buildOpenApiDocument(app);
        const outputPath = path.resolve(process.cwd(), 'openapi.json');
        fs.writeFileSync(outputPath, JSON.stringify(document, null, 2), 'utf8');
        const pathCount = Object.keys(document.paths || {}).length;
        console.log(`✅ OpenAPI schema exported to ${outputPath} (${pathCount} paths)`);
    } finally {
        await app.close();
    }
}

exportOpenApi()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error('❌ Failed to export OpenAPI schema:', err?.message || err);
        process.exit(1);
    });
