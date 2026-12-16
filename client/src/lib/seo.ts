import { useEffect } from 'react';

export interface SeoConfig {
    title: string;
    description: string;
    keywords?: string;
    lang?: 'pt' | 'en';
    canonicalPath: string;
    ptPath?: string;
    enPath?: string;
    ogType?: 'website' | 'article';
    ogImage?: string;
    structuredData?: Record<string, any> | Array<Record<string, any>>;
}

const SITE_ORIGIN = 'https://torexjournal.com';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
    if (!content) return;
    let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
    if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
    }
    el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string, hreflang?: string): void {
    const selector = hreflang
        ? `link[rel="${rel}"][hreflang="${hreflang}"]`
        : `link[rel="${rel}"]:not([hreflang])`;
    let el = document.head.querySelector(selector) as HTMLLinkElement | null;
    if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', rel);
        if (hreflang) el.setAttribute('hreflang', hreflang);
        document.head.appendChild(el);
    }
    el.setAttribute('href', href);
}

/**
 * Updates document title, canonical URL, hreflang links, Open Graph/Twitter meta tags,
 * and JSON-LD structured data cleanly for public SEO routes.
 */
export function usePageSeo(config: SeoConfig): void {
    const {
        title,
        description,
        keywords,
        lang = 'pt',
        canonicalPath,
        ptPath,
        enPath,
        ogType = 'website',
        ogImage,
        structuredData,
    } = config;

    const ldJson = structuredData ? JSON.stringify(structuredData) : '';
    const resolvedOgImage = ogImage
        ? ogImage.startsWith('http')
            ? ogImage
            : `${SITE_ORIGIN}${ogImage.startsWith('/') ? ogImage : `/${ogImage}`}`
        : `${SITE_ORIGIN}/pwa-512x512.png`;

    useEffect(() => {
        const cleanCanonical = canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`;
        const canonicalUrl = `${SITE_ORIGIN}${cleanCanonical}`;
        const ptUrl = `${SITE_ORIGIN}${ptPath || cleanCanonical}`;
        const enUrl = `${SITE_ORIGIN}${enPath || cleanCanonical}`;

        document.documentElement.lang = lang;
        document.title = title;

        upsertMeta('name', 'description', description);
        if (keywords) upsertMeta('name', 'keywords', keywords);
        upsertMeta(
            'name',
            'robots',
            'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
        );

        upsertLink('canonical', canonicalUrl);
        upsertLink('alternate', ptUrl, 'pt');
        upsertLink('alternate', enUrl, 'en');
        upsertLink('alternate', ptUrl, 'x-default');

        upsertMeta('property', 'og:type', ogType);
        upsertMeta('property', 'og:site_name', 'Torex Journal');
        upsertMeta('property', 'og:title', title);
        upsertMeta('property', 'og:description', description);
        upsertMeta('property', 'og:url', canonicalUrl);
        upsertMeta('property', 'og:image', resolvedOgImage);
        upsertMeta('property', 'og:locale', lang === 'en' ? 'en_US' : 'pt_MZ');

        upsertMeta('name', 'twitter:card', 'summary_large_image');
        upsertMeta('name', 'twitter:title', title);
        upsertMeta('name', 'twitter:description', description);
        upsertMeta('name', 'twitter:image', resolvedOgImage);

        let ldEl = document.head.querySelector(
            'script[data-torex-page-ld="true"]',
        ) as HTMLScriptElement | null;
        if (ldJson) {
            if (!ldEl) {
                ldEl = document.createElement('script');
                ldEl.type = 'application/ld+json';
                ldEl.setAttribute('data-torex-page-ld', 'true');
                document.head.appendChild(ldEl);
            }
            ldEl.textContent = ldJson;
        } else if (ldEl) {
            ldEl.remove();
        }
    }, [title, description, keywords, lang, canonicalPath, ptPath, enPath, ogType, resolvedOgImage, ldJson]);
}
