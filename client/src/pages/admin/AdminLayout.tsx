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
    CalendarClock,
    ChevronRight,
    Server,
    Bug,
    Receipt,
    Building2,
    Cpu,
    Shield,
    Eye,
    Lock,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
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
        icon: typeof LayoutDashboard;
    }>;
}

const ADMIN_DOMAINS: NavDomain[] = [
    {
        domain: 'Usuários',
        items: [
            {
                path: '/admin/dashboard',
                label: 'Visão Geral',
                icon: LayoutDashboard,
            },
            {
                path: '/admin/users',
                label: 'Dashboard de Usuários',
                icon: Users,
            },
            {
                path: '/admin/crm',
                label: 'CRM & Cobranças',
                icon: Receipt,
            },
        ],
    },
    {
        domain: 'Financeiro',
        items: [
            {
                path: '/admin/finance',
                label: 'Dashboard Financeiro',
                icon: DollarSign,
            },
            {
                path: '/admin/plans',
                label: 'Planos & Câmbio',
                icon: CreditCard,
            },
        ],
    },
    {
        domain: 'Técnico',
        items: [
            {
                path: '/admin/tech',
                label: 'Painel Técnico',
                icon: Cpu,
            },
            {
                path: '/admin/mt5-telemetry',
                label: 'Telemetria MT5',
                icon: Server,
            },
            {
                path: '/admin/errors',
                label: 'Erros & Incidentes',
                icon: Bug,
            },
        ],
    },
    {
        domain: 'Marketing',
        items: [
            {
                path: '/admin/analytics',
                label: 'Dashboard Marketing',
                icon: BarChart3,
            },
            {
                path: '/admin/lessons',
                label: 'Academia & Aulas',
                icon: Video,
            },
        ],
    },
    {
        domain: 'Gestão Admin',
        items: [
            {
                path: '/admin/company',
                label: 'Empresa & Equipe',
                icon: Building2,
            },
            {
                path: '/admin/governance',
                label: 'Auditoria & Gestão',
                icon: Shield,
            },
        ],
    },
];

// Admin JWT check is centralized in ../../lib/adminAuth (isValidAdminToken)

export const AdminLayout = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { theme, toggleTheme } = useTheme();
    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const [readOnlyToast, setReadOnlyToast] = useState<string | null>(null);
    const adminSession = getAdminSession();
    const isAuditor = Boolean(adminSession?.isAuditor);

    useEffect(() => {
        setIsMobileOpen(false);
    }, [location.pathname]);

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
                        msg ||
                            'Ação bloqueada: perfil Auditor possui acesso somente leitura.',
                    );
                }
                return Promise.reject(err);
            },
        );
        return () => {
            api.interceptors.response.eject(interceptorId);
        };
    }, []);

    const currentRouteMeta = useMemo(() => {
        for (const group of ADMIN_DOMAINS) {
            const match = group.items.find((i) => location.pathname === i.path || location.pathname.startsWith(`${i.path}/`));
            if (match) return { domain: group.domain, item: match };
        }
        return {
            domain: 'Usuários',
            item: ADMIN_DOMAINS[0].items[0],
        };
    }, [location.pathname]);

    if (!isValidAdminToken()) {
        return <Navigate to="/admin/login" replace />;
    }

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

    const renderNavContent = () => (
        <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <Link to="/admin/dashboard" className="flex items-center gap-2.5 group">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 border border-accent/25 text-accent-fg">
                        <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div className="leading-tight">
                        <div className="text-sm font-bold text-fg tracking-tight">
                            Torex<span className="text-accent-fg">Admin</span>
                        </div>
                        <div className="text-[10px] font-medium uppercase tracking-wider text-fg-subtle">
                            Command Center
                        </div>
                    </div>
                </Link>
                <button
                    type="button"
                    onClick={() => setIsMobileOpen(false)}
                    className="lg:hidden rounded-lg p-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg transition-colors"
                    aria-label="Fechar menu"
                >
                    <X className="h-5 w-5" />
                </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
                {ADMIN_DOMAINS.map((group) => (
                    <div key={group.domain} className="space-y-1">
                        <div className="px-3 text-[10px] font-bold uppercase tracking-widest text-fg-subtle mb-1.5">
                            {group.domain}
                        </div>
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
                                        className={cn(
                                            'group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition-all border',
                                            isActive
                                                ? 'border-accent/25 bg-accent/10 text-accent-fg font-semibold'
                                                : 'border-transparent text-fg-muted hover:bg-surface-2/80 hover:text-fg',
                                        )}
                                    >
                                        <Icon
                                            className={cn(
                                                'h-4 w-4 shrink-0 transition-colors',
                                                isActive ? 'text-accent-fg' : 'text-fg-subtle group-hover:text-fg',
                                            )}
                                        />
                                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                                        {isActive && <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" />}
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </nav>

            <div className="border-t border-line p-3.5 space-y-2.5 bg-surface-2/40">
                {adminSession && (
                    <div className="rounded-xl border border-line bg-surface px-3 py-2 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                            <span
                                className={cn(
                                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                                    isAuditor
                                        ? 'border-amber-500/30 bg-amber-500/10 text-amber-500'
                                        : 'border-emerald-500/30 bg-emerald-500/10 text-accent-fg',
                                )}
                            >
                                {isAuditor ? (
                                    <>
                                        <Eye className="h-3 w-3" />
                                        Auditor · Leitura
                                    </>
                                ) : (
                                    <>
                                        <ShieldCheck className="h-3 w-3" />
                                        Super Admin
                                    </>
                                )}
                            </span>
                        </div>
                        <div className="truncate text-[11px] font-mono text-fg-muted">
                            {adminSession.email}
                        </div>
                    </div>
                )}

                <Link
                    to="/calendar"
                    className="flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-2 text-xs text-fg-muted hover:border-accent/30 hover:text-fg transition-colors"
                >
                    <span className="flex items-center gap-2 font-medium">
                        <CalendarClock className="h-3.5 w-3.5 text-accent-fg" />
                        Calendário MT5 Auto
                    </span>
                    <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" title="Automatizado via MT5" />
                </Link>

                <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleLogout}
                    fullWidth
                    icon={<LogOut className="h-3.5 w-3.5" />}
                >
                    Encerrar Sessão
                </Button>
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-canvas text-fg flex">
            {/* Desktop Sidebar */}
            <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen bg-surface border-r border-line">
                {renderNavContent()}
            </aside>

            {/* Mobile Drawer + Backdrop */}
            {isMobileOpen && (
                <div className="fixed inset-0 z-50 flex lg:hidden">
                    <div
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm"
                        onClick={() => setIsMobileOpen(false)}
                        aria-hidden
                    />
                    <aside className="relative z-10 w-72 max-w-[85vw] bg-surface border-r border-line shadow-panel h-full">
                        {renderNavContent()}
                    </aside>
                </div>
            )}

            {/* Main Content */}
            <div className="flex-1 min-w-0 flex flex-col">
                <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
                    <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
                        <div className="flex items-center gap-3 min-w-0">
                            <button
                                type="button"
                                onClick={() => setIsMobileOpen(true)}
                                className="lg:hidden rounded-lg border border-line bg-surface-2 p-2 text-fg hover:bg-surface-3 transition-colors"
                                aria-label="Abrir navegação administrativa"
                            >
                                <Menu className="h-4 w-4" />
                            </button>
                            <div className="flex items-center gap-2 text-xs text-fg-muted min-w-0">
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
                            {adminSession && (
                                <span
                                    className={cn(
                                        'hidden md:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold',
                                        isAuditor
                                            ? 'border-amber-500/30 bg-amber-500/10 text-amber-500'
                                            : 'border-emerald-500/30 bg-emerald-500/10 text-accent-fg',
                                    )}
                                >
                                    {isAuditor ? (
                                        <>
                                            <Eye className="h-3.5 w-3.5" />
                                            Auditor · Somente Leitura
                                        </>
                                    ) : (
                                        <>
                                            <ShieldCheck className="h-3.5 w-3.5" />
                                            Super Admin
                                        </>
                                    )}
                                </span>
                            )}

                            <Link
                                to="/dashboard"
                                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-fg-muted hover:text-fg hover:border-line-strong transition-colors"
                            >
                                Plataforma
                                <ExternalLink className="h-3 w-3" />
                            </Link>

                            <button
                                type="button"
                                onClick={toggleTheme}
                                className="inline-flex items-center justify-center rounded-lg border border-line bg-surface-2 p-2 text-fg-muted hover:text-fg hover:border-line-strong transition-colors"
                                title={theme === 'dark' ? 'Alternar para modo claro' : 'Alternar para modo escuro'}
                                aria-label="Alternar tema"
                            >
                                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                            </button>

                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleLogout}
                                className="sm:hidden"
                                icon={<LogOut className="h-4 w-4" />}
                                aria-label="Sair"
                            />
                        </div>
                    </div>
                </header>

                <main className="flex-1 min-w-0">
                    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-4">
                        {isAuditor && (
                            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-fg">
                                <Lock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                <p className="truncate">
                                    <strong className="text-amber-500">Modo Auditor</strong> · Somente leitura — alterações bloqueadas pelo servidor.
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
        </div>
    );
};
