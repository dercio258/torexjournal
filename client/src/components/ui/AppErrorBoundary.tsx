import React from 'react';
import { AlertTriangle, Home, RefreshCw, RotateCcw } from 'lucide-react';
import { captureClientException } from '../../lib/sentry';

interface AppErrorBoundaryState {
    hasError: boolean;
    isChunkError: boolean;
}

function detectChunkError(error: unknown): boolean {
    const msg = String((error as Error)?.message || error || '');
    const name = String((error as Error)?.name || '');
    return (
        name === 'ChunkLoadError' ||
        /chunkloaderror|loading chunk|failed to fetch dynamically imported module|importing a module script failed/i.test(
            msg,
        )
    );
}

function getBoundaryLocale(): 'pt' | 'en' {
    try {
        if (typeof window !== 'undefined') {
            if (window.location.pathname.startsWith('/en')) return 'en';
            const stored = localStorage.getItem('torex_locale');
            if (stored === 'en') return 'en';
        }
    } catch {
        // ignore storage errors
    }
    return 'pt';
}

export class AppErrorBoundary extends React.Component<
    { children: React.ReactNode },
    AppErrorBoundaryState
> {
    constructor(props: { children: React.ReactNode }) {
        super(props);
        this.state = { hasError: false, isChunkError: false };
    }

    static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
        return {
            hasError: true,
            isChunkError: detectChunkError(error),
        };
    }

    componentDidCatch(error: unknown, errorInfo: React.ErrorInfo) {
        if (import.meta.env.DEV) {
            console.error('[AppErrorBoundary]', error, errorInfo);
        }
        captureClientException(error, {
            componentStack: errorInfo?.componentStack,
            isChunkError: detectChunkError(error),
        });
    }

    private handleRetryInline = () => {
        this.setState({ hasError: false, isChunkError: false });
    };

    private handleReload = () => {
        window.location.reload();
    };

    private handleGoHome = () => {
        this.setState({ hasError: false, isChunkError: false });
        window.location.assign('/dashboard');
    };

    render() {
        if (!this.state.hasError) {
            return this.props.children;
        }

        const isEn = getBoundaryLocale() === 'en';
        const isDeviceOffline =
            typeof navigator !== 'undefined' && navigator.onLine === false;
        const title = this.state.isChunkError
            ? isDeviceOffline
                ? isEn
                    ? 'You are currently offline'
                    : 'Você está sem internet'
                : isEn
                  ? 'Platform update available'
                  : 'Nova atualização disponível'
            : isEn
              ? 'Something unexpected happened'
              : 'Algo inesperado aconteceu';
        const description = this.state.isChunkError
            ? isDeviceOffline
                ? isEn
                    ? 'This screen has not been cached for offline use yet. Return to Dashboard or reconnect to the internet to load it.'
                    : 'Esta tela ainda não foi armazenada para uso offline. Volte ao Dashboard ou reconecte-se à internet para carregá-la.'
                : isEn
                  ? 'A newer version of Torex Journal was published. Reload the page to continue safely.'
                  : 'Uma versão mais recente da plataforma foi publicada. Atualize a página para continuar.'
            : isEn
              ? 'This screen ran into a temporary display error. Your session and data remain safe.'
              : 'Esta tela encontrou um erro temporário. Sua sessão e seus dados continuam seguros.';

        return (
            <div className="min-h-screen w-full bg-canvas text-fg flex items-center justify-center p-4">
                <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-xl space-y-5 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
                        <AlertTriangle className="h-6 w-6" aria-hidden />
                    </div>
                    <div className="space-y-1.5">
                        <h1 className="text-base font-bold text-fg">{title}</h1>
                        <p className="text-xs leading-relaxed text-fg-muted">{description}</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        {!this.state.isChunkError && (
                            <button
                                type="button"
                                onClick={this.handleRetryInline}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-xs font-semibold text-fg hover:bg-surface-3 transition-colors cursor-pointer"
                            >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                                {isEn ? 'Try again' : 'Tentar novamente'}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={this.handleReload}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on hover:bg-accent-hover transition-colors cursor-pointer"
                        >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                            {isEn ? 'Reload page' : 'Atualizar página'}
                        </button>
                        <button
                            type="button"
                            onClick={this.handleGoHome}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs font-semibold text-fg-muted hover:text-fg transition-colors cursor-pointer"
                        >
                            <Home className="h-3.5 w-3.5" aria-hidden />
                            {isEn ? 'Go to home' : 'Ir ao início'}
                        </button>
                    </div>
                </div>
            </div>
        );
    }
}
