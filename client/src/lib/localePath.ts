export type PathLocale = 'en' | 'pt';

/**
 * Strips one or more leading `/en` or `/pt` locale prefixes from a URL pathname
 * so repeated/mixed prefixes such as `/en/en/checkout` or `/en/pt/checkout`
 * normalize cleanly back to `/checkout` (or `/`).
 */
export function stripLocalePrefix(pathname: string): string {
    let clean = String(pathname || '').trim();
    if (!clean.startsWith('/')) {
        clean = `/${clean}`;
    }

    while (/^\/(en|pt)(?:\/|$)/i.test(clean)) {
        clean = clean.slice(3) || '/';
        if (!clean.startsWith('/')) {
            clean = `/${clean}`;
        }
    }

    return clean || '/';
}

/**
 * Collapses duplicate or mixed leading locale prefixes (e.g. `/en/en/checkout` -> `/en/checkout`)
 * while preserving the outer/first locale choice.
 */
export function normalizeDuplicateLocalePath(pathname: string): {
    locale: PathLocale | null;
    normalizedPathname: string;
    wasDuplicate: boolean;
} {
    const match = String(pathname || '').match(/^\/(en|pt)(?:\/|$)/i);
    if (!match) {
        return {
            locale: null,
            normalizedPathname: pathname || '/',
            wasDuplicate: false,
        };
    }

    const outerLocale = match[1].toLowerCase() as PathLocale;
    const stripped = stripLocalePrefix(pathname);
    const collapsed = stripped === '/' ? `/${outerLocale}` : `/${outerLocale}${stripped}`;

    return {
        locale: outerLocale,
        normalizedPathname: collapsed,
        wasDuplicate: collapsed !== pathname,
    };
}
