import React, { useCallback, useEffect, useState } from 'react';
import {
    BellRing,
    CheckCircle2,
    Download,
    Send,
    Share,
    ShieldCheck,
    Smartphone,
    Sparkles,
    X,
} from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import {
    PWA_STATE_EVENT,
    canTriggerNativeInstall,
    getLocalPushStatus,
    isAppMarkedInstalled,
    isIosDevice,
    isStandaloneMode,
    isWorkspacePwaModalSnoozed,
    sendTestPushNotification,
    snoozeWorkspacePwaModal,
    subscribeUserToPush,
    triggerNativeInstall,
} from '../../lib/pwaManager';

/**
 * Centered onboarding/retention popup inside the authenticated workspace:
 * Guides traders to (1) install the PWA app if not installed yet, and
 * (2) enable Web Push smart notifications for trade sync, risk guardrails & journal reminders.
 */
export const AppInstallAndPushModal: React.FC = () => {
    const { locale } = useLocale();
    const isEn = locale === 'en';

    const [open, setOpen] = useState(false);
    const [installed, setInstalled] = useState(() => isAppMarkedInstalled() || isStandaloneMode());
    const [canNativeInstall, setCanNativeInstall] = useState(() => canTriggerNativeInstall());
    const [pushSupported, setPushSupported] = useState(true);
    const [pushSubscribed, setPushSubscribed] = useState(false);
    const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(
        'default',
    );
    const [showIosGuide, setShowIosGuide] = useState(false);
    const [showManualHint, setShowManualHint] = useState(false);
    const [busyInstall, setBusyInstall] = useState(false);
    const [busyPush, setBusyPush] = useState(false);
    const [busyTestPush, setBusyTestPush] = useState(false);
    const [feedback, setFeedback] = useState<string | null>(null);

    const evaluateVisibility = useCallback(async () => {
        const isAppReady = isAppMarkedInstalled() || isStandaloneMode();
        const nativeAvail = canTriggerNativeInstall();
        const pushStatus = await getLocalPushStatus();

        setInstalled(isAppReady);
        setCanNativeInstall(nativeAvail);
        setPushSupported(pushStatus.supported);
        setPushSubscribed(pushStatus.subscribed);
        setPushPermission(pushStatus.permission);

        const needsInstall = !isAppReady;
        const needsPush =
            pushStatus.supported && !pushStatus.subscribed && pushStatus.permission !== 'denied';

        if (!needsInstall && !needsPush) {
            setOpen(false);
            return;
        }

        if (!isWorkspacePwaModalSnoozed()) {
            setOpen(true);
        }
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void evaluateVisibility();
        }, 2500);

        const onState = () => {
            void evaluateVisibility();
        };
        window.addEventListener(PWA_STATE_EVENT, onState);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener(PWA_STATE_EVENT, onState);
        };
    }, [evaluateVisibility]);

    if (!open) return null;

    const handleSnooze = (hours: number) => {
        snoozeWorkspacePwaModal(hours);
        setOpen(false);
    };

    const handleInstallClick = async () => {
        setBusyInstall(true);
        setFeedback(null);
        const outcome = await triggerNativeInstall();
        setBusyInstall(false);
        if (outcome === 'accepted') {
            setInstalled(true);
            setFeedback(
                isEn
                    ? 'App installed! Now enable smart push notifications below.'
                    : 'App instalado! Agora ative as notificacoes inteligentes abaixo.',
            );
        } else if (isIosDevice()) {
            setShowIosGuide(true);
        } else {
            setShowManualHint(true);
        }
    };

    const handleEnablePush = async () => {
        setBusyPush(true);
        setFeedback(null);
        const res = await subscribeUserToPush({
            locale: isEn ? 'en' : 'pt',
            sendWelcome: true,
        });
        setBusyPush(false);
        if (res.ok) {
            setPushSubscribed(true);
            setPushPermission('granted');
            setFeedback(
                isEn
                    ? 'Smart notifications enabled on this device!'
                    : 'Notificacoes inteligentes ativadas neste dispositivo!',
            );
        } else if (res.reason === 'denied') {
            setPushPermission('denied');
            setFeedback(
                isEn
                    ? 'Notifications are blocked in your browser. Allow notifications in site settings to enable them.'
                    : 'Permissao bloqueada no navegador. Autorize notificacoes nas definicoes do site.',
            );
        } else {
            setFeedback(
                isEn
                    ? 'Could not activate push in this browser session right now.'
                    : 'Nao foi possivel ativar o Push nesta sessao do navegador.',
            );
        }
    };

    const handleSendTestPush = async () => {
        setBusyTestPush(true);
        const res = await sendTestPushNotification(isEn ? 'en' : 'pt');
        setBusyTestPush(false);
        setFeedback(
            res.ok
                ? isEn
                    ? 'Test push sent! It should arrive in a few seconds.'
                    : 'Notificacao de teste enviada! Deve chegar em alguns segundos.'
                : isEn
                  ? 'Enable notifications first before sending a test.'
                  : 'Ative as notificacoes primeiro antes de testar.',
        );
    };

    const bothDone = installed && (pushSubscribed || !pushSupported);

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={
                isEn
                    ? 'Install Torex App and Enable Notifications'
                    : 'Instalar App Torex e Ativar Notificacoes'
            }
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 animate-in fade-in duration-200"
        >
            <div className="relative w-full max-w-lg rounded-3xl border border-line-strong bg-surface p-6 shadow-2xl space-y-5">
                <button
                    type="button"
                    onClick={() => handleSnooze(24)}
                    aria-label={isEn ? 'Close popup' : 'Fechar janela'}
                    className="absolute right-4 top-4 rounded-xl p-1.5 text-fg-subtle hover:bg-surface-2 hover:text-fg cursor-pointer"
                >
                    <X size={18} />
                </button>

                <div className="space-y-1.5 pr-7">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 border border-accent/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-fg">
                        <Sparkles size={11} />
                        {isEn ? 'Torex Mobile & Smart Alerts' : 'Experiencia Completa Torex'}
                    </span>
                    <h2 className="text-lg font-black text-fg leading-snug">
                        {isEn
                            ? 'Install the App & Activate Smart Notifications'
                            : 'Instale o App e Ative as Notificacoes Inteligentes'}
                    </h2>
                    <p className="text-xs text-fg-muted leading-relaxed">
                        {isEn
                            ? 'Keep Torex Journal ready offline and receive instant risk guardrails, trade sync reminders and 2-min journal prompts.'
                            : 'Use o Torex Journal mesmo offline e receba alertas em tempo real sobre operacoes sincronizadas, risco comportamental (Tilt) e lembretes rapidos do diario.'}
                    </p>
                </div>

                <div className="space-y-3">
                    {/* Step 1: Install PWA App */}
                    <div
                        className={`rounded-2xl border p-4 transition-colors ${
                            installed
                                ? 'border-emerald-500/30 bg-emerald-500/10'
                                : 'border-line bg-canvas-subtle'
                        }`}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                                <div
                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                                        installed
                                            ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400'
                                            : 'border-accent/30 bg-accent/15 text-accent-fg'
                                    }`}
                                >
                                    {installed ? <CheckCircle2 size={19} /> : <Smartphone size={19} />}
                                </div>
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-fg">
                                            {isEn
                                                ? '1. Install Torex Journal App'
                                                : '1. Instalar App Torex Journal'}
                                        </span>
                                        {installed && (
                                            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                                                {isEn ? 'Installed' : 'Instalado'}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-fg-muted leading-relaxed">
                                        {installed
                                            ? isEn
                                                ? 'Standalone offline app is installed on this device.'
                                                : 'App instalado neste dispositivo com acesso rapido e modo offline.'
                                            : isEn
                                              ? 'Instant launch from your home screen or desktop with offline journal sync.'
                                              : 'Acesso direto no ecra inicial (Android, iOS ou Desktop) com suporte offline.'}
                                    </p>
                                </div>
                            </div>

                            {!installed && (
                                <button
                                    type="button"
                                    disabled={busyInstall}
                                    onClick={handleInstallClick}
                                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-bold text-accent-on hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
                                >
                                    <Download size={14} />
                                    {busyInstall
                                        ? isEn
                                            ? 'Installing...'
                                            : 'A instalar...'
                                        : canNativeInstall
                                          ? isEn
                                              ? 'Install App'
                                              : 'Instalar App'
                                          : isEn
                                            ? 'How to Install'
                                            : 'Como Instalar'}
                                </button>
                            )}
                        </div>

                        {!installed && showIosGuide && (
                            <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-[11px] text-fg-muted">
                                <Share size={14} className="shrink-0 text-accent-fg" />
                                <span>
                                    {isEn
                                        ? 'In Safari, tap Share at the bottom bar and select "Add to Home Screen".'
                                        : 'No Safari (iPhone/iPad), toque em Partilhar e selecione "Adicionar ao Ecra Principal".'}
                                </span>
                            </div>
                        )}

                        {!installed && showManualHint && (
                            <div className="mt-3 rounded-xl border border-line bg-surface px-3 py-2 text-[11px] text-fg-muted">
                                {isEn
                                    ? 'Click the Install App icon in your browser address bar or menu ("Install Torex Journal").'
                                    : 'Clique no icone de instalacao na barra de endereco do navegador ou no menu -> "Instalar Torex Journal".'}
                            </div>
                        )}
                    </div>

                    {/* Step 2: Enable Push Notifications */}
                    {pushSupported && (
                        <div
                            className={`rounded-2xl border p-4 transition-colors ${
                                pushSubscribed
                                    ? 'border-emerald-500/30 bg-emerald-500/10'
                                    : 'border-line bg-canvas-subtle'
                            }`}
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3">
                                    <div
                                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                                            pushSubscribed
                                                ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400'
                                                : 'border-amber-500/30 bg-amber-500/15 text-amber-400'
                                        }`}
                                    >
                                        {pushSubscribed ? (
                                            <ShieldCheck size={19} />
                                        ) : (
                                            <BellRing size={19} />
                                        )}
                                    </div>
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-bold text-fg">
                                                {isEn
                                                    ? '2. Enable Smart Push Alerts'
                                                    : '2. Ativar Notificacoes Push'}
                                            </span>
                                            {pushSubscribed && (
                                                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                                                    {isEn ? 'Active' : 'Ativas'}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-fg-muted leading-relaxed">
                                            {pushPermission === 'denied'
                                                ? isEn
                                                    ? 'Blocked in browser settings — allow notifications for Torex to activate.'
                                                    : 'Bloqueadas no navegador — autorize nas definicoes do site para reativar.'
                                                : isEn
                                                  ? 'Real-time tilt/risk guardrails, broker sync alerts, and trade journal prompts.'
                                                  : 'Receba avisos de sequencias negativas/Tilt, desconexao MT5 e lembretes de 2 min.'}
                                        </p>
                                    </div>
                                </div>

                                {!pushSubscribed ? (
                                    <button
                                        type="button"
                                        disabled={busyPush || pushPermission === 'denied'}
                                        onClick={handleEnablePush}
                                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                                    >
                                        <BellRing size={14} />
                                        {busyPush
                                            ? isEn
                                                ? 'Activating...'
                                                : 'Ativando...'
                                            : isEn
                                              ? 'Activate'
                                              : 'Ativar'}
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        disabled={busyTestPush}
                                        onClick={handleSendTestPush}
                                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-surface px-3 py-1.5 text-[11px] font-bold text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                                    >
                                        <Send size={12} />
                                        {busyTestPush
                                            ? isEn
                                                ? 'Sending...'
                                                : 'Enviando...'
                                            : isEn
                                              ? 'Test Push'
                                              : 'Testar Push'}
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {feedback && (
                    <div className="rounded-xl border border-accent/30 bg-accent/10 px-3.5 py-2 text-xs font-medium text-accent-fg">
                        {feedback}
                    </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/70">
                    <button
                        type="button"
                        onClick={() => handleSnooze(24 * 14)}
                        className="text-[11px] font-medium text-fg-subtle hover:text-fg cursor-pointer"
                    >
                        {isEn ? "Don't ask again" : 'Nao mostrar novamente'}
                    </button>

                    <div className="flex items-center gap-2">
                        {!bothDone && (
                            <button
                                type="button"
                                onClick={() => handleSnooze(24)}
                                className="rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-xs font-semibold text-fg-muted hover:text-fg cursor-pointer"
                            >
                                {isEn ? 'Remind me tomorrow' : 'Lembrar amanha'}
                            </button>
                        )}
                        {bothDone && (
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                className="rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on hover:bg-accent-hover cursor-pointer"
                            >
                                {isEn ? 'Done' : 'Concluir'}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
