import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, CheckCircle2, LogIn, ShieldCheck, Sparkles, UserPlus } from 'lucide-react';
import { CandlestickHeroBackground } from './CandlestickBackground';
import { buttonVariants } from '../ui/Button';
import { StatusPill } from '../ui/StatusPill';
import { getLandingContent, LANDING_ASSETS, type LandingLocale } from './content';
import { ShowcaseFrame } from './primitives';
import { buildTaggedUrl } from '../../lib/attribution';

export const HeroSection = ({ locale = 'pt' }: { locale?: LandingLocale }) => {
    const { hero } = getLandingContent(locale);
    const isEn = locale === 'en';

    const quickBadges = isEn
        ? ['MT5 & Deriv Auto-Sync', 'Torex AI Anti-Tilt', 'Market Replay Backtesting', '500+ Brokers']
        : ['Sync Automático MT5 & Deriv', 'Torex AI Anti-Tilt', 'Backtesting & Market Replay', '+500 Servidores'];

    return (
        <header className="relative z-10 flex flex-col items-center overflow-hidden bg-[#02040A] px-4 pb-16 pt-28 sm:px-6 md:pb-24 md:pt-36 lg:px-8">
            <CandlestickHeroBackground locale={locale} />

            {/* Subtle Institutional Radial Glow */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-[120px]"
            />

            <div className="relative z-20 mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
                <div className="flex flex-col justify-center text-center lg:col-span-6 lg:text-left">
                    <StatusPill className="mb-5 self-center lg:self-start">{hero.eyebrow}</StatusPill>

                    <h1 className="mb-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-fg sm:text-5xl lg:text-[3.45rem]">
                        {hero.title}{' '}
                        <span className="bg-gradient-to-r from-emerald-300 via-emerald-400 to-teal-300 bg-clip-text text-transparent">
                            {hero.titleAccent}
                        </span>
                    </h1>

                    <h2 className="mx-auto mb-7 max-w-xl text-base font-normal leading-relaxed text-fg-muted sm:text-lg lg:mx-0">
                        {hero.description}
                    </h2>

                    {/* Primary Register + Login Action Pair */}
                    <div className="flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
                        <Link
                            to={buildTaggedUrl('/register', {
                                ctaTag: isEn ? 'lp_en_hero_register' : 'lp_pt_hero_start_trial',
                                intent: 'free_trial',
                            })}
                            data-cta-tag={isEn ? 'lp_en_hero_register' : 'lp_pt_hero_start_trial'}
                            data-intent="free_trial"
                            className={buttonVariants({
                                variant: 'brand',
                                size: 'lg',
                                pill: true,
                                className: 'w-full px-7 font-extrabold shadow-glow sm:w-auto',
                            })}
                        >
                            <UserPlus size={16} strokeWidth={2.4} aria-hidden />
                            {hero.primaryCta}
                            <ArrowRight size={16} strokeWidth={2.5} aria-hidden />
                        </Link>

                        <Link
                            to={buildTaggedUrl('/login', {
                                ctaTag: isEn ? 'lp_en_hero_login' : 'lp_pt_hero_login',
                                intent: 'login',
                            })}
                            data-cta-tag={isEn ? 'lp_en_hero_login' : 'lp_pt_hero_login'}
                            data-intent="login"
                            className={buttonVariants({
                                variant: 'outline',
                                size: 'lg',
                                pill: true,
                                className:
                                    'w-full border-white/15 bg-white/[0.04] px-6 font-bold text-white hover:border-emerald-400/50 hover:bg-white/10 sm:w-auto',
                            })}
                        >
                            <LogIn size={16} strokeWidth={2.2} aria-hidden />
                            {isEn ? 'Log In' : 'Entrar na Conta'}
                        </Link>
                    </div>

                    <div className="mt-4 flex justify-center lg:justify-start">
                        <a
                            href={hero.secondaryHref}
                            data-cta-tag="lp_pt_hero_explore_platform"
                            data-intent="explore_platform"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg-muted transition-colors hover:text-accent-fg"
                        >
                            <span>{hero.secondaryCta}</span>
                            <ArrowDown size={13} aria-hidden />
                        </a>
                    </div>

                    {/* Capability Proof Pills */}
                    <ul className="mt-7 flex flex-wrap items-center justify-center gap-2 lg:justify-start">
                        {quickBadges.map((item) => (
                            <li
                                key={item}
                                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] font-semibold text-slate-300"
                            >
                                <CheckCircle2 size={12} className="text-emerald-400 shrink-0" aria-hidden />
                                <span>{item}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="relative w-full lg:col-span-6">
                    <ShowcaseFrame className="w-full">
                        <div className="mb-2.5 flex items-center justify-between rounded-lg border border-white/10 bg-[#070B14] px-3 py-1.5 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                                <Sparkles size={12} aria-hidden />
                                {isEn ? 'Torex AI · Live Audit' : 'Torex AI · Auditoria em Tempo Real'}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-slate-400">
                                <ShieldCheck size={12} className="text-emerald-400" aria-hidden />
                                MT5 · Deriv · Prop Firms
                            </span>
                        </div>
                        <img
                            src={LANDING_ASSETS.dashboardMockup}
                            alt={hero.mockupAlt}
                            width={1366}
                            height={680}
                            fetchPriority="high"
                            decoding="async"
                            className="block h-auto w-full rounded-xl border border-line object-contain"
                        />
                    </ShowcaseFrame>
                </div>
            </div>
        </header>
    );
};
