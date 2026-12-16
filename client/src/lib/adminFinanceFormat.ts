export function formatUsd(value: number | string | null | undefined, compact = false): string {
    const num = Number(value || 0);
    if (!Number.isFinite(num)) return '$0.00';
    if (compact && Math.abs(num) >= 1000) {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
            notation: 'compact',
            maximumFractionDigits: 2,
        }).format(num);
    }
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(num);
}

const CURRENCY_SYMBOLS: Record<string, string> = {
    USD: '$',
    MZN: 'MT ',
    BRL: 'R$ ',
    ZAR: 'R ',
    EUR: '€',
};

export function formatCurrencyAmount(
    amount: number | string | null | undefined,
    currency: string = 'USD',
): string {
    const num = Number(amount || 0);
    const code = String(currency || 'USD').toUpperCase();
    if (code === 'USD') return formatUsd(num);
    const symbol = CURRENCY_SYMBOLS[code] ?? `${code} `;
    return `${symbol}${num.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

export function formatLocalFromUsd(
    amountUsd: number | string | null | undefined,
    currency: string,
    rates: Record<string, number> | undefined | null,
): string {
    const usd = Number(amountUsd || 0);
    const code = String(currency || 'USD').toUpperCase();
    if (code === 'USD' || !rates) return formatUsd(usd);
    const rate = Number(rates[code] || 1);
    return formatCurrencyAmount(usd * rate, code);
}

export function formatShortDate(iso?: string | Date | null): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
}

export function formatDateTime(iso?: string | Date | null): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

export function getCurrentMonthKey(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
    const [yStr, mStr] = monthKey.split('-');
    const y = Number(yStr) || new Date().getFullYear();
    const m = (Number(mStr) || 1) - 1;
    const dt = new Date(Date.UTC(y, m + deltaMonths, 1));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
    const [yStr, mStr] = monthKey.split('-');
    const y = Number(yStr);
    const m = Number(mStr) - 1;
    const dt = new Date(Date.UTC(y, m, 15));
    if (Number.isNaN(dt.getTime())) return monthKey;
    const label = dt.toLocaleDateString('pt-PT', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
}

export function downloadCsv(
    filename: string,
    headers: string[],
    rows: Array<Array<string | number | null | undefined>>,
) {
    const escapeCell = (val: string | number | null | undefined) => {
        const s = val === null || val === undefined ? '' : String(val);
        if (s.includes(',') || s.includes('"') || s.includes('\n')) {
            return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
    };
    const csv = [
        headers.map(escapeCell).join(','),
        ...rows.map((r) => r.map(escapeCell).join(',')),
    ].join('\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

export function buildBillingWhatsAppUrl(
    phone: string | null | undefined,
    message: string,
): string | null {
    const digits = String(phone || '').replace(/[^\d]/g, '');
    if (!digits || digits.length < 7) return null;
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
