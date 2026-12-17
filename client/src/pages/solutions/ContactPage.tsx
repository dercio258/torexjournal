import { useState, type FormEvent } from 'react';
import {
    ArrowRight,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    CreditCard,
    Globe2,
    HelpCircle,
    Layers,
    Mail,
    MapPin,
    Send,
    ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../api';
import { usePageSeo } from '../../lib/seo';
import { buttonVariants } from '../../components/ui/Button';
import { SolutionPublicLayout } from './SolutionPublicLayout';
import { TOREX_COMPANY_INFO } from './solutionsData';

export const ContactPage = ({ locale = 'pt' }: { locale?: 'pt' | 'en' }) => {
    const isEn = locale === 'en';
    const [copied, setCopied] = useState(false);

    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [topic, setTopic] = useState(
        isEn ? 'Technical & MT5 / Deriv Sync' : 'Suporte Técnico & Sync MT5/Deriv'
    );
    const [message, setMessage] = useState('');
    const [formError, setFormError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    usePageSeo({
        title: isEn
            ? 'Contact Us & Global Support — Torex Journal (Maputo & Worldwide)'
            : 'Contacto & Suporte Global — Torex Journal',
        description: isEn
            ? 'Contact Torex Journal support at info@torexjournal.com for MT5/Deriv sync help, billing, 7-day refunds, broker requests, and partnerships.'
            : 'Fale com o suporte do Torex Journal em info@torexjournal.com para conexão MT5/Deriv, faturas, reembolso 7 dias, novas corretoras e parcerias.',
        keywords: isEn
            ? 'contact torex journal, trading journal support, request mt5 broker, maputo mozambique fintech, info@torexjournal.com'
            : 'contacto torex journal, suporte diario de trading, solicitar corretora mt5, torex journal mocambique, info@torexjournal.com',
        lang: locale,
        canonicalPath: isEn ? '/contact' : '/contato',
        ptPath: '/contato',
        enPath: '/contact',
        structuredData: {
            '@context': 'https://schema.org',
            '@type': 'ContactPage',
            name: isEn ? 'Contact Torex Journal' : 'Contacto Torex Journal',
            url: `https://torexjournal.com${isEn ? '/contact' : '/contato'}`,
            mainEntity: {
                '@type': 'Organization',
                name: 'Torex Journal',
                email: TOREX_COMPANY_INFO.email,
                url: 'https://torexjournal.com/',
                address: {
                    '@type': 'PostalAddress',
                    addressLocality: 'Maputo',
                    addressRegion: 'Maputo',
                    addressCountry: 'MZ',
                },
                areaServed: 'Worldwide',
                contactPoint: {
                    '@type': 'ContactPoint',
                    contactType: 'customer support',
                    email: TOREX_COMPANY_INFO.email,
                    availableLanguage: ['Portuguese', 'English'],
                },
            },
        },
    });

    const copyEmail = () => {
        navigator.clipboard?.writeText(TOREX_COMPANY_INFO.email);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
    };

    const topics = isEn
        ? [
              'Technical & MT5 / Deriv Sync',
              'Subscriptions, Invoices & 7-Day Refund',
              'Request a Broker / Prop Firm Server',
              'Torex AI & Backtesting Lab',
              'Privacy / GDPR / Account Erasure',
              'Prop Firm & Educator Partnerships',
          ]
        : [
              'Suporte Técnico & Sync MT5/Deriv',
              'Assinaturas, Faturas & Reembolso 7 Dias',
              'Solicitar Corretora ou Prop Firm',
              'Torex AI & Laboratório Backtesting',
              'Privacidade / LGPD / Exclusão de Conta',
              'Parcerias com Mentores & Prop Firms',
          ];

    const buildMailtoHref = () => {
        const subject = encodeURIComponent(`[Torex Support] ${topic} — ${name || 'Trader'}`);
        const body = encodeURIComponent(
            `Nome / Name: ${name}\nE-mail: ${email}\nAssunto / Topic: ${topic}\n\nMensagem / Message:\n${message}`
        );
        return `mailto:${TOREX_COMPANY_INFO.email}?subject=${subject}&body=${body}`;
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim() || !email.includes('@') || message.trim().length < 10) {
            setFormError(
                isEn
                    ? 'Please enter your name, a valid email, and at least 10 characters in your message.'
                    : 'Preencha o seu nome, um e-mail válido e uma mensagem com pelo menos 10 caracteres.'
            );
            return;
        }
        setFormError(null);
        setSubmitting(true);
        try {
            await api.post('/public/contact', {
                name: name.trim(),
                email: email.trim(),
                topic,
                message: message.trim(),
                locale,
            });
            setSubmitted(true);
        } catch (err: any) {
            // Still allow mailto fallback if backend submission fails
            setFormError(
                err?.response?.data?.message ||
                    (isEn
                        ? 'Could not deliver directly right now. Use the email button below or try again.'
                        : 'Não foi possível enviar diretamente agora. Tente novamente ou envie pelo cliente de e-mail.'),
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <SolutionPublicLayout
            locale={locale}
            breadcrumbs={[{ label: isEn ? 'Contact Us' : 'Contacto & Suporte' }]}
        >
            <header className="max-w-3xl space-y-4 pb-10">
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
                    {isEn ? 'Global Presence & Human Support' : 'Presença Global & Suporte Real'}
                </span>
                <h1 className="text-3xl font-extrabold tracking-tight text-fg sm:text-5xl">
                    {isEn
                        ? 'Get in touch with the Torex Journal team'
                        : 'Fale diretamente com a equipe Torex Journal'}
                </h1>
                <p className="text-base leading-relaxed text-fg-muted sm:text-lg">
                    {isEn
                        ? 'Headquartered in Maputo, Mozambique, serving FX, Commodities, Synthetics, Crypto, and Prop Firm traders worldwide in English and Portuguese.'
                        : 'Sede em Maputo, Moçambique, atendendo traders de Forex, Ouro, Sintéticos, Cripto e Mesas Proprietárias em todo o mundo em Português e Inglês.'}
                </p>
            </header>

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                {/* Left: Interactive Contact Form */}
                <section className="lg:col-span-7 rounded-3xl border border-line bg-surface/90 p-6 sm:p-8 shadow-panel">
                    {submitted ? (
                        <div className="space-y-5 py-6">
                            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-400">
                                <CheckCircle2 size={24} aria-hidden />
                            </div>
                            <h2 className="text-2xl font-bold text-fg">
                                {isEn
                                    ? 'Message delivered to Torex Support'
                                    : 'Mensagem recebida pelo Suporte Torex'}
                            </h2>
                            <p className="text-sm leading-relaxed text-fg-muted">
                                {isEn
                                    ? `Our team received your request and will reply to ${email}. You can also send a copy directly via your mail app.`
                                    : `Nossa equipa recebeu a sua solicitação e responderá para ${email}. Se desejar, também pode enviar uma cópia via aplicativo de e-mail.`}
                            </p>
                            <div className="flex flex-wrap gap-3 pt-2">
                                <a
                                    href={buildMailtoHref()}
                                    className={buttonVariants({ variant: 'brand', pill: true, size: 'lg' })}
                                >
                                    <Send size={15} aria-hidden />
                                    <span>
                                        {isEn ? 'Open Email Client & Send' : 'Abrir E-mail & Enviar Agora'}
                                    </span>
                                </a>
                                <button
                                    type="button"
                                    onClick={() => setSubmitted(false)}
                                    className={buttonVariants({ variant: 'outline', pill: true, size: 'lg' })}
                                >
                                    {isEn ? 'Edit Message' : 'Editar Mensagem'}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-5">
                            <div>
                                <h2 className="text-xl font-bold text-fg">
                                    {isEn ? 'Send us a structured request' : 'Envie uma mensagem para a nossa equipe'}
                                </h2>
                                <p className="mt-1 text-xs text-fg-muted">
                                    {isEn
                                        ? 'Typical response time: under 24 business hours (Monday–Saturday).'
                                        : 'Tempo médio de resposta: menos de 24 horas úteis (Segunda a Sábado).'}
                                </p>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <label className="block space-y-1.5">
                                    <span className="text-xs font-semibold text-fg">
                                        {isEn ? 'Full Name' : 'Nome Completo'}
                                    </span>
                                    <input
                                        type="text"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder={isEn ? 'e.g. Alex Silva' : 'Ex.: Carlos Cossa'}
                                        className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-subtle focus:border-emerald-500 focus:outline-none"
                                    />
                                </label>
                                <label className="block space-y-1.5">
                                    <span className="text-xs font-semibold text-fg">
                                        {isEn ? 'Account Email' : 'E-mail de Contacto'}
                                    </span>
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="trader@exemplo.com"
                                        className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-subtle focus:border-emerald-500 focus:outline-none"
                                    />
                                </label>
                            </div>

                            <label className="block space-y-1.5">
                                <span className="text-xs font-semibold text-fg">
                                    {isEn ? 'Topic / Department' : 'Assunto / Departamento'}
                                </span>
                                <select
                                    value={topic}
                                    onChange={(e) => setTopic(e.target.value)}
                                    className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-fg focus:border-emerald-500 focus:outline-none"
                                >
                                    {topics.map((t) => (
                                        <option key={t} value={t}>
                                            {t}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="block space-y-1.5">
                                <span className="text-xs font-semibold text-fg">
                                    {isEn ? 'How can we help?' : 'Como podemos ajudar?'}
                                </span>
                                <textarea
                                    rows={5}
                                    value={message}
                                    onChange={(e) => setMessage(e.target.value)}
                                    placeholder={
                                        isEn
                                            ? 'Include broker server name, payment reference, or question details...'
                                            : 'Informe o nome do servidor MT5, referência de pagamento ou detalhes da sua dúvida...'
                                    }
                                    className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-subtle focus:border-emerald-500 focus:outline-none"
                                />
                            </label>

                            {formError && (
                                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300">
                                    {formError}
                                </p>
                            )}

                            <button
                                type="submit"
                                disabled={submitting}
                                className={buttonVariants({
                                    variant: 'brand',
                                    pill: true,
                                    size: 'lg',
                                    className: 'w-full sm:w-auto cursor-pointer disabled:opacity-60',
                                })}
                            >
                                <Send size={15} aria-hidden />
                                <span>
                                    {submitting
                                        ? isEn
                                            ? 'Sending...'
                                            : 'A enviar...'
                                        : isEn
                                          ? 'Send Message'
                                          : 'Enviar Mensagem'}
                                </span>
                            </button>
                        </form>
                    )}
                </section>

                {/* Right: Direct Channels & Quick Help Links */}
                <div className="lg:col-span-5 space-y-6">
                    <section className="rounded-3xl border border-line bg-surface/90 p-6 space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                                <Mail size={20} />
                            </div>
                            <div>
                                <h2 className="text-lg font-bold text-fg">
                                    {isEn ? 'Direct Email Desk' : 'Canal Direto por E-mail'}
                                </h2>
                                <span className="text-xs text-fg-subtle">
                                    {isEn ? TOREX_COMPANY_INFO.supportHours.en : TOREX_COMPANY_INFO.supportHours.pt}
                                </span>
                            </div>
                        </div>

                        <div className="rounded-2xl border border-line bg-canvas-subtle p-3.5 flex flex-wrap items-center justify-between gap-3">
                            <span className="font-mono text-xs sm:text-sm font-bold text-fg">
                                {TOREX_COMPANY_INFO.email}
                            </span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={copyEmail}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-fg-muted hover:text-fg cursor-pointer"
                                >
                                    {copied ? (
                                        <Check size={14} className="text-emerald-400" />
                                    ) : (
                                        <Copy size={14} />
                                    )}
                                    {copied ? (isEn ? 'Copied' : 'Copiado') : isEn ? 'Copy' : 'Copiar'}
                                </button>
                                <a
                                    href={`mailto:${TOREX_COMPANY_INFO.email}`}
                                    className={buttonVariants({ variant: 'brand', size: 'sm' })}
                                >
                                    {isEn ? 'Email' : 'Abrir'}
                                </a>
                            </div>
                        </div>

                        <div className="space-y-3 pt-2 text-xs sm:text-sm">
                            <div className="flex items-start gap-3">
                                <MapPin size={15} className="mt-1 shrink-0 text-emerald-400" />
                                <div>
                                    <div className="font-bold text-fg">
                                        {isEn ? 'Headquarters' : 'Sede Global'}
                                    </div>
                                    <p className="text-fg-muted">
                                        {isEn ? TOREX_COMPANY_INFO.headquarters.en : TOREX_COMPANY_INFO.headquarters.pt}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-start gap-3">
                                <Globe2 size={15} className="mt-1 shrink-0 text-sky-400" />
                                <div>
                                    <div className="font-bold text-fg">
                                        {isEn ? 'International Reach' : 'Cobertura Mundial'}
                                    </div>
                                    <p className="text-fg-muted">
                                        {isEn ? TOREX_COMPANY_INFO.regions.en : TOREX_COMPANY_INFO.regions.pt}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-start gap-3">
                                <CreditCard size={15} className="mt-1 shrink-0 text-emerald-400" />
                                <div>
                                    <div className="font-bold text-fg">
                                        {isEn ? 'Supported Payment Gateways' : 'Métodos de Pagamento Suportados'}
                                    </div>
                                    <p className="text-fg-muted">
                                        {isEn
                                            ? 'Stripe (Cards, Amazon Pay, MB WAY, PIX, Satispay, Bancontact, EPS), ePay (M-Pesa, e-Mola), PayFast & Crypto.'
                                            : 'ePay (M-Pesa, e-Mola), Stripe (Cartões, PIX, MB WAY, Amazon Pay, Satispay, Bancontact, EPS), PayFast & Cripto.'}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-start gap-3">
                                <Clock size={15} className="mt-1 shrink-0 text-amber-400" />
                                <div>
                                    <div className="font-bold text-fg">
                                        {isEn ? 'Languages' : 'Idiomas de Atendimento'}
                                    </div>
                                    <p className="text-fg-muted">
                                        {isEn ? TOREX_COMPANY_INFO.languages.en : TOREX_COMPANY_INFO.languages.pt}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Quick Help Links */}
                    <section className="rounded-3xl border border-line bg-surface/65 p-6 space-y-3">
                        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-emerald-400">
                            <HelpCircle size={14} aria-hidden />
                            <span>{isEn ? 'Fast Self-Service Resources' : 'Links Úteis & Autoatendimento'}</span>
                        </div>
                        <div className="space-y-2 text-xs">
                            <Link
                                to={isEn ? '/brokers' : '/corretoras'}
                                className="flex items-center justify-between rounded-xl border border-line bg-canvas/70 px-3.5 py-2.5 font-semibold text-fg hover:border-emerald-500/40"
                            >
                                <span className="inline-flex items-center gap-2">
                                    <Layers size={14} className="text-emerald-400" />
                                    {isEn ? 'Browse 500+ Supported Brokers & MT5 Servers' : 'Explorar +500 Corretoras & Servidores MT5'}
                                </span>
                                <ArrowRight size={13} className="text-emerald-400" />
                            </Link>
                            <Link
                                to="/refund-policy"
                                className="flex items-center justify-between rounded-xl border border-line bg-canvas/70 px-3.5 py-2.5 font-semibold text-fg hover:border-emerald-500/40"
                            >
                                <span className="inline-flex items-center gap-2">
                                    <ShieldCheck size={14} className="text-sky-400" />
                                    {isEn ? '7-Day Refund & Billing Policy' : 'Política de Reembolso de 7 Dias'}
                                </span>
                                <ArrowRight size={13} className="text-emerald-400" />
                            </Link>
                            <Link
                                to={isEn ? '/pricing' : '/precos'}
                                className="flex items-center justify-between rounded-xl border border-line bg-canvas/70 px-3.5 py-2.5 font-semibold text-fg hover:border-emerald-500/40"
                            >
                                <span className="inline-flex items-center gap-2">
                                    <CreditCard size={14} className="text-amber-400" />
                                    {isEn ? 'Compare Basic, Pro & Premium Plans' : 'Comparar Planos Basic, Pro e Premium'}
                                </span>
                                <ArrowRight size={13} className="text-emerald-400" />
                            </Link>
                        </div>
                    </section>
                </div>
            </div>
        </SolutionPublicLayout>
    );
};
