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
    ShieldCheck,
    Sun,
    Moon,
    ExternalLink,
    ChevronRight,
    Server,
    Bug,
    Receipt,
    Building2,
    Cpu,
    Shield,
    Eye,
    Lock,
    PanelLeftClose,
    PanelLeftOpen,
    Search,
    CornerDownLeft,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { StandalonePageSkeleton } from '../../components/ui/Skeleton';
import { useTheme } from '../../context/ThemeContext';
import { cn } from '../../lib/cn';
import { getAdminSession, isAdminApiUrl, isValidAdminToken } from '../../lib/adminAuth';
import api from '../../api';

interface NavDomain {
    domain: string;
    items: Array<{
        path: string;
        label: string;
        keywords: string;
        icon: typeof LayoutDashboard;
    }>;
}

const ADMIN_DOMAINS: NavDomain[] = [
    {
        domain: 'Geral',
        items: [
            {
                path: '/admin/dashboard',
                label: 'Visão Geral',
                keywords: 'overview executive kpi mrr resumo',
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
                keywords: 'pipeline faturas invoices templates cobranca',
                icon: Receipt,
            },
        ],
    },
    {
        domain: 'Financeiro',
        items: [
            {
                path: '/admin/finance',
                label: 'Financeiro (CFO)',
                keywords: 'mrr caixa burn runway churn transacoes ledger',
                icon: DollarSign,
            },
            {
                path: '/admin/plans',
                label: 'Planos & Câmbio',
                keywords: 'precos mzn brl eur zar cambio moedas trial',
                icon: CreditCard,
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
        domain: 'Crescimento',
        items: [
            {
                path: '/admin/analytics',
                label: 'Marketing & Growth',
                keywords: 'utms canais funil push referrals pixels ia',
                icon: BarChart3,
            },
            {
                path: '/admin/lessons',
                label: 'Academia & Aulas',
                keywords: 'videos educacao aulas academy',
                icon: Video,
            },
        ],
    },
    {
        domain: 'Sistema',
        items: [
            {
                path: '/admin/tech',
                label: 'Infra & Filas',
                keywords: 'servidor bullmq redis api latencia calendario',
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

export const AdminLayout = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { theme, toggleTheme } = useTheme();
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

    const adminSession = getAdminSession();
    const isAuditor = Boolean(adminSession?.isAuditor);

    useEffect(() => {
        setIsMobileOpen(false);
        setIsCmdOpen(false);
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

    const currentRouteMeta = useMemo(() => {
        for (const group of ADMIN_DOMAINS) {
            const match = group.items.find(
                (i) =>
                    location.pathname === i.path ||
                    location.pathname.startsWith(`${i.path}/`),
            );
            if (match) return { domain: group.domain, item: match };
        }
        return {
            domain: 'Geral',
            item: ADMIN_DOMAINS[0].items[0],
        };
    }, [location.pathname]);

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
        <div className="flex h-full flex-col">
            {/* Brand Header */}
            <div
                className={cn(
                    'flex h-14 items-center border-b border-line/70 shrink-0',
                    collapsed ? 'justify-center px-2' : 'justify-between px-4',
                )}
            >
                <Link
                    to="/admin/dashboard"
                    className="flex items-center gap-2.5 min-w-0"
                    title="Torex Admin"
                >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/15 border border-accent/25 text-accent-fg">
                        <ShieldCheck className="h-4 w-4" />
                    </div>
                    {!collapsed && (
                        <div className="leading-tight min-w-0">
                            <div className="text-sm font-bold text-fg tracking-tight truncate">
                                Torex<span className="text-accent-fg">Admin</span>
                            </div>
                            <div className="text-[10px] font-medium text-fg-subtle truncate">
                                SaaS Console
                            </div>
                        </div>
                    )}
                </Link>
                <button
                    type="button"
                    onClick={() => setIsMobileOpen(false)}
                    className="lg:hidden rounded-lg p-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg transition-colors"
                    aria-label="Fechar menu"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>

            {/* Grouped Navigation */}
            <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
                {ADMIN_DOMAINS.map((group) => (
                    <div key={group.domain} className="space-y-1">
                        {!collapsed ? (
                            <div className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-fg-subtle mb-1">
                                {group.domain}
                            </div>
                        ) : (
                            <div className="mx-2 my-1 border-t border-line/50 first:hidden" />
                        )}
                        <div className="space-y-0.5">
                            {group.items.map((item) => {
                                const Icon = item.icon;
                                const isActive =
                                    location.pathname === item.path ||
                                    location.pathname.startsWith(`${item.path}/`);
                                return (
                                    <Link
                                        key={item.path}
                                        to={item.path}
                                        title={collapsed ? item.label : undefined}
                                        className={cn(
                                            'group flex items-center rounded-lg text-[13px] transition-colors border',
                                            collapsed
                                                ? 'justify-center p-2.5'
                                                : 'gap-2.5 px-2.5 py-2',
                                            isActive
                                                ? 'border-line/90 bg-surface-2 text-fg font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                                                : 'border-transparent text-fg-muted hover:bg-surface-2/60 hover:text-fg font-medium',
                                        )}
                                    >
                                        <Icon
                                            className={cn(
                                                'h-4 w-4 shrink-0 transition-colors',
                                                isActive
                                                    ? 'text-accent-fg'
                                                    : 'text-fg-subtle group-hover:text-fg',
                                            )}
                                        />
                                        {!collapsed && (
                                            <span className="min-w-0 flex-1 truncate">
                                                {item.label}
                                            </span>
                                        )}
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </nav>

            {/* Compact 1-Row Profile Footer */}
            <div className="border-t border-line/70 p-2.5 shrink-0">
                <div
                    className={cn(
                        'flex items-center rounded-lg border border-line/70 bg-surface-2/40',
                        collapsed ? 'justify-center p-1.5' : 'justify-between gap-2 px-2.5 py-2',
                    )}
                >
                    <div className="flex items-center gap-2 min-w-0">
                        <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[11px] font-bold text-accent-fg">
                            {adminInitials}
                            <span
                                className={cn(
                                    'absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-surface',
                                    isAuditor ? 'bg-amber-500' : 'bg-emerald-500',
                                )}
                                title={isAuditor ? 'Auditor' : 'Super Admin'}
                            />
                        </div>
                        {!collapsed && (
                            <div className="min-w-0 leading-tight">
                                <div className="truncate text-[11px] font-semibold text-fg">
                                    {isAuditor ? 'Auditor' : 'Super Admin'}
                                </div>
                                <div className="truncate text-[10px] font-mono text-fg-subtle">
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
                            className="rounded-md p-1.5 text-fg-muted hover:bg-surface hover:text-danger-fg transition-colors cursor-pointer"
                        >
                            <LogOut className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-canvas text-fg flex">
            {/* Desktop Sidebar */}
            <aside
                className={cn(
                    'hidden lg:flex lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen bg-surface border-r border-line/80 transition-[width] duration-200',
                    isCollapsed ? 'lg:w-[68px]' : 'lg:w-[244px]',
                )}
            >
                {renderNavContent(isCollapsed)}
            </aside>

            {/* Mobile Drawer */}
            {isMobileOpen && (
                <div className="fixed inset-0 z-50 flex lg:hidden">
                    <div
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm"
                        onClick={() => setIsMobileOpen(false)}
                        aria-hidden
                    />
                    <aside className="relative z-10 w-64 max-w-[85vw] bg-surface border-r border-line shadow-panel h-full">
                        {renderNavContent(false)}
                    </aside>
                </div>
            )}

            {/* Main Content */}
            <div className="flex-1 min-w-0 flex flex-col">
                <header className="sticky top-0 z-30 h-14 border-b border-line/70 bg-surface/90 backdrop-blur-md">
                    <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <button
                                type="button"
                                onClick={() => setIsMobileOpen(true)}
                                className="lg:hidden rounded-lg border border-line bg-surface-2 p-1.5 text-fg hover:bg-surface-3 transition-colors"
                                aria-label="Abrir navegação"
                            >
                                <Menu className="h-4 w-4" />
                            </button>
                            <button
                                type="button"
                                onClick={toggleSidebarCollapse}
                                className="hidden lg:inline-flex rounded-lg border border-transparent p-1.5 text-fg-muted hover:border-line hover:bg-surface-2 hover:text-fg transition-colors cursor-pointer"
                                title={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
                                aria-label="Alternar barra lateral"
                            >
                                {isCollapsed ? (
                                    <PanelLeftOpen className="h-4 w-4" />
                                ) : (
                                    <PanelLeftClose className="h-4 w-4" />
                                )}
                            </button>
                            <div className="flex items-center gap-1.5 text-xs text-fg-muted min-w-0">
                                <span className="hidden sm:inline font-medium text-fg-subtle truncate">
                                    {currentRouteMeta.domain}
                                </span>
                                <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-fg-subtle shrink-0" />
                                <span className="font-semibold text-fg truncate">
                                    {currentRouteMeta.item.label}
                                </span>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => {
                                    setCmdQuery('');
                                    setIsCmdOpen(true);
                                }}
                                className="inline-flex items-center gap-2 rounded-lg border border-line/80 bg-surface-2/60 px-2.5 py-1.5 text-xs text-fg-muted hover:border-line-strong hover:text-fg transition-colors cursor-pointer"
                            >
                                <Search className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Buscar...</span>
                                <kbd className="hidden md:inline-flex items-center rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-mono text-fg-subtle">
                                    Ctrl K
                                </kbd>
                            </button>

                            {isAuditor && (
                                <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-500">
                                    <Eye className="h-3 w-3" />
                                    Auditor · Leitura
                                </span>
                            )}

                            <Link
                                to="/dashboard"
                                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-line/80 bg-surface-2/60 px-2.5 py-1.5 text-xs font-medium text-fg-muted hover:text-fg hover:border-line-strong transition-colors"
                            >
                                Plataforma
                                <ExternalLink className="h-3 w-3" />
                            </Link>

                            <button
                                type="button"
                                onClick={toggleTheme}
                                className="inline-flex items-center justify-center rounded-lg border border-line/80 bg-surface-2/60 p-1.5 text-fg-muted hover:text-fg hover:border-line-strong transition-colors cursor-pointer"
                                title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
                                aria-label="Alternar tema"
                            >
                                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                            </button>

                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleLogout}
                                className="lg:hidden"
                                icon={<LogOut className="h-4 w-4" />}
                                aria-label="Sair"
                            />
                        </div>
                    </div>
                </header>

                <main className="flex-1 min-w-0">
                    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 space-y-5">
                        {isAuditor && (
                            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-fg">
                                <Lock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                <p className="truncate">
                                    <strong className="text-amber-500">Modo Auditor</strong> · Somente leitura.
                                </p>
                            </div>
                        )}
                        {readOnlyToast && (
                            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-danger-fg">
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
                            placeholder="Ir para painel, usuários, finanças, MT5, logs..."
                            className="w-full rounded-xl border border-line bg-canvas pl-9 pr-3 py-2.5 text-xs text-fg focus:outline-none focus:border-accent"
                        />
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-line/50 rounded-xl border border-line/70">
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
                                        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs hover:bg-surface-2/70 transition-colors cursor-pointer"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <Icon className="h-4 w-4 text-accent-fg shrink-0" />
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
