import { ArgumentsHost, HttpStatus, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import { join } from 'path';
import { GenericExceptionFilter } from './generic-exception.filter';

const SAMPLE_INDEX_HTML = `<!doctype html>
<html lang="pt">
<head>
  <title>Torex Journal — Diário de Trading</title>
  <meta name="description" content="Plataforma institucional default" />
  <meta property="og:title" content="Torex Journal — Default OG" />
  <meta property="og:description" content="Default OG desc" />
  <meta property="og:url" content="https://torexjournal.com/" />
  <meta property="og:image" content="https://torexjournal.com/og-invite-banner.jpg" />
  <meta property="og:image:alt" content="Torex Journal" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Torex Journal — Twitter" />
  <meta name="twitter:description" content="Default Twitter desc" />
  <meta name="twitter:image" content="https://torexjournal.com/og-invite-banner.jpg" />
</head>
<body><div id="root"></div></body>
</html>`;

function createMockHost(url: string) {
    let sentStatus: number | undefined;
    let sentType: string | undefined;
    let sentPayload: any;
    const headers: Record<string, string> = {};

    const response = {
        header: jest.fn((k: string, v: string) => {
            headers[k.toLowerCase()] = v;
            return response;
        }),
        status: jest.fn((code: number) => {
            sentStatus = code;
            return response;
        }),
        type: jest.fn((mime: string) => {
            sentType = mime;
            return response;
        }),
        send: jest.fn((payload: any) => {
            sentPayload = payload;
            return payload;
        }),
    };

    const request = {
        method: 'GET',
        url,
        raw: { url },
        headers: {},
    };

    const host = {
        switchToHttp: () => ({
            getResponse: () => response,
            getRequest: () => request,
        }),
    } as unknown as ArgumentsHost;

    return {
        host,
        getResult: () => ({ sentStatus, sentType, sentPayload, headers }),
    };
}

describe('GenericExceptionFilter invite Open Graph meta injection', () => {
    let tempDir: string;
    const prevFrontendUrl = process.env.FRONTEND_URL;

    beforeAll(() => {
        tempDir = fs.mkdtempSync(join(os.tmpdir(), 'torex-og-test-'));
        fs.writeFileSync(join(tempDir, 'index.html'), SAMPLE_INDEX_HTML, 'utf8');
        process.env.FRONTEND_URL = 'https://torexjournal.com';
    });

    afterAll(() => {
        if (prevFrontendUrl === undefined) {
            delete process.env.FRONTEND_URL;
        } else {
            process.env.FRONTEND_URL = prevFrontendUrl;
        }
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    it('injects Portuguese VIP invite meta tags and HTML-escapes malicious inviter labels on /register?ref=...', async () => {
        const referralServiceMock = {
            resolvePublicInviterLabel: jest.fn().mockResolvedValue({
                code: 'TOREX99',
                inviterLabel: '@trader<script>"&',
            }),
        } as any;

        const filter = new GenericExceptionFilter(undefined, referralServiceMock);
        (filter as any).clientDist = tempDir;

        const { host, getResult } = createMockHost('/register?ref=torex99');
        const maybePromise = filter.catch(new NotFoundException(), host);
        await maybePromise;

        const res = getResult();
        expect(res.sentStatus).toBe(HttpStatus.OK);
        expect(res.sentType).toBe('text/html; charset=utf-8');
        expect(typeof res.sentPayload).toBe('string');

        const html = String(res.sentPayload);
        expect(html).toContain('Convite VIP de @trader&lt;script&gt;&quot;&amp;');
        expect(html).not.toContain('@trader<script>');
        expect(html).toContain('TOREX99');
        expect(html).toContain('https://torexjournal.com/og-invite-banner.jpg');
        expect(html).toContain('https://torexjournal.com/register?ref=TOREX99');
        expect(html).toContain('summary_large_image');
        expect(referralServiceMock.resolvePublicInviterLabel).toHaveBeenCalledWith('TOREX99');
    });

    it('injects English invite meta tags on /en/invite/TOREX99', async () => {
        const referralServiceMock = {
            resolvePublicInviterLabel: jest.fn().mockResolvedValue(null),
        } as any;

        const filter = new GenericExceptionFilter(undefined, referralServiceMock);
        (filter as any).clientDist = tempDir;

        const { host, getResult } = createMockHost('/en/invite/TOREX99');
        await filter.catch(new NotFoundException(), host);

        const res = getResult();
        expect(res.sentStatus).toBe(HttpStatus.OK);
        const html = String(res.sentPayload);
        expect(html).toContain('Exclusive Invite — Try Torex Journal Free (Code TOREX99)');
        expect(html).toContain('Start free with invite code TOREX99.');
        expect(html).toContain('https://torexjournal.com/en/invite/TOREX99');
        expect(html).toContain('https://torexjournal.com/og-invite-banner.jpg');
    });

    it('streams raw index.html without rewriting on non-invite SPA paths like /dashboard', () => {
        const referralServiceMock = {
            resolvePublicInviterLabel: jest.fn(),
        } as any;

        const filter = new GenericExceptionFilter(undefined, referralServiceMock);
        (filter as any).clientDist = tempDir;

        const { host, getResult } = createMockHost('/dashboard');
        filter.catch(new NotFoundException(), host);

        const res = getResult();
        expect(res.sentStatus).toBe(HttpStatus.OK);
        expect(res.sentType).toBe('text/html; charset=utf-8');
        // Non-invite fallback streams via fs.ReadStream instead of rewritten string
        expect(typeof res.sentPayload).not.toBe('string');
        res.sentPayload?.on?.('error', () => {});
        res.sentPayload?.destroy?.();
        expect(referralServiceMock.resolvePublicInviterLabel).not.toHaveBeenCalled();
    });
});
