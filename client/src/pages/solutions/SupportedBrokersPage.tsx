import { useMemo, useState } from 'react';
import {
    ArrowRight,
    CheckCircle2,
    ChevronDown,
    CloudLightning,
    Cpu,
    FileSpreadsheet,
    Layers,
    Search,
    Server,
    ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
    MT5_BROKERS_CATALOG,
    matchesBrokerServerQuery,
    type Mt5BrokerGroup,
} from '../../constants/mt5ServersCatalog';
import { usePageSeo } from '../../lib/seo';
import { buttonVariants } from '../../components/ui/Button';
import { SolutionPublicLayout } from './SolutionPublicLayout';
import { cn } from '../../lib/cn';

type CategoryFilter = 'ALL' | Mt5BrokerGroup['category'];

const BrokerAvatar = ({ group }: { group: Mt5BrokerGroup }) => {
    const [imgFailed, setImgFailed] = useState(false);

    if (imgFailed) {
        return (
            <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 text-xs font-black text-white shadow-sm"
                style={{ backgroundColor: group.brandColor || '#10B981' }}
            >
                {group.shortMark}
            </span>
        );
    }

    return (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-white/95 p-1.5">
            <img
                src={group.logoUrl}
                alt={group.broker}
                className="h-full w-full object-contain"
                loading="lazy"
                onError={() => setImgFailed(true)}
            />
        </span>
    );
};

export const SupportedBrokersPage = ({ locale = 'pt' }: { locale?: 'pt' | 'en' }) => {
    const isEn = locale === 'en';
    const [searchQuery, setSearchQuery] = useState('');
    const [category, setCategory] = useState<CategoryFilter>('ALL');
    const [expandedBrokerId, setExpandedBrokerId] = useState<string | null>('deriv');

    const totalBrokers = MT5_BROKERS_CATALOG.length;
    const totalServers = useMemo(
        () => MT5_BROKERS_CATALOG.reduce((sum, g) => sum + g.servers.length, 0),
        []
    );

    usePageSeo({
        title: isEn
            ? `Supported Brokers & Prop Firms (${totalServers}+ MT5 Servers & Deriv) — Torex Journal`
            : `Corretoras & Prop Firms Suportadas (+${totalServers} Servidores MT5 & Deriv) — Torex Journal`,
        description: isEn
            ? `Auto-sync trades from Deriv, Exness, IC Markets, XM, Pepperstone, FTMO, FundedNext, Topstep & ${totalServers}+ MetaTrader 5 servers via Cloud Sync, EA, or CSV/XLSX.`
            : `Sincronize automaticamente trades da Deriv, Exness, IC Markets, XM, Pepperstone, FTMO, FundedNext e mais de ${totalServers} servidores MetaTrader 5 no Torex Journal.`,
        keywords: isEn
            ? 'supported brokers trading journal, mt5 broker sync, deriv trading journal, ftmo journal, exness, ic markets, xm, pepperstone, fundednext, prop firm sync'
            : 'corretoras suportadas diario de trading, sincronizacao mt5, diario deriv, ftmo, exness, ic markets, xm, pepperstone, prop firms, importacao csv mt5',
        lang: locale,
        canonicalPath: isEn ? '/brokers' : '/corretoras',
        ptPath: '/corretoras',
        enPath: '/brokers',
        ogImage: '/assets/seo/torex-brokers-sync.jpg',
        structuredData: {
            '@context': 'https://schema.org',
            '@graph': [
                {
                    '@type': 'CollectionPage',
                    name: isEn ? 'Torex Journal Supported Brokers' : 'Corretoras Suportadas Torex Journal',
                    url: `https://torexjournal.com${isEn ? '/brokers' : '/corretoras'}`,
                    description: isEn
                        ? `${totalBrokers} broker groups and ${totalServers}+ MT5/Deriv servers supported for automated trading journal synchronization.`
                        : `${totalBrokers} corretoras e ${totalServers}+ servidores MT5/Deriv compatíveis com sincronização automática.`,
                },
                {
                    '@type': 'ItemList',
                    numberOfItems: totalBrokers,
                    itemListElement: MT5_BROKERS_CATALOG.slice(0, 20).map((b, idx) => ({
                        '@type': 'ListItem',
                        position: idx + 1,
                        name: b.broker,
                    })),
                },
            ],
        },
    });

    const filteredBrokers = useMemo(() => {
        const q = searchQuery.trim();
        return MT5_BROKERS_CATALOG.filter((group) => {
            if (category !== 'ALL' && group.category !== category) return false;
            if (!q) return true;
            if (group.broker.toLowerCase().includes(q.toLowerCase())) return true;
            return group.servers.some((srv) => matchesBrokerServerQuery(group, srv, q));
        });
    }, [searchQuery, category]);

    const integrationMethods = isEn
        ? [
              {
                  icon: CloudLightning,
                  title: 'MT5 Cloud Auto-Sync',
                  desc: 'Connect read-only Investor credentials for hands-free background trade synchronization across 500+ MT5 servers.',
              },
              {
                  icon: Cpu,
                  title: 'Native MT5 Expert Advisor',
                  desc: 'Real-time tick execution & live unrealized equity streaming directly from your desktop or VPS terminal.',
              },
              {
                  icon: Layers,
                  title: 'Deriv API Integration',
                  desc: 'Zero-latency read-only token sync built for Boom/Crash, Volatility 75, Step Index, and Deriv FX pairs.',
              },
              {
                  icon: FileSpreadsheet,
                  title: 'Universal CSV / XLSX / HTML',
                  desc: 'Import MetaTrader HTML statements, Prop Firm exports, or custom broker spreadsheets in seconds.',
              },
          ]
        : [
              {
                  icon: CloudLightning,
                  title: 'MT5 Cloud Auto-Sync',
                  desc: 'Conecte credenciais somente leitura (Investor) para sincronização contínua em +500 servidores MT5.',
              },
              {
                  icon: Cpu,
                  title: 'Expert Advisor MT5 Nativo',
                  desc: 'Envio instantâneo de ordens e telemetria de drawdown em tempo real via MetaTrader Desktop ou VPS.',
              },
              {
                  icon: Layers,
                  title: 'Integração API Deriv',
                  desc: 'Conexão oficial read-only para Índices Sintéticos (Volatility, Boom/Crash, Step) e Forex Deriv.',
              },
              {
                  icon: FileSpreadsheet,
                  title: 'Importação CSV / XLSX / HTML',
                  desc: 'Importe relatórios HTML do MetaTrader, extratos de Prop Firms ou planilhas personalizadas sem fricção.',
              },
          ];

    const categoryTabs: Array<{ id: CategoryFilter; label: string }> = [
        { id: 'ALL', label: isEn ? `All (${totalBrokers})` : `Todas (${totalBrokers})` },
        { id: 'Deriv', label: 'Deriv & Synthetics' },
        { id: 'Forex / ECN', label: 'Forex / ECN' },
        { id: 'Prop Firm', label: 'Prop Firms' },
        { id: 'MetaQuotes', label: 'MetaQuotes' },
    ];

    return (
        <SolutionPublicLayout
            locale={locale}
            breadcrumbs={[{ label: isEn ? 'Supported Brokers' : 'Corretoras Suportadas' }]}
        >
            {/* Hero */}
            <header className="grid grid-cols-1 items-center gap-8 pb-12 lg:grid-cols-12">
                <div className="lg:col-span-7 space-y-4">
                    <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
                        <Server size={13} aria-hidden />
                        {isEn
                            ? `${totalServers}+ Verified Broker Servers`
                            : `+${totalServers} Servidores Verificados`}
                    </span>
                    <h1 className="text-3xl font-extrabold tracking-tight text-fg sm:text-5xl">
                        {isEn
                            ? 'Connect your broker or prop firm in under 60 seconds'
                            : 'Conecte a sua corretora ou mesa proprietária em segundos'}
                    </h1>
                    <p className="text-base leading-relaxed text-fg-muted sm:text-lg">
                        {isEn
                            ? 'Search our catalog of Deriv clusters, global Forex/ECN brokers, and funded Prop Firms. Auto-sync read-only executions cleanly via MT5 Cloud, Expert Advisor, Deriv API, or File Upload.'
                            : 'Pesquise nosso catálogo oficial de servidores Deriv, corretoras globais Forex/ECN e Prop Firms. Sincronize operações automaticamente em modo somente leitura sem exposição de risco.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                        <Link
                            to="/register"
                            className={buttonVariants({ variant: 'brand', size: 'lg', pill: true })}
                        >
                            {isEn ? 'Connect Your Broker Free' : 'Conectar Corretora Grátis'}
                            <ArrowRight size={16} aria-hidden />
                        </Link>
                        <Link
                            to={isEn ? '/contact' : '/contato'}
                            className={buttonVariants({ variant: 'outline', size: 'lg', pill: true })}
                        >
                            {isEn ? 'Request a Broker' : 'Solicitar Nova Corretora'}
                        </Link>
                    </div>
                </div>

                <div className="lg:col-span-5">
                    <div className="overflow-hidden rounded-3xl border border-emerald-500/25 bg-[#080E1A] p-2 shadow-2xl">
                        <img
                            src="/assets/seo/torex-brokers-sync.jpg"
                            alt={
                                isEn
                                    ? 'Torex Journal Cloud Synchronization Network for MT5 and Deriv'
                                    : 'Rede de sincronização em nuvem Torex Journal para MT5 e Deriv'
                            }
                            className="w-full rounded-2xl object-cover aspect-video"
                        />
                    </div>
                </div>
            </header>

            {/* 4 Sync Channels */}
            <section aria-label={isEn ? 'Sync methods' : 'Métodos de sincronização'} className="grid grid-cols-1 gap-4 pb-12 sm:grid-cols-2 lg:grid-cols-4">
                {integrationMethods.map((m) => {
                    const Icon = m.icon;
                    return (
                        <div
                            key={m.title}
                            className="rounded-2xl border border-line bg-surface/75 p-5 space-y-2.5"
                        >
                            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
                                <Icon size={18} aria-hidden />
                            </span>
                            <h2 className="text-sm font-bold text-fg">{m.title}</h2>
                            <p className="text-xs leading-relaxed text-fg-muted">{m.desc}</p>
                        </div>
                    );
                })}
            </section>

            {/* Search & Filter Directory */}
            <section className="space-y-6">
                <div className="flex flex-col gap-4 rounded-3xl border border-line bg-surface/80 p-5 sm:p-6">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="relative flex-1 max-w-xl">
                            <Search
                                size={16}
                                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-subtle"
                                aria-hidden
                            />
                            <input
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder={
                                    isEn
                                        ? 'Search broker or MT5 server (e.g. Deriv, FTMO, Exness-MT5Real, XM)...'
                                        : 'Pesquisar corretora ou servidor MT5 (ex.: Deriv, FTMO, Exness, IC Markets)...'
                                }
                                className="w-full rounded-2xl border border-line bg-canvas pl-10 pr-4 py-3 text-sm text-fg placeholder:text-fg-subtle focus:border-emerald-500 focus:outline-none"
                            />
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {categoryTabs.map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setCategory(tab.id)}
                                    className={cn(
                                        'rounded-full px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer',
                                        category === tab.id
                                            ? 'bg-emerald-500 text-slate-950'
                                            : 'border border-line bg-canvas text-fg-muted hover:text-fg'
                                    )}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-fg-subtle border-t border-line pt-3">
                        <span>
                            {isEn
                                ? `Showing ${filteredBrokers.length} of ${totalBrokers} verified broker groups`
                                : `Exibindo ${filteredBrokers.length} de ${totalBrokers} grupos de corretoras verificados`}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                            <ShieldCheck size={14} aria-hidden />
                            {isEn ? 'Read-Only Access Only' : 'Acesso 100% Somente Leitura'}
                        </span>
                    </div>
                </div>

                {/* Broker Grid */}
                {filteredBrokers.length === 0 ? (
                    <div className="rounded-3xl border border-line bg-surface/60 p-10 text-center space-y-3">
                        <p className="text-sm font-semibold text-fg">
                            {isEn
                                ? 'No exact server matched your filter — you can still sync any broker via MT5 EA or CSV/XLSX.'
                                : 'Nenhum servidor encontrado com esse termo — você ainda pode sincronizar via Expert Advisor MT5 ou CSV/XLSX.'}
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                setSearchQuery('');
                                setCategory('ALL');
                            }}
                            className={buttonVariants({ variant: 'outline', size: 'sm', pill: true })}
                        >
                            {isEn ? 'Reset Filters' : 'Limpar Filtros'}
                        </button>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {filteredBrokers.map((group) => {
                            const isOpen = expandedBrokerId === group.id || Boolean(searchQuery.trim());
                            const matchingServers = searchQuery.trim()
                                ? group.servers.filter((srv) =>
                                      matchesBrokerServerQuery(group, srv, searchQuery)
                                  )
                                : group.servers;
                            const visibleServers = matchingServers.slice(0, 12);
                            const remainingCount = matchingServers.length - visibleServers.length;

                            return (
                                <article
                                    key={group.id}
                                    className="flex flex-col justify-between rounded-2xl border border-line bg-surface/85 p-5 transition-colors hover:border-emerald-500/35"
                                >
                                    <div>
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <BrokerAvatar group={group} />
                                                <div className="min-w-0">
                                                    <h3 className="truncate text-sm font-bold text-fg">
                                                        {group.broker}
                                                    </h3>
                                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-fg-subtle">
                                                        <span className="rounded-full border border-line bg-canvas px-2 py-0.5 font-semibold text-emerald-300">
                                                            {group.category}
                                                        </span>
                                                        <span>
                                                            {group.servers.length}{' '}
                                                            {isEn ? 'servers' : 'servidores'}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Sync Badges */}
                                        <div className="mt-3.5 flex flex-wrap gap-1.5 text-[10px] font-bold">
                                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 text-emerald-300">
                                                <CheckCircle2 size={11} />
                                                MT5 Cloud
                                            </span>
                                            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/10 px-2 py-1 text-sky-300">
                                                MT5 EA
                                            </span>
                                            {group.category === 'Deriv' && (
                                                <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 px-2 py-1 text-rose-300">
                                                    Deriv API
                                                </span>
                                            )}
                                            <span className="inline-flex items-center gap-1 rounded-md bg-white/5 px-2 py-1 text-slate-300">
                                                CSV / XLSX
                                            </span>
                                        </div>

                                        {isOpen && (
                                            <div className="mt-3.5 space-y-1.5 rounded-xl border border-line bg-canvas/80 p-3">
                                                {visibleServers.map((srv) => (
                                                    <div
                                                        key={srv.name}
                                                        className="flex items-center justify-between gap-2 text-[11px]"
                                                    >
                                                        <span className="truncate font-mono font-semibold text-fg">
                                                            {srv.name}
                                                        </span>
                                                        <span
                                                            className={cn(
                                                                'shrink-0 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase',
                                                                srv.env === 'REAL'
                                                                    ? 'bg-emerald-500/15 text-emerald-300'
                                                                    : 'bg-sky-500/15 text-sky-300'
                                                            )}
                                                        >
                                                            {srv.env}
                                                        </span>
                                                    </div>
                                                ))}
                                                {remainingCount > 0 && (
                                                    <p className="pt-1 text-[10px] font-semibold text-fg-subtle">
                                                        +{remainingCount}{' '}
                                                        {isEn
                                                            ? 'more cluster servers available inside workspace'
                                                            : 'servidores adicionais disponíveis no painel'}
                                                    </p>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {!searchQuery.trim() && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setExpandedBrokerId((prev) =>
                                                    prev === group.id ? null : group.id
                                                )
                                            }
                                            className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-400 hover:underline cursor-pointer"
                                        >
                                            <span>
                                                {isOpen
                                                    ? isEn
                                                        ? 'Hide server list'
                                                        : 'Ocultar servidores'
                                                    : isEn
                                                      ? 'View server names'
                                                      : 'Ver nomes dos servidores'}
                                            </span>
                                            <ChevronDown
                                                size={13}
                                                className={cn(
                                                    'transition-transform',
                                                    isOpen && 'rotate-180'
                                                )}
                                            />
                                        </button>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* Missing Broker CTA */}
            <section className="mt-14 rounded-3xl border border-emerald-500/25 bg-gradient-to-r from-[#0A1322] to-[#081614] p-7 sm:p-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="max-w-xl space-y-2">
                    <h2 className="text-xl font-bold text-fg sm:text-2xl">
                        {isEn
                            ? "Don't see your broker server listed?"
                            : 'Não encontrou o servidor da sua corretora?'}
                    </h2>
                    <p className="text-sm text-fg-muted">
                        {isEn
                            ? 'Send your MT5 server name to our engineering desk or sync any broker immediately using our universal MT5 Expert Advisor and CSV importer.'
                            : 'Envie o nome exato do seu servidor MT5 para a nossa equipe técnica ou sincronize agora mesmo usando nosso Expert Advisor MT5 universal.'}
                    </p>
                </div>
                <div className="flex flex-wrap gap-3 shrink-0">
                    <Link
                        to={isEn ? '/contact' : '/contato'}
                        className={buttonVariants({ variant: 'brand', pill: true, size: 'lg' })}
                    >
                        {isEn ? 'Request Broker Support' : 'Solicitar Corretora'}
                        <ArrowRight size={15} aria-hidden />
                    </Link>
                </div>
            </section>
        </SolutionPublicLayout>
    );
};
