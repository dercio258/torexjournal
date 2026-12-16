export type SocialInviteFormat = 'landscape' | 'story' | 'square';
export type SocialInviteTheme = 'emerald' | 'indigo' | 'amber';

export interface SocialInviteCardOptions {
    format: SocialInviteFormat;
    theme: SocialInviteTheme;
    locale: 'pt' | 'en';
    referralCode?: string;
    inviterHandle?: string;
    shareUrl: string;
    planHighlight?: string;
}

interface PaletteSpec {
    bgTop: string;
    bgBottom: string;
    accent: string;
    accentSoft: string;
    accentGlow: string;
    secondaryGlow: string;
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
    ctaBgStart: string;
    ctaBgEnd: string;
    ctaText: string;
}

const PALETTES: Record<SocialInviteTheme, PaletteSpec> = {
    emerald: {
        bgTop: '#060B14',
        bgBottom: '#0A171C',
        accent: '#10B981',
        accentSoft: 'rgba(16, 185, 129, 0.16)',
        accentGlow: 'rgba(16, 185, 129, 0.28)',
        secondaryGlow: 'rgba(56, 189, 248, 0.14)',
        badgeBg: 'rgba(16, 185, 129, 0.14)',
        badgeText: '#6EE7B7',
        badgeBorder: 'rgba(16, 185, 129, 0.35)',
        ctaBgStart: '#10B981',
        ctaBgEnd: '#059669',
        ctaText: '#04120D',
    },
    indigo: {
        bgTop: '#070816',
        bgBottom: '#11102A',
        accent: '#818CF8',
        accentSoft: 'rgba(99, 102, 241, 0.18)',
        accentGlow: 'rgba(99, 102, 241, 0.30)',
        secondaryGlow: 'rgba(168, 85, 247, 0.18)',
        badgeBg: 'rgba(99, 102, 241, 0.16)',
        badgeText: '#C7D2FE',
        badgeBorder: 'rgba(129, 140, 248, 0.38)',
        ctaBgStart: '#6366F1',
        ctaBgEnd: '#7C3AED',
        ctaText: '#FFFFFF',
    },
    amber: {
        bgTop: '#0B0906',
        bgBottom: '#1A1309',
        accent: '#F59E0B',
        accentSoft: 'rgba(245, 158, 11, 0.16)',
        accentGlow: 'rgba(245, 158, 11, 0.28)',
        secondaryGlow: 'rgba(16, 185, 129, 0.14)',
        badgeBg: 'rgba(245, 158, 11, 0.14)',
        badgeText: '#FDE68A',
        badgeBorder: 'rgba(245, 158, 11, 0.36)',
        ctaBgStart: '#F59E0B',
        ctaBgEnd: '#D97706',
        ctaText: '#140C02',
    },
};

export const SOCIAL_FORMAT_DIMENSIONS: Record<SocialInviteFormat, { width: number; height: number }> = {
    landscape: { width: 1200, height: 630 },
    story: { width: 1080, height: 1920 },
    square: { width: 1080, height: 1080 },
};

let cachedBrandIconPromise: Promise<HTMLImageElement | null> | null = null;

function loadBrandIcon(): Promise<HTMLImageElement | null> {
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
        return Promise.resolve(null);
    }
    if (!cachedBrandIconPromise) {
        cachedBrandIconPromise = new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = '/pwa-192x192.png';
        });
    }
    return cachedBrandIconPromise;
}

function drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

function wrapText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
    maxLines = 4,
): string[] {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
        const test = current ? `${current} ${word}` : word;
        if (ctx.measureText(test).width <= maxWidth) {
            current = test;
        } else {
            if (current) lines.push(current);
            current = word;
            if (lines.length === maxLines - 1) {
                break;
            }
        }
    }
    if (current && lines.length < maxLines) {
        lines.push(current);
    }
    // Truncate overflow on last line safely
    if (lines.length === maxLines) {
        let last = lines[maxLines - 1];
        while (ctx.measureText(`${last}...`).width > maxWidth && last.length > 3) {
            last = last.slice(0, -1);
        }
        if (words.join(' ') !== lines.join(' ')) {
            lines[maxLines - 1] = `${last.replace(/[.,;:\s]+$/, '')}`;
        }
    }
    return lines;
}

function getThemeCopy(theme: SocialInviteTheme, isEn: boolean, planHighlight?: string) {
    if (theme === 'indigo') {
        return {
            eyebrow: isEn ? 'VIP INVITE · AI TRADING COACH' : 'CONVITE VIP · AI COACH 24/7',
            headline: isEn
                ? 'Your AI Partner for Every Session & Backtest.'
                : 'Seu Parceiro de IA em Cada Trade e Backtest.',
            subhead: planHighlight
                ? isEn
                    ? `Start with ${planHighlight} access — AI Coach, tick-by-tick replay and automatic broker sync.`
                    : `Comece com acesso ${planHighlight} — AI Coach comportamental, replay e sincronização automática.`
                : isEn
                  ? 'Spot execution leaks with Torex AI, practice on historical replay and sync MT5/Deriv automatically.'
                  : 'Identifique falhas com o Torex AI, pratique no Replay histórico e sincronize MT5/Deriv automaticamente.',
            tiles: isEn
                ? [
                      { title: 'Torex AI Coach', desc: 'Anti-tilt & behavioral diagnostics' },
                      { title: 'Market Replay', desc: 'Fast tick-level backtesting' },
                      { title: 'MT5 & Deriv Sync', desc: '+80 brokers connected' },
                  ]
                : [
                      { title: 'Torex AI Coach', desc: 'Diagnóstico anti-tilt e padrões' },
                      { title: 'Backtest Replay', desc: 'Simulador histórico tick a tick' },
                      { title: 'Sync MT5 & Deriv', desc: '+80 corretoras integradas' },
                  ],
        };
    }

    if (theme === 'amber') {
        return {
            eyebrow: isEn ? 'PROP FIRM & CONSISTENCY INVITE' : 'CONVITE · DISCIPLINA DE PROP FIRM',
            headline: isEn
                ? 'Pass Challenges & Protect Funded Capital.'
                : 'Passe em Mesas & Proteja Seu Capital Real.',
            subhead: planHighlight
                ? isEn
                    ? `Join with ${planHighlight} access — real-time drawdown guardrails, MFE/MAE edge & playbooks.`
                    : `Entre com acesso ${planHighlight} — auditoria de drawdown em tempo real, MFE/MAE e playbooks.`
                : isEn
                  ? 'Institutional risk guardrails, MFE/MAE exit precision and consistency analytics built for funded traders.'
                  : 'Regras de drawdown em tempo real, precisão de saída MFE/MAE e métricas para contas financiadas.',
            tiles: isEn
                ? [
                      { title: 'Drawdown Guard', desc: 'Daily & max risk tracking' },
                      { title: 'Edge & Expectancy', desc: 'R-multiple & MFE/MAE' },
                      { title: 'Strategy Playbooks', desc: 'Validated setup rules' },
                  ]
                : [
                      { title: 'Proteção Drawdown', desc: 'Limites diários em tempo real' },
                      { title: 'Edge & Expectativa', desc: 'Métricas R-múltiplo e MFE/MAE' },
                      { title: 'Playbooks Prontos', desc: 'Auditoria fiel por setup' },
                  ],
        };
    }

    return {
        eyebrow: isEn ? 'EXCLUSIVE TRADER INVITE' : 'CONVITE EXCLUSIVO TOREX',
        headline: isEn
            ? 'Turn Every Execution Into Measurable Edge.'
            : 'Transforme Cada Trade em Vantagem Mensurável.',
        subhead: planHighlight
            ? isEn
                ? `Unlocked via invite (${planHighlight}) — automated journal, AI Coach & backtesting workspace.`
                : `Liberado via convite (${planHighlight}) — diário automático, AI Coach e backtesting num só lugar.`
            : isEn
              ? 'Join traders using automated MT5/Deriv journaling, AI performance insights and historical replay.'
              : 'Opere com diário automático MT5/Deriv, análises da Torex AI e backtesting de alta precisão.',
        tiles: isEn
            ? [
                  { title: 'Auto Journal', desc: 'MT5, Deriv & 80+ brokers' },
                  { title: 'Torex AI +50', desc: 'Bonus daily AI credits' },
                  { title: 'Market Replay', desc: 'Test setups risk-free' },
              ]
            : [
                  { title: 'Diário Automático', desc: 'MT5, Deriv e +80 corretoras' },
                  { title: 'Torex AI +50', desc: 'Créditos extras com IA Coach' },
                  { title: 'Replay & Backtest', desc: 'Valide estratégias sem risco' },
              ],
    };
}

function drawEquityArtwork(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    palette: PaletteSpec,
    isEn: boolean,
) {
    ctx.save();
    // Card glass frame
    drawRoundedRect(ctx, x, y, w, h, 24);
    const panelGrad = ctx.createLinearGradient(x, y, x, y + h);
    panelGrad.addColorStop(0, 'rgba(15, 23, 42, 0.88)');
    panelGrad.addColorStop(1, 'rgba(7, 11, 22, 0.94)');
    ctx.fillStyle = panelGrad;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
    ctx.stroke();

    // Top metric strip inside preview card
    const pad = Math.round(w * 0.065);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 ${Math.round(w * 0.032)}px Inter, system-ui, sans-serif`;
    ctx.fillText(isEn ? 'EQUITY CURVE · AUDITED' : 'CURVA DE CAPITAL · AUDITADA', x + pad, y + pad + 12);

    ctx.fillStyle = palette.accent;
    ctx.font = `800 ${Math.round(w * 0.072)}px "JetBrains Mono", monospace`;
    ctx.fillText('+38.4R', x + pad, y + pad + Math.round(w * 0.095));

    // Mini status pill on right of card header
    const pillW = Math.round(w * 0.28);
    const pillH = Math.round(w * 0.065);
    const pillX = x + w - pad - pillW;
    const pillY = y + pad;
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = palette.badgeBg;
    ctx.fill();
    ctx.strokeStyle = palette.badgeBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = palette.badgeText;
    ctx.font = `700 ${Math.round(w * 0.028)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PF 2.41 · 68% WR', pillX + pillW / 2, pillY + pillH / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // Horizontal subtle chart gridlines
    const chartX = x + pad;
    const chartY = y + pad + Math.round(w * 0.14);
    const chartW = w - pad * 2;
    const chartH = h - pad * 2 - Math.round(w * 0.16);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
        const gy = chartY + (chartH / 4) * i;
        ctx.beginPath();
        ctx.moveTo(chartX, gy);
        ctx.lineTo(chartX + chartW, gy);
        ctx.stroke();
    }

    // Equity points (normalized x/y)
    const pts: Array<[number, number]> = [
        [0.0, 0.86],
        [0.11, 0.78],
        [0.2, 0.82],
        [0.31, 0.63],
        [0.42, 0.67],
        [0.54, 0.48],
        [0.65, 0.51],
        [0.77, 0.3],
        [0.88, 0.22],
        [1.0, 0.09],
    ];

    const absPts = pts.map(([nx, ny]) => [chartX + nx * chartW, chartY + ny * chartH] as const);

    // Area gradient fill
    ctx.beginPath();
    ctx.moveTo(absPts[0][0], chartY + chartH);
    absPts.forEach(([px, py], idx) => {
        if (idx === 0) {
            ctx.lineTo(px, py);
        } else {
            const [prevX, prevY] = absPts[idx - 1];
            const midX = (prevX + px) / 2;
            ctx.bezierCurveTo(midX, prevY, midX, py, px, py);
        }
    });
    ctx.lineTo(absPts[absPts.length - 1][0], chartY + chartH);
    ctx.closePath();

    const areaGrad = ctx.createLinearGradient(0, chartY, 0, chartY + chartH);
    areaGrad.addColorStop(0, palette.accentGlow);
    areaGrad.addColorStop(1, 'rgba(7, 11, 22, 0.0)');
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Glowing equity curve line
    ctx.beginPath();
    absPts.forEach(([px, py], idx) => {
        if (idx === 0) {
            ctx.moveTo(px, py);
        } else {
            const [prevX, prevY] = absPts[idx - 1];
            const midX = (prevX + px) / 2;
            ctx.bezierCurveTo(midX, prevY, midX, py, px, py);
        }
    });
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = Math.max(3, Math.round(w * 0.008));
    ctx.shadowColor = palette.accent;
    ctx.shadowBlur = 16;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Endpoint glow dot
    const [lastX, lastY] = absPts[absPts.length - 1];
    ctx.beginPath();
    ctx.arc(lastX, lastY, 10, 0, Math.PI * 2);
    ctx.fillStyle = palette.accentSoft;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lastX, lastY, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    ctx.restore();
}

export async function drawSocialInviteCard(
    canvas: HTMLCanvasElement,
    options: SocialInviteCardOptions,
): Promise<void> {
    const dims = SOCIAL_FORMAT_DIMENSIONS[options.format];
    canvas.width = dims.width;
    canvas.height = dims.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isEn = options.locale === 'en';
    const palette = PALETTES[options.theme];
    const copy = getThemeCopy(options.theme, isEn, options.planHighlight);
    const W = dims.width;
    const H = dims.height;

    // 1. Background vertical gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, palette.bgTop);
    bg.addColorStop(1, palette.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 2. Ambient radial glows
    const g1 = ctx.createRadialGradient(W * 0.85, H * 0.16, 20, W * 0.85, H * 0.16, W * 0.65);
    g1.addColorStop(0, palette.accentGlow);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W * 0.12, H * 0.9, 20, W * 0.12, H * 0.9, W * 0.55);
    g2.addColorStop(0, palette.secondaryGlow);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // 3. Subtle terminal grid pattern
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    const gridStep = 60;
    for (let gx = 0; gx < W; gx += gridStep) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
    }
    for (let gy = 0; gy < H; gy += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
    }

    const iconImg = await loadBrandIcon();
    const cleanCode = (options.referralCode || '').trim().toUpperCase();
    const cleanInviter = (options.inviterHandle || '').trim();
    const formattedInviter = cleanInviter
        ? cleanInviter.startsWith('@')
            ? cleanInviter
            : `@${cleanInviter}`
        : '';

    const drawHeaderBrand = (x: number, y: number, scale = 1) => {
        const iconSize = Math.round(44 * scale);
        drawRoundedRect(ctx, x, y, iconSize, iconSize, Math.round(12 * scale));
        ctx.fillStyle = '#0F172A';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        if (iconImg) {
            ctx.save();
            drawRoundedRect(ctx, x, y, iconSize, iconSize, Math.round(12 * scale));
            ctx.clip();
            ctx.drawImage(iconImg, x, y, iconSize, iconSize);
            ctx.restore();
        } else {
            ctx.fillStyle = palette.accent;
            ctx.font = `900 ${Math.round(22 * scale)}px Inter, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('T', x + iconSize / 2, y + iconSize / 2 + 1);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
        }

        const textX = x + iconSize + Math.round(14 * scale);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `800 ${Math.round(22 * scale)}px Inter, system-ui, sans-serif`;
        ctx.fillText('TOREX JOURNAL', textX, y + Math.round(21 * scale));
        ctx.fillStyle = palette.badgeText;
        ctx.font = `700 ${Math.round(11.5 * scale)}px "JetBrains Mono", monospace`;
        ctx.fillText(copy.eyebrow, textX, y + Math.round(39 * scale));
    };

    const drawFooterBar = (x: number, y: number, width: number, height: number) => {
        drawRoundedRect(ctx, x, y, width, height, 20);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        let cursorX = x + 22;
        const centerY = y + height / 2;

        if (formattedInviter) {
            ctx.fillStyle = '#94A3B8';
            ctx.font = '600 16px Inter, system-ui, sans-serif';
            const prefix = isEn ? 'Invited by ' : 'Convite de ';
            ctx.fillText(prefix, cursorX, centerY + 5);
            cursorX += ctx.measureText(prefix).width;

            ctx.fillStyle = '#F8FAFC';
            ctx.font = '700 17px Inter, system-ui, sans-serif';
            ctx.fillText(formattedInviter, cursorX, centerY + 5);
            cursorX += ctx.measureText(formattedInviter).width + 18;
        }

        if (cleanCode) {
            const codeLabel = `${isEn ? 'CODE' : 'CÓDIGO'}: ${cleanCode}`;
            ctx.font = '800 16px "JetBrains Mono", monospace';
            const codePillW = ctx.measureText(codeLabel).width + 28;
            const codePillH = 38;
            drawRoundedRect(ctx, cursorX, centerY - codePillH / 2, codePillW, codePillH, 10);
            ctx.fillStyle = palette.badgeBg;
            ctx.fill();
            ctx.strokeStyle = palette.badgeBorder;
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.fillStyle = palette.badgeText;
            ctx.fillText(codeLabel, cursorX + 14, centerY + 5);
        } else {
            ctx.fillStyle = '#CBD5E1';
            ctx.font = '600 16px "JetBrains Mono", monospace';
            ctx.fillText('torexjournal.com', cursorX, centerY + 5);
        }

        // Right CTA button
        const ctaText = isEn ? 'Start Free Today  ->' : 'Começar Grátis  ->';
        ctx.font = '800 17px Inter, system-ui, sans-serif';
        const ctaW = Math.min(270, ctx.measureText(ctaText).width + 44);
        const ctaH = height - 20;
        const ctaX = x + width - ctaW - 12;
        const ctaY = y + 10;

        drawRoundedRect(ctx, ctaX, ctaY, ctaW, ctaH, 14);
        const ctaGrad = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY);
        ctaGrad.addColorStop(0, palette.ctaBgStart);
        ctaGrad.addColorStop(1, palette.ctaBgEnd);
        ctx.fillStyle = ctaGrad;
        ctx.fill();

        ctx.fillStyle = palette.ctaText;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ctaText, ctaX + ctaW / 2, ctaY + ctaH / 2 + 1);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    };

    if (options.format === 'landscape') {
        // 1200 x 630 Layout
        const pad = 54;
        const leftW = 610;

        drawHeaderBrand(pad, 44, 1);

        // Headline
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 44px Inter, system-ui, sans-serif';
        const headlineLines = wrapText(ctx, copy.headline, leftW, 3);
        let curY = 152;
        for (const line of headlineLines) {
            ctx.fillText(line, pad, curY);
            curY += 52;
        }

        // Subhead
        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 20px Inter, system-ui, sans-serif';
        const subLines = wrapText(ctx, copy.subhead, leftW, 3);
        curY += 10;
        for (const line of subLines) {
            ctx.fillText(line, pad, curY);
            curY += 29;
        }

        // 3 mini feature pills above footer
        const tileY = 408;
        const tileGap = 12;
        const tileW = (leftW - tileGap * 2) / 3;
        const tileH = 74;
        copy.tiles.forEach((tile, idx) => {
            const tx = pad + idx * (tileW + tileGap);
            drawRoundedRect(ctx, tx, tileY, tileW, tileH, 14);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.fillStyle = palette.badgeText;
            ctx.font = '700 14px Inter, system-ui, sans-serif';
            ctx.fillText(tile.title, tx + 14, tileY + 28);

            ctx.fillStyle = '#94A3B8';
            ctx.font = '500 12px Inter, system-ui, sans-serif';
            const dLines = wrapText(ctx, tile.desc, tileW - 28, 2);
            dLines.forEach((dl, di) => {
                ctx.fillText(dl, tx + 14, tileY + 47 + di * 15);
            });
        });

        // Right-side Equity Artwork Card
        drawEquityArtwork(ctx, 700, 48, 446, 434, palette, isEn);

        // Full-width bottom CTA strip
        drawFooterBar(pad, 514, W - pad * 2, 72);
        return;
    }

    if (options.format === 'square') {
        // 1080 x 1080 Layout
        const pad = 64;
        const contentW = W - pad * 2;

        drawHeaderBrand(pad, 56, 1.15);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 54px Inter, system-ui, sans-serif';
        const headlineLines = wrapText(ctx, copy.headline, contentW, 3);
        let curY = 192;
        for (const line of headlineLines) {
            ctx.fillText(line, pad, curY);
            curY += 64;
        }

        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 24px Inter, system-ui, sans-serif';
        const subLines = wrapText(ctx, copy.subhead, contentW, 2);
        curY += 10;
        for (const line of subLines) {
            ctx.fillText(line, pad, curY);
            curY += 34;
        }

        drawEquityArtwork(ctx, pad, 420, contentW, 380, palette, isEn);

        // 3 compact tiles row
        const tileY = 824;
        const tileGap = 16;
        const tileW = (contentW - tileGap * 2) / 3;
        const tileH = 96;
        copy.tiles.forEach((tile, idx) => {
            const tx = pad + idx * (tileW + tileGap);
            drawRoundedRect(ctx, tx, tileY, tileW, tileH, 16);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.fillStyle = palette.badgeText;
            ctx.font = '800 18px Inter, system-ui, sans-serif';
            ctx.fillText(tile.title, tx + 18, tileY + 34);

            ctx.fillStyle = '#94A3B8';
            ctx.font = '500 14.5px Inter, system-ui, sans-serif';
            const dLines = wrapText(ctx, tile.desc, tileW - 36, 2);
            dLines.forEach((dl, di) => {
                ctx.fillText(dl, tx + 18, tileY + 58 + di * 19);
            });
        });

        drawFooterBar(pad, 946, contentW, 78);
        return;
    }

    // Story 1080 x 1920 Layout
    const pad = 72;
    const contentW = W - pad * 2;

    drawHeaderBrand(pad, 96, 1.35);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 72px Inter, system-ui, sans-serif';
    const headlineLines = wrapText(ctx, copy.headline, contentW, 4);
    let curY = 290;
    for (const line of headlineLines) {
        ctx.fillText(line, pad, curY);
        curY += 86;
    }

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 32px Inter, system-ui, sans-serif';
    const subLines = wrapText(ctx, copy.subhead, contentW, 4);
    curY += 20;
    for (const line of subLines) {
        ctx.fillText(line, pad, curY);
        curY += 46;
    }

    drawEquityArtwork(ctx, pad, 760, contentW, 500, palette, isEn);

    // 3 stacked high-impact tiles
    let tileY = 1300;
    const tileH = 110;
    const tileGap = 18;
    copy.tiles.forEach((tile) => {
        drawRoundedRect(ctx, pad, tileY, contentW, tileH, 22);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = palette.accent;
        ctx.beginPath();
        ctx.arc(pad + 34, tileY + tileH / 2, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#F8FAFC';
        ctx.font = '800 26px Inter, system-ui, sans-serif';
        ctx.fillText(tile.title, pad + 60, tileY + 46);

        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 22px Inter, system-ui, sans-serif';
        ctx.fillText(tile.desc, pad + 60, tileY + 80);

        tileY += tileH + tileGap;
    });

    // Bottom Story CTA card
    const footerY = 1690;
    drawRoundedRect(ctx, pad, footerY, contentW, 160, 26);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fill();
    ctx.strokeStyle = palette.badgeBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    const inviteLine = formattedInviter
        ? isEn
            ? `VIP invite by ${formattedInviter}`
            : `Convite VIP de ${formattedInviter}`
        : isEn
          ? 'Start your free workspace today'
          : 'Ative o seu acesso gratuito hoje';
    ctx.fillText(inviteLine, pad + 28, footerY + 48);

    if (cleanCode) {
        ctx.fillStyle = palette.badgeText;
        ctx.font = '800 28px "JetBrains Mono", monospace';
        ctx.fillText(`${isEn ? 'CODE' : 'CÓDIGO'}: ${cleanCode}`, pad + 28, footerY + 92);
    } else {
        ctx.fillStyle = palette.badgeText;
        ctx.font = '700 24px "JetBrains Mono", monospace';
        ctx.fillText('torexjournal.com/register', pad + 28, footerY + 92);
    }

    const ctaX = pad + 28;
    const ctaY = footerY + 108;
    const ctaW = contentW - 56;
    const ctaH = 38;
    drawRoundedRect(ctx, ctaX, ctaY, ctaW, ctaH, 12);
    const ctaGrad = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY);
    ctaGrad.addColorStop(0, palette.ctaBgStart);
    ctaGrad.addColorStop(1, palette.ctaBgEnd);
    ctx.fillStyle = ctaGrad;
    ctx.fill();

    ctx.fillStyle = palette.ctaText;
    ctx.font = '800 18px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('torexjournal.com · ' + (isEn ? 'Create Free Account ->' : 'Criar Conta Grátis ->'), ctaX + ctaW / 2, ctaY + ctaH / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
}

export async function renderSocialInviteCardDataUrl(
    options: SocialInviteCardOptions,
): Promise<string> {
    const canvas = document.createElement('canvas');
    await drawSocialInviteCard(canvas, options);
    return canvas.toDataURL('image/png', 0.95);
}

export async function renderSocialInviteCardFile(
    options: SocialInviteCardOptions,
): Promise<File> {
    const canvas = document.createElement('canvas');
    await drawSocialInviteCard(canvas, options);
    const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Failed to render invite banner PNG'))),
            'image/png',
            0.95,
        );
    });
    const codeSlug = (options.referralCode || 'vip').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    return new File([blob], `torex-convite-${options.format}-${codeSlug || 'vip'}.png`, {
        type: 'image/png',
    });
}
