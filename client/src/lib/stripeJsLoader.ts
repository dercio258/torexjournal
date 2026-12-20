export interface StripeError {
    type?: string;
    code?: string;
    message?: string;
    decline_code?: string;
}

export interface StripePaymentIntentResult {
    id: string;
    status:
        | 'requires_payment_method'
        | 'requires_confirmation'
        | 'requires_action'
        | 'processing'
        | 'requires_capture'
        | 'canceled'
        | 'succeeded'
        | string;
}

export interface StripePaymentElement {
    mount: (domElement: HTMLElement | string) => void;
    unmount: () => void;
    destroy: () => void;
    on: (event: string, handler: (event?: any) => void) => void;
}

export interface StripeElementsInstance {
    create: (type: 'payment', options?: Record<string, unknown>) => StripePaymentElement;
    update: (options: { amount?: number; currency?: string }) => void;
    submit: () => Promise<{ error?: StripeError }>;
}

export interface StripeInstance {
    elements: (options: {
        mode: 'payment';
        amount: number;
        currency: string;
        paymentMethodTypes?: string[];
        locale?: string;
        appearance?: Record<string, unknown>;
    }) => StripeElementsInstance;
    confirmPayment: (options: {
        elements: StripeElementsInstance;
        clientSecret: string;
        confirmParams?: {
            return_url?: string;
            payment_method_data?: Record<string, unknown>;
        };
        redirect?: 'if_required' | 'always';
    }) => Promise<{
        error?: StripeError;
        paymentIntent?: StripePaymentIntentResult;
    }>;
}

type StripeConstructor = (publishableKey: string, options?: { locale?: string }) => StripeInstance;

declare global {
    interface Window {
        Stripe?: StripeConstructor;
    }
}

let stripeScriptPromise: Promise<StripeConstructor> | null = null;
const stripeInstanceCache = new Map<string, StripeInstance>();

function loadStripeScript(): Promise<StripeConstructor> {
    if (typeof window === 'undefined') {
        return Promise.reject(new Error('Stripe.js can only run in a browser environment.'));
    }
    if (window.Stripe) {
        return Promise.resolve(window.Stripe);
    }
    if (!stripeScriptPromise) {
        stripeScriptPromise = new Promise<StripeConstructor>((resolve, reject) => {
            const existing = document.querySelector<HTMLScriptElement>(
                'script[src="https://js.stripe.com/v3/"], script[data-torex-stripe-js="1"]',
            );
            if (existing) {
                if (window.Stripe) {
                    resolve(window.Stripe);
                    return;
                }
                existing.addEventListener(
                    'load',
                    () => {
                        if (window.Stripe) resolve(window.Stripe);
                        else {
                            stripeScriptPromise = null;
                            reject(new Error('Stripe.js loaded without window.Stripe.'));
                        }
                    },
                    { once: true },
                );
                existing.addEventListener(
                    'error',
                    () => {
                        stripeScriptPromise = null;
                        reject(new Error('Failed to load Stripe.js from https://js.stripe.com/v3/.'));
                    },
                    { once: true },
                );
                return;
            }

            const script = document.createElement('script');
            script.src = 'https://js.stripe.com/v3/';
            script.async = true;
            script.dataset.torexStripeJs = '1';
            script.onload = () => {
                if (window.Stripe) {
                    resolve(window.Stripe);
                } else {
                    stripeScriptPromise = null;
                    reject(new Error('Stripe.js loaded without window.Stripe.'));
                }
            };
            script.onerror = () => {
                stripeScriptPromise = null;
                reject(new Error('Failed to load Stripe.js from https://js.stripe.com/v3/.'));
            };
            document.head.appendChild(script);
        });
    }
    return stripeScriptPromise;
}

export async function loadStripeInstance(publishableKey: string): Promise<StripeInstance> {
    const cleanKey = String(publishableKey || '').trim();
    if (!cleanKey) {
        throw new Error('Stripe publishable key is missing.');
    }
    const cached = stripeInstanceCache.get(cleanKey);
    if (cached) return cached;

    const StripeCtor = await loadStripeScript();
    const instance = StripeCtor(cleanKey);
    stripeInstanceCache.set(cleanKey, instance);
    return instance;
}
