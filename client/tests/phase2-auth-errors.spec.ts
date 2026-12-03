import test from 'node:test';
import assert from 'node:assert/strict';
import { getApiMessage, sanitizeClientErrorMessage } from '../src/lib/authErrors.ts';
import { encryptRequestJsonEnvelope, ServerKemPublicBundle } from '../src/lib/payloadCrypto.ts';

test('getApiMessage and sanitizeClientErrorMessage strip statusCode, ThrottlerException, Falha na validação, and JSON leaks', () => {
    assert.equal(
        sanitizeClientErrorMessage('ThrottlerException: Too Many Requests', 429, 'Erro', 'pt'),
        'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.',
    );
    assert.equal(
        sanitizeClientErrorMessage('Request failed with status code 400', 400, 'Erro ao entrar.', 'pt'),
        'Erro ao entrar.',
    );
    assert.equal(
        sanitizeClientErrorMessage('Falha na validação do payload', 400, 'Verifique os dados informados.', 'pt'),
        'Verifique os dados informados.',
    );
    assert.equal(
        sanitizeClientErrorMessage('{"statusCode":500,"message":"Internal"}', 500, 'Tente novamente.', 'pt'),
        'Tente novamente.',
    );

    const axiosErr = {
        response: {
            status: 429,
            data: { message: 'ThrottlerException: Too Many Requests' },
        },
    };
    assert.equal(
        getApiMessage(axiosErr, 'Erro', 'en'),
        'Too many attempts. Wait a few moments and try again.',
    );

    // Preserves clean user-facing message
    const cleanErr = {
        response: {
            status: 400,
            data: { message: 'E-mail ou senha incorretos.' },
        },
    };
    assert.equal(getApiMessage(cleanErr, 'Erro', 'pt'), 'E-mail ou senha incorretos.');
});

test('encryptRequestJsonEnvelope applies server clockOffsetMs to timestamp', async () => {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return;

    const serverPair = await subtle.generateKey(
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveBits'],
    );
    const rawPub = new Uint8Array(await subtle.exportKey('raw', serverPair.publicKey));
    let binary = '';
    for (let i = 0; i < rawPub.length; i += 1) binary += String.fromCharCode(rawPub[i]);
    const pubB64Url = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

    const bundle: ServerKemPublicBundle = {
        alg: 'ecdh-p256-aes256gcm-req-v1',
        kid: 'sk_test_1',
        pub: pubB64Url,
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    };

    const offsetMs = 600_000; // +10 minutes
    const expectedSec = Math.floor((Date.now() + offsetMs) / 1000);
    const result = await encryptRequestJsonEnvelope({ email: 'a@b.com' }, bundle, offsetMs);

    assert.ok(result);
    const actualSec = Number(result!.timestamp);
    assert.equal(Math.abs(actualSec - expectedSec) <= 2, true);
});
