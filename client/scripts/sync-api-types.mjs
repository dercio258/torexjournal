import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const defaultLocalSpec = path.resolve(clientRoot, '..', 'backend-nest', 'openapi.json');
const outputFile = path.resolve(clientRoot, 'src', 'types', 'api.generated.ts');

const sourceArg = process.argv[2] || process.env.OPENAPI_SOURCE;
const defaultUrl = process.env.OPENAPI_URL || 'http://127.0.0.1:3000/api/docs-json';

function resolveSource() {
    if (sourceArg) return sourceArg;
    if (fs.existsSync(defaultLocalSpec)) return defaultLocalSpec;
    return defaultUrl;
}

const source = resolveSource();
const binPath = path.resolve(
    clientRoot,
    'node_modules',
    'openapi-typescript',
    'bin',
    'cli.js',
);

if (!fs.existsSync(binPath)) {
    console.error('❌ openapi-typescript CLI não encontrado. Execute "npm install" em client/.');
    process.exit(1);
}

fs.mkdirSync(path.dirname(outputFile), { recursive: true });
console.log(`🔄 Gerando tipos OpenAPI a partir de: ${source}`);

try {
    execFileSync(process.execPath, [binPath, source, '-o', outputFile], {
        stdio: 'inherit',
        cwd: clientRoot,
    });
    console.log(`✅ Tipos sincronizados em: ${outputFile}`);
} catch (err) {
    console.error(
        '❌ Falha ao gerar tipos OpenAPI. Certifique-se de que o backend está a correr (http://127.0.0.1:3000/api/docs-json) ou execute "npm run openapi:export" em backend-nest/.',
    );
    process.exit(1);
}
