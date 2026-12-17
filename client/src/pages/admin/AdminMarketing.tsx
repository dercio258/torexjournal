import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Activity,
    Bell,
    Filter,
    Gift,
    MousePointerClick,
    Radio,
    RefreshCw,
    Save,
    Target,
    TrendingUp,
    Users,
} from 'lucide-react';
import {
    Chart as ChartJS,
    Legend,
    LinearScale,
    PointElement,
    Tooltip,
} from 'chart.js';
import { Bubble } from 'react-chartjs-2';
import api from '../../api';
import { Button } from '../../components/ui/Button';
import {
    AdminBadge,
    AdminBanner,
    AdminPageHeader,
    AdminProgressRow,
    AdminSectionCard,
    AdminSkeletonGrid,
    AdminStatCard,
    AdminTabBar,
} from './components/AdminPrimitives';
import {
    APEX_SERIES_PALETTE,
    createApexBubbleOptions,
} from './components/adminChartConfig';
import { useAdminChartTheme } from './components/adminTheme';
import { cn } from '../../lib/cn';

ChartJS.register(LinearScale, PointElement, Tooltip, Legend);

type MarketingTab = 'overview' | 'push_referrals' | 'pixels';

function getHeatmapCellClasses(pct: number): string {
    if (pct >= 75) return 'bg-[#057a3c] text-white font-semibold';
    if (pct >= 45) return 'bg-emerald-500/35 text-emerald-950 dark:text-emerald-100 font-semibold';
    if (pct >= 20) return 'bg-emerald-500/20 text-emerald-900 dark:text-emerald-200 font-medium';
    if (pct > 0) return 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300';
    return 'bg-surface-2 text-fg-subtle';
}

export const AdminMarketing = () => {
    const ct = useAdminChartTheme();
    const [activeTab, setActiveTab] = useState<MarketingTab>('overview');
    const [days, setDays] = useState<number>(30);
    const [utmSourceFilter, setUtmSourceFilter] = useState<string>('');
    const [loading, setLoading] = useState<boolean>(true);
    const [overview, setOverview] = useState<any>(null);
    const [userSources, setUserSources] = useState<any>(null);
    const [pixelConfig, setPixelConfig] = useState<any>(null);
    const [metaCapiInput, setMetaCapiInput] = useState<string>('');
    const [savingPixels, setSavingPixels] = useState<boolean>(false);
    const [pushInsights, setPushInsights] = useState<any>(null);
    const [referralInsights, setReferralInsights] = useState<any>(null);
    const [banner, setBanner] = useState<{
        tone: 'success' | 'danger' | 'info';
        message: string;
    } | null>(null);

    const fetchAll = useCallback(async () => {
        setLoading(true);
        try {
            const [ovRes, usRes, pxRes, pushRes, refRes] = await Promise.all([
                api.get('/admin/analytics/overview', {
                    params: {
                        days,
                        ...(utmSourceFilter ? { utmSource: utmSourceFilter } : {}),
                    },
                }),
                api.get('/admin/analytics/users-sources', {
                    params: {
                        days,
                        ...(utmSourceFilter ? { source: utmSourceFilter } : {}),
                    },
                }),
                api.get('/admin/analytics/pixels').catch(() => ({ data: null })),
                api
                    .get('/admin/analytics/push-insights', { params: { days } })
                    .catch(() => ({ data: null })),
                api
                    .get('/admin/analytics/referrals', { params: { days } })
                    .catch(() => ({ data: null })),
            ]);
            setOverview(ovRes.data);
            setUserSources(usRes.data);
            setPixelConfig(pxRes.data);
            setPushInsights(pushRes.data);
            setReferralInsights(refRes.data);
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message:
                    err?.response?.data?.message || 'Erro ao carregar métricas de marketing.',
            });
        } finally {
            setLoading(false);
        }
    }, [days, utmSourceFilter]);

    useEffect(() => {
        void fetchAll();
    }, [fetchAll]);

    const handleSavePixels = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!pixelConfig) return;
        setSavingPixels(true);
        try {
            const payload: Record<string, any> = {
                metaPixelId: pixelConfig.metaPixelId,
                ga4MeasurementId: pixelConfig.ga4MeasurementId,
                gtmContainerId: pixelConfig.gtmContainerId,
                tiktokPixelId: pixelConfig.tiktokPixelId,
                utmifyPixelId: pixelConfig.utmifyPixelId,
                enableFirstPartyTracking: pixelConfig.enableFirstPartyTracking,
                enableEmailTracking: pixelConfig.enableEmailTracking,
                enableCtaAutoTracking: pixelConfig.enableCtaAutoTracking,
                customHeadScript: pixelConfig.customHeadScript,
            };
            if (metaCapiInput.trim()) {
                payload.metaCapiAccessToken = metaCapiInput.trim();
            }
            const res = await api.put('/admin/analytics/pixels', payload);
            setPixelConfig(res.data);
            setMetaCapiInput('');
            setBanner({
                tone: 'success',
                message: 'Pixels e tracking atualizados com sucesso.',
            });
        } catch (err: any) {
            setBanner({
                tone: 'danger',
                message: err?.response?.data?.message || 'Erro ao salvar configuração de pixels.',
            });
        } finally {
            setSavingPixels(false);
        }
    };

    const availableSourceOptions = useMemo(() => {
        const set = new Set<string>();
        for (const r of overview?.utmSources || []) {
            if (r?.source) set.add(r.source);
        }
        for (const r of userSources?.bySource || []) {
            if (r?.source) set.add(r.source);
        }
        return Array.from(set);
    }, [overview, userSources]);

    const timeline: Array<any> = useMemo(() => overview?.timeline || [], [overview]);
    const s = overview?.summary || {};
    const bySourceRows: Array<any> = useMemo(
        () => userSources?.bySource || [],
        [userSources],
    );
    const utmRows: Array<any> = useMemo(() => overview?.utmSources || [], [overview]);

    // Left 50% Heatmap Matrix: weekly stage progression derived from real timeline
    const weeklyCohortRows = useMemo(() => {
        if (timeline.length === 0) return [];
        const chunkSize = Math.max(1, Math.ceil(timeline.length / 5));
        const buckets: Array<{
            label: string;
            size: number;
            s0: number;
            s1: number | null;
            s2: number | null;
            s3: number | null;
        }> = [];

        for (let i = 0; i < timeline.length; i += chunkSize) {
            const slice = timeline.slice(i, i + chunkSize);
            const views = slice.reduce((acc, d) => acc + Number(d.pageViews || 0), 0);
            const clicks = slice.reduce((acc, d) => acc + Number(d.buttonClicks || 0), 0);
            const signups = slice.reduce((acc, d) => acc + Number(d.signups || 0), 0);
            const checkouts = slice.reduce(
                (acc, d) => acc + Number(d.checkoutStarted || 0),
                0,
            );
            const startLabel = String(slice[0]?.date || '').slice(5);
            const clickPct = views > 0 ? Math.min(100, Math.round((clicks / views) * 100)) : 0;
            const signupPct =
                views > 0 ? Math.min(100, Math.round((signups / views) * 100)) : 0;
            const chkPct =
                views > 0 ? Math.min(100, Math.round((checkouts / views) * 100)) : 0;

            buckets.push({
                label: startLabel || `Sem ${buckets.length + 1}`,
                size: views,
                s0: views > 0 ? 100 : 0,
                s1: slice.length >= 1 ? clickPct : null,
                s2: slice.length >= 1 ? signupPct : null,
                s3: slice.length >= 1 ? chkPct : null,
            });
        }
        return buckets.slice(-5);
    }, [timeline]);

    // Right 50% Bubble Chart: Channel Efficiency (X = Leads, Y = Conversion %, R = Paid / Signups)
    const efficiencyBubbleData = useMemo(() => {
        const list = bySourceRows.slice(0, 7);
        const datasets =
            list.length > 0
                ? list.map((ch, idx) => {
                      const color = APEX_SERIES_PALETTE[idx % APEX_SERIES_PALETTE.length];
                      const users = Number(ch.usersCount || 0);
                      const conv = Number(ch.conversionRatePct || 0);
                      const paid = Number(ch.paidUsersCount || 0);
                      return {
                          label: String(ch.source || 'Direto'),
                          data: [
                              {
                                  x: users,
                                  y: conv,
                                  r: Math.max(8, Math.min(26, 8 + paid * 2.5 + Math.sqrt(users))),
                                  label: String(ch.source || 'Direto'),
                                  signups: users,
                              },
                          ],
                          backgroundColor: `${color}45`,
                          borderColor: color,
                          borderWidth: 1.5,
                      };
                  })
                : [
                      {
                          label: 'Sem dados',
                          data: [{ x: 0, y: 0, r: 8, label: 'Sem dados', signups: 0 }],
                          backgroundColor: 'rgba(13, 138, 63, 0.25)',
                          borderColor: '#0d8a3f',
                          borderWidth: 1.5,
                      },
                  ];
        return { datasets };
    }, [bySourceRows]);

    // Funnel bars for Row 3 Right (4/12)
    const funnelStages = useMemo(() => {
        const raw: Array<any> = overview?.funnel || [];
        if (raw.length > 0) {
            return raw.slice(0, 5).map((step, idx, arr) => {
                const count = Number(step.count || 0);
                const prev = idx === 0 ? count : Number(arr[idx - 1]?.count || 0);
                const pctOfPrev = idx === 0 ? 100 : prev > 0 ? (count / prev) * 100 : 0;
                const firstCount = Number(arr[0]?.count || 0) || 1;
                return {
                    label: String(step.step || `Etapa ${idx + 1}`),
                    count,
                    pctOfPrev: Number(pctOfPrev.toFixed(1)),
                    barPct: Math.min(100, (count / firstCount) * 100),
                };
            });
        }

        const visitors = Number(s.uniqueVisitors || 0);
        const signups = Number(s.registeredUsers || 0);
        const checkouts = Number(s.checkoutStarted || 0);
        const paid = Number(s.totalPurchases || 0);
        const base = visitors || 1;

        return [
            { label: 'Visitantes Únicos', count: visitors, pctOfPrev: 100, barPct: 100 },
            {
                label: 'Registados',
                count: signups,
                pctOfPrev: visitors > 0 ? Number(((signups / visitors) * 100).toFixed(1)) : 0,
                barPct: Math.min(100, (signups / base) * 100),
            },
            {
                label: 'Checkout / Trial',
                count: checkouts,
                pctOfPrev: signups > 0 ? Number(((checkouts / signups) * 100).toFixed(1)) : 0,
                barPct: Math.min(100, (checkouts / base) * 100),
            },
            {
                label: 'Pagantes',
                count: paid,
                pctOfPrev: checkouts > 0 ? Number(((paid / checkouts) * 100).toFixed(1)) : 0,
                barPct: Math.min(100, (paid / base) * 100),
            },
        ];
    }, [overview?.funnel, s]);

    // Merged Channels Table for Row 3 Left (8/12)
    const channelRows = useMemo(() => {
        if (bySourceRows.length > 0) {
            return bySourceRows.slice(0, 8).map((r) => ({
                channel: String(r.source || 'direto'),
                users: Number(r.usersCount || 0),
                paid: Number(r.paidUsersCount || 0),
                convPct: Number(r.conversionRatePct || 0),
                topPage: r.topLanding || '—',
            }));
        }
        return utmRows.slice(0, 8).map((u) => ({
            channel: String(u.source || 'direto'),
            users: Number(u.visits || u.visitors || 0),
            paid: Number(u.signups || 0),
            convPct:
                Number(u.visits || 0) > 0
                    ? Number(((Number(u.signups || 0) / Number(u.visits)) * 100).toFixed(1))
                    : 0,
            topPage: u.medium || '—',
        }));
    }, [bySourceRows, utmRows]);

    return (
        <div className="space-y-6">
            <AdminPageHeader
                breadcrumb={['Dashboard', 'Marketing']}
                title="Marketing"
                subtitle="Aquisição, conversão por canal e eficiência de campanhas."
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-xl border border-line/15 bg-surface-2/80 p-1 text-xs">
                            {[7, 14, 30, 90].map((d) => (
                                <button
                                    key={d}
                                    type="button"
                                    onClick={() => setDays(d)}
                                    className={cn(
                                        'px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer',
                                        days === d
                                            ? 'bg-surface text-fg font-semibold shadow-xs'
                                            : 'text-fg-muted hover:text-fg',
                                    )}
                                >
                                    {d}d
                                </button>
                            ))}
                        </div>

                        <div className="inline-flex items-center gap-1.5 rounded-xl border border-line/15 bg-surface px-2.5 py-1.5 text-xs">
                            <Filter className="h-3.5 w-3.5 text-fg-subtle" />
                            <select
                                value={utmSourceFilter}
                                onChange={(e) => setUtmSourceFilter(e.target.value)}
                                className="bg-transparent text-fg font-medium focus:outline-none"
                            >
                                <option value="">Todas UTMs</option>
                                {availableSourceOptions.map((src) => (
                                    <option key={src} value={src}>
                                        {src}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void fetchAll()}
                            icon={<RefreshCw className="h-3.5 w-3.5" />}
                        >
                            Atualizar
                        </Button>
                    </div>
                }
            />

            {banner && (
                <AdminBanner
                    tone={banner.tone}
                    message={banner.message}
                    onDismiss={() => setBanner(null)}
                />
            )}

            <AdminTabBar
                activeTab={activeTab}
                onChange={setActiveTab}
                tabs={[
                    { id: 'overview', label: 'Visão Geral', icon: <Activity className="h-3.5 w-3.5" /> },
                    {
                        id: 'push_referrals',
                        label: 'Push & Afiliados',
                        icon: <Bell className="h-3.5 w-3.5" />,
                    },
                    { id: 'pixels', label: 'Pixels & Tracking', icon: <Radio className="h-3.5 w-3.5" /> },
                ]}
            />

            {loading ? (
                <AdminSkeletonGrid cards={4} />
            ) : (
                <>
                    {activeTab === 'overview' && (
                        <div className="space-y-6">
                            {/* Row 1: 4 Clean Pastel-Tile KPI Cards (No Sparklines) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                                <AdminStatCard
                                    label="Sessões Únicas"
                                    value={Number(s.uniqueVisitors || 0).toLocaleString('pt-PT')}
                                    delta={{
                                        value: `${Number(s.totalPageViews || 0).toLocaleString('pt-PT')} pageviews`,
                                        positive: Number(s.uniqueVisitors || 0) > 0,
                                    }}
                                    icon={<Users className="h-5 w-5" />}
                                    tone="accent"
                                />
                                <AdminStatCard
                                    label="Registos"
                                    value={Number(s.registeredUsers || 0).toLocaleString('pt-PT')}
                                    delta={{
                                        value: `${s.trackedSignups || 0} atribuídos`,
                                        positive: Number(s.registeredUsers || 0) > 0,
                                    }}
                                    icon={<MousePointerClick className="h-5 w-5" />}
                                    tone="cyan"
                                />
                                <AdminStatCard
                                    label="Checkouts & Trials"
                                    value={Number(s.checkoutStarted || 0).toLocaleString('pt-PT')}
                                    delta={{
                                        value: `${s.trialsStarted || 0} trials ativos`,
                                        neutral: true,
                                    }}
                                    icon={<Target className="h-5 w-5" />}
                                    tone="info"
                                />
                                <AdminStatCard
                                    label="Visitante → Pago"
                                    value={`${s.conversionRate || 0}%`}
                                    delta={{
                                        value: `${s.totalPurchases || 0} compras`,
                                        positive: Number(s.totalPurchases || 0) > 0,
                                    }}
                                    icon={<TrendingUp className="h-5 w-5" />}
                                    tone="warning"
                                />
                            </div>

                            {/* Row 2 (6/6): Cohort/Weekly Heatmap Matrix + Channel Efficiency Bubble */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                                <AdminSectionCard
                                    className="lg:col-span-6"
                                    title="Coortes & Engajamento Semanal"
                                    subtitle="Progresso de cada período desde o primeiro acesso até conversão"
                                >
                                    {weeklyCohortRows.length === 0 ? (
                                        <p className="py-10 text-center text-xs text-fg-muted">
                                            Sem dados suficientes na janela selecionada.
                                        </p>
                                    ) : (
                                        <div className="overflow-x-auto pt-1">
                                            <table className="w-full border-separate border-spacing-1.5 text-center text-xs">
                                                <thead>
                                                    <tr className="text-[11px] font-medium text-fg-subtle">
                                                        <th className="text-left px-1.5 py-1">Período</th>
                                                        <th className="text-right px-1.5 py-1">Views</th>
                                                        <th className="px-1.5 py-1">S0</th>
                                                        <th className="px-1.5 py-1">Cliques</th>
                                                        <th className="px-1.5 py-1">Registos</th>
                                                        <th className="px-1.5 py-1">Checkouts</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {weeklyCohortRows.map((row) => (
                                                        <tr key={row.label}>
                                                            <td className="text-left px-1.5 py-1 font-medium text-fg whitespace-nowrap">
                                                                {row.label}
                                                            </td>
                                                            <td className="text-right px-1.5 py-1 text-fg-muted tabular-nums">
                                                                {row.size.toLocaleString('pt-PT')}
                                                            </td>
                                                            {[row.s0, row.s1, row.s2, row.s3].map(
                                                                (cell, cIdx) => (
                                                                    <td key={cIdx}>
                                                                        {cell === null ? (
                                                                            <span className="text-fg-subtle">
                                                                                —
                                                                            </span>
                                                                        ) : (
                                                                            <div
                                                                                className={cn(
                                                                                    'rounded-md py-1.5 px-2 tabular-nums text-[11px]',
                                                                                    getHeatmapCellClasses(
                                                                                        cell,
                                                                                    ),
                                                                                )}
                                                                            >
                                                                                {cell}%
                                                                            </div>
                                                                        )}
                                                                    </td>
                                                                ),
                                                            )}
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </AdminSectionCard>

                                <AdminSectionCard
                                    className="lg:col-span-6"
                                    title="Eficiência por Canal"
                                    subtitle="Volume de cadastros vs conversão — tamanho da bolha = pagantes"
                                >
                                    <div className="h-64 pt-1">
                                        <Bubble
                                            options={createApexBubbleOptions(ct)}
                                            data={efficiencyBubbleData}
                                        />
                                    </div>
                                </AdminSectionCard>
                            </div>

                            {/* Row 3 (8/4): Channels Table + Stacked Funnel Bars */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                                <AdminSectionCard
                                    className="lg:col-span-8"
                                    title="Canais"
                                    subtitle="Desempenho por origem de aquisição"
                                    noPadding
                                >
                                    {channelRows.length === 0 ? (
                                        <p className="px-6 py-8 text-xs text-fg-muted">
                                            Sem dados de origem registados.
                                        </p>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left border-collapse">
                                                <thead>
                                                    <tr className="border-b border-line/10 text-xs font-medium text-fg-subtle">
                                                        <th className="px-6 py-3">Canal</th>
                                                        <th className="px-4 py-3 text-right">
                                                            Utilizadores
                                                        </th>
                                                        <th className="px-4 py-3 text-right">Pagos</th>
                                                        <th className="px-4 py-3 text-right">
                                                            Entrada
                                                        </th>
                                                        <th className="px-6 py-3 text-right">
                                                            Conv. %
                                                        </th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-line/10 text-[13px]">
                                                    {channelRows.map((ch) => (
                                                        <tr
                                                            key={ch.channel}
                                                            className="hover:bg-surface-2/50 transition-colors"
                                                        >
                                                            <td className="px-6 py-3.5 font-medium text-fg capitalize">
                                                                {ch.channel}
                                                            </td>
                                                            <td className="px-4 py-3.5 text-right tabular-nums text-fg-muted">
                                                                {ch.users > 0
                                                                    ? ch.users.toLocaleString('pt-PT')
                                                                    : '—'}
                                                            </td>
                                                            <td className="px-4 py-3.5 text-right tabular-nums text-fg">
                                                                {ch.paid > 0 ? ch.paid : '—'}
                                                            </td>
                                                            <td className="px-4 py-3.5 text-right font-mono text-xs text-fg-muted truncate max-w-[140px]">
                                                                {ch.topPage}
                                                            </td>
                                                            <td className="px-6 py-3.5 text-right font-semibold tabular-nums text-fg">
                                                                {ch.convPct}%
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </AdminSectionCard>

                                <AdminSectionCard
                                    className="lg:col-span-4"
                                    title="Funil"
                                    subtitle="Conversão etapa a etapa"
                                >
                                    <div className="space-y-4 pt-1">
                                        {funnelStages.map((stage, idx) => (
                                            <AdminProgressRow
                                                key={stage.label}
                                                label={stage.label}
                                                sublabel={
                                                    idx > 0 ? `(${stage.pctOfPrev}% ant.)` : undefined
                                                }
                                                value={stage.count.toLocaleString('pt-PT')}
                                                percent={stage.barPct}
                                                tone="accent"
                                            />
                                        ))}
                                    </div>
                                </AdminSectionCard>
                            </div>
                        </div>
                    )}

                    {activeTab === 'push_referrals' && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            <AdminSectionCard
                                title="Web Push & Engajamento"
                                subtitle={`Janela de ${days} dias`}
                            >
                                <div className="grid grid-cols-2 gap-3 mb-4 text-xs">
                                    <div className="rounded-xl border border-line/15 bg-surface-2/60 p-3.5">
                                        <div className="text-fg-muted">Dispositivos Ativos</div>
                                        <div className="mt-1 text-xl font-bold text-fg tabular-nums">
                                            {pushInsights?.summary?.activeSubscriptions ?? 0}
                                        </div>
                                    </div>
                                    <div className="rounded-xl border border-line/15 bg-surface-2/60 p-3.5">
                                        <div className="text-fg-muted">CTR Médio Push</div>
                                        <div className="mt-1 text-xl font-bold text-emerald-600 tabular-nums">
                                            {pushInsights?.summary?.ctrPct ?? 0}%
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-3">
                                    {(pushInsights?.byCategory || []).slice(0, 6).map((cat: any) => (
                                        <AdminProgressRow
                                            key={cat.category}
                                            label={cat.category}
                                            sublabel={`${cat.clicked}/${cat.sent} cliques`}
                                            value={`${cat.ctrPct}%`}
                                            percent={Number(cat.ctrPct || 0)}
                                            tone="accent"
                                        />
                                    ))}
                                </div>
                            </AdminSectionCard>

                            <AdminSectionCard
                                title="Afiliados & Convites"
                                subtitle="Programa de indicação"
                                actions={<Gift className="h-4 w-4 text-emerald-600" />}
                            >
                                <div className="grid grid-cols-3 gap-3 mb-4 text-xs">
                                    <div className="rounded-xl border border-line/15 bg-surface-2/60 p-3">
                                        <div className="text-fg-muted">Convites</div>
                                        <div className="mt-1 text-lg font-bold text-fg tabular-nums">
                                            {referralInsights?.summary?.totalReferrals ?? 0}
                                        </div>
                                    </div>
                                    <div className="rounded-xl border border-line/15 bg-surface-2/60 p-3">
                                        <div className="text-fg-muted">Pagantes</div>
                                        <div className="mt-1 text-lg font-bold text-emerald-600 tabular-nums">
                                            {referralInsights?.summary?.paidReferrals ?? 0}
                                        </div>
                                    </div>
                                    <div className="rounded-xl border border-line/15 bg-surface-2/60 p-3">
                                        <div className="text-fg-muted">Créditos</div>
                                        <div className="mt-1 text-lg font-bold text-fg tabular-nums">
                                            ${Number(referralInsights?.summary?.totalCreditsIssuedUsd ?? 0).toFixed(2)}
                                        </div>
                                    </div>
                                </div>
                                <div className="divide-y divide-line/10 text-xs">
                                    {(referralInsights?.topAffiliates || []).slice(0, 6).map((aff: any) => (
                                        <div
                                            key={aff.userId}
                                            className="py-2.5 flex items-center justify-between gap-2"
                                        >
                                            <div>
                                                <div className="font-semibold text-fg">
                                                    {aff.username}
                                                </div>
                                                <div className="text-[11px] text-fg-subtle">
                                                    {aff.totalInvited} convidados · {aff.paidCount}{' '}
                                                    pagos
                                                </div>
                                            </div>
                                            <AdminBadge
                                                tone={aff.tierBoostUnlocked ? 'success' : 'neutral'}
                                            >
                                                ${Number(aff.creditsUsd || 0).toFixed(2)}
                                            </AdminBadge>
                                        </div>
                                    ))}
                                </div>
                            </AdminSectionCard>
                        </div>
                    )}

                    {activeTab === 'pixels' && pixelConfig && (
                        <AdminSectionCard
                            title="Configuração de Pixels & Rastreamento"
                            subtitle="Meta Pixel, CAPI, GA4, GTM, TikTok e UTMify"
                        >
                            <form onSubmit={handleSavePixels} className="space-y-4 text-xs">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    <label className="space-y-1 block">
                                        <span className="font-semibold text-fg-muted">
                                            Meta Pixel ID
                                        </span>
                                        <input
                                            type="text"
                                            value={pixelConfig.metaPixelId || ''}
                                            onChange={(e) =>
                                                setPixelConfig({
                                                    ...pixelConfig,
                                                    metaPixelId: e.target.value,
                                                })
                                            }
                                            className="w-full rounded-xl border border-line/20 bg-canvas px-3 py-2 font-mono text-fg"
                                        />
                                    </label>
                                    <label className="space-y-1 block">
                                        <span className="font-semibold text-fg-muted">
                                            GA4 Measurement ID
                                        </span>
                                        <input
                                            type="text"
                                            value={pixelConfig.ga4MeasurementId || ''}
                                            onChange={(e) =>
                                                setPixelConfig({
                                                    ...pixelConfig,
                                                    ga4MeasurementId: e.target.value,
                                                })
                                            }
                                            className="w-full rounded-xl border border-line/20 bg-canvas px-3 py-2 font-mono text-fg"
                                        />
                                    </label>
                                    <label className="space-y-1 block">
                                        <span className="font-semibold text-fg-muted">
                                            GTM Container ID
                                        </span>
                                        <input
                                            type="text"
                                            value={pixelConfig.gtmContainerId || ''}
                                            onChange={(e) =>
                                                setPixelConfig({
                                                    ...pixelConfig,
                                                    gtmContainerId: e.target.value,
                                                })
                                            }
                                            className="w-full rounded-xl border border-line/20 bg-canvas px-3 py-2 font-mono text-fg"
                                        />
                                    </label>
                                    <label className="space-y-1 block">
                                        <span className="font-semibold text-fg-muted">
                                            TikTok Pixel ID
                                        </span>
                                        <input
                                            type="text"
                                            value={pixelConfig.tiktokPixelId || ''}
                                            onChange={(e) =>
                                                setPixelConfig({
                                                    ...pixelConfig,
                                                    tiktokPixelId: e.target.value,
                                                })
                                            }
                                            className="w-full rounded-xl border border-line/20 bg-canvas px-3 py-2 font-mono text-fg"
                                        />
                                    </label>
                                    <label className="space-y-1 block">
                                        <span className="font-semibold text-fg-muted">
                                            UTMify Pixel ID
                                        </span>
                                        <input
                                            type="text"
                                            value={pixelConfig.utmifyPixelId || ''}
                                            onChange={(e) =>
                                                setPixelConfig({
                                                    ...pixelConfig,
                                                    utmifyPixelId: e.target.value,
                                                })
                                            }
                                            className="w-full rounded-xl border border-line/20 bg-canvas px-3 py-2 font-mono text-fg"
                                        />
                                    </label>
                                    <label className="space-y-1 block">
                                        <span className="font-semibold text-fg-muted">
                                            Meta CAPI Access Token
                                        </span>
                                        <input
                                            type="password"
                                            value={metaCapiInput}
                                            onChange={(e) => setMetaCapiInput(e.target.value)}
                                            placeholder={
                                                pixelConfig.hasMetaCapiAccessToken
                                                    ? pixelConfig.metaCapiAccessTokenPreview
                                                    : 'EAAG...'
                                            }
                                            className="w-full rounded-xl border border-line/20 bg-canvas px-3 py-2 font-mono text-fg"
                                        />
                                    </label>
                                </div>

                                <div className="flex flex-wrap gap-4 rounded-xl border border-line/15 bg-surface-2/40 p-3.5">
                                    <label className="inline-flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(pixelConfig.enableFirstPartyTracking)}
                                            onChange={(e) =>
                                                setPixelConfig({
                                                    ...pixelConfig,
                                                    enableFirstPartyTracking: e.target.checked,
                                                })
                                            }
                                        />
                                        <span className="font-medium text-fg">
                                            Tracking First-Party
                                        </span>
                                    </label>
                                    <label className="inline-flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(pixelConfig.enableEmailTracking)}
                                            onChange={(e) =>
                                                setPixelConfig({
                                                    ...pixelConfig,
                                                    enableEmailTracking: e.target.checked,
                                                })
                                            }
                                        />
                                        <span className="font-medium text-fg">
                                            Tracking de E-mails (Pixel &amp; Cliques)
                                        </span>
                                    </label>
                                    <label className="inline-flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(pixelConfig.enableCtaAutoTracking)}
                                            onChange={(e) =>
                                                setPixelConfig({
                                                    ...pixelConfig,
                                                    enableCtaAutoTracking: e.target.checked,
                                                })
                                            }
                                        />
                                        <span className="font-medium text-fg">
                                            Auto-Tracking CTAs
                                        </span>
                                    </label>
                                </div>

                                <div className="flex justify-end">
                                    <Button
                                        type="submit"
                                        variant="primary"
                                        size="sm"
                                        isLoading={savingPixels}
                                        icon={<Save className="h-3.5 w-3.5" />}
                                    >
                                        Salvar Pixels
                                    </Button>
                                </div>
                            </form>
                        </AdminSectionCard>
                    )}
                </>
            )}
        </div>
    );
};
