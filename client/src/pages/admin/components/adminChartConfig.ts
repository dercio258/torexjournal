import type { ChartOptions } from 'chart.js';
import type { ChartTheme } from '../../../hooks/useChartTheme';

export const APEX_CHART_COLORS = {
    forest: '#0d8a3f',
    emerald: '#10b981',
    teal: '#0d9488',
    royalBlue: '#1570ef',
    blue: '#3b82f6',
    purple: '#9333ea',
    violet: '#8b5cf6',
    amber: '#f59e0b',
    crimson: '#e11d2e',
    rose: '#f43f5e',
    cyan: '#06b6d4',
    slate: '#64748b',
} as const;

export const APEX_SERIES_PALETTE = [
    APEX_CHART_COLORS.forest,
    APEX_CHART_COLORS.teal,
    APEX_CHART_COLORS.royalBlue,
    APEX_CHART_COLORS.amber,
    APEX_CHART_COLORS.purple,
    APEX_CHART_COLORS.crimson,
    APEX_CHART_COLORS.slate,
];

export interface ApexChartConfigOptions {
    showLegend?: boolean;
    currencyPrefix?: string;
    valueSuffix?: string;
    horizontal?: boolean;
    stacked?: boolean;
    dualAxis?: boolean;
    rightAxisSuffix?: string;
}

export function createApexChartOptions<T extends 'line' | 'bar'>(
    ct: ChartTheme,
    opts?: ApexChartConfigOptions,
): ChartOptions<T> {
    const horizontal = Boolean(opts?.horizontal);
    const stacked = Boolean(opts?.stacked);
    const prefix = opts?.currencyPrefix ?? '';
    const suffix = opts?.valueSuffix ?? '';

    const formatNum = (val: unknown, customPrefix = prefix, customSuffix = suffix) => {
        const n = Number(val);
        if (!Number.isFinite(n)) return `${customPrefix}0${customSuffix}`;
        if (Math.abs(n) >= 1000 && customPrefix) {
            return `${customPrefix}${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k${customSuffix}`;
        }
        return `${customPrefix}${n.toLocaleString('pt-PT', { maximumFractionDigits: 2 })}${customSuffix}`;
    };

    const valueScale = {
        stacked,
        border: { display: false, dash: [4, 4] },
        grid: {
            color: ct.grid,
            tickLength: 0,
        },
        ticks: {
            color: ct.tick,
            font: { size: 11 },
            padding: 8,
            callback: (val: string | number) => formatNum(val),
        },
    };

    const categoryScale = {
        stacked,
        border: { display: false },
        grid: { display: false },
        ticks: {
            color: ct.tick,
            font: { size: 11 },
            padding: 8,
            maxRotation: 0,
        },
    };

    const scales: Record<string, any> = {
        x: horizontal ? valueScale : categoryScale,
        y: horizontal ? categoryScale : valueScale,
    };

    if (opts?.dualAxis && !horizontal) {
        const rSuffix = opts.rightAxisSuffix ?? '%';
        scales.y1 = {
            position: 'right' as const,
            border: { display: false },
            grid: { drawOnChartArea: false },
            ticks: {
                color: ct.tick,
                font: { size: 11 },
                padding: 8,
                callback: (val: string | number) => `${Number(val).toFixed(0)}${rSuffix}`,
            },
        };
    }

    return {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: horizontal ? 'y' : 'x',
        interaction: {
            mode: 'index',
            intersect: false,
        },
        plugins: {
            legend: {
                display: Boolean(opts?.showLegend),
                position: 'top',
                align: 'end',
                labels: {
                    color: ct.label,
                    boxWidth: 8,
                    boxHeight: 8,
                    usePointStyle: true,
                    pointStyle: 'circle',
                    padding: 14,
                    font: { size: 11, weight: 600 },
                },
            },
            tooltip: {
                backgroundColor: ct.tooltipBg,
                titleColor: ct.tooltipTitle,
                bodyColor: ct.tooltipBody,
                borderColor: ct.tooltipBorder,
                borderWidth: 1,
                cornerRadius: 10,
                padding: 10,
                displayColors: true,
                boxPadding: 4,
            },
        },
        scales,
    } as unknown as ChartOptions<T>;
}

export function createApexDoughnutOptions(
    ct: ChartTheme,
    opts?: { cutout?: string; showLegend?: boolean; legendPosition?: 'right' | 'bottom' },
): ChartOptions<'doughnut'> {
    return {
        responsive: true,
        maintainAspectRatio: false,
        cutout: opts?.cutout || '68%',
        plugins: {
            legend: {
                display: opts?.showLegend ?? true,
                position: opts?.legendPosition || 'right',
                labels: {
                    color: ct.label,
                    boxWidth: 8,
                    boxHeight: 8,
                    usePointStyle: true,
                    pointStyle: 'circle',
                    padding: 12,
                    font: { size: 11 },
                },
            },
            tooltip: {
                backgroundColor: ct.tooltipBg,
                titleColor: ct.tooltipTitle,
                bodyColor: ct.tooltipBody,
                borderColor: ct.tooltipBorder,
                borderWidth: 1,
                cornerRadius: 10,
                padding: 10,
                displayColors: true,
            },
        },
    };
}

export function createApexBubbleOptions(
    ct: ChartTheme,
    opts?: { xPrefix?: string; ySuffix?: string },
): ChartOptions<'bubble'> {
    const xPrefix = opts?.xPrefix ?? '';
    const ySuffix = opts?.ySuffix ?? '%';
    return {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: ct.tooltipBg,
                titleColor: ct.tooltipTitle,
                bodyColor: ct.tooltipBody,
                borderColor: ct.tooltipBorder,
                borderWidth: 1,
                cornerRadius: 10,
                padding: 10,
                callbacks: {
                    label: (ctx: any) => {
                        const raw = ctx.raw || {};
                        const label = raw.label || ctx.dataset?.label || 'Canal';
                        return `${label}: ${raw.x} sessões · ${Number(raw.y || 0).toFixed(1)}% conv · ${raw.signups ?? 0} reg.`;
                    },
                },
            },
        },
        scales: {
            x: {
                beginAtZero: true,
                border: { display: false },
                grid: { color: ct.grid },
                ticks: {
                    color: ct.tick,
                    font: { size: 11 },
                    callback: (v: string | number) => `${xPrefix}${v}`,
                },
            },
            y: {
                beginAtZero: true,
                border: { display: false },
                grid: { color: ct.grid },
                ticks: {
                    color: ct.tick,
                    font: { size: 11 },
                    callback: (v: string | number) => `${v}${ySuffix}`,
                },
            },
        },
    } as unknown as ChartOptions<'bubble'>;
}
