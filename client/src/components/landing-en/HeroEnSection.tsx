import { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, LogIn, UserPlus } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { buttonVariants } from '../ui/Button';
import { EN_HERO } from './contentEn';
import { buildTaggedUrl } from '../../lib/attribution';

const EarthHorizonBackgroundLazy = lazy(() => import('./EarthHorizonBackground'));

const HeroFallbackBackdrop = () => (
    <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 bg-[#02040A]"
    />
);

export const HeroEnSection = () => {
    const prefersReduced = useReducedMotion();
    const makeRevealProps = (delay: number) =>
        prefersReduced
            ? {}
            : {
                  initial: { opacity: 0, y: 18 },
                  animate: { opacity: 1, y: 0 },
                  transition: { duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] as const },
              };

    return (
        <header className="relative z-10 flex min-h-screen flex-col items-center justify-start overflow-hidden bg-[#02040A] px-4 pb-60 pt-28 sm:px-6 sm:pb-64 sm:pt-32 lg:px-8 lg:pt-36">
            <Suspense fallback={<HeroFallbackBackdrop />}>
                <EarthHorizonBackgroundLazy />
            </Suspense>

            {/* Centered Upper-Middle Composition cleanly above the Earth Horizon */}
            <div className="relative z-20 mx-auto flex max-w-4xl flex-col items-center text-center">
                <h1 className="mb-6 font-sans text-4xl font-extrabold uppercase leading-[1.06] tracking-[-0.03em] sm:text-6xl lg:text-[4.25rem]">
                    <motion.span {...makeRevealProps(0)} className="block text-fg">
                        {EN_HERO.headlineLine1}
                    </motion.span>
                    <motion.span {...makeRevealProps(0.11)} className="mt-1.5 block text-accent-fg">
                        {EN_HERO.headlineLine2}
                    </motion.span>
                </h1>

                <motion.h2
                    {...makeRevealProps(0.22)}
                    className="mx-auto mb-9 max-w-2xl font-sans text-base font-normal leading-relaxed text-fg-muted sm:text-lg md:text-[1.125rem] md:leading-[1.7]"
                >
                    {EN_HERO.subheadline}
                </motion.h2>

                <motion.div
                    {...makeRevealProps(0.33)}
                    className="flex flex-col items-center justify-center gap-3.5 sm:flex-row"
                >
                    <Link
                        to={buildTaggedUrl(EN_HERO.ctaHref, { ctaTag: 'lp_en_hero_cta', intent: 'free_trial' })}
                        data-cta-tag="lp_en_hero_cta"
                        data-intent="free_trial"
                        className={buttonVariants({
                            variant: 'brand',
                            size: 'lg',
                            pill: true,
                            className: 'h-14 w-full px-8 text-base font-bold shadow-glow sm:w-auto',
                        })}
                    >
                        <UserPlus size={18} strokeWidth={2.4} aria-hidden />
                        <span>{EN_HERO.ctaLabel}</span>
                        <ArrowRight
                            size={18}
                            strokeWidth={2.5}
                            aria-hidden
                            className="transition-transform duration-300 group-hover:translate-x-0.5"
                        />
                    </Link>
                    <Link
                        to={buildTaggedUrl('/login', { ctaTag: 'lp_en_hero_login', intent: 'login' })}
                        data-cta-tag="lp_en_hero_login"
                        data-intent="login"
                        className={buttonVariants({
                            variant: 'outline',
                            size: 'lg',
                            pill: true,
                            className:
                                'h-14 w-full border-white/15 bg-white/[0.04] px-7 text-base font-bold text-white hover:border-emerald-400/50 hover:bg-white/10 sm:w-auto',
                        })}
                    >
                        <LogIn size={17} strokeWidth={2.2} aria-hidden />
                        <span>Log In</span>
                    </Link>
                </motion.div>
            </div>
        </header>
    );
};
