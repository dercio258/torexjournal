import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '../ui/Logo';
import { useLocale } from '../../context/LocaleContext';
import { cn } from '../../lib/cn';

export interface AuthCardTab {
    label: string;
    to: string;
    active: boolean;
}

interface AuthCardProps {
    title: string;
    description?: React.ReactNode;
    /** Header visual. Defaults to the brand mark. */
    icon?: React.ReactNode;
    /** Optional content placed immediately after the header logo/icon. */
    afterLogo?: React.ReactNode;
    /** Optional compact bar rendered at the top of the card (replaces centered header logo). */
    topBar?: React.ReactNode;
    /** Optional segmented navigation tabs (e.g. Sign in / Create account). */
    tabs?: AuthCardTab[];
    /** Optional badge/pill shown above the card title. */
    badge?: React.ReactNode;
    /** Optional trust/security line rendered subtly at the bottom of the card. */
    securityNote?: React.ReactNode;
    /** Optional "back" link shown above the header. */
    back?: { to: string; label: string };
    children: React.ReactNode;
    /** Content under the card body (e.g. "Já tem conta?"). */
    footer?: React.ReactNode;
    /** Terms/privacy note under the card. Hide when the form has its own consent checkbox. */
    showLegalNote?: boolean;
}

/** Icon-in-a-tile used for secondary auth steps (recovery, 2FA). */
export const AuthIcon = ({ children }: { children: React.ReactNode }) => (
    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-accent/30 bg-accent/10 text-accent-fg">
        {children}
    </div>
);

export const AuthCard = ({
    title,
    description,
    icon,
    afterLogo,
    topBar,
    tabs,
    badge,
    securityNote,
    back,
    children,
    footer,
    showLegalNote = true,
}: AuthCardProps) => {
    const { locale } = useLocale();
    const isEn = locale === 'en';
    const compactHeader = Boolean(topBar || tabs);

    return (
        <>
            <section
                aria-labelledby="auth-card-title"
                className="relative overflow-hidden rounded-panel border border-line bg-raised/90 p-6 shadow-panel backdrop-blur-2xl sm:p-8"
            >
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent"
                />
                <div
                    aria-hidden
                    className="pointer-events-none absolute -inset-0.5 -z-10 rounded-panel bg-gradient-to-b from-accent/25 to-teal-500/5 opacity-60 blur-sm"
                />

                {topBar && <div className="mb-5">{topBar}</div>}

                {tabs && tabs.length > 0 && (
                    <nav
                        aria-label={isEn ? 'Authentication mode' : 'Modo de autenticação'}
                        className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-line bg-canvas/75 p-1"
                    >
                        {tabs.map((tab) => (
                            <Link
                                key={tab.to}
                                to={tab.to}
                                aria-current={tab.active ? 'page' : undefined}
                                className={cn(
                                    'flex h-9 items-center justify-center rounded-lg text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:text-sm',
                                    tab.active
                                        ? 'border border-line-strong/60 bg-surface-2 text-fg shadow-sm'
                                        : 'border border-transparent text-fg-muted hover:text-fg'
                                )}
                            >
                                {tab.label}
                            </Link>
                        ))}
                    </nav>
                )}

                {back && (
                    <Link
                        to={back.to}
                        className="mb-6 inline-flex items-center gap-2 rounded text-xs font-semibold text-fg-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                    >
                        <ArrowLeft size={14} aria-hidden /> {back.label}
                    </Link>
                )}

                <header
                    className={cn(
                        'flex flex-col items-center text-center',
                        compactHeader ? 'mb-6' : 'mb-8'
                    )}
                >
                    {!topBar && (
                        <div className={afterLogo ? 'mb-3' : 'mb-4'}>
                            {icon ?? <Logo withWordmark={false} size="md" />}
                        </div>
                    )}
                    {!topBar && afterLogo && <div className="mb-4">{afterLogo}</div>}
                    {badge && <div className="mb-3">{badge}</div>}
                    <h1
                        id="auth-card-title"
                        className="text-2xl font-extrabold tracking-tight text-fg"
                    >
                        {title}
                    </h1>
                    {description && (
                        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-fg-muted">
                            {description}
                        </p>
                    )}
                </header>

                {children}

                {securityNote && (
                    <div className="mt-5 flex items-center justify-center gap-2 border-t border-line/70 pt-4 text-[11px] font-medium text-fg-subtle">
                        {securityNote}
                    </div>
                )}

                {footer && (
                    <div
                        className={cn(
                            'text-center text-sm text-fg-muted',
                            securityNote ? 'mt-4' : 'mt-6'
                        )}
                    >
                        {footer}
                    </div>
                )}
            </section>

            {showLegalNote && (
                <p className="mt-6 text-center text-xs leading-relaxed text-fg-subtle">
                    {isEn ? (
                        <>
                            By continuing, you agree to the{' '}
                            <Link to="/terms" className="underline-offset-2 hover:text-fg-muted hover:underline">
                                Terms of Service
                            </Link>{' '}
                            and{' '}
                            <Link to="/privacy" className="underline-offset-2 hover:text-fg-muted hover:underline">
                                Privacy Policy
                            </Link>{' '}
                            of TOREX JOURNAL.
                        </>
                    ) : (
                        <>
                            Ao continuar, você concorda com os{' '}
                            <Link to="/terms" className="underline-offset-2 hover:text-fg-muted hover:underline">
                                Termos de Uso
                            </Link>{' '}
                            e a{' '}
                            <Link to="/privacy" className="underline-offset-2 hover:text-fg-muted hover:underline">
                                Política de Privacidade
                            </Link>{' '}
                            do TOREX JOURNAL.
                        </>
                    )}
                </p>
            )}
        </>
    );
};
