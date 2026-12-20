import React, { useEffect, useState } from 'react';
import { ShieldCheck, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../../api';

interface AccountRiskGuardrailsPanelProps {
    account: {
        id: string;
        name: string;
        dayResetTimezone?: string | null;
        drawdownMode?: 'STATIC' | 'TRAILING_BALANCE' | 'TRAILING_EQUITY' | null;
        propFirmRules?: Record<string, any> | null;
    } | null;
    onSaved?: () => void;
    isEn?: boolean;
}

const SESSION_OPTIONS = ['ASIA', 'LONDON', 'NY'] as const;

export const AccountRiskGuardrailsPanel: React.FC<AccountRiskGuardrailsPanelProps> = ({
    account,
    onSaved,
    isEn = false,
}) => {
    const [dailyLossLimit, setDailyLossLimit] = useState('');
    const [maxDrawdown, setMaxDrawdown] = useState('');
    const [maxRiskPerTradePct, setMaxRiskPerTradePct] = useState('1');
    const [requireStopLoss, setRequireStopLoss] = useState(true);
    const [noSlGraceSec, setNoSlGraceSec] = useState('60');
    const [maxTradesPerDay, setMaxTradesPerDay] = useState('');
    const [maxOpenPositions, setMaxOpenPositions] = useState('');
    const [newsBlackoutMinutes, setNewsBlackoutMinutes] = useState('15');
    const [allowedSessions, setAllowedSessions] = useState<string[]>([]);
    const [drawdownMode, setDrawdownMode] = useState<'STATIC' | 'TRAILING_BALANCE' | 'TRAILING_EQUITY'>('STATIC');
    const [dayResetTimezone, setDayResetTimezone] = useState('UTC');
    const [saving, setSaving] = useState(false);
    const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

    useEffect(() => {
        if (!account) return;
        const r = account.propFirmRules || {};
        setDailyLossLimit(r.dailyLossLimit ? String(r.dailyLossLimit) : '');
        setMaxDrawdown(r.maxDrawdown ? String(r.maxDrawdown) : '');
        setMaxRiskPerTradePct(r.maxRiskPerTradePct ? String(r.maxRiskPerTradePct) : '');
        setRequireStopLoss(r.requireStopLoss !== false);
        setNoSlGraceSec(r.noSlGraceSec !== undefined ? String(r.noSlGraceSec) : '60');
        setMaxTradesPerDay(r.maxTradesPerDay ? String(r.maxTradesPerDay) : '');
        setMaxOpenPositions(r.maxOpenPositions ? String(r.maxOpenPositions) : '');
        setNewsBlackoutMinutes(r.newsBlackoutMinutes ? String(r.newsBlackoutMinutes) : '');
        setAllowedSessions(Array.isArray(r.allowedSessions) ? r.allowedSessions : []);
        setDrawdownMode(account.drawdownMode || 'STATIC');
        setDayResetTimezone(account.dayResetTimezone || 'UTC');
        setStatusMsg(null);
    }, [account]);

    if (!account) return null;

    const toggleSession = (s: string) => {
        setAllowedSessions((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setStatusMsg(null);
        try {
            const toOptNum = (v: string) => {
                const n = Number(v);
                return v.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : undefined;
            };
            const mergedRules = {
                ...(account.propFirmRules || {}),
                dailyLossLimit: toOptNum(dailyLossLimit),
                maxDrawdown: toOptNum(maxDrawdown),
                maxRiskPerTradePct: toOptNum(maxRiskPerTradePct),
                requireStopLoss,
                noSlGraceSec: toOptNum(noSlGraceSec) ?? 60,
                maxTradesPerDay: toOptNum(maxTradesPerDay),
                maxOpenPositions: toOptNum(maxOpenPositions),
                newsBlackoutMinutes: toOptNum(newsBlackoutMinutes),
                allowedSessions: allowedSessions.length > 0 ? allowedSessions : undefined,
            };

            await api.put(`/accounts/${account.id}`, {
                drawdownMode,
                dayResetTimezone: dayResetTimezone.trim() || 'UTC',
                propFirmRules: mergedRules,
            });
            setStatusMsg({
                type: 'ok',
                text: isEn
                    ? 'Risk rules synced with real-time MT5 alerts and Torex AI.'
                    : 'Regras de risco sincronizadas com alertas MT5 em tempo real e Torex AI.',
            });
            onSaved?.();
        } catch (err: any) {
            setStatusMsg({
                type: 'err',
                text: err?.response?.data?.message || (isEn ? 'Failed to save risk rules.' : 'Erro ao guardar regras de risco.'),
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={handleSave} className="rounded-2xl border border-line/70 bg-surface-1 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    <div>
                        <h3 className="text-sm font-bold text-fg">
                            {isEn ? `Risk Guardrails — ${account.name}` : `Guardrails de Risco — ${account.name}`}
                        </h3>
                        <p className="text-xs text-fg-muted">
                            {isEn
                                ? 'Synchronized with live MT5 alerts, Consistency Score, and Torex AI.'
                                : 'Sincronizado com alertas MT5 ao vivo, Score de Consistência e Torex AI.'}
                        </p>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
                <label className="space-y-1">
                    <span className="text-fg-muted font-medium">{isEn ? 'Daily Loss Limit ($)' : 'Limite Perda Diária ($)'}</span>
                    <input
                        type="number"
                        step="any"
                        min="0"
                        value={dailyLossLimit}
                        onChange={(e) => setDailyLossLimit(e.target.value)}
                        placeholder="Ex: 500"
                        className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg"
                    />
                </label>

                <label className="space-y-1">
                    <span className="text-fg-muted font-medium">{isEn ? 'Max Drawdown ($)' : 'Drawdown Máximo ($)'}</span>
                    <input
                        type="number"
                        step="any"
                        min="0"
                        value={maxDrawdown}
                        onChange={(e) => setMaxDrawdown(e.target.value)}
                        placeholder="Ex: 1000"
                        className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg"
                    />
                </label>

                <label className="space-y-1">
                    <span className="text-fg-muted font-medium">{isEn ? 'Drawdown Mode' : 'Modo de Drawdown'}</span>
                    <select
                        value={drawdownMode}
                        onChange={(e) => setDrawdownMode(e.target.value as any)}
                        className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg"
                    >
                        <option value="STATIC">{isEn ? 'Static (Initial Balance)' : 'Estático (Saldo Inicial)'}</option>
                        <option value="TRAILING_BALANCE">{isEn ? 'Trailing Balance' : 'Trailing por Saldo'}</option>
                        <option value="TRAILING_EQUITY">{isEn ? 'Trailing Equity (Peak)' : 'Trailing por Equidade (Peak)'}</option>
                    </select>
                </label>

                <label className="space-y-1">
                    <span className="text-fg-muted font-medium">{isEn ? 'Max Risk / Trade (%)' : 'Risco Máximo / Trade (%)'}</span>
                    <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={maxRiskPerTradePct}
                        onChange={(e) => setMaxRiskPerTradePct(e.target.value)}
                        placeholder="Ex: 1.0"
                        className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg"
                    />
                </label>

                <label className="space-y-1">
                    <span className="text-fg-muted font-medium">{isEn ? 'Max Trades / Day' : 'Máx. Operações / Dia'}</span>
                    <input
                        type="number"
                        min="0"
                        value={maxTradesPerDay}
                        onChange={(e) => setMaxTradesPerDay(e.target.value)}
                        placeholder="Ex: 5"
                        className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg"
                    />
                </label>

                <label className="space-y-1">
                    <span className="text-fg-muted font-medium">{isEn ? 'News Blackout (± min)' : 'Bloqueio Notícias HIGH (± min)'}</span>
                    <input
                        type="number"
                        min="0"
                        value={newsBlackoutMinutes}
                        onChange={(e) => setNewsBlackoutMinutes(e.target.value)}
                        placeholder="Ex: 15"
                        className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg"
                    />
                </label>

                <label className="space-y-1">
                    <span className="text-fg-muted font-medium">{isEn ? 'Max Simultaneous Positions' : 'Máx. Posições Abertas'}</span>
                    <input
                        type="number"
                        min="0"
                        value={maxOpenPositions}
                        onChange={(e) => setMaxOpenPositions(e.target.value)}
                        placeholder="Ex: 3"
                        className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg"
                    />
                </label>

                <label className="space-y-1">
                    <span className="text-fg-muted font-medium">{isEn ? 'Daily Reset Timezone' : 'Fuso Horário Reset Diário'}</span>
                    <select
                        value={dayResetTimezone}
                        onChange={(e) => setDayResetTimezone(e.target.value)}
                        className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg"
                    >
                        <option value="UTC">UTC (Padrão)</option>
                        <option value="Europe/Prague">Europe/Prague (FTMO / CE(S)T)</option>
                        <option value="America/New_York">America/New_York (NY Close)</option>
                        <option value="Africa/Maputo">Africa/Maputo (CAT)</option>
                        <option value="America/Sao_Paulo">America/Sao_Paulo (BRT)</option>
                    </select>
                </label>

                <label className="space-y-1">
                    <span className="text-fg-muted font-medium">{isEn ? 'No-SL Alert Grace (sec)' : 'Tolerância Sem SL (seg)'}</span>
                    <input
                        type="number"
                        min="0"
                        value={noSlGraceSec}
                        onChange={(e) => setNoSlGraceSec(e.target.value)}
                        placeholder="60"
                        className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-fg"
                    />
                </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-fg cursor-pointer">
                        <input
                            type="checkbox"
                            checked={requireStopLoss}
                            onChange={(e) => setRequireStopLoss(e.target.checked)}
                            className="rounded border-line accent-emerald-500"
                        />
                        <span>{isEn ? 'Alert when open trade has no SL' : 'Alertar posição aberta sem Stop Loss'}</span>
                    </label>

                    <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-fg-subtle">{isEn ? 'Sessions:' : 'Sessões:'}</span>
                        {SESSION_OPTIONS.map((s) => {
                            const active = allowedSessions.includes(s);
                            return (
                                <button
                                    key={s}
                                    type="button"
                                    onClick={() => toggleSession(s)}
                                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border cursor-pointer transition-colors ${
                                        active
                                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                                            : 'border-line bg-surface-2 text-fg-muted'
                                    }`}
                                >
                                    {s}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                >
                    <Save className="h-3.5 w-3.5" />
                    <span>{saving ? (isEn ? 'Saving...' : 'Guardando...') : isEn ? 'Save Guardrails' : 'Guardar Regras'}</span>
                </button>
            </div>

            {statusMsg && (
                <div
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${
                        statusMsg.type === 'ok'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                    }`}
                >
                    {statusMsg.type === 'ok' ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
                    <span>{statusMsg.text}</span>
                </div>
            )}
        </form>
    );
};
