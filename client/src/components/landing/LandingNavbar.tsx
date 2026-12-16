import type { LandingLocale } from './content';
import { PublicMegaNavbar } from './PublicMegaNavbar';

export const LandingNavbar = ({ locale = 'pt' }: { locale?: LandingLocale }) => (
    <PublicMegaNavbar locale={locale} />
);
