import type { ChartOptions } from 'chart.js';
import type { ChartTheme } from '../../../hooks/useChartTheme';

export const APEX_CHART_COLORS = {
    emerald: '#10b981',
    blue: '#3b82f6',
    violet: '#8b5cf6',
    amber: '#f59e0b',
    rose: '#f43f5e',
    cyan: '#06b6d4',
    slate: '#64748b',
} as const;

export const APEX_SERIES_PALETTE = [
    APEX_CHART_COLORS.emerald,
    APEX_CHART_COLORS.blue,
    APEX_CHART_COLORS.violet,
    APEX_CHART_COLORS.amber,
    APEX_CHART_COLORS.cyan,
    APEX_CHART_COLORS.rose,
    APEX_CHART_COLORS.slate,
];

export interface ApexChartConfigOptions {
    showLegend?: boolean;
    currencyPrefix?: string;
    valueSuffix?: string;
    horizontal?: boolean;
    stacked?: boolean;
}

export function createApexChartOptions<T extends 'line' | 'bar'>(
    ct: ChartTheme,
    opts?: ApexChartConfigOptions,
): ChartOptions<T> {
    const horizontal = Boolean(opts?.horizontal);
    const stacked = Boolean(opts?.stacked);
    const prefix = opts?.currencyPrefix ?? '';
    const suffix = opts?.valueSuffix ?? '';

    const formatNum = (val: unknown) => {
        const n = Number(val);
        if (!Number.isFinite(n)) return `${prefix}0${suffix}`;
        if (Math.abs(n) >= 1000 && prefix) {
            return `${prefix}${(n / 1000).toFixed(1)}k${suffix}`;
        }
        return `${prefix}${n.toLocaleString('pt-PT', { maximumFractionDigits: 2 })}${suffix}`;
    };

    const valueScale = {
        stacked,
        border: { display: false },
        grid: {
            color: ct.grid,
            tickLength: 0,
        },
        ticks: {
            color: ct.tick,
            font: { size: 11 },
            padding: 6,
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
            padding: 6,
        },
    };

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
                    boxWidth: 10,
                    boxHeight: 10,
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
        scales: {
            x: horizontal ? valueScale : categoryScale,
            y: horizontal ? categoryScale : valueScale,
        },
    } as unknown as ChartOptions<T>;
}

export function createApexDoughnutOptions(
    ct: ChartTheme,
    opts?: { cutout?: string; showLegend?: boolean; legendPosition?: 'right' | 'bottom' },
): ChartOptions<'doughnut'> {
    return {
        responsive: true,
        maintainAspectRatio: false,
        cutout: opts?.cutout || '70%',
        plugins: {
            legend: {
                display: opts?.showLegend ?? true,
                position: opts?.legendPosition || 'right',
                labels: {
                    color: ct.label,
                    boxWidth: 10,
                    boxHeight: 10,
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
