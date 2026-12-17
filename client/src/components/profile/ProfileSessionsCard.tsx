import React, { useCallback, useEffect, useState } from 'react';
import {
    CheckCircle2,
    Clock,
    Globe,
    History,
    Laptop,
    LogOut,
    RefreshCw,
    ShieldCheck,
    Smartphone,
    Tablet,
} from 'lucide-react';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { cn } from '../../lib/cn';

interface SessionRow {
    id: string;
    deviceId: string | null;
    deviceLabel: string;
    browser: string;
    os: string;
    deviceType: 'mobile' | 'tablet' | 'desktop';
    isPwa: boolean;
    ipAddress: string | null;
    trustLevel: 'NEW' | 'KNOWN' | 'TRUSTED' | string;
    isActive: boolean;
    isCurrent: boolean;
    status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
    createdAt: string;
    lastActivityAt: string;
    expiresAt: string;
}

interface SessionsResponse {
    activeSessions: SessionRow[];
    historySessions: SessionRow[];
    summary: {
        activeCount: number;
        historyCount: number;
        trustedDevicesCount: number;
    };
}

export const ProfileSessionsCard: React.FC = () => {
    const { logout } = useAuth();
    const { locale } = useLocale();
    const isEn = locale === 'en';

    const [view, setView] = useState<'active' | 'history'>('active');
    const [data, setData] = useState<SessionsResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [revokingOthers, setRevokingOthers] = useState(false);
    const [trustingId, setTrustingId] = useState<string | null>(null);
    const [feedback, setFeedback] = useState<{
        tone: 'success' | 'danger';
        text: string;
    } | null>(null);

    const fetchSessions = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get<SessionsResponse>('/auth/sessions');
            setData(res.data);
        } catch (err: any) {
            setFeedback({
                tone: 'danger',
                text:
                    err?.response?.data?.message ||
                    (isEn ? 'Failed to load sessions.' : 'Falha ao carregar sessões.'),
            });
        } finally {
            setLoading(false);
        }
    }, [isEn]);

    useEffect(() => {
        void fetchSessions();
    }, [fetchSessions]);

    const handleRevokeSession = async (session: SessionRow) => {
        const confirmText = session.isCurrent
            ? isEn
                ? 'This will revoke your current session and sign you out. Continue?'
                : 'Isto irá revogar a sua sessão atual e terminar o acesso neste dispositivo. Continuar?'
            : isEn
              ? `Revoke session on "${session.deviceLabel}"?`
              : `Revogar sessão em "${session.deviceLabel}"?`;

        if (!window.confirm(confirmText)) return;

        setBusyId(session.id);
        setFeedback(null);
        try {
            const res = await api.delete(`/auth/sessions/${session.id}`);
            if (res.data?.revokedCurrent) {
                logout();
                return;
            }
            setFeedback({
                tone: 'success',
                text: isEn ? 'Session revoked successfully.' : 'Sessão revogada com sucesso.',
            });
            await fetchSessions();
        } catch (err: any) {
            setFeedback({
                tone: 'danger',
                text:
                    err?.response?.data?.message ||
                    (isEn ? 'Error revoking session.' : 'Erro ao revogar sessão.'),
            });
        } finally {
            setBusyId(null);
        }
    };

    const handleRevokeOthers = async () => {
        const confirmText = isEn
            ? 'Terminate all other active sessions across your devices?'
            : 'Encerrar todas as outras sessões ativas em todos os seus dispositivos?';
        if (!window.confirm(confirmText)) return;

        setRevokingOthers(true);
        setFeedback(null);
        try {
            const res = await api.post('/auth/sessions/revoke-others');
            const count = Number(res.data?.revokedCount || 0);
            setFeedback({
                tone: 'success',
                text: isEn
                    ? `${count} other session(s) terminated.`
                    : `${count} outra(s) sessão(ões) encerrada(s).`,
            });
            await fetchSessions();
        } catch (err: any) {
            setFeedback({
                tone: 'danger',
                text:
                    err?.response?.data?.message ||
                    (isEn ? 'Failed to revoke other sessions.' : 'Erro ao encerrar outras sessões.'),
            });
        } finally {
            setRevokingOthers(false);
        }
    };

    const handleTrustDevice = async (deviceId: string) => {
        setTrustingId(deviceId);
        setFeedback(null);
        try {
            await api.post(`/auth/devices/${deviceId}/trust`);
            setFeedback({
                tone: 'success',
                text: isEn ? 'Device marked as trusted.' : 'Dispositivo marcado como confiável.',
            });
            await fetchSessions();
        } catch (err: any) {
            setFeedback({
                tone: 'danger',
                text:
                    err?.response?.data?.message ||
                    (isEn ? 'Failed to trust device.' : 'Erro ao confiar no dispositivo.'),
            });
        } finally {
            setTrustingId(null);
        }
    };

    const formatDate = (iso?: string | null) => {
        if (!iso) return '—';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '—';
        return d.toLocaleString(isEn ? 'en-US' : 'pt-PT', {
            dateStyle: 'short',
            timeStyle: 'short',
        });
    };

    const renderDeviceIcon = (type: SessionRow['deviceType']) => {
        if (type === 'mobile') return <Smartphone size={16} />;
        if (type === 'tablet') return <Tablet size={16} />;
        return <Laptop size={16} />;
    };

    const activeSessions = data?.activeSessions || [];
    const historySessions = data?.historySessions || [];
    const visibleList = view === 'active' ? activeSessions : historySessions;
    const otherActiveCount = activeSessions.filter((s) => !s.isCurrent).length;

    return (
        <div className="p-4 sm:p-5 rounded-xl bg-surface border border-line space-y-4">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-accent/10 border border-accent/25 text-accent-fg flex items-center justify-center shrink-0">
                        <Globe size={17} />
                    </div>
                    <div>
                        <h3 className="text-sm sm:text-base font-bold text-fg">
                            {isEn ? 'Sessions & Access History' : 'Sessões & Histórico de Acessos'}
                        </h3>
                        <p className="text-xs text-fg-muted mt-0.5">
                            {isEn
                                ? 'Monitor active logins, trust recognized devices, or revoke any session immediately.'
                                : 'Controle acessos ativos, confie nos seus dispositivos ou revogue qualquer sessão imediatamente.'}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {otherActiveCount > 0 && (
                        <button
                            type="button"
                            disabled={revokingOthers}
                            onClick={() => void handleRevokeOthers()}
                            className="h-8 px-3 rounded-lg border border-danger/30 bg-danger/10 text-danger-fg hover:bg-danger/15 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                        >
                            <LogOut size={13} />
                            <span>
                                {revokingOthers
                                    ? isEn
                                        ? 'Revoking...'
                                        : 'A encerrar...'
                                    : isEn
                                      ? 'Revoke Other Sessions'
                                      : 'Encerrar Outras'}
                            </span>
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => void fetchSessions()}
                        disabled={loading}
                        className="h-8 px-2.5 rounded-lg border border-line bg-canvas-subtle hover:bg-surface-2 text-fg-muted hover:text-fg text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                    >
                        <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                        <span>{isEn ? 'Refresh' : 'Atualizar'}</span>
                    </button>
                </div>
            </div>

            {feedback && (
                <div
                    className={cn(
                        'px-3.5 py-2.5 rounded-lg border text-xs font-medium',
                        feedback.tone === 'success'
                            ? 'bg-accent/10 border-accent/25 text-accent-fg'
                            : 'bg-danger/10 border-danger/25 text-danger-fg',
                    )}
                >
                    {feedback.text}
                </div>
            )}

            {/* Sub-tabs & Summary */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-3">
                <div className="inline-flex rounded-lg border border-line bg-canvas-subtle p-0.5 text-xs">
                    <button
                        type="button"
                        onClick={() => setView('active')}
                        className={cn(
                            'px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 transition-colors',
                            view === 'active'
                                ? 'bg-surface text-fg shadow-xs'
                                : 'text-fg-muted hover:text-fg',
                        )}
                    >
                        <CheckCircle2 size={13} className="text-accent-fg" />
                        <span>{isEn ? 'Active' : 'Ativas'}</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-surface-2 text-[10px] tabular-nums">
                            {data?.summary?.activeCount ?? activeSessions.length}
                        </span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setView('history')}
                        className={cn(
                            'px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 transition-colors',
                            view === 'history'
                                ? 'bg-surface text-fg shadow-xs'
                                : 'text-fg-muted hover:text-fg',
                        )}
                    >
                        <History size={13} />
                        <span>{isEn ? 'History' : 'Histórico'}</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-surface-2 text-[10px] tabular-nums">
                            {data?.summary?.historyCount ?? historySessions.length}
                        </span>
                    </button>
                </div>

                <div className="text-[11px] text-fg-muted flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-accent-fg" />
                    <span>
                        {data?.summary?.trustedDevicesCount ?? 0}{' '}
                        {isEn ? 'trusted device(s)' : 'dispositivo(s) confiável(eis)'}
                    </span>
                </div>
            </div>

            {/* Session Rows */}
            {loading && !data ? (
                <div className="py-8 text-center text-xs text-fg-muted">
                    {isEn ? 'Loading sessions...' : 'A carregar sessões...'}
                </div>
            ) : visibleList.length === 0 ? (
                <div className="py-8 text-center text-xs text-fg-muted">
                    {view === 'active'
                        ? isEn
                            ? 'No active sessions found.'
                            : 'Nenhuma sessão ativa encontrada.'
                        : isEn
                          ? 'No session history recorded yet.'
                          : 'Ainda sem histórico de sessões encerradas.'}
                </div>
            ) : (
                <div className="divide-y divide-line-subtle">
                    {visibleList.map((sess) => (
                        <div
                            key={sess.id}
                            className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                            <div className="flex items-start gap-3 min-w-0">
                                <div
                                    className={cn(
                                        'w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5',
                                        sess.isActive
                                            ? 'bg-accent/10 border-accent/25 text-accent-fg'
                                            : 'bg-canvas-subtle border-line text-fg-subtle',
                                    )}
                                >
                                    {renderDeviceIcon(sess.deviceType)}
                                </div>

                                <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-xs sm:text-sm font-semibold text-fg truncate">
                                            {sess.deviceLabel || `${sess.browser} · ${sess.os}`}
                                        </span>
                                        {sess.isCurrent && (
                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent/15 text-accent-fg border border-accent/25">
                                                {isEn ? 'Current Session' : 'Sessão Atual'}
                                            </span>
                                        )}
                                        {sess.isPwa && (
                                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-surface-2 text-fg-muted border border-line">
                                                App PWA
                                            </span>
                                        )}
                                        {sess.trustLevel === 'TRUSTED' && (
                                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                                                {isEn ? 'Trusted' : 'Confiável'}
                                            </span>
                                        )}
                                        {!sess.isActive && (
                                            <span
                                                className={cn(
                                                    'px-2 py-0.5 rounded-full text-[10px] font-semibold border',
                                                    sess.status === 'REVOKED'
                                                        ? 'bg-danger/10 text-danger-fg border-danger/25'
                                                        : 'bg-surface-2 text-fg-muted border-line',
                                                )}
                                            >
                                                {sess.status === 'REVOKED'
                                                    ? isEn
                                                        ? 'Revoked'
                                                        : 'Revogada'
                                                    : isEn
                                                      ? 'Expired'
                                                      : 'Expirada'}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-fg-muted">
                                        <span className="font-mono">
                                            IP: {sess.ipAddress || '—'}
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                            <Clock size={11} />
                                            {isEn ? 'Last activity:' : 'Última atividade:'}{' '}
                                            {formatDate(sess.lastActivityAt)}
                                        </span>
                                        <span>
                                            {isEn ? 'Started:' : 'Iniciada:'}{' '}
                                            {formatDate(sess.createdAt)}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {sess.isActive && (
                                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                    {sess.deviceId && sess.trustLevel !== 'TRUSTED' && (
                                        <button
                                            type="button"
                                            disabled={trustingId === sess.deviceId}
                                            onClick={() => void handleTrustDevice(sess.deviceId!)}
                                            className="h-8 px-2.5 rounded-lg border border-line bg-canvas-subtle hover:bg-surface-2 text-fg text-xs font-medium transition-colors disabled:opacity-50"
                                        >
                                            {trustingId === sess.deviceId
                                                ? '...'
                                                : isEn
                                                  ? 'Trust Device'
                                                  : 'Confiar'}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        disabled={busyId === sess.id}
                                        onClick={() => void handleRevokeSession(sess)}
                                        className="h-8 px-3 rounded-lg border border-danger/30 bg-danger/10 hover:bg-danger/15 text-danger-fg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                                    >
                                        <LogOut size={12} />
                                        <span>
                                            {busyId === sess.id
                                                ? isEn
                                                    ? 'Revoking...'
                                                    : 'A revogar...'
                                                : isEn
                                                  ? 'Revoke'
                                                  : 'Revogar'}
                                        </span>
                                    </button>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};
