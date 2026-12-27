import { lazy, Suspense, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { initPwaManager, hasSeenStandaloneWelcome, isStandaloneMode, markStandaloneWelcomeSeen } from './lib/pwaManager';
import { WebsitePwaPrompt } from './components/pwa/WebsitePwaPrompt';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LocaleRouter } from './context/LocaleContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { GuestRoute } from './components/GuestRoute';
import { AppErrorBoundary } from './components/ui/AppErrorBoundary';
import { resolveStandaloneHomeAction } from './lib/planGate';
import { isKnownSessionFlagSet } from './lib/deviceIdentity';
import {
    AppShellSkeleton,
    StandalonePageSkeleton,
} from './components/ui/Skeleton';

// Core Public Entry Page (only / Landing is eager so zero auth/private bundles load on public visits)
import { Landing } from './pages/Landing';
const Login = lazy(() => import('./pages/Login').then(m => ({ default: m.Login })));
const Register = lazy(() => import('./pages/Register').then(m => ({ default: m.Register })));
const LandingEn = lazy(() => import('./pages/LandingEn').then(m => ({ default: m.LandingEn })));
const SolutionsHubPage = lazy(() => import('./pages/solutions/SolutionsHubPage').then(m => ({ default: m.SolutionsHubPage })));
const SolutionDetailPage = lazy(() => import('./pages/solutions/SolutionDetailPage').then(m => ({ default: m.SolutionDetailPage })));
const ContactPage = lazy(() => import('./pages/solutions/ContactPage').then(m => ({ default: m.ContactPage })));
const SupportedBrokersPage = lazy(() => import('./pages/solutions/SupportedBrokersPage').then(m => ({ default: m.SupportedBrokersPage })));
const UniversityPage = lazy(() => import('./pages/solutions/UniversityPage').then(m => ({ default: m.UniversityPage })));
const TradingBasicsPage = lazy(() => import('./pages/solutions/TradingBasicsPage').then(m => ({ default: m.TradingBasicsPage })));
const FreeToolsPage = lazy(() => import('./pages/solutions/FreeToolsPage').then(m => ({ default: m.FreeToolsPage })));

// Shared QueryClient imported from ./lib/queryClient so AuthContext can clear it on logout/switch.

const ReactQueryDevtoolsLazy = import.meta.env.DEV
    ? lazy(() =>
          import('@tanstack/react-query-devtools').then(m => ({
              default: m.ReactQueryDevtools,
          }))
      )
    : null;

// Lazy Secondary Public & Auth Pages
const VerifyAccount = lazy(() => import('./pages/VerifyAccount').then(m => ({ default: m.VerifyAccount })));
const TwoFactorVerify = lazy(() => import('./pages/TwoFactorVerify').then(m => ({ default: m.TwoFactorVerify })));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword').then(m => ({ default: m.ForgotPassword })));
const AuthCallback = lazy(() => import('./pages/AuthCallback').then(m => ({ default: m.AuthCallback })));
const PwaStandaloneWelcome = lazy(() => import('./components/pwa/PwaStandaloneWelcome'));

// Lazy Legal Pages
const LegalHub = lazy(() => import('./pages/legal/LegalHub').then(m => ({ default: m.LegalHub })));
const Terms = lazy(() => import('./pages/legal/Terms').then(m => ({ default: m.Terms })));
const Privacy = lazy(() => import('./pages/legal/Privacy').then(m => ({ default: m.Privacy })));
const RiskDisclosure = lazy(() => import('./pages/legal/RiskDisclosure').then(m => ({ default: m.RiskDisclosure })));
const RefundPolicy = lazy(() => import('./pages/legal/RefundPolicy').then(m => ({ default: m.RefundPolicy })));
const Cookies = lazy(() => import('./pages/legal/Cookies').then(m => ({ default: m.Cookies })));
const EmailUnsubscribe = lazy(() => import('./pages/EmailUnsubscribe').then(m => ({ default: m.EmailUnsubscribe })));

// Lazy Standalone Protected Pages
const CompleteProfile = lazy(() => import('./pages/CompleteProfile').then(m => ({ default: m.CompleteProfile })));
const Pricing = lazy(() => import('./pages/Pricing').then(m => ({ default: m.Pricing })));
const Checkout = lazy(() => import('./pages/Checkout').then(m => ({ default: m.Checkout })));
const CryptoPaySlip = lazy(() => import('./pages/CryptoPaySlip').then(m => ({ default: m.CryptoPaySlip })));
const RenewalPayment = lazy(() => import('./pages/RenewalPayment').then(m => ({ default: m.RenewalPayment })));
const SubscriptionSuccess = lazy(() =>
    import('./pages/SubscriptionSuccess').then(m => ({ default: m.SubscriptionSuccess }))
);

// Lazy Admin Suite (completely isolated from regular users & public visitors)
const AdminLogin = lazy(() => import('./pages/admin/AdminLogin').then(m => ({ default: m.AdminLogin })));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout').then(m => ({ default: m.AdminLayout })));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const AdminErrors = lazy(() => import('./pages/admin/AdminErrors').then(m => ({ default: m.AdminErrors })));
const AdminMt5Telemetry = lazy(() => import('./pages/admin/AdminMt5Telemetry').then(m => ({ default: m.AdminMt5Telemetry })));
const AdminAnalytics = lazy(() => import('./pages/admin/AdminAnalytics').then(m => ({ default: m.AdminAnalytics })));
const AdminMarketing = lazy(() => import('./pages/admin/AdminMarketing').then(m => ({ default: m.AdminMarketing })));
const AdminMail = lazy(() => import('./pages/admin/AdminMail').then(m => ({ default: m.AdminMail })));
const AdminEmailTemplates = lazy(() => import('./pages/admin/AdminEmailTemplates').then(m => ({ default: m.AdminEmailTemplates })));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers').then(m => ({ default: m.AdminUsers })));
const AdminFinance = lazy(() => import('./pages/admin/AdminFinance').then(m => ({ default: m.AdminFinance })));
const AdminCrm = lazy(() => import('./pages/admin/AdminCrm').then(m => ({ default: m.AdminCrm })));
const AdminCompany = lazy(() => import('./pages/admin/AdminCompany').then(m => ({ default: m.AdminCompany })));
const AdminPlans = lazy(() => import('./pages/admin/AdminPlans').then(m => ({ default: m.AdminPlans })));
const AdminCoupons = lazy(() => import('./pages/admin/AdminCoupons').then(m => ({ default: m.AdminCoupons })));
const AdminLessons = lazy(() => import('./pages/admin/AdminLessons').then(m => ({ default: m.AdminLessons })));
const AdminTech = lazy(() => import('./pages/admin/AdminTech').then(m => ({ default: m.AdminTech })));
const AdminGovernance = lazy(() => import('./pages/admin/AdminGovernance').then(m => ({ default: m.AdminGovernance })));

// Lazy Authenticated Workspace Shell (mounts SocketProvider + AccountProvider + MainLayout ONLY for logged-in workspace)
const AuthenticatedAppShell = lazy(() =>
    import('./layouts/AuthenticatedAppShell').then(m => ({ default: m.AuthenticatedAppShell }))
);

// Lazy Protected Workspace Pages
const Dashboard = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const DashboardEn = lazy(() => import('./pages/DashboardEn').then(m => ({ default: m.DashboardEn })));
const Journal = lazy(() => import('./pages/Journal').then(m => ({ default: m.Journal })));
const TorexAi = lazy(() => import('./pages/TorexAi').then(m => ({ default: m.TorexAi })));
const Payments = lazy(() => import('./pages/Payments').then(m => ({ default: m.Payments })));
const Configuration = lazy(() => import('./pages/Configuration').then(m => ({ default: m.Configuration })));
const Profile = lazy(() => import('./pages/Profile').then(m => ({ default: m.Profile })));
const Trades = lazy(() => import('./pages/Trades').then(m => ({ default: m.Trades })));
const TradeDetails = lazy(() => import('./pages/TradeDetails').then(m => ({ default: m.TradeDetails })));
const EconomicCalendar = lazy(() => import('./pages/EconomicCalendar'));
const Notifications = lazy(() => import('./pages/Notifications').then(m => ({ default: m.Notifications })));
const Network = lazy(() => import('./pages/Network').then(m => ({ default: m.Network })));
const NetworkLessonPlayer = lazy(() =>
    import('./pages/NetworkLessonPlayer').then(m => ({ default: m.NetworkLessonPlayer }))
);
const Reports = lazy(() => import('./pages/Reports').then(m => ({ default: m.Reports })));
const TradingWrapped = lazy(() => import('./pages/TradingWrapped').then(m => ({ default: m.TradingWrapped })));
const Leaderboard = lazy(() => import('./pages/Leaderboard').then(m => ({ default: m.Leaderboard })));

// Lazy Add-Trades Module
const AddTradesLayout = lazy(() => import('./pages/add-trades').then(m => ({ default: m.AddTradesLayout })));
const AddTradesHubPage = lazy(() => import('./pages/add-trades').then(m => ({ default: m.AddTradesHubPage })));
const DerivSyncPage = lazy(() => import('./pages/add-trades').then(m => ({ default: m.DerivSyncPage })));
const Mt5SyncPage = lazy(() => import('./pages/add-trades').then(m => ({ default: m.Mt5SyncPage })));
const Mt5EaSyncPage = lazy(() => import('./pages/add-trades').then(m => ({ default: m.Mt5EaSyncPage })));
const ManualImportPage = lazy(() => import('./pages/add-trades').then(m => ({ default: m.ManualImportPage })));
const ImportHistoryPage = lazy(() => import('./pages/add-trades').then(m => ({ default: m.ImportHistoryPage })));

// Lazy Backtesting & Replay Suite
const BacktestReplaySessionPage = lazy(() =>
    import('./pages/BacktestReplaySessionPage').then(m => ({ default: m.BacktestReplaySessionPage }))
);
const BacktestingLayout = lazy(() => import('./pages/backtesting').then(m => ({ default: m.BacktestingLayout })));
const BacktestingIndexRedirect = lazy(() =>
    import('./pages/backtesting').then(m => ({ default: m.BacktestingIndexRedirect }))
);
const SessionsPage = lazy(() => import('./pages/backtesting').then(m => ({ default: m.SessionsPage })));
const NewSessionPage = lazy(() => import('./pages/backtesting').then(m => ({ default: m.NewSessionPage })));
const SessionDetailPage = lazy(() => import('./pages/backtesting').then(m => ({ default: m.SessionDetailPage })));
const StrategiesPage = lazy(() => import('./pages/backtesting').then(m => ({ default: m.StrategiesPage })));
const BacktestDashboardPage = lazy(() =>
    import('./pages/backtesting').then(m => ({ default: m.BacktestDashboardPage }))
);
const StrategyJournalPage = lazy(() =>
    import('./pages/backtesting').then(m => ({ default: m.StrategyJournalPage }))
);
const HypothesesPage = lazy(() => import('./pages/backtesting').then(m => ({ default: m.HypothesesPage })));

const LegacyReplayRedirect = () => {
    const { sessionId } = useParams<{ sessionId: string }>();
    const location = useLocation();
    return (
        <Navigate
            to={`/backtesting/replay/${sessionId || ''}${location.search}`}
            replace
        />
    );
};

const PublicInstantFallback = () => (
    <div aria-hidden="true" className="min-h-screen bg-[#02040A]" />
);

function HomeEntryRoute({ locale }: { locale?: 'pt' | 'en' }) {
    const navigate = useNavigate();
    const { isAuthenticated, isRestoringSession, isOfflineCachedSession } = useAuth();
    const action = resolveStandaloneHomeAction({
        isStandalone: isStandaloneMode(),
        isAuthenticated,
        isRestoringSession,
        hasCachedOfflineSession: isOfflineCachedSession,
        hasSeenWelcome: hasSeenStandaloneWelcome(),
    });

    if (action === 'REDIRECT_DASHBOARD') {
        return <Navigate to="/dashboard" replace />;
    }
    if (action === 'WAIT_RESTORE') {
        return <AppShellSkeleton />;
    }
    if (action === 'SHOW_WELCOME') {
        return (
            <Suspense fallback={<PublicInstantFallback />}>
                <PwaStandaloneWelcome
                    onContinue={() => {
                        markStandaloneWelcomeSeen();
                        navigate('/login', { replace: true });
                    }}
                />
            </Suspense>
        );
    }
    if (action === 'REDIRECT_LOGIN') {
        return <Navigate to="/login" replace />;
    }

    if (locale === 'en') {
        return (
            <Suspense fallback={<PublicInstantFallback />}>
                <LandingEn />
            </Suspense>
        );
    }
    return <Landing locale={locale} />;
}

function InviteRedirect() {
    const { code } = useParams<{ code: string }>();
    const location = useLocation();
    const cleanCode = (code || '').trim().toUpperCase();
    const params = new URLSearchParams(location.search);
    if (cleanCode && /^[A-Z0-9_-]{4,32}$/.test(cleanCode)) {
        params.set('ref', cleanCode);
    }
    const qs = params.toString();
    return <Navigate to={qs ? `/register?${qs}` : '/register'} replace />;
}

function App() {
    useEffect(() => {
        if (localStorage.getItem('token') || isKnownSessionFlagSet()) {
            void import('./services/syncEngine').then((m) => m.initOfflineSyncEngine(queryClient));
        }
        initPwaManager();
    }, []);

    return (
        <QueryClientProvider client={queryClient}>
            <ThemeProvider>
                <AuthProvider>
                    <LocaleRouter>
                        <AppErrorBoundary>
                        <Routes>
                            {/* Fast Public Marketing Entry (Standalone PWA redirects straight to /dashboard) */}
                            <Route path="/" element={<HomeEntryRoute />} />
                            <Route path="/pt" element={<HomeEntryRoute locale="pt" />} />
                            <Route path="/en" element={<HomeEntryRoute locale="en" />} />

                            {/* Dedicated Bilingual SEO Solution & Contact Pages */}
                            <Route
                                path="/solucoes"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <SolutionsHubPage locale="pt" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/solucoes/:slug"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <SolutionDetailPage locale="pt" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/solutions"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <SolutionsHubPage locale="en" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/solutions/:slug"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <SolutionDetailPage locale="en" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/contato"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <ContactPage locale="pt" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/contact"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <ContactPage locale="en" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/contact-us"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <ContactPage locale="en" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/corretoras"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <SupportedBrokersPage locale="pt" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/brokers"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <SupportedBrokersPage locale="en" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/supported-brokers"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <SupportedBrokersPage locale="en" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/precos"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <Pricing locale="pt" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/universidade"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <UniversityPage locale="pt" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/university"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <UniversityPage locale="en" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/aprender/trading-basico"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <TradingBasicsPage locale="pt" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/learning-items/trading-basic"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <TradingBasicsPage locale="en" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/ferramentas"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <FreeToolsPage locale="pt" />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/free-trading-calculators"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <FreeToolsPage locale="en" />
                                    </Suspense>
                                }
                            />

                            {/* Legal Pages */}
                            <Route
                                path="/legal"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <LegalHub />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/terms"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <Terms />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/privacy"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <Privacy />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/risk-disclosure"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <RiskDisclosure />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/refund-policy"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <RefundPolicy />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/cookies"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <Cookies />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/unsubscribe"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <EmailUnsubscribe />
                                    </Suspense>
                                }
                            />

                            {/* Guest Routes (Redirect to Dashboard if logged in) */}
                            <Route
                                path="/login"
                                element={
                                    <GuestRoute>
                                        <Suspense fallback={<PublicInstantFallback />}>
                                            <Login />
                                        </Suspense>
                                    </GuestRoute>
                                }
                            />
                            <Route
                                path="/register"
                                element={
                                    <GuestRoute>
                                        <Suspense fallback={<PublicInstantFallback />}>
                                            <Register />
                                        </Suspense>
                                    </GuestRoute>
                                }
                            />
                            <Route path="/invite/:code" element={<InviteRedirect />} />
                            <Route path="/pt/invite/:code" element={<InviteRedirect />} />
                            <Route path="/en/invite/:code" element={<InviteRedirect />} />
                            <Route
                                path="/verify-account"
                                element={
                                    <Suspense fallback={<StandalonePageSkeleton />}>
                                        <VerifyAccount />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/forgot-password"
                                element={
                                    <GuestRoute>
                                        <Suspense fallback={<StandalonePageSkeleton />}>
                                            <ForgotPassword />
                                        </Suspense>
                                    </GuestRoute>
                                }
                            />
                            <Route
                                path="/2fa"
                                element={
                                    <GuestRoute>
                                        <Suspense fallback={<StandalonePageSkeleton />}>
                                            <TwoFactorVerify />
                                        </Suspense>
                                    </GuestRoute>
                                }
                            />
                            <Route
                                path="/auth/callback"
                                element={
                                    <Suspense fallback={<StandalonePageSkeleton />}>
                                        <AuthCallback />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/app-welcome"
                                element={
                                    <Suspense fallback={<StandalonePageSkeleton />}>
                                        <PwaStandaloneWelcome />
                                    </Suspense>
                                }
                            />

                            {/* Protected Standalone Routes */}
                            <Route
                                path="/complete-profile"
                                element={
                                    <ProtectedRoute>
                                        <Suspense fallback={<StandalonePageSkeleton />}>
                                            <CompleteProfile />
                                        </Suspense>
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/pricing"
                                element={
                                    <Suspense fallback={<PublicInstantFallback />}>
                                        <Pricing />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/checkout"
                                element={
                                    <ProtectedRoute>
                                        <Suspense fallback={<StandalonePageSkeleton />}>
                                            <Checkout />
                                        </Suspense>
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/pay/crypto/:reference"
                                element={
                                    <Suspense fallback={<StandalonePageSkeleton />}>
                                        <CryptoPaySlip />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/subscription/payment/:token"
                                element={
                                    <Suspense fallback={<StandalonePageSkeleton />}>
                                        <RenewalPayment />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/subscription/success"
                                element={
                                    <ProtectedRoute>
                                        <Suspense fallback={<StandalonePageSkeleton />}>
                                            <SubscriptionSuccess />
                                        </Suspense>
                                    </ProtectedRoute>
                                }
                            />

                            {/* Admin Routes */}
                            <Route
                                path="/admin"
                                element={
                                    <Suspense fallback={<StandalonePageSkeleton />}>
                                        <AdminLogin />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/admin/login"
                                element={
                                    <Suspense fallback={<StandalonePageSkeleton />}>
                                        <AdminLogin />
                                    </Suspense>
                                }
                            />
                            <Route
                                element={
                                    <Suspense fallback={<StandalonePageSkeleton />}>
                                        <AdminLayout />
                                    </Suspense>
                                }
                            >
                                <Route path="/admin/dashboard" element={<AdminDashboard />} />
                                <Route path="/admin/errors" element={<AdminErrors />} />
                                <Route path="/admin/mt5-telemetry" element={<AdminMt5Telemetry />} />
                                <Route path="/admin/marketing" element={<AdminMarketing />} />
                                <Route path="/admin/analytics" element={<AdminAnalytics />} />
                                <Route path="/admin/mail" element={<AdminMail />} />
                                <Route path="/admin/email-templates" element={<AdminEmailTemplates />} />
                                <Route path="/admin/lessons" element={<AdminLessons />} />
                                <Route path="/admin/users" element={<AdminUsers />} />
                                <Route path="/admin/crm" element={<AdminCrm />} />
                                <Route path="/admin/finance" element={<AdminFinance />} />
                                <Route path="/admin/plans" element={<AdminPlans />} />
                                <Route path="/admin/coupons" element={<AdminCoupons />} />
                                <Route path="/admin/company" element={<AdminCompany />} />
                                <Route path="/admin/tech" element={<AdminTech />} />
                                <Route path="/admin/governance" element={<AdminGovernance />} />
                                <Route path="/admin/calendar" element={<Navigate to="/admin/dashboard" replace />} />
                                <Route path="/admin/*" element={<Navigate to="/admin/dashboard" replace />} />
                            </Route>

                            {/* Protected App Routes (With Sidebar/Header + Smooth Route Skeletons) */}
                            <Route
                                element={
                                    <ProtectedRoute>
                                        <Suspense fallback={<AppShellSkeleton />}>
                                            <AuthenticatedAppShell />
                                        </Suspense>
                                    </ProtectedRoute>
                                }
                            >
                                <Route path="/dashboard" element={<Dashboard />} />
                                <Route path="/dashboard-en" element={<DashboardEn />} />
                                <Route path="/torex-ai/:sessionId?" element={<TorexAi />} />
                                <Route path="/profile" element={<Profile />} />
                                <Route path="/journal" element={<Journal />} />
                                <Route path="/leaderboard" element={<Leaderboard />} />
                                <Route path="/payments" element={<Payments />} />
                                <Route path="/configuration" element={<Configuration />} />
                                <Route path="/network" element={<Network />} />
                                <Route path="/network/watch/:lessonId" element={<NetworkLessonPlayer />} />
                                <Route path="/add-trades" element={<AddTradesLayout />}>
                                    <Route index element={<AddTradesHubPage />} />
                                    <Route path="deriv-sync" element={<DerivSyncPage />} />
                                    <Route path="deriv" element={<Navigate to="/add-trades/deriv-sync" replace />} />
                                    <Route path="mt5-sync" element={<Mt5SyncPage />} />
                                    <Route path="mt5" element={<Navigate to="/add-trades/mt5-sync" replace />} />
                                    <Route path="mt5-ea" element={<Mt5EaSyncPage />} />
                                    <Route path="ea-sync" element={<Navigate to="/add-trades/mt5-ea" replace />} />
                                    <Route path="import" element={<ManualImportPage />} />
                                    <Route path="file-import" element={<Navigate to="/add-trades/import" replace />} />
                                    <Route path="manual" element={<Navigate to="/add-trades/import" replace />} />
                                    <Route path="history" element={<ImportHistoryPage />} />
                                    <Route path="*" element={<Navigate to="/add-trades" replace />} />
                                </Route>
                                <Route path="/emotional" element={<Navigate to="/journal" replace />} />
                                <Route path="/emotional/share" element={<Navigate to="/journal" replace />} />
                                <Route path="/calendar" element={<EconomicCalendar />} />
                                <Route path="/notifications" element={<Notifications />} />
                                <Route path="/reports" element={<Reports />} />
                                <Route path="/wrapped" element={<TradingWrapped />} />
                                <Route path="/wrapped/:year" element={<TradingWrapped />} />
                                <Route path="/trades" element={<Trades />} />
                                <Route path="/trades/:id" element={<TradeDetails />} />
                                {/* Backtesting: hub pages share a layout; the replay terminal is full-width */}
                                <Route path="/backtest" element={<Navigate to="/backtesting/sessions" replace />} />
                                <Route path="/backtest/replay/:sessionId" element={<LegacyReplayRedirect />} />
                                <Route path="/backtesting/replay/:sessionId" element={<BacktestReplaySessionPage />} />
                                <Route path="/backtesting" element={<BacktestingLayout />}>
                                    <Route index element={<BacktestingIndexRedirect />} />
                                    <Route path="sessions" element={<SessionsPage />} />
                                    <Route path="sessions/new" element={<NewSessionPage />} />
                                    <Route path="sessions/:sessionId" element={<SessionDetailPage />} />
                                    <Route path="strategies" element={<StrategiesPage />} />
                                    <Route path="analytics" element={<BacktestDashboardPage />} />
                                    <Route path="dashboard" element={<Navigate to="/backtesting/analytics" replace />} />
                                    <Route path="journal" element={<StrategyJournalPage />} />
                                    <Route path="hypotheses" element={<HypothesesPage />} />
                                    <Route path="*" element={<Navigate to="/backtesting/sessions" replace />} />
                                </Route>
                            </Route>

                            {/* Fallback */}
                            <Route path="*" element={<Navigate to="/dashboard" replace />} />
                        </Routes>
                        </AppErrorBoundary>
                        <PwaRuntimeBridge />
                        <DevtoolsMount />
                    </LocaleRouter>
                </AuthProvider>
            </ThemeProvider>
        </QueryClientProvider>
    );
}

function PwaRuntimeBridge() {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const { isAuthenticated, isRestoringSession, isOfflineCachedSession, user } = useAuth();
    const [showStandaloneWelcome, setShowStandaloneWelcome] = useState<boolean>(
        () =>
            isStandaloneMode() &&
            !hasSeenStandaloneWelcome() &&
            !localStorage.getItem('token') &&
            !isKnownSessionFlagSet(),
    );

    useEffect(() => {
        if (!isStandaloneMode() || isRestoringSession) return;
        const lower = pathname.toLowerCase();

        if ((isAuthenticated || isOfflineCachedSession) && user?.emailVerified !== false) {
            markStandaloneWelcomeSeen();
            setShowStandaloneWelcome(false);
            if (
                lower === '/' ||
                lower === '/pt' ||
                lower === '/en' ||
                lower === '/app-welcome' ||
                lower === '/login'
            ) {
                navigate('/dashboard', { replace: true });
            }
            return;
        }

        if (!isAuthenticated && hasSeenStandaloneWelcome() && (lower === '/' || lower === '/pt' || lower === '/en')) {
            navigate('/login', { replace: true });
        }
    }, [isAuthenticated, isRestoringSession, isOfflineCachedSession, user?.emailVerified, pathname, navigate]);

    useEffect(() => {
        if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
        const onMessage = (event: MessageEvent) => {
            if (event.data?.type === 'TOREX_PUSH_NAVIGATE' && typeof event.data.url === 'string') {
                const targetUrl = event.data.url.startsWith('/') ? event.data.url : '/dashboard';
                navigate(targetUrl);
            }
        };
        navigator.serviceWorker.addEventListener('message', onMessage);
        return () => navigator.serviceWorker.removeEventListener('message', onMessage);
    }, [navigate]);

    const lower = pathname.toLowerCase();
    const isExcluded =
        lower.startsWith('/admin') ||
        lower === '/app-welcome' ||
        lower === '/verify-account' ||
        lower === '/' ||
        lower === '/pt' ||
        lower === '/en';

    return (
        <>
            {!isExcluded && !isRestoringSession && !isAuthenticated && showStandaloneWelcome && (
                <Suspense fallback={null}>
                    <PwaStandaloneWelcome onContinue={() => setShowStandaloneWelcome(false)} />
                </Suspense>
            )}
            <WebsitePwaPrompt />
        </>
    );
}

function DevtoolsMount() {
    const { pathname } = useLocation();
    if (
        !ReactQueryDevtoolsLazy ||
        pathname.startsWith('/backtesting/replay') ||
        pathname.startsWith('/wrapped')
    ) {
        return null;
    }
    return (
        <Suspense fallback={null}>
            <ReactQueryDevtoolsLazy initialIsOpen={false} />
        </Suspense>
    );
}

export default App;
