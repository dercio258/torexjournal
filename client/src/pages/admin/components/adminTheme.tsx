import React, { createContext, useContext, useMemo, useState } from 'react';
import type { ChartTheme } from '../../../hooks/useChartTheme';

export type AdminThemeMode = 'light' | 'dark';

const ADMIN_THEME_KEY = 'torex_admin_theme';

interface AdminThemeContextValue {
    adminTheme: AdminThemeMode;
    toggleAdminTheme: () => void;
    setAdminTheme: (mode: AdminThemeMode) => void;
}

const AdminThemeContext = createContext<AdminThemeContextValue>({
    adminTheme: 'light',
    toggleAdminTheme: () => {},
    setAdminTheme: () => {},
});

export const AdminThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [adminTheme, setAdminThemeState] = useState<AdminThemeMode>(() => {
        try {
            const saved = localStorage.getItem(ADMIN_THEME_KEY);
            if (saved === 'dark' || saved === 'light') return saved;
        } catch {
            // ignore storage failure
        }
        return 'light';
    });

    const setAdminTheme = (mode: AdminThemeMode) => {
        setAdminThemeState(mode);
        try {
            localStorage.setItem(ADMIN_THEME_KEY, mode);
        } catch {
            // ignore storage failure
        }
    };

    const toggleAdminTheme = () => {
        setAdminTheme(adminTheme === 'dark' ? 'light' : 'dark');
    };

    return (
        <AdminThemeContext.Provider value={{ adminTheme, toggleAdminTheme, setAdminTheme }}>
            {children}
        </AdminThemeContext.Provider>
    );
};

export const useAdminTheme = () => useContext(AdminThemeContext);

export const useAdminChartTheme = (): ChartTheme => {
    const { adminTheme } = useAdminTheme();
    const isDark = adminTheme === 'dark';

    return useMemo<ChartTheme>(() => {
        if (isDark) {
            return {
                tick: 'rgba(156, 163, 175, 0.9)',
                label: 'rgba(209, 213, 219, 0.95)',
                grid: 'rgba(255, 255, 255, 0.06)',
                gridStrong: 'rgba(255, 255, 255, 0.12)',
                tooltipBg: 'rgba(17, 19, 25, 0.96)',
                tooltipBorder: 'rgba(255, 255, 255, 0.12)',
                tooltipTitle: '#f3f4f6',
                tooltipBody: '#cbd5e1',
                background: '#111319',
                pos: '#10b981',
                neg: '#f43f5e',
                posWash: 'rgba(16, 185, 129, 0.14)',
                negWash: 'rgba(244, 63, 94, 0.14)',
                series1: '#1570ef',
                isDark: true,
            };
        }

        return {
            tick: '#64748b',
            label: '#475569',
            grid: 'rgba(15, 23, 42, 0.06)',
            gridStrong: 'rgba(15, 23, 42, 0.12)',
            tooltipBg: 'rgba(255, 255, 255, 0.98)',
            tooltipBorder: 'rgba(226, 232, 240, 1)',
            tooltipTitle: '#09090b',
            tooltipBody: '#475569',
            background: '#ffffff',
            pos: '#0d8a3f',
            neg: '#e11d2e',
            posWash: 'rgba(13, 138, 63, 0.12)',
            negWash: 'rgba(225, 29, 46, 0.12)',
            series1: '#1570ef',
            isDark: false,
        };
    }, [isDark]);
};
