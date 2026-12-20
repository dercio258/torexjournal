import { Suspense, useEffect, useMemo, useState } from 'react';
import { Outlet, Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import {
    LayoutDashboard,
    Users,
    CreditCard,
    DollarSign,
    LogOut,
    Menu,
    X,
    Video,
    BarChart3,
    Sun,
    Moon,
    ChevronRight,
    ChevronLeft,
    Server,
    Bug,
    Receipt,
    Building2,
    Cpu,
    Shield,
    Eye,
    Lock,
    Search,
    CornerDownLeft,
    TrendingUp,
    Mail,
    FileCode2,
    Bell,
    Plus,
    Zap,
    Tag,
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { StandalonePageSkeleton } from '../../components/ui/Skeleton';
import { cn } from '../../lib/cn';
import { getAdminSession, isAdminApiUrl, isValidAdminToken } from '../../lib/adminAuth';
import api from '../../api';
import { AdminThemeProvider, useAdminTheme } from './components/adminTheme';

interface NavDomain {
    domain: string;
    items: Array<{
        path: string;
        label: string;
        keywords: string;
        icon: typeof LayoutDashboard;
        badgeKey?: 'inboxUnread';
    }>;
}

const ADMIN_DOMAINS: NavDomain[] = [
    {
        domain: 'Overview',
        items: [
            {
                path: '/admin/dashboard',
                label: 'SaaS',
                keywords: 'saas overview executive kpi mrr resumo',
                icon: LayoutDashboard,
            },
            {
                path: '/admin/users',
                label: 'Usuários',
                keywords: 'users contas clientes assinaturas trials',
                icon: Users,
            },
            {
                path: '/admin/crm',
                label: 'CRM & Cobranças',
                keywords: 'pipeline faturas invoices cobranca',
                icon: Receipt,
            },
        ],
    },
    {
        domain: 'Finance',
        items: [
            {
                path: '/admin/finance',
                label: 'Financeiro',
                keywords: 'finance mrr caixa burn runway churn transacoes ledger',
                icon: DollarSign,
            },
            {
                path: '/admin/plans',
                label: 'Planos & Câmbio',
                keywords: 'precos mzn brl eur zar cambio moedas trial',
                icon: CreditCard,
            },
            {
                path: '/admin/coupons',
                label: 'Cupons',
                keywords: 'cupons desconto promocoes voucher codigo checkout',
                icon: Tag,
            },
            {
                path: '/admin/company',
                label: 'Empresa & Equipe',
                keywords: 'socios despesas folha salarios lucros',
                icon: Building2,
            },
        ],
    },
    {
        domain: 'Growth & Apps',
        items: [
            {
                path: '/admin/marketing',
                label: 'Marketing',
                keywords: 'utm coortes funil paginas cta push afiliados pixels',
                icon: TrendingUp,
            },
            {
                path: '/admin/analytics',
                label: 'Analytics',
                keywords: 'erros trx emails entregas dispositivos ia',
                icon: BarChart3,
            },
            {
                path: '/admin/mail',
                label: 'E-mails',
                keywords: 'mail inbox caixa entrada enviados campanhas responder',
                icon: Mail,
                badgeKey: 'inboxUnread',
            },
            {
                path: '/admin/email-templates',
                label: 'Templates',
                keywords: 'templates preview gatilhos html push crm',
                icon: FileCode2,
            },
            {
                path: '/admin/lessons',
                label: 'Academia',
                keywords: 'videos educacao aulas academy',
                icon: Video,
            },
        ],
    },
    {
        domain: 'System',
        items: [
            {
                path: '/admin/tech',
                label: 'Infra & Filas',
                keywords: 'servidor bullmq redis api latencia',
                icon: Cpu,
            },
            {
                path: '/admin/mt5-telemetry',
                label: 'Telemetria MT5',
                keywords: 'workers terminais mt5 contas',
                icon: Server,
            },
            {
                path: '/admin/errors',
                label: 'Erros & Logs',
                keywords: 'incidentes trx stack trace bugs',
                icon: Bug,
            },
            {
                path: '/admin/governance',
                label: 'Auditoria & Contas',
                keywords: 'sha256 audit logs super admin auditor',
                icon: Shield,
            },
        ],
    },
];

const SIDEBAR_STORAGE_KEY = 'torex_admin_sidebar_collapsed';

const AdminShellContent = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { adminTheme, toggleAdminTheme } = useAdminTheme();
    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
        try {
            return localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
        } catch {
            return false;
        }
    });
    const [isCmdOpen, setIsCmdOpen] = useState(false);
    const [cmdQuery, setCmdQuery] = useState('');
    const [readOnlyToast, setReadOnlyToast] = useState<string | null>(null);
    const [inboxUnread, setInboxUnread] = useState<number>(0);

    const adminSession = getAdminSession();
    const isAuditor = Boolean(adminSession?.isAuditor);

    useEffect(() => {
        setIsMobileOpen(false);
        setIsCmdOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        let mounted = true;
        api.get('/admin/mail/overview', { params: { days: 7 } })
            .then((res) => {
                if (mounted) setInboxUnread(Number(res.data?.inboxUnread || 0));
            })
            .catch(() => {});
        return () => {
            mounted = false;
        };
    }, [location.pathname]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setCmdQuery('');
                setIsCmdOpen((prev) => !prev);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    useEffect(() => {
        const interceptorId = api.interceptors.response.use(
            (res) => res,
            (err) => {
                const status = err?.response?.status;
                const reqUrl = String(err?.config?.url || '');
                const msg = String(err?.response?.data?.message || '');
                if (
                    status === 403 &&
                    isAdminApiUrl(reqUrl) &&
                    /auditor|somente leitura|super admin/i.test(msg)
                ) {
                    setReadOnlyToast(
                        msg || 'Ação bloqueada: perfil Auditor possui acesso somente leitura.',
                    );
                }
                return Promise.reject(err);
            },
        );
        return () => {
            api.interceptors.response.eject(interceptorId);
        };
    }, []);

    const flatRoutes = useMemo(
        () =>
            ADMIN_DOMAINS.flatMap((g) =>
                g.items.map((item) => ({ ...item, domain: g.domain })),
            ),
        [],
    );

    const filteredCmdRoutes = useMemo(() => {
        const q = cmdQuery.trim().toLowerCase();
        if (!q) return flatRoutes;
        return flatRoutes.filter(
            (r) =>
                r.label.toLowerCase().includes(q) ||
                r.domain.toLowerCase().includes(q) ||
                r.keywords.toLowerCase().includes(q) ||
                r.path.toLowerCase().includes(q),
        );
    }, [cmdQuery, flatRoutes]);

    if (!isValidAdminToken()) {
        return <Navigate to="/admin/login" replace />;
    }

    const toggleSidebarCollapse = () => {
        setIsCollapsed((prev) => {
            const next = !prev;
            try {
                localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
            } catch {
                // ignore storage errors
            }
            return next;
        });
    };

    const handleLogout = () => {
        const activeAdminToken = localStorage.getItem('adminToken');
        if (activeAdminToken) {
            void api
                .post(
                    '/admin/auth/logout',
                    {},
                    { headers: { Authorization: `Bearer ${activeAdminToken}` } },
                )
                .catch(() => {});
        }
        localStorage.removeItem('adminToken');
        navigate('/admin/login', { replace: true });
    };

    const adminInitials = (adminSession?.email || 'AD')
        .split('@')[0]
        .slice(0, 2)
        .toUpperCase();

    const renderNavContent = (collapsed = false) => (
        <div className="flex h-full flex-col bg-[#09090b] text-zinc-300 select-none">
            {/* Brand Header */}
            <div
                className={cn(
                    'flex h-16 items-center border-b border-zinc-800/80 shrink-0',
                    collapsed ? 'justify-center px-2' : 'justify-between px-4',
                )}
            >
                <Link
                    to="/admin/dashboard"
                    className="flex items-center gap-2.5 min-w-0"
                    title="Torex Admin"
                >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0d8a3f] text-white shadow-xs">
                        <Zap className="h-4 w-4 fill-white" />
                    </div>
                    {!collapsed && (
                        <div className="leading-none min-w-0">
                            <div className="text-[15px] font-bold text-white tracking-tight truncate">
                                Torex
                            </div>
                            <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-500 truncate">
                                ADMIN
                            </div>
                        </div>
                    )}
                </Link>
                <button
                    type="button"
                    onClick={() => setIsMobileOpen(false)}
                    className="lg:hidden rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white transition-colors"
                    aria-label="Fechar menu"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>

            {/* Grouped Obsidian Navigation */}
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
                {ADMIN_DOMAINS.map((group) => (
                    <div key={group.domain} className="space-y-1">
                        {!collapsed ? (
                            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                                {group.domain}
                            </div>
                        ) : (
                            <div className="mx-2 my-1 border-t border-zinc-800/80 first:hidden" />
                        )}
                        <div className="space-y-0.5">
                            {group.items.map((item) => {
                                const Icon = item.icon;
                                const isActive =
                                    location.pathname === item.path ||
                                    location.pathname.startsWith(`${item.path}/`);
                                const countBadge =
                                    item.badgeKey === 'inboxUnread' && inboxUnread > 0
                                        ? inboxUnread
                                        : null;
                                return (
                                    <Link
                                        key={item.path}
                                        to={item.path}
                                        title={collapsed ? item.label : undefined}
                                        className={cn(
                                            'group flex items-center rounded-lg text-[13px] transition-colors',
                                            collapsed
                                                ? 'justify-center p-2.5'
                                                : 'gap-2.5 px-2.5 py-2',
                                            isActive
                                                ? 'bg-emerald-500/14 text-emerald-400 font-medium'
                                                : 'text-zinc-400 hover:bg-zinc-900/90 hover:text-zinc-100',
                                        )}
                                    >
                                        <Icon
                                            className={cn(
                                                'h-4 w-4 shrink-0 transition-colors',
                                                isActive
                                                    ? 'text-emerald-400'
                                                    : 'text-zinc-500 group-hover:text-zinc-200',
                                            )}
                                        />
                                        {!collapsed && (
                                            <span className="min-w-0 flex-1 truncate">
                                                {item.label}
                                            </span>
                                        )}
                                        {!collapsed && countBadge !== null && (
                                            <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 tabular-nums">
                                                {countBadge}
                                            </span>
                                        )}
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </nav>

            {/* Sticky Obsidian Footer */}
            <div className="border-t border-zinc-800/80 p-3 shrink-0">
                <div
                    className={cn(
                        'flex items-center rounded-lg',
                        collapsed ? 'justify-center p-1' : 'justify-between gap-2 px-1.5 py-1',
                    )}
                >
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600/25 text-[11px] font-bold text-emerald-400">
                            {adminInitials}
                        </div>
                        {!collapsed && (
                            <div className="min-w-0 leading-tight">
                                <div className="truncate text-xs font-semibold text-white">
                                    {isAuditor ? 'Auditor' : 'Super Admin'}
                                </div>
                                <div className="truncate text-[11px] text-zinc-500">
                                    {adminSession?.email || 'admin@torex'}
                                </div>
                            </div>
                        )}
                    </div>

                    {!collapsed && (
                        <button
                            type="button"
                            onClick={handleLogout}
                            title="Encerrar sessão"
                            aria-label="Encerrar sessão"
                            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-900 hover:text-rose-400 transition-colors cursor-pointer"
                        >
                            <LogOut className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );

    return (
        <div
            className={cn(
                'min-h-screen flex bg-canvas text-fg',
                adminTheme === 'light' ? 'theme-light' : 'theme-dark',
            )}
        >
            {/* Desktop Obsidian Sidebar + Floating Edge Collapse Button */}
            <aside
                className={cn(
                    'relative hidden lg:flex lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen bg-[#09090b] border-r border-zinc-800/80 transition-[width] duration-200 z-40',
                    isCollapsed ? 'lg:w-[68px]' : 'lg:w-[244px]',
                )}
            >
                {renderNavContent(isCollapsed)}
                <button
                    type="button"
                    onClick={toggleSidebarCollapse}
                    title={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
                    aria-label="Alternar barra lateral"
                    className="hidden lg:flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 shadow-sm hover:border-emerald-500 hover:text-emerald-600 transition-colors cursor-pointer absolute -right-3.5 top-5 z-50"
                >
                    {isCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5" />
                    ) : (
                        <ChevronLeft className="h-3.5 w-3.5" />
                    )}
                </button>
            </aside>

            {/* Mobile Drawer */}
            {isMobileOpen && (
                <div className="fixed inset-0 z-50 flex lg:hidden">
                    <div
                        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
                        onClick={() => setIsMobileOpen(false)}
                        aria-hidden
                    />
                    <aside className="relative z-10 w-64 max-w-[85vw] bg-[#09090b] border-r border-zinc-800 shadow-xl h-full">
                        {renderNavContent(false)}
                    </aside>
                </div>
            )}

            {/* Main Content */}
            <div className="flex-1 min-w-0 flex flex-col">
                <header className="sticky top-0 z-30 h-16 border-b border-line/12 bg-surface">
                    <div className="mx-auto flex h-full max-w-[1460px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-7">
                        <div className="flex items-center gap-3 min-w-0">
                            <button
                                type="button"
                                onClick={() => setIsMobileOpen(true)}
                                className="lg:hidden rounded-lg border border-line/20 bg-canvas p-2 text-fg hover:bg-surface-2 transition-colors"
                                aria-label="Abrir navegação"
                            >
                                <Menu className="h-4 w-4" />
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setCmdQuery('');
                                    setIsCmdOpen(true);
                                }}
                                className="inline-flex items-center justify-between gap-4 sm:w-64 rounded-xl border border-line/15 bg-canvas px-3 py-2 text-xs text-fg-muted hover:border-line/30 hover:text-fg transition-colors cursor-pointer"
                            >
                                <span className="flex items-center gap-2 truncate">
                                    <Search className="h-3.5 w-3.5 text-fg-subtle shrink-0" />
                                    <span className="truncate">Pesquisar...</span>
                                </span>
                                <kbd className="hidden sm:inline-flex items-center rounded border border-line/20 bg-surface px-1.5 py-0.5 text-[10px] font-mono text-fg-subtle shrink-0">
                                    ⌘K
                                </kbd>
                            </button>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                            {isAuditor && (
                                <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                    <Eye className="h-3 w-3" />
                                    Auditor
                                </span>
                            )}

                            <Link
                                to="/admin/mail"
                                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#0d7a3e] hover:bg-[#0b6633] px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Nova Campanha
                            </Link>

                            <div className="hidden sm:block h-5 w-px bg-line/15 mx-0.5" />

                            <button
                                type="button"
                                onClick={toggleAdminTheme}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-2 hover:text-fg transition-colors cursor-pointer"
                                title={adminTheme === 'light' ? 'Modo escuro' : 'Modo claro'}
                                aria-label="Alternar tema admin"
                            >
                                {adminTheme === 'light' ? (
                                    <Moon className="h-4 w-4" />
                                ) : (
                                    <Sun className="h-4 w-4" />
                                )}
                            </button>

                            <Link
                                to="/admin/mail"
                                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-2 hover:text-fg transition-colors"
                                title="Caixa de Entrada"
                                aria-label="Caixa de Entrada"
                            >
                                <Bell className="h-4 w-4" />
                                {inboxUnread > 0 && (
                                    <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-surface" />
                                )}
                            </Link>

                            <Link
                                to="/admin/governance"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                                title={adminSession?.email || 'Admin'}
                            >
                                {adminInitials}
                            </Link>
                        </div>
                    </div>
                </header>

                <main className="flex-1 min-w-0">
                    <div className="mx-auto max-w-[1460px] px-4 py-6 sm:px-6 lg:px-7 space-y-6">
                        {isAuditor && (
                            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-fg">
                                <Lock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                <p className="truncate">
                                    <strong className="text-amber-600 dark:text-amber-400">
                                        Modo Auditor
                                    </strong>{' '}
                                    · Somente leitura.
                                </p>
                            </div>
                        )}
                        {readOnlyToast && (
                            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                                <span>{readOnlyToast}</span>
                                <button
                                    type="button"
                                    onClick={() => setReadOnlyToast(null)}
                                    className="rounded-md p-1 hover:bg-rose-500/15"
                                    aria-label="Fechar aviso"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        )}
                        <Suspense fallback={<StandalonePageSkeleton />}>
                            <Outlet />
                        </Suspense>
                    </div>
                </main>
            </div>

            {/* Quick Command Navigation Modal (Ctrl+K) */}
            <Modal
                isOpen={isCmdOpen}
                onClose={() => setIsCmdOpen(false)}
                title="Navegação Rápida Admin"
            >
                <div className="space-y-3">
                    <div className="relative">
                        <Search className="h-4 w-4 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            autoFocus
                            value={cmdQuery}
                            onChange={(e) => setCmdQuery(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && filteredCmdRoutes.length > 0) {
                                    navigate(filteredCmdRoutes[0].path);
                                    setIsCmdOpen(false);
                                }
                            }}
                            placeholder="Ir para SaaS, Financeiro, Marketing, E-mails, Templates..."
                            className="w-full rounded-xl border border-line/20 bg-canvas pl-9 pr-3 py-2.5 text-xs text-fg focus:outline-none focus:border-emerald-600"
                        />
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-line/10 rounded-xl border border-line/15">
                        {filteredCmdRoutes.length === 0 ? (
                            <div className="p-4 text-center text-xs text-fg-muted">
                                Nenhuma página encontrada.
                            </div>
                        ) : (
                            filteredCmdRoutes.map((route, idx) => {
                                const Icon = route.icon;
                                return (
                                    <button
                                        key={route.path}
                                        type="button"
                                        onClick={() => {
                                            navigate(route.path);
                                            setIsCmdOpen(false);
                                        }}
                                        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs hover:bg-surface-2 transition-colors cursor-pointer"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <Icon className="h-4 w-4 text-emerald-600 shrink-0" />
                                            <div className="min-w-0">
                                                <div className="font-semibold text-fg truncate">
                                                    {route.label}
                                                </div>
                                                <div className="text-[10px] text-fg-subtle">
                                                    {route.domain}
                                                </div>
                                            </div>
                                        </div>
                                        {idx === 0 && (
                                            <CornerDownLeft className="h-3.5 w-3.5 text-fg-subtle shrink-0" />
                                        )}
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export const AdminLayout = () => (
    <AdminThemeProvider>
        <AdminShellContent />
    </AdminThemeProvider>
);
