const DEVICE_ID_STORAGE_KEY = 'torex_device_id';
const KNOWN_SESSION_STORAGE_KEY = 'torex_has_known_session';

export function getOrCreateClientDeviceId(): string {
    if (typeof window === 'undefined') {
        return 'tdc_ssr_default';
    }
    try {
        const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
        if (existing && /^[a-zA-Z0-9._-]{12,128}$/.test(existing)) {
            return existing;
        }
        const generated =
            typeof window.crypto?.randomUUID === 'function'
                ? `tdc_${window.crypto.randomUUID().replace(/-/g, '')}`
                : `tdc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
        window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
        return generated;
    } catch {
        return `tdc_mem_${Date.now().toString(36)}`;
    }
}

export function isKnownSessionFlagSet(): boolean {
    if (typeof window === 'undefined') return false;
    try {
        return window.localStorage.getItem(KNOWN_SESSION_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

export function setKnownSessionFlag(active: boolean): void {
    if (typeof window === 'undefined') return;
    try {
        if (active) {
            window.localStorage.setItem(KNOWN_SESSION_STORAGE_KEY, '1');
        } else {
            window.localStorage.removeItem(KNOWN_SESSION_STORAGE_KEY);
        }
    } catch {
        // Ignore storage errors
    }
}

export function isStandalonePwaClient(): boolean {
    if (typeof window === 'undefined') return false;
    try {
        const mql =
            typeof window.matchMedia === 'function'
                ? window.matchMedia('(display-mode: standalone)')
                : null;
        const iosStandalone = Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
        return Boolean(mql?.matches || iosStandalone);
    } catch {
        return false;
    }
}
