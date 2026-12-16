import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
    AlertTriangle,
    Calendar,
    CheckCircle2,
    Loader2,
} from 'lucide-react';
import api from '../api';
import { useLocale } from '../context/LocaleContext';
import { Logo } from '../components/ui/Logo';
import {
    ActiveCryptoPayment,
    ActivePixPayment,
    CardBrandsIcon,
    CardPaymentView,
    InlineCardIntentResult,
    CheckoutLocationOption,
    CheckoutLocationSwitcher,
    CheckoutRegionPrompt,
    CheckoutMethodId,
    CryptoCurrencyOption,
    CryptoMethodIcon,
    CryptoPaymentView,
    DEFAULT_CRYPTO_CURRENCIES,
    DEFAULT_EPS_BANKS,
    EmolaIcon,
    EpsBankOption,
    EpsIcon,
    AmazonPayIcon,
    BancontactIcon,
    MbWayIcon,
    MbWayPaymentForm,
    SatispayIcon,
    StripeRedirectMethodView,
    getPaymentMethodGridClass,
    MobileMoneyForm,
    MpesaIcon,
    PayFastIcon,
    PayFastPaymentView,
    PaymentFailedModal,
    PaymentMethodBadge,
    PixIcon,
    PixPaymentView,
    resolveLocationOption,
} from '../components/subscription/CheckoutFlow';
import {
    calculatePlanCyclePricing,
    FALLBACK_WORKSPACE_PLANS,
    getCycleDisplayLabel,
    normalizeBillingCycle,
    normalizeWorkspacePlansCatalog,
    WORKSPACE_BILLING_CYCLES,
    WorkspaceBillingCycle,
    WorkspacePlanConfig,
} from '../lib/pricingPlans';
import { useAdaptivePaymentPolling } from '../hooks/useAdaptivePaymentPolling';
import {
    detectCallbackFailureFromSearch,
    resolvePaymentFailureCopy,
} from '../lib/paymentPolling';

interface RenewalInvoiceData {
    token: string;
    tier: string;
    cycle: string;
    amountUsd: number;
    currency: string;
    status: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED';
    dueDate: string;
    expiresAt: string;
    paidAt?: string | null;
    plans?: any[];
    geo?: {
        countryCode?: string;
        availableMethods?: CheckoutMethodId[];
        defaultMethod?: CheckoutMethodId;
    };
}

export const RenewalPayment = () => {
    const { token } = useParams<{ token: string }>();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const { locale, localizeBrowserPath } = useLocale();
    const isEn = locale === 'en';

    const [invoice, setInvoice] = useState<RenewalInvoiceData | null>(null);
    const [renewalPlans, setRenewalPlans] = useState<WorkspacePlanConfig[]>(() =>
        normalizeWorkspacePlansCatalog(FALLBACK_WORKSPACE_PLANS, isEn),
    );
    const [selectedTier, setSelectedTier] = useState<'BASIC' | 'PRO' | 'PREMIUM'>('PRO');
    const [selectedCycle, setSelectedCycle] = useState<WorkspaceBillingCycle>('MONTHLY');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [countryCode, setCountryCode] = useState<string | null>(null);
    const [availableMethods, setAvailableMethods] = useState<CheckoutMethodId[]>([]);
    const [detectingLocation, setDetectingLocation] = useState<boolean>(true);
    const [paymentMethod, setPaymentMethod] = useState<CheckoutMethodId>('card');

    const [phoneNumber, setPhoneNumber] = useState('');
    const [cardPhoneNumber, setCardPhoneNumber] = useState('');
    const [epsBanks, setEpsBanks] = useState<EpsBankOption[]>(DEFAULT_EPS_BANKS);
    const [selectedEpsBank, setSelectedEpsBank] = useState('');
    const [stripeEurRate, setStripeEurRate] = useState<number | null>(null);
    const [stripePublishableKey, setStripePublishableKey] = useState<string>(() =>
        String(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim(),
    );
    const [pixDocument, setPixDocument] = useState('');
    const [selectedCrypto, setSelectedCrypto] = useState('USDT.TRC20');
    const [cryptoCurrencies, setCryptoCurrencies] =
        useState<CryptoCurrencyOption[]>(DEFAULT_CRYPTO_CURRENCIES);
    const [activeCrypto, setActiveCrypto] = useState<ActiveCryptoPayment | null>(null);
    const [activePix, setActivePix] = useState<ActivePixPayment | null>(null);
    const [pendingRef, setPendingRef] = useState<string | null>(
        () => searchParams.get('subscription_id') || searchParams.get('reference') || null,
    );
    const [pendingMethod, setPendingMethod] = useState<CheckoutMethodId | null>(
        () => (searchParams.get('method') as CheckoutMethodId) || null,
    );
    const [mobileMessage, setMobileMessage] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);
    const [checkingStatus, setCheckingStatus] = useState(false);
    const [payError, setPayError] = useState<string | null>(null);
    const [failedModal, setFailedModal] = useState<{
        open: boolean;
        title: string;
        message: string;
        method?: string;
        reference?: string;
    }>({ open: false, title: '', message: '' });

    const openFailureModal = useCallback(
        (opts: {
            reason?: string | null;
            failureCode?: string | null;
            method?: string | null;
            reference?: string | null;
        }) => {
            const copy = resolvePaymentFailureCopy(opts.reason, isEn, opts.failureCode);
            setFailedModal({
                open: true,
                title: copy.title,
                message: copy.message,
                method: opts.method || undefined,
                reference: opts.reference || undefined,
            });
        },
        [isEn],
    );

    useEffect(() => {
        if (!token) {
            setError(isEn ? 'Invalid renewal link.' : 'Link de renovação inválido.');
            setLoading(false);
            return;
        }

        let mounted = true;
        Promise.allSettled([
            api.get(`/payment/renewal/${encodeURIComponent(token)}`),
            api.get('/payment/crypto-currencies'),
            api.get('/payment/stripe-config'),
        ])
            .then(([invRes, coinsRes, stripeRes]) => {
                if (!mounted) return;
                if (invRes.status === 'fulfilled' && invRes.value.data) {
                    const data = invRes.value.data as RenewalInvoiceData;
                    setInvoice(data);
                    if (Array.isArray(data.plans) && data.plans.length > 0) {
                        setRenewalPlans(normalizeWorkspacePlansCatalog(data.plans, isEn));
                    }
                    const initTierUpper = String(data.tier || 'PRO').trim().toUpperCase();
                    if (initTierUpper === 'BASIC' || initTierUpper === 'PRO' || initTierUpper === 'PREMIUM') {
                        setSelectedTier(initTierUpper);
                    }
                    setSelectedCycle(normalizeBillingCycle(data.cycle, 'MONTHLY'));
                    const savedCountry = (() => {
                        try {
                            const v = String(
                                sessionStorage.getItem('torex_checkout_country_manual') || '',
                            )
                                .trim()
                                .toUpperCase();
                            if (v === 'INTL' || v === 'GLOBAL') {
                                sessionStorage.removeItem('torex_checkout_country_manual');
                                return null;
                            }
                            return /^[A-Z]{2}$/.test(v) ? v : null;
                        } catch {
                            return null;
                        }
                    })();
                    const loc = resolveLocationOption(savedCountry || data.geo?.countryCode, isEn);
                    if (loc) {
                        const methods =
                            !savedCountry &&
                            Array.isArray(data.geo?.availableMethods) &&
                            data.geo!.availableMethods!.length > 0
                                ? data.geo!.availableMethods!
                                : loc.methods;
                        setCountryCode(loc.code);
                        setAvailableMethods(methods);
                        setPaymentMethod(
                            !savedCountry && data.geo?.defaultMethod
                                ? data.geo.defaultMethod
                                : loc.defaultMethod,
                        );
                    } else {
                        setCountryCode(null);
                        setAvailableMethods([]);
                    }
                    setDetectingLocation(false);
                } else {
                    setError(
                        isEn
                            ? 'Renewal link not found or expired.'
                            : 'Link de renovação não encontrado ou expirado.',
                    );
                }

                if (
                    coinsRes.status === 'fulfilled' &&
                    Array.isArray(coinsRes.value.data?.currencies) &&
                    coinsRes.value.data.currencies.length > 0
                ) {
                    setCryptoCurrencies(coinsRes.value.data.currencies);
                }
                if (stripeRes.status === 'fulfilled' && stripeRes.value?.data) {
                    if (
                        Array.isArray(stripeRes.value.data.epsBanks) &&
                        stripeRes.value.data.epsBanks.length > 0
                    ) {
                        setEpsBanks(stripeRes.value.data.epsBanks);
                    }
                    if (
                        typeof stripeRes.value.data.eurRate === 'number' &&
                        stripeRes.value.data.eurRate > 0
                    ) {
                        setStripeEurRate(stripeRes.value.data.eurRate);
                    }
                    if (
                        typeof stripeRes.value.data.publishableKey === 'string' &&
                        stripeRes.value.data.publishableKey.trim()
                    ) {
                        setStripePublishableKey(stripeRes.value.data.publishableKey.trim());
                    }
                }
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });

        return () => {
            mounted = false;
        };
    }, [token, isEn]);

    // Handle external callback query params (?payment_status=failed or ?subscription_id=...)
    useEffect(() => {
        if (!token || loading || !invoice || invoice.status !== 'PENDING') return;
        const callbackFailure = detectCallbackFailureFromSearch(searchParams);
        const urlRef = searchParams.get('subscription_id') || searchParams.get('reference') || '';
        const urlMethod = searchParams.get('method') || '';

        if (callbackFailure.isFailed) {
            if (urlRef) {
                api.get(`/payment/renewal/${encodeURIComponent(token)}/status`, {
                    params: { reference: urlRef, force: '1' },
                })
                    .then((res) => {
                        const data = res.data || {};
                        if (data.invoiceStatus === 'PAID' || data.status === 'ACTIVE' || data.status === 'APPROVED') {
                            setInvoice((prev) => (prev ? { ...prev, status: 'PAID' } : prev));
                            setSearchParams({}, { replace: true });
                            return;
                        }
                        openFailureModal({
                            reason: data.failureReason || callbackFailure.reason || callbackFailure.statusCode,
                            failureCode: data.failureCode || null,
                            method: data.paymentMethod || urlMethod || undefined,
                            reference: urlRef,
                        });
                    })
                    .catch(() => {
                        openFailureModal({
                            reason: callbackFailure.reason || callbackFailure.statusCode,
                            method: urlMethod || undefined,
                            reference: urlRef,
                        });
                    });
            } else {
                openFailureModal({
                    reason: callbackFailure.reason || callbackFailure.statusCode,
                    method: urlMethod || undefined,
                });
            }
        } else if (urlRef && !pendingRef) {
            setPendingRef(urlRef);
            if (urlMethod) setPendingMethod(urlMethod as CheckoutMethodId);
        }
    }, [token, loading, invoice, searchParams, openFailureModal, pendingRef, setSearchParams]);

    const checkRenewalStatusOnce = useCallback(
        async (refOverride?: string | null, force = false) => {
            const targetRef = refOverride || pendingRef || activeCrypto?.reference || activePix?.reference;
            if (!token || !targetRef) {
                return { settled: true, nextPollAfterMs: 0 };
            }
            if (force) setCheckingStatus(true);
            try {
                const res = await api.get(`/payment/renewal/${encodeURIComponent(token)}/status`, {
                    params: { reference: targetRef, ...(force ? { force: '1' } : {}) },
                });
                const data = res.data || {};
                const st = String(data.status || '').toUpperCase();
                if (data.invoiceStatus === 'PAID' || st === 'ACTIVE' || st === 'APPROVED') {
                    setPendingRef(null);
                    setPendingMethod(null);
                    setActiveCrypto(null);
                    setActivePix(null);
                    setMobileMessage(null);
                    setInvoice((prev) =>
                        prev ? { ...prev, status: 'PAID', paidAt: data.paidAt || new Date().toISOString() } : prev,
                    );
                    setSearchParams({}, { replace: true });
                    return { settled: true, nextPollAfterMs: 0 };
                }

                if (st === 'CANCELLED' || st === 'EXPIRED') {
                    setPendingRef(null);
                    setPendingMethod(null);
                    setActiveCrypto(null);
                    setActivePix(null);
                    setMobileMessage(null);
                    openFailureModal({
                        reason: data.failureReason || (st === 'EXPIRED' ? 'expired' : 'failed'),
                        failureCode: data.failureCode || null,
                        method: data.paymentMethod || pendingMethod || paymentMethod,
                        reference: targetRef,
                    });
                    return { settled: true, nextPollAfterMs: 0 };
                }

                return {
                    settled: false,
                    nextPollAfterMs:
                        typeof data.nextPollAfterMs === 'number' ? data.nextPollAfterMs : null,
                };
            } catch (err: any) {
                if (force) {
                    const msg =
                        err?.response?.data?.message ||
                        (isEn
                            ? 'Could not check payment status right now.'
                            : 'Não foi possível verificar o status agora.');
                    setPayError(Array.isArray(msg) ? msg.join(' ') : String(msg));
                    return { settled: false, nextPollAfterMs: null };
                }
                throw err;
            } finally {
                if (force) setCheckingStatus(false);
            }
        },
        [
            token,
            pendingRef,
            activeCrypto?.reference,
            activePix?.reference,
            pendingMethod,
            paymentMethod,
            openFailureModal,
            setSearchParams,
        ],
    );

    const activePollRef = pendingRef || activeCrypto?.reference || activePix?.reference || null;
    const activePollMethod: CheckoutMethodId =
        pendingMethod || (activeCrypto ? 'crypto' : activePix ? 'pix' : paymentMethod);

    useAdaptivePaymentPolling({
        enabled: Boolean(invoice?.status === 'PENDING' && activePollRef && !failedModal.open),
        method: activePollMethod,
        maxDurationMs:
            activePollMethod === 'crypto'
                ? 65 * 60 * 1000
                : activePollMethod === 'pix'
                  ? 35 * 60 * 1000
                  : activePollMethod === 'mpesa' || activePollMethod === 'emola'
                    ? 3 * 60 * 1000
                    : 5 * 60 * 1000,
        onPoll: () => checkRenewalStatusOnce(activePollRef, false),
        onTimeout: () => {
            setPendingRef(null);
            setMobileMessage(null);
            openFailureModal({
                reason: 'timeout',
                method: activePollMethod,
                reference: activePollRef,
            });
        },
    });

    const handleSelectLocation = (loc: CheckoutLocationOption) => {
        try {
            sessionStorage.setItem('torex_checkout_country_manual', loc.code);
        } catch {
            // ignore
        }
        setCountryCode(loc.code);
        setAvailableMethods(loc.methods);
        setDetectingLocation(false);
        setPayError(null);
        setPaymentMethod((prev) => (loc.methods.includes(prev) ? prev : loc.defaultMethod));
    };

    const handlePhoneCountrySync = (iso2: string) => {
        const loc = resolveLocationOption(iso2, isEn);
        if (loc) {
            handleSelectLocation(loc);
        }
    };

    const handleCreateRenewalCardIntent = async (): Promise<InlineCardIntentResult> => {
        if (!token || !invoice) {
            throw new Error(isEn ? 'Renewal session unavailable.' : 'Sessão de renovação indisponível.');
        }
        setPayError(null);
        setMobileMessage(null);
        setFailedModal({ open: false, title: '', message: '' });

        const payload: Record<string, any> = {
            tier: selectedTier,
            cycle: selectedCycle,
            paymentMethod: 'card',
            returnUrl: `${window.location.origin}${localizeBrowserPath(`/subscription/payment/${encodeURIComponent(token)}`)}`,
        };
        if (cardPhoneNumber || phoneNumber) {
            payload.phoneNumber = cardPhoneNumber || phoneNumber;
        }

        const res = await api.post(`/payment/renewal/${encodeURIComponent(token)}/pay`, payload);
        const data = res.data || {};
        if (typeof data.publishableKey === 'string' && data.publishableKey.trim()) {
            setStripePublishableKey(data.publishableKey.trim());
        }
        if (data.status === 'ACTIVE' || data.subscriptionStatus === 'ACTIVE') {
            setInvoice((prev) =>
                prev ? { ...prev, status: 'PAID', paidAt: new Date().toISOString() } : prev,
            );
            return {
                reference: String(data.reference || ''),
                alreadyActivated: true,
                returnUrl: data.returnUrl,
                publishableKey: data.publishableKey,
            };
        }
        if (!data.clientSecret || !data.reference) {
            throw new Error(
                isEn
                    ? 'Unable to initialize on-site card payment right now.'
                    : 'Não foi possível iniciar o pagamento com cartão nesta página.',
            );
        }

        return {
            clientSecret: String(data.clientSecret),
            reference: String(data.reference),
            returnUrl: data.returnUrl,
            publishableKey: data.publishableKey,
        };
    };

    const handleRenewalCardSucceeded = async (reference: string) => {
        if (!token) return;
        setProcessing(true);
        try {
            for (let attempt = 0; attempt < 5; attempt++) {
                const outcome = await checkRenewalStatusOnce(reference, true).catch(() => ({
                    settled: false,
                    nextPollAfterMs: 1200,
                }));
                if (outcome?.settled) return;
                await new Promise((resolveWait) => window.setTimeout(resolveWait, 1200));
            }
            setPendingRef(reference);
            setPendingMethod('card');
        } finally {
            setProcessing(false);
        }
    };

    const submitRenewal = async (method: CheckoutMethodId) => {
        if (!token || !invoice) return;
        setProcessing(true);
        setPayError(null);
        setMobileMessage(null);
        setFailedModal({ open: false, title: '', message: '' });
        try {
            const payload: Record<string, any> = {
                tier: selectedTier,
                cycle: selectedCycle,
                paymentMethod: method,
                returnUrl: `${window.location.origin}${localizeBrowserPath(`/subscription/payment/${encodeURIComponent(token)}`)}`,
            };
            if (method === 'mpesa' || method === 'emola' || method === 'mb_way') {
                payload.phoneNumber = phoneNumber;
            }
            if (method === 'eps' && selectedEpsBank) {
                payload.epsBank = selectedEpsBank;
            }
            if (method === 'card' && (cardPhoneNumber || phoneNumber)) {
                payload.phoneNumber = cardPhoneNumber || phoneNumber;
            }
            if (method === 'payfast' && phoneNumber) {
                payload.phoneNumber = `+27${phoneNumber.replace(/^0+/, '')}`;
            }
            if (method === 'pix') payload.payerDocument = pixDocument;
            if (method === 'crypto') payload.cryptocurrency = selectedCrypto;

            const res = await api.post(`/payment/renewal/${encodeURIComponent(token)}/pay`, payload);

            if (res.data?.status === 'ACTIVE' || res.data?.subscriptionStatus === 'ACTIVE') {
                setInvoice((prev) =>
                    prev ? { ...prev, status: 'PAID', paidAt: new Date().toISOString() } : prev,
                );
                return;
            }
            if (res.data?.checkoutUrl) {
                window.location.href = res.data.checkoutUrl;
                return;
            }
            if (method === 'crypto' && res.data?.session) {
                setActiveCrypto(res.data.session);
                setPendingRef(res.data.session.reference || null);
                setPendingMethod('crypto');
                return;
            }
            if (method === 'pix' && res.data?.session) {
                setActivePix(res.data.session);
                setPendingRef(res.data.session.reference || null);
                setPendingMethod('pix');
                return;
            }
            if (method === 'mpesa' || method === 'emola' || method === 'mb_way') {
                setPendingRef(res.data?.reference || null);
                setPendingMethod(method);
                setMobileMessage(
                    method === 'mb_way'
                        ? isEn
                            ? 'MB WAY notification sent. Approve it in your MB WAY app to finish.'
                            : 'Notificação MB WAY enviada. Aprove na app MB WAY para concluir.'
                        : isEn
                          ? 'Payment request sent to your phone. Enter your PIN to confirm.'
                          : 'Pedido enviado para o seu telemóvel. Introduza o PIN para confirmar.',
                );
            }
        } catch (err: any) {
            const msg =
                err?.response?.data?.message ||
                (isEn ? 'Could not process renewal payment.' : 'Não foi possível iniciar a renovação.');
            const text = Array.isArray(msg) ? msg.join(' ') : String(msg);
            setPayError(text);
        } finally {
            setProcessing(false);
        }
    };

    if (loading) {
        return (
            <div className="theme-light min-h-screen bg-white flex items-center justify-center p-6">
                <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
            </div>
        );
    }

    if (error || !invoice) {
        return (
            <div className="theme-light min-h-screen bg-white flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4 shadow-xl">
                    <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
                    <h1 className="text-lg font-black text-slate-900">
                        {isEn ? 'Renewal Unavailable' : 'Renovação Indisponível'}
                    </h1>
                    <p className="text-xs text-slate-600">{error}</p>
                    <button
                        type="button"
                        onClick={() => navigate('/dashboard')}
                        className="w-full h-11 rounded-xl bg-indigo-600 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                    >
                        {isEn ? 'Go to Dashboard' : 'Ir para o Painel'}
                    </button>
                </div>
            </div>
        );
    }

    if (invoice.status !== 'PENDING') {
        return (
            <div className="theme-light min-h-screen bg-white flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4 shadow-xl">
                    {invoice.status === 'PAID' ? (
                        <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                    ) : (
                        <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto" />
                    )}
                    <h1 className="text-lg font-black text-slate-900">
                        {invoice.status === 'PAID'
                            ? isEn
                                ? 'Renewal Confirmed!'
                                : 'Renovação Confirmada!'
                            : isEn
                              ? 'Renewal Link Expired'
                              : 'Link Expirado'}
                    </h1>
                    <p className="text-xs text-slate-600">
                        {invoice.status === 'PAID'
                            ? isEn
                                ? 'This subscription renewal has been confirmed and your access is active.'
                                : 'Esta renovação de assinatura foi confirmada e o seu acesso encontra-se ativo.'
                            : isEn
                              ? 'This renewal link is no longer valid.'
                              : 'Este link de renovação não está mais disponível.'}
                    </p>
                    <button
                        type="button"
                        onClick={() => navigate('/dashboard')}
                        className="w-full h-11 rounded-xl bg-indigo-600 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                    >
                        {isEn ? 'Open Workspace' : 'Acessar Painel'}
                    </button>
                </div>
            </div>
        );
    }

    const selectedPlanConfig =
        renewalPlans.find((p) => p.tier === selectedTier) || renewalPlans[0];
    const dynamicAmountUsd = selectedPlanConfig
        ? calculatePlanCyclePricing(selectedPlanConfig, selectedCycle).totalUsd
        : Number(invoice.amountUsd);

    const handleChangeRenewalPlan = (
        nextTier: 'BASIC' | 'PRO' | 'PREMIUM',
        nextCycle: WorkspaceBillingCycle,
    ) => {
        setSelectedTier(nextTier);
        setSelectedCycle(nextCycle);
        setActiveCrypto(null);
        setActivePix(null);
        setPendingRef(null);
        setMobileMessage(null);
        setPayError(null);
    };

    const methodGridClass = getPaymentMethodGridClass(availableMethods.length);
    const dismissFailureModal = () => {
        setFailedModal({ open: false, title: '', message: '' });
        if (searchParams.toString()) {
            setSearchParams({}, { replace: true });
        }
    };

    return (
        <div className="theme-light min-h-screen bg-white text-slate-900 pt-4 pb-8 sm:pt-6 sm:pb-10 px-4">
            <div className="max-w-2xl mx-auto space-y-5">
                <div className="flex items-center justify-between gap-3">
                    <Logo withWordmark={false} size="sm" to="/dashboard" />
                    <CheckoutLocationSwitcher
                        currentCode={countryCode}
                        onSelectLocation={handleSelectLocation}
                        isEn={isEn}
                    />
                </div>

                <div className="bg-white border border-slate-200 rounded-[28px] p-5 sm:p-8 shadow-xl space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                        <div>
                            <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 block">
                                {isEn ? 'Subscription Renewal' : 'Renovação de Assinatura'}
                            </span>
                            <h1 className="text-2xl font-black text-slate-900 mt-0.5">
                                {isEn ? `${selectedTier} Plan` : `Plano ${selectedTier}`}
                            </h1>
                            <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-1">
                                <Calendar size={12} />
                                <span>
                                    {getCycleDisplayLabel(selectedCycle, isEn)} ·{' '}
                                    {new Date(invoice.dueDate).toLocaleDateString(
                                        isEn ? 'en-US' : 'pt-PT',
                                    )}
                                </span>
                            </div>
                        </div>
                        <div className="text-right">
                            <span className="text-[10px] font-bold uppercase text-slate-500 block">
                                {isEn ? 'Amount' : 'Valor'}
                            </span>
                            <span className="text-2xl font-mono font-black text-slate-900">
                                ${dynamicAmountUsd.toFixed(2)} USD
                            </span>
                        </div>
                    </div>

                    {/* Free Plan & Cycle Choice for Renewal */}
                    <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                                {isEn
                                    ? 'Choose Plan & Billing Cycle'
                                    : 'Escolha o Plano e o Ciclo de Renovação'}
                            </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                            {(['BASIC', 'PRO', 'PREMIUM'] as const).map((tierOpt) => {
                                const tierPlan = renewalPlans.find((p) => p.tier === tierOpt);
                                const active = selectedTier === tierOpt;
                                const tierPrice = tierPlan
                                    ? calculatePlanCyclePricing(tierPlan, selectedCycle).totalUsd
                                    : null;
                                return (
                                    <button
                                        key={tierOpt}
                                        type="button"
                                        onClick={() => handleChangeRenewalPlan(tierOpt, selectedCycle)}
                                        className={`px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                                            active
                                                ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                                                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                                        }`}
                                    >
                                        <div className="text-[11px] font-black">{tierOpt}</div>
                                        {tierPrice != null && (
                                            <div
                                                className={`text-[10px] font-mono ${
                                                    active ? 'text-indigo-100' : 'text-slate-500'
                                                }`}
                                            >
                                                ${tierPrice.toFixed(2)}
                                            </div>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {WORKSPACE_BILLING_CYCLES.map((cycleOpt) => {
                                const active = selectedCycle === cycleOpt;
                                const optPricing = selectedPlanConfig
                                    ? calculatePlanCyclePricing(selectedPlanConfig, cycleOpt)
                                    : null;
                                return (
                                    <button
                                        key={cycleOpt}
                                        type="button"
                                        onClick={() => handleChangeRenewalPlan(selectedTier, cycleOpt)}
                                        className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-1 transition-all cursor-pointer ${
                                            active
                                                ? 'bg-slate-900 border-slate-900 text-white'
                                                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                                        }`}
                                    >
                                        <span className="truncate">
                                            {getCycleDisplayLabel(cycleOpt, isEn, true)}
                                        </span>
                                        {optPricing && optPricing.discountPercent > 0 && (
                                            <span
                                                className={`text-[10px] font-extrabold shrink-0 ${
                                                    active ? 'text-emerald-300' : 'text-emerald-600'
                                                }`}
                                            >
                                                -{optPricing.discountPercent}%
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {mobileMessage && (
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 font-semibold flex items-center justify-between gap-3">
                            <span>{mobileMessage}</span>
                            {pendingRef && (
                                <Loader2 className="w-4 h-4 text-emerald-700 animate-spin shrink-0" />
                            )}
                        </div>
                    )}

                    {!countryCode && !activeCrypto && !activePix ? (
                        <CheckoutRegionPrompt
                            isEn={isEn}
                            detecting={detectingLocation}
                            onSelectLocation={handleSelectLocation}
                        />
                    ) : (
                        <>
                            <div className={`grid ${methodGridClass}`}>
                                {availableMethods.map((m) => (
                                    <PaymentMethodBadge
                                        key={m}
                                        id={m}
                                        label={
                                            m === 'mpesa'
                                                ? 'M-Pesa'
                                                : m === 'emola'
                                                  ? 'e-Mola'
                                                  : m === 'pix'
                                                    ? 'PIX'
                                                    : m === 'payfast'
                                                      ? 'PayFast'
                                                      : m === 'mb_way'
                                                        ? 'MB WAY'
                                                        : m === 'satispay'
                                                          ? 'Satispay'
                                                          : m === 'bancontact'
                                                            ? 'Bancontact'
                                                            : m === 'eps'
                                                              ? 'EPS'
                                                              : m === 'amazon_pay'
                                                                ? 'Amazon Pay'
                                                                : m === 'crypto'
                                                                  ? isEn
                                                                      ? 'Cryptocurrency'
                                                                      : 'Criptomoeda'
                                                                  : 'Visa / Mastercard'
                                        }
                                        mobileLabel={
                                            m === 'card'
                                                ? isEn
                                                    ? 'Card'
                                                    : 'Cartão'
                                                : m === 'crypto'
                                                  ? isEn
                                                      ? 'Crypto'
                                                      : 'Cripto'
                                                  : m === 'amazon_pay'
                                                    ? 'Amazon'
                                                    : undefined
                                        }
                                        icon={
                                            m === 'mpesa'
                                                ? MpesaIcon
                                                : m === 'emola'
                                                  ? EmolaIcon
                                                  : m === 'pix'
                                                    ? PixIcon
                                                    : m === 'payfast'
                                                      ? PayFastIcon
                                                      : m === 'mb_way'
                                                        ? MbWayIcon
                                                        : m === 'satispay'
                                                          ? SatispayIcon
                                                          : m === 'bancontact'
                                                            ? BancontactIcon
                                                            : m === 'eps'
                                                              ? EpsIcon
                                                              : m === 'amazon_pay'
                                                                ? AmazonPayIcon
                                                                : m === 'crypto'
                                                                  ? CryptoMethodIcon
                                                                  : CardBrandsIcon
                                        }
                                        active={paymentMethod === m}
                                        onClick={() => {
                                            setPaymentMethod(m);
                                            setPayError(null);
                                        }}
                                    />
                                ))}
                            </div>

                            <div>
                                {(paymentMethod === 'mpesa' || paymentMethod === 'emola') && (
                                    <MobileMoneyForm
                                        method={paymentMethod}
                                        phoneNumber={phoneNumber}
                                        setPhoneNumber={setPhoneNumber}
                                        selectedIso2={countryCode || undefined}
                                        onCountryChange={handlePhoneCountrySync}
                                        savePreference={false}
                                        setSavePreference={() => {}}
                                        onSubmit={() => void submitRenewal(paymentMethod)}
                                        processing={processing}
                                        payableTotalUSD={dynamicAmountUsd}
                                        errorMessage={payError}
                                        isEn={isEn}
                                    />
                                )}
                                {paymentMethod === 'card' && (
                                    <CardPaymentView
                                        publishableKey={stripePublishableKey}
                                        onCreatePaymentIntent={handleCreateRenewalCardIntent}
                                        onPaymentSucceeded={handleRenewalCardSucceeded}
                                        processing={processing}
                                        onPhoneChange={setCardPhoneNumber}
                                        nationalPhone={phoneNumber}
                                        onNationalPhoneChange={setPhoneNumber}
                                        selectedIso2={countryCode || undefined}
                                        onCountryChange={handlePhoneCountrySync}
                                        payableTotalUSD={dynamicAmountUsd}
                                        errorMessage={payError}
                                        onError={setPayError}
                                        isEn={isEn}
                                    />
                                )}
                                {paymentMethod === 'payfast' && (
                                    <PayFastPaymentView
                                        phoneNumber={phoneNumber}
                                        setPhoneNumber={setPhoneNumber}
                                        selectedIso2={countryCode || undefined}
                                        onCountryChange={handlePhoneCountrySync}
                                        onSubmit={() => void submitRenewal('payfast')}
                                        processing={processing}
                                        payableTotalUSD={dynamicAmountUsd}
                                        errorMessage={payError}
                                        isEn={isEn}
                                    />
                                )}
                                {paymentMethod === 'mb_way' && (
                                    <MbWayPaymentForm
                                        phoneNumber={phoneNumber}
                                        setPhoneNumber={setPhoneNumber}
                                        selectedIso2={countryCode || undefined}
                                        onCountryChange={handlePhoneCountrySync}
                                        onSubmit={() => void submitRenewal('mb_way')}
                                        processing={processing}
                                        payableTotalUSD={dynamicAmountUsd}
                                        eurRate={stripeEurRate}
                                        errorMessage={payError}
                                        isEn={isEn}
                                    />
                                )}
                                {(paymentMethod === 'satispay' ||
                                    paymentMethod === 'bancontact' ||
                                    paymentMethod === 'eps' ||
                                    paymentMethod === 'amazon_pay') && (
                                    <StripeRedirectMethodView
                                        method={paymentMethod}
                                        epsBank={selectedEpsBank}
                                        setEpsBank={setSelectedEpsBank}
                                        epsBanks={epsBanks}
                                        eurRate={stripeEurRate}
                                        onSubmit={() => void submitRenewal(paymentMethod)}
                                        processing={processing}
                                        payableTotalUSD={dynamicAmountUsd}
                                        errorMessage={payError}
                                        isEn={isEn}
                                    />
                                )}
                                {paymentMethod === 'pix' && (
                                    <PixPaymentView
                                        payerDocument={pixDocument}
                                        setPayerDocument={setPixDocument}
                                        activePixPayment={activePix}
                                        payableTotalUSD={dynamicAmountUsd}
                                        processing={processing}
                                        checkingStatus={checkingStatus}
                                        cancelling={false}
                                        errorMessage={payError}
                                        onGeneratePix={() => void submitRenewal('pix')}
                                        onCheckStatus={() =>
                                            void checkRenewalStatusOnce(activePix?.reference, true)
                                        }
                                        onResetPix={() => {
                                            setActivePix(null);
                                            setPendingRef(null);
                                        }}
                                        isEn={isEn}
                                    />
                                )}
                                {paymentMethod === 'crypto' && (
                                    <CryptoPaymentView
                                        currencies={cryptoCurrencies}
                                        selectedCrypto={selectedCrypto}
                                        setSelectedCrypto={setSelectedCrypto}
                                        activePayment={activeCrypto}
                                        payableTotalUSD={dynamicAmountUsd}
                                        processing={processing}
                                        checkingStatus={checkingStatus}
                                        cancelling={false}
                                        errorMessage={payError}
                                        onGenerateWallet={() => void submitRenewal('crypto')}
                                        onCheckStatus={() =>
                                            void checkRenewalStatusOnce(activeCrypto?.reference, true)
                                        }
                                        onChangeCoin={() => {
                                            setActiveCrypto(null);
                                            setPendingRef(null);
                                        }}
                                        isEn={isEn}
                                    />
                                )}
                            </div>
                        </>
                    )}

                    <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-[11px] font-semibold text-slate-500">
                        <Link
                            to="/privacy"
                            className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors"
                        >
                            {isEn ? 'Privacy Policy' : 'Política de Privacidade'}
                        </Link>
                        <Link
                            to="/refund-policy"
                            className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors"
                        >
                            {isEn ? 'Refund Policy' : 'Política de Reembolso'}
                        </Link>
                    </div>
                </div>
            </div>

            <PaymentFailedModal
                open={failedModal.open}
                title={failedModal.title}
                message={failedModal.message}
                methodLabel={failedModal.method}
                reference={failedModal.reference}
                isEn={isEn}
                onRetry={dismissFailureModal}
                onClose={dismissFailureModal}
            />
        </div>
    );
};
