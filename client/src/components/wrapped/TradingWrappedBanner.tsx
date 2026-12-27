import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, X } from 'lucide-react';
import api from '../../api';
import { useAccount } from '../../context/AccountContext';
import { TradingWrappedStatus } from './types';

interface TradingWrappedBannerProps {
    locale?: 'pt' | 'en';
}

export const TradingWrappedBanner: React.FC<TradingWrappedBannerProps> = ({
    locale = 'pt',
}) => {
    const isEn = locale === 'en';
    const { selectedAccountId } = useAccount();
    const [status, setStatus] = useState<TradingWrappedStatus | null>(null);
    const [dismissed, setDismissed] = useState(false);

    useEffect(() => {
        let mounted = true;
        const params: Record<string, string> = {};
        if (selectedAccountId && selectedAccountId !== 'all') {
            params.accountId = selectedAccountId;
        }
        try {
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
            if (tz) params.tz = tz;
        } catch {
            // fallback UTC
        }
        api.get('/dashboard/wrapped/status', { params })
            .then((res) => {
                if (!mounted) return;
                const data = res.data as TradingWrappedStatus;
                setStatus(data);
                if (data?.targetYear) {
                    try {
                        setDismissed(
                            localStorage.getItem(`torex_wrapped_banner_dismissed_${data.targetYear}`) === '1',
                        );
                    } catch {
                        setDismissed(false);
                    }
                }
            })
            .catch(() => {
                // Silent fallback if wrapped endpoint unavailable
            });
        return () => {
            mounted = false;
        };
    }, [selectedAccountId]);

    if (!status || !status.autoSpotlight || dismissed) {
        return null;
    }

    const handleDismiss = () => {
        setDismissed(true);
        try {
            localStorage.setItem(`torex_wrapped_banner_dismissed_${status.targetYear}`, '1');
        } catch {
            // ignore storage errors
        }
    };

    return (
        <div className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-[#060D12] p-4 sm:p-5 shadow-lg animate-in fade-in slide-in-from-top-2 duration-300">
            <button
                type="button"
                onClick={handleDismiss}
                className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                aria-label={isEn ? 'Dismiss banner' : 'Fechar aviso'}
            >
                <X size={15} />
            </button>

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pr-6">
                <div className="flex items-start sm:items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
                        <Award size={21} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider text-emerald-300">
                                TOREX WRAPPED {status.targetYear}
                            </span>
                            {status.isPreliminary && (
                                <span className="text-[11px] text-slate-400 font-medium">
                                    {isEn ? 'Preliminary edition' : 'Edição preliminar'}
                                </span>
                            )}
                        </div>
                        <h3 className="mt-1 text-sm sm:text-base font-bold text-white tracking-tight">
                            {isEn
                                ? `Your ${status.targetYear} story is ready`
                                : `A tua retrospectiva de ${status.targetYear} está pronta`}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                            {isEn
                                ? `${status.totalTradesInTargetYear} trades`
                                : `${status.totalTradesInTargetYear} operações`}
                            {status.bestAssetSymbol ? (
                                <>
                                    {' · '}
                                    {isEn ? 'Top market:' : 'Melhor mercado:'}{' '}
                                    <span className="font-semibold text-amber-300">{status.bestAssetSymbol}</span>
                                </>
                            ) : null}
                        </p>
                    </div>
                </div>

                <Link
                    to={`/wrapped/${status.targetYear}`}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-950 transition-all active:scale-95 shrink-0"
                >
                    <span>{isEn ? 'Start story' : 'Começar história'}</span>
                    <ArrowRight size={15} />
                </Link>
            </div>
        </div>
    );
};
