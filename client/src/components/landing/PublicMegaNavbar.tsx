import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Activity,
    ArrowRight,
    BarChart3,
    BookOpen,
    BookOpenCheck,
    Calculator,
    ChevronDown,
    ChevronRight,
    Compass,
    FileText,
    GraduationCap,
    Headphones,
    History,
    Layers,
    LayoutDashboard,
    LogIn,
    Menu,
    PlayCircle,
    Scale,
    Sparkles,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { Logo } from '../ui/Logo';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { buttonVariants } from '../ui/Button';
import { cn } from '../../lib/cn';
import { buildTaggedUrl } from '../../lib/attribution';
import { useAuth } from '../../context/AuthContext';

export type MegaNavbarLocale = 'pt' | 'en';

type ActiveMenu = 'solutions' | 'resources' | null;

interface NavDropdownItem {
    title: string;
    description: string;
    href: string;
    icon: typeof Activity;
    badge?: string;
}

interface NavColumn {
    heading: string;
    items: NavDropdownItem[];
}

export const PublicMegaNavbar = ({ locale = 'pt' }: { locale?: MegaNavbarLocale }) => {
    const isEn = locale === 'en';
    const { isAuthenticated, isOfflineCachedSession } = useAuth();
    const hasActiveSession = isAuthenticated || isOfflineCachedSession;
    const [scrolled, setScrolled] = useState(false);
    const [activeMenu, setActiveMenu] = useState<ActiveMenu>(null);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [mobileSection, setMobileSection] = useState<'solutions' | 'resources' | null>('solutions');

    const navRef = useRef<HTMLElement>(null);
    const closeTimerRef = useRef<number | null>(null);

    const clearCloseTimer = () => {
        if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    };

    const openMenu = (menu: ActiveMenu) => {
        clearCloseTimer();
        setActiveMenu(menu);
    };

    const scheduleClose = () => {
        clearCloseTimer();
        closeTimerRef.current = window.setTimeout(() => {
            setActiveMenu(null);
        }, 150);
    };

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 16);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setActiveMenu(null);
                setMobileOpen(false);
            }
        };
        const onPointerDown = (e: MouseEvent) => {
            if (navRef.current && !navRef.current.contains(e.target as Node)) {
                setActiveMenu(null);
            }
        };
        const onResize = () => {
            if (window.innerWidth >= 1024) {
                setMobileOpen(false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        document.addEventListener('mousedown', onPointerDown);
        window.addEventListener('resize', onResize);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            document.removeEventListener('mousedown', onPointerDown);
            window.removeEventListener('resize', onResize);
            clearCloseTimer();
        };
    }, []);

    const closeAll = () => {
        clearCloseTimer();
        setActiveMenu(null);
        setMobileOpen(false);
    };

    const homeHref = isEn ? '/en' : '/';
    const brokersHref = isEn ? '/brokers' : '/corretoras';
    const pricingHref = isEn ? '/pricing' : '/precos';
    const solutionsHubHref = isEn ? '/solutions' : '/solucoes';
    const universityHref = isEn ? '/university' : '/universidade';
    const basicsHref = isEn ? '/learning-items/trading-basic' : '/aprender/trading-basico';
    const toolsHref = isEn ? '/free-trading-calculators' : '/ferramentas';
    const contactHref = isEn ? '/contact' : '/contato';

    const solutionsColumns: NavColumn[] = isEn
        ? [
              {
                  heading: 'FIND YOUR LEAKS',
                  items: [
                      {
                          title: 'Trading Journal',
                          description: 'Every trade syncs automatically from your broker & MT5.',
                          href: '/solutions/trading-journal',
                          icon: BookOpenCheck,
                      },
                      {
                          title: 'Risk & Reports',
                          description: 'MFE/MAE, drawdown & profit factor diagnostics.',
                          href: '/solutions/risk-management',
                          icon: BarChart3,
                      },
                      {
                          title: 'Trade Replay',
                          description: 'Review entries and exits candle by candle.',
                          href: '/solutions/backtesting',
                          icon: PlayCircle,
                      },
                  ],
              },
              {
                  heading: 'GET ANSWERS FROM AI',
                  items: [
                      {
                          title: 'Torex AI',
                          description: 'Flags behavioral tilt & setup mistakes while you can fix them.',
                          href: '/solutions/torex-ai',
                          icon: Sparkles,
                          badge: 'NEW',
                      },
                      {
                          title: 'MT5 & Deriv Sync',
                          description: 'Real-time Cloud Auto-Sync & Expert Advisor telemetry.',
                          href: '/solutions/broker-sync',
                          icon: Layers,
                      },
                  ],
              },
              {
                  heading: 'PRACTICE & GROW',
                  items: [
                      {
                          title: 'Backtesting Lab',
                          description: 'Test any setup on historical FX, Gold & Crypto data.',
                          href: '/solutions/backtesting',
                          icon: History,
                      },
                      {
                          title: 'Prop & Broker Sync',
                          description: '500+ MT5 servers, Deriv & prop firms in one hub.',
                          href: brokersHref,
                          icon: Activity,
                      },
                      {
                          title: 'Torex University',
                          description: 'Structured courses, playbooks & risk rules.',
                          href: universityHref,
                          icon: GraduationCap,
                      },
                  ],
              },
          ]
        : [
              {
                  heading: 'ENCONTRE SEUS ERROS',
                  items: [
                      {
                          title: 'Diário de Trading',
                          description: 'Cada trade sincroniza automaticamente da sua corretora.',
                          href: '/solucoes/diario-de-trading',
                          icon: BookOpenCheck,
                      },
                      {
                          title: 'Relatórios & Risco',
                          description: 'Diagnóstico completo de MFE/MAE, drawdown e lucro.',
                          href: '/solucoes/gestao-de-risco',
                          icon: BarChart3,
                      },
                      {
                          title: 'Trade Replay',
                          description: 'Reproduza entradas e saídas vela por vela.',
                          href: '/solucoes/backtesting',
                          icon: PlayCircle,
                      },
                  ],
              },
              {
                  heading: 'RESPOSTAS COM IA',
                  items: [
                      {
                          title: 'Torex AI',
                          description: 'Deteta Tilt, overtrading e padrões ocultos em tempo real.',
                          href: '/solucoes/torex-ai',
                          icon: Sparkles,
                          badge: 'NOVO',
                      },
                      {
                          title: 'Sync MT5 & Deriv',
                          description: 'Conexão Cloud e Expert Advisor em tempo real.',
                          href: '/solucoes/sincronizacao-mt5',
                          icon: Layers,
                      },
                  ],
              },
              {
                  heading: 'PRATIQUE & ESCALE',
                  items: [
                      {
                          title: 'Backtesting Histórico',
                          description: 'Valide estratégias em Forex, Ouro e Cripto antes de arriscar.',
                          href: '/solucoes/backtesting',
                          icon: History,
                      },
                      {
                          title: 'Corretoras & Prop Firms',
                          description: '+500 servidores MT5, Deriv e mesas em um painel.',
                          href: brokersHref,
                          icon: Activity,
                      },
                      {
                          title: 'Universidade Torex',
                          description: 'Guias estruturados e playbooks do zero ao pro.',
                          href: universityHref,
                          icon: GraduationCap,
                      },
                  ],
              },
          ];

    const resourcesColumns: NavColumn[] = isEn
        ? [
              {
                  heading: 'LEARN',
                  items: [
                      {
                          title: 'Torex University',
                          description: 'Structured courses, playbooks & market foundations.',
                          href: universityHref,
                          icon: GraduationCap,
                      },
                      {
                          title: 'Trading Basics Guide',
                          description: 'Master markets, risk management & psychology from scratch.',
                          href: basicsHref,
                          icon: BookOpen,
                      },
                      {
                          title: 'Solutions & Playbooks',
                          description: 'Why traders lose money — and how systematic logs fix it.',
                          href: solutionsHubHref,
                          icon: Compass,
                      },
                      {
                          title: 'Free Trading Tools',
                          description: 'Lot size, risk-reward & drawdown recovery calculators.',
                          href: toolsHref,
                          icon: Calculator,
                      },
                  ],
              },
              {
                  heading: 'HELP & INSTITUTIONAL',
                  items: [
                      {
                          title: 'Contact & Global Support',
                          description: 'Technical onboarding, billing help & broker requests.',
                          href: contactHref,
                          icon: Headphones,
                      },
                      {
                          title: 'Supported Brokers',
                          description: 'Search 500+ MT5 servers, Deriv & prop firms.',
                          href: brokersHref,
                          icon: Layers,
                      },
                      {
                          title: 'Legal & Privacy Center',
                          description: 'Privacy, 7-day Refund Policy, Cookies & Terms.',
                          href: '/legal',
                          icon: Scale,
                      },
                      {
                          title: 'Trader Network',
                          description: 'Learn alongside disciplined Torex Journal traders.',
                          href: '/network',
                          icon: Users,
                      },
                  ],
              },
          ]
        : [
              {
                  heading: 'APRENDER',
                  items: [
                      {
                          title: 'Universidade Torex',
                          description: 'Cursos estruturados, playbooks e guias práticos.',
                          href: universityHref,
                          icon: GraduationCap,
                      },
                      {
                          title: 'Fundamentos do Trading',
                          description: 'Domine mercados, gestão de risco e psicologia do zero.',
                          href: basicsHref,
                          icon: BookOpen,
                      },
                      {
                          title: 'Guias & Soluções',
                          description: 'Por que traders perdem capital e como corrigir com dados.',
                          href: solutionsHubHref,
                          icon: Compass,
                      },
                      {
                          title: 'Calculadoras Gratuitas',
                          description: 'Lote, tamanho de posição, risco-retorno e drawdown.',
                          href: toolsHref,
                          icon: Calculator,
                      },
                  ],
              },
              {
                  heading: 'AJUDA & INSTITUCIONAL',
                  items: [
                      {
                          title: 'Contacto & Suporte',
                          description: 'Suporte técnico, dúvidas de planos e solicitação de corretora.',
                          href: contactHref,
                          icon: Headphones,
                      },
                      {
                          title: 'Corretoras Suportadas',
                          description: 'Pesquise +500 servidores MT5, Deriv e Prop Firms.',
                          href: brokersHref,
                          icon: Layers,
                      },
                      {
                          title: 'Central Legal & Políticas',
                          description: 'Privacidade, Reembolso 7 dias, Cookies e Termos.',
                          href: '/legal',
                          icon: Scale,
                      },
                      {
                          title: 'Comunidade Torex',
                          description: 'Conecte-se e evolua com outros traders disciplinados.',
                          href: '/network',
                          icon: Users,
                      },
                  ],
              },
          ];

    const solid = scrolled || mobileOpen || activeMenu !== null;

    return (
        <nav
            ref={navRef}
            aria-label={isEn ? 'Primary Navigation' : 'Navegação Principal'}
            onMouseLeave={scheduleClose}
            className={cn(
                'fixed inset-x-0 top-0 z-50 transition-all duration-300',
                solid
                    ? 'border-b border-white/10 bg-[#02040A]/92 py-3 shadow-2xl backdrop-blur-xl'
                    : 'bg-[#02040A]/40 py-4 backdrop-blur-md'
            )}
        >
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
                <Logo to={homeHref} ariaLabel="Torex Journal" size="sm" />

                {/* Desktop Nav */}
                <ul className="hidden items-center gap-1 text-sm font-medium text-slate-300 lg:flex">
                    {/* Solutions Dropdown Trigger */}
                    <li
                        onMouseEnter={() => openMenu('solutions')}
                        className="relative"
                    >
                        <button
                            type="button"
                            aria-expanded={activeMenu === 'solutions'}
                            aria-haspopup="true"
                            onClick={() =>
                                setActiveMenu((prev) => (prev === 'solutions' ? null : 'solutions'))
                            }
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold transition-colors cursor-pointer',
                                activeMenu === 'solutions'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'text-slate-200 hover:bg-white/5 hover:text-white'
                            )}
                        >
                            <span>{isEn ? 'Solutions' : 'Soluções'}</span>
                            <ChevronDown
                                size={14}
                                aria-hidden
                                className={cn(
                                    'transition-transform duration-200',
                                    activeMenu === 'solutions' && 'rotate-180 text-emerald-400'
                                )}
                            />
                        </button>
                    </li>

                    {/* Supported Brokers Direct Link */}
                    <li onMouseEnter={() => openMenu(null)}>
                        <Link
                            to={brokersHref}
                            onClick={closeAll}
                            className="inline-flex items-center rounded-xl px-3.5 py-2 font-semibold text-slate-200 transition-colors hover:bg-white/5 hover:text-emerald-300"
                        >
                            {isEn ? 'Supported Brokers' : 'Corretoras Suportadas'}
                        </Link>
                    </li>

                    {/* Pricing Direct Link */}
                    <li onMouseEnter={() => openMenu(null)}>
                        <Link
                            to={pricingHref}
                            onClick={closeAll}
                            className="inline-flex items-center rounded-xl px-3.5 py-2 font-semibold text-slate-200 transition-colors hover:bg-white/5 hover:text-emerald-300"
                        >
                            {isEn ? 'Pricing' : 'Preços'}
                        </Link>
                    </li>

                    {/* Resources Dropdown Trigger */}
                    <li
                        onMouseEnter={() => openMenu('resources')}
                        className="relative"
                    >
                        <button
                            type="button"
                            aria-expanded={activeMenu === 'resources'}
                            aria-haspopup="true"
                            onClick={() =>
                                setActiveMenu((prev) => (prev === 'resources' ? null : 'resources'))
                            }
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold transition-colors cursor-pointer',
                                activeMenu === 'resources'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'text-slate-200 hover:bg-white/5 hover:text-white'
                            )}
                        >
                            <span>{isEn ? 'Resources' : 'Recursos'}</span>
                            <ChevronDown
                                size={14}
                                aria-hidden
                                className={cn(
                                    'transition-transform duration-200',
                                    activeMenu === 'resources' && 'rotate-180 text-emerald-400'
                                )}
                            />
                        </button>
                    </li>
                </ul>

                {/* Right CTAs */}
                <div className="hidden items-center gap-2.5 lg:flex">
                    <LanguageSwitcher ariaLabel={isEn ? 'Switch language' : 'Mudar idioma'} />
                    {hasActiveSession ? (
                        <Link
                            to="/dashboard"
                            onClick={closeAll}
                            className={buttonVariants({
                                variant: 'brand',
                                pill: true,
                                className: 'px-5 text-xs font-extrabold tracking-wide',
                            })}
                        >
                            <LayoutDashboard size={14} aria-hidden />
                            {isEn ? 'Go to Dashboard' : 'Ir para Dashboard'}
                            <ChevronRight size={14} strokeWidth={2.5} aria-hidden />
                        </Link>
                    ) : (
                        <>
                            <Link
                                to={buildTaggedUrl('/login', {
                                    ctaTag: isEn ? 'lp_en_nav_login' : 'lp_pt_nav_login',
                                    intent: 'login',
                                })}
                                onClick={closeAll}
                                className={buttonVariants({
                                    variant: 'outline',
                                    pill: true,
                                    className:
                                        'border-white/15 bg-white/[0.03] px-4 text-xs font-bold text-slate-100 hover:border-emerald-400/50 hover:bg-white/10 hover:text-white',
                                })}
                            >
                                <LogIn size={13} aria-hidden />
                                {isEn ? 'Log In' : 'Entrar'}
                            </Link>
                            <Link
                                to={buildTaggedUrl('/register', {
                                    ctaTag: isEn ? 'lp_en_nav_cta' : 'lp_pt_nav_cta',
                                    intent: 'signup',
                                })}
                                onClick={closeAll}
                                className={buttonVariants({
                                    variant: 'brand',
                                    pill: true,
                                    className: 'px-5 text-xs font-extrabold tracking-wide',
                                })}
                            >
                                <UserPlus size={13} aria-hidden />
                                {isEn ? 'Register Free' : 'Criar Conta'}
                                <ChevronRight size={14} strokeWidth={2.5} aria-hidden />
                            </Link>
                        </>
                    )}
                </div>

                {/* Mobile Actions */}
                <div className="flex items-center gap-1.5 sm:gap-2 lg:hidden">
                    {hasActiveSession ? (
                        <Link
                            to="/dashboard"
                            onClick={closeAll}
                            className={buttonVariants({
                                variant: 'brand',
                                size: 'sm',
                                pill: true,
                                className: 'px-3 text-[11px] font-bold',
                            })}
                        >
                            Dashboard
                        </Link>
                    ) : (
                        <>
                            <Link
                                to={buildTaggedUrl('/login', {
                                    ctaTag: isEn ? 'lp_en_mobile_bar_login' : 'lp_pt_mobile_bar_login',
                                    intent: 'login',
                                })}
                                onClick={closeAll}
                                className={buttonVariants({
                                    variant: 'outline',
                                    size: 'sm',
                                    pill: true,
                                    className: 'border-white/15 bg-white/5 px-2.5 text-[11px] font-bold text-white',
                                })}
                            >
                                {isEn ? 'Log In' : 'Entrar'}
                            </Link>
                            <Link
                                to={buildTaggedUrl('/register', {
                                    ctaTag: isEn ? 'lp_en_mobile_bar_register' : 'lp_pt_mobile_bar_register',
                                    intent: 'signup',
                                })}
                                onClick={closeAll}
                                className={buttonVariants({
                                    variant: 'brand',
                                    size: 'sm',
                                    pill: true,
                                    className: 'hidden xs:inline-flex sm:inline-flex px-3 text-[11px] font-extrabold',
                                })}
                            >
                                {isEn ? 'Register' : 'Criar Conta'}
                            </Link>
                        </>
                    )}
                    <LanguageSwitcher
                        ariaLabel={isEn ? 'Switch language' : 'Mudar idioma'}
                        onSwitched={closeAll}
                    />
                    <button
                        type="button"
                        onClick={() => setMobileOpen((prev) => !prev)}
                        aria-expanded={mobileOpen}
                        aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
                        className="rounded-xl border border-white/15 bg-white/5 p-2 text-slate-200 hover:text-white"
                    >
                        {mobileOpen ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
                    </button>
                </div>
            </div>

            {/* Desktop Mega-Dropdown Panel */}
            {activeMenu && (
                <div
                    onMouseEnter={() => openMenu(activeMenu)}
                    onMouseLeave={scheduleClose}
                    className="hidden lg:block absolute inset-x-0 top-full pt-2 px-4 sm:px-6"
                >
                    <div className="mx-auto max-w-6xl overflow-hidden rounded-3xl border border-white/12 bg-[#070B14]/98 shadow-[0_24px_80px_-12px_rgba(0,0,0,0.85)] backdrop-blur-2xl">
                        {activeMenu === 'solutions' ? (
                            <>
                                <div className="grid grid-cols-12 gap-6 p-7">
                                    {/* 3 Columns */}
                                    <div className="col-span-8 grid grid-cols-3 gap-6">
                                        {solutionsColumns.map((col) => (
                                            <div key={col.heading} className="space-y-3">
                                                <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                                    <span>{col.heading}</span>
                                                </div>
                                                <div className="space-y-1.5">
                                                    {col.items.map((item) => {
                                                        const Icon = item.icon;
                                                        return (
                                                            <Link
                                                                key={item.title}
                                                                to={item.href}
                                                                onClick={closeAll}
                                                                className="group flex items-start gap-3 rounded-2xl p-2.5 transition-colors hover:bg-white/[0.05]"
                                                            >
                                                                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 transition-colors group-hover:border-emerald-400/50 group-hover:bg-emerald-500/20">
                                                                    <Icon size={17} aria-hidden />
                                                                </span>
                                                                <span className="min-w-0">
                                                                    <span className="flex items-center gap-2 text-xs font-bold text-white group-hover:text-emerald-300 transition-colors">
                                                                        {item.title}
                                                                        {item.badge && (
                                                                            <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-slate-950">
                                                                                {item.badge}
                                                                            </span>
                                                                        )}
                                                                    </span>
                                                                    <span className="mt-0.5 block text-[11px] leading-snug text-slate-400">
                                                                        {item.description}
                                                                    </span>
                                                                </span>
                                                            </Link>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Right Spotlight Card */}
                                    <div className="col-span-4">
                                        <Link
                                            to={isEn ? '/solutions/torex-ai' : '/solucoes/torex-ai'}
                                            onClick={closeAll}
                                            className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-emerald-500/20 bg-gradient-to-b from-[#0E1726] to-[#08101C] p-4 transition-all hover:border-emerald-400/50"
                                        >
                                            <div className="overflow-hidden rounded-xl border border-white/10 bg-[#02040A]">
                                                <img
                                                    src="/assets/seo/torex-ai-spotlight.jpg"
                                                    alt={isEn ? 'Torex AI Copilot Dashboard' : 'Painel Torex AI Copilot'}
                                                    className="h-36 w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                                    loading="lazy"
                                                />
                                            </div>
                                            <div className="mt-4 space-y-1.5">
                                                <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest text-emerald-400">
                                                    {isEn ? 'JUST LAUNCHED · TOREX AI' : 'DESTAQUE · TOREX AI'}
                                                </span>
                                                <h3 className="text-sm font-bold leading-snug text-white">
                                                    {isEn
                                                        ? 'An AI partner that audits every trade you take'
                                                        : 'Um parceiro de IA que audita cada operação que você faz'}
                                                </h3>
                                                <span className="inline-flex items-center gap-1 pt-1 text-xs font-bold text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                                                    {isEn ? 'Meet Torex AI' : 'Conhecer Torex AI'}
                                                    <ArrowRight size={13} aria-hidden />
                                                </span>
                                            </div>
                                        </Link>
                                    </div>
                                </div>

                                {/* Bottom Strip */}
                                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 bg-[#050810] px-7 py-3.5 text-xs">
                                    <div className="flex items-center gap-2 text-slate-400">
                                        <span>
                                            {isEn
                                                ? '500+ MT5 servers, Deriv Synthetics & Prop Firms supported ·'
                                                : '+500 servidores MT5, Deriv e Prop Firms suportadas ·'}
                                        </span>
                                        <Link
                                            to={brokersHref}
                                            onClick={closeAll}
                                            className="font-bold text-emerald-400 hover:underline inline-flex items-center gap-1"
                                        >
                                            {isEn ? 'See supported brokers' : 'Ver corretoras suportadas'}
                                            <ArrowRight size={12} aria-hidden />
                                        </Link>
                                    </div>
                                    <Link
                                        to={solutionsHubHref}
                                        onClick={closeAll}
                                        className="font-bold text-emerald-400 hover:underline inline-flex items-center gap-1"
                                    >
                                        {isEn ? 'See all features' : 'Ver todas as soluções'}
                                        <ArrowRight size={12} aria-hidden />
                                    </Link>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="grid grid-cols-12 gap-6 p-7">
                                    {/* 2 Columns */}
                                    <div className="col-span-8 grid grid-cols-2 gap-6">
                                        {resourcesColumns.map((col) => (
                                            <div key={col.heading} className="space-y-3">
                                                <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                                    <span>{col.heading}</span>
                                                </div>
                                                <div className="space-y-1.5">
                                                    {col.items.map((item) => {
                                                        const Icon = item.icon;
                                                        return (
                                                            <Link
                                                                key={item.title}
                                                                to={item.href}
                                                                onClick={closeAll}
                                                                className="group flex items-start gap-3 rounded-2xl p-2.5 transition-colors hover:bg-white/[0.05]"
                                                            >
                                                                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 transition-colors group-hover:border-emerald-400/50 group-hover:bg-emerald-500/20">
                                                                    <Icon size={17} aria-hidden />
                                                                </span>
                                                                <span className="min-w-0">
                                                                    <span className="block text-xs font-bold text-white group-hover:text-emerald-300 transition-colors">
                                                                        {item.title}
                                                                    </span>
                                                                    <span className="mt-0.5 block text-[11px] leading-snug text-slate-400">
                                                                        {item.description}
                                                                    </span>
                                                                </span>
                                                            </Link>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Right Academy Spotlight Card */}
                                    <div className="col-span-4">
                                        <Link
                                            to={basicsHref}
                                            onClick={closeAll}
                                            className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-emerald-500/20 bg-gradient-to-b from-[#0E1726] to-[#08101C] p-4 transition-all hover:border-emerald-400/50"
                                        >
                                            <div className="overflow-hidden rounded-xl border border-white/10 bg-[#02040A]">
                                                <img
                                                    src="/assets/seo/torex-university-academy.jpg"
                                                    alt={isEn ? 'Torex University Trading Guide' : 'Guia Universidade Torex'}
                                                    className="h-36 w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                                    loading="lazy"
                                                />
                                            </div>
                                            <div className="mt-4 space-y-1.5">
                                                <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest text-emerald-400">
                                                    {isEn ? 'FEATURED FROM TOREX UNIVERSITY' : 'GUIA EM DESTAQUE'}
                                                </span>
                                                <h3 className="text-sm font-bold leading-snug text-white">
                                                    {isEn
                                                        ? 'Trading Basics: Complete Beginner-to-Pro Market Playbook'
                                                        : 'Fundamentos do Trading: Do Primeiro Trade à Consistência'}
                                                </h3>
                                                <span className="inline-flex items-center gap-1 pt-1 text-xs font-bold text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                                                    {isEn ? 'Read the guide' : 'Ler o guia completo'}
                                                    <ArrowRight size={13} aria-hidden />
                                                </span>
                                            </div>
                                        </Link>
                                    </div>
                                </div>

                                {/* Bottom Strip */}
                                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 bg-[#050810] px-7 py-3.5 text-xs">
                                    <div className="flex items-center gap-2 text-slate-400">
                                        <FileText size={13} className="text-emerald-400" aria-hidden />
                                        <span>
                                            {isEn
                                                ? 'Need help connecting your broker or MT5 EA?'
                                                : 'Precisa de ajuda para conectar sua corretora ou EA MT5?'}
                                        </span>
                                        <Link
                                            to={contactHref}
                                            onClick={closeAll}
                                            className="font-bold text-emerald-400 hover:underline inline-flex items-center gap-1"
                                        >
                                            {isEn ? 'Contact support' : 'Falar com suporte'}
                                            <ArrowRight size={12} aria-hidden />
                                        </Link>
                                    </div>
                                    <Link
                                        to={universityHref}
                                        onClick={closeAll}
                                        className="font-bold text-emerald-400 hover:underline inline-flex items-center gap-1"
                                    >
                                        {isEn ? 'Explore Torex University' : 'Acessar Universidade Torex'}
                                        <ArrowRight size={12} aria-hidden />
                                    </Link>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Mobile Drawer */}
            {mobileOpen && (
                <div className="lg:hidden absolute inset-x-0 top-full max-h-[85vh] overflow-y-auto border-b border-white/10 bg-[#070B14] px-5 py-5 shadow-2xl">
                    <div className="space-y-3">
                        {/* Solutions Accordion */}
                        <div className="rounded-2xl border border-white/10 bg-white/[0.02]">
                            <button
                                type="button"
                                onClick={() =>
                                    setMobileSection((prev) =>
                                        prev === 'solutions' ? null : 'solutions'
                                    )
                                }
                                className="flex w-full items-center justify-between px-4 py-3 text-sm font-bold text-white"
                            >
                                <span>{isEn ? 'Solutions' : 'Soluções'}</span>
                                <ChevronDown
                                    size={15}
                                    className={cn(
                                        'transition-transform',
                                        mobileSection === 'solutions' && 'rotate-180 text-emerald-400'
                                    )}
                                />
                            </button>
                            {mobileSection === 'solutions' && (
                                <div className="space-y-1 border-t border-white/10 px-3 py-3">
                                    {solutionsColumns.flatMap((c) => c.items).map((item) => {
                                        const Icon = item.icon;
                                        return (
                                            <Link
                                                key={`${item.href}-${item.title}`}
                                                to={item.href}
                                                onClick={closeAll}
                                                className="flex items-center gap-3 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 hover:text-emerald-300"
                                            >
                                                <Icon size={15} className="text-emerald-400 shrink-0" />
                                                <span>{item.title}</span>
                                                {item.badge && (
                                                    <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                                                        {item.badge}
                                                    </span>
                                                )}
                                            </Link>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <Link
                            to={brokersHref}
                            onClick={closeAll}
                            className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 text-sm font-bold text-white hover:border-emerald-500/40"
                        >
                            <span>{isEn ? 'Supported Brokers' : 'Corretoras Suportadas'}</span>
                            <ArrowRight size={14} className="text-emerald-400" />
                        </Link>

                        <Link
                            to={pricingHref}
                            onClick={closeAll}
                            className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 text-sm font-bold text-white hover:border-emerald-500/40"
                        >
                            <span>{isEn ? 'Pricing' : 'Preços'}</span>
                            <ArrowRight size={14} className="text-emerald-400" />
                        </Link>

                        {/* Resources Accordion */}
                        <div className="rounded-2xl border border-white/10 bg-white/[0.02]">
                            <button
                                type="button"
                                onClick={() =>
                                    setMobileSection((prev) =>
                                        prev === 'resources' ? null : 'resources'
                                    )
                                }
                                className="flex w-full items-center justify-between px-4 py-3 text-sm font-bold text-white"
                            >
                                <span>{isEn ? 'Resources' : 'Recursos'}</span>
                                <ChevronDown
                                    size={15}
                                    className={cn(
                                        'transition-transform',
                                        mobileSection === 'resources' && 'rotate-180 text-emerald-400'
                                    )}
                                />
                            </button>
                            {mobileSection === 'resources' && (
                                <div className="space-y-1 border-t border-white/10 px-3 py-3">
                                    {resourcesColumns.flatMap((c) => c.items).map((item) => {
                                        const Icon = item.icon;
                                        return (
                                            <Link
                                                key={`${item.href}-${item.title}`}
                                                to={item.href}
                                                onClick={closeAll}
                                                className="flex items-center gap-3 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 hover:text-emerald-300"
                                            >
                                                <Icon size={15} className="text-emerald-400 shrink-0" />
                                                <span>{item.title}</span>
                                            </Link>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {hasActiveSession ? (
                            <div className="pt-2">
                                <Link
                                    to="/dashboard"
                                    onClick={closeAll}
                                    className={buttonVariants({
                                        variant: 'brand',
                                        pill: true,
                                        fullWidth: true,
                                    })}
                                >
                                    <LayoutDashboard size={15} aria-hidden />
                                    {isEn ? 'Go to Dashboard' : 'Ir para Dashboard'}
                                </Link>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-2.5 pt-2">
                                <Link
                                    to={buildTaggedUrl('/login', {
                                        ctaTag: isEn ? 'lp_en_mobile_login' : 'lp_pt_mobile_login',
                                        intent: 'login',
                                    })}
                                    onClick={closeAll}
                                    className={buttonVariants({
                                        variant: 'outline',
                                        fullWidth: true,
                                        className: 'font-semibold text-white',
                                    })}
                                >
                                    <LogIn size={14} aria-hidden />
                                    {isEn ? 'Log In' : 'Entrar'}
                                </Link>
                                <Link
                                    to={buildTaggedUrl('/register', {
                                        ctaTag: isEn ? 'lp_en_mobile_cta' : 'lp_pt_mobile_cta',
                                        intent: 'signup',
                                    })}
                                    onClick={closeAll}
                                    className={buttonVariants({
                                        variant: 'brand',
                                        pill: true,
                                        fullWidth: true,
                                    })}
                                >
                                    <UserPlus size={14} aria-hidden />
                                    {isEn ? 'Register' : 'Criar Conta'}
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </nav>
    );
};
