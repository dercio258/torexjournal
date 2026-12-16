import { UserEntity } from '../users/user.entity';

export interface ResolvedUserPaymentRegion {
    countryCode: 'MZ' | 'BR' | 'PT' | 'ZA' | 'IT' | 'BE' | 'AT' | 'AO' | 'INTL';
    preferredMethod: string;
    paymentMethodsLabelPt: string;
    paymentMethodsLabelEn: string;
    lastMethodLabelPt: string;
    lastMethodLabelEn: string;
    checkoutQuery: string;
}

const METHOD_LABEL_PT: Record<string, string> = {
    mpesa: 'M-Pesa',
    emola: 'e-Mola',
    pix: 'PIX instantâneo',
    mb_way: 'MB WAY',
    payfast: 'PayFast',
    satispay: 'Satispay',
    bancontact: 'Bancontact',
    eps: 'EPS',
    amazon_pay: 'Amazon Pay',
    card: 'Cartão Visa/Mastercard',
    crypto: 'Cripto (USDT)',
};

const METHOD_LABEL_EN: Record<string, string> = {
    mpesa: 'M-Pesa',
    emola: 'e-Mola',
    pix: 'Instant PIX',
    mb_way: 'MB WAY',
    payfast: 'PayFast',
    satispay: 'Satispay',
    bancontact: 'Bancontact',
    eps: 'EPS',
    amazon_pay: 'Amazon Pay',
    card: 'Visa / Mastercard',
    crypto: 'Crypto (USDT)',
};

function detectCountryFromPhoneOrTimezone(
    whatsapp?: string | null,
    timezone?: string | null,
    preferredMpesa?: string | null,
    preferredEmola?: string | null,
    lastMethod?: string | null,
): ResolvedUserPaymentRegion['countryCode'] {
    const cleanPhone = String(whatsapp || '').replace(/[\s()-]/g, '');
    const tz = String(timezone || '').trim();
    const method = String(lastMethod || '').trim().toLowerCase();

    if (preferredMpesa || preferredEmola || method === 'mpesa' || method === 'emola') {
        return 'MZ';
    }
    if (method === 'pix') return 'BR';
    if (method === 'mb_way') return 'PT';
    if (method === 'payfast') return 'ZA';
    if (method === 'satispay') return 'IT';
    if (method === 'bancontact') return 'BE';
    if (method === 'eps') return 'AT';

    if (cleanPhone.startsWith('+258') || cleanPhone.startsWith('258')) return 'MZ';
    if (cleanPhone.startsWith('+55')) return 'BR';
    if (cleanPhone.startsWith('+351')) return 'PT';
    if (cleanPhone.startsWith('+27')) return 'ZA';
    if (cleanPhone.startsWith('+39')) return 'IT';
    if (cleanPhone.startsWith('+32')) return 'BE';
    if (cleanPhone.startsWith('+43')) return 'AT';
    if (cleanPhone.startsWith('+244')) return 'AO';

    if (tz === 'Africa/Maputo') return 'MZ';
    if (
        tz === 'America/Sao_Paulo' ||
        tz === 'America/Fortaleza' ||
        tz === 'America/Recife' ||
        tz === 'America/Bahia' ||
        tz === 'America/Belem' ||
        tz === 'America/Manaus'
    ) {
        return 'BR';
    }
    if (tz === 'Europe/Lisbon' || tz === 'Atlantic/Azores' || tz === 'Atlantic/Madeira') {
        return 'PT';
    }
    if (tz === 'Africa/Johannesburg') return 'ZA';
    if (tz === 'Europe/Rome') return 'IT';
    if (tz === 'Europe/Brussels') return 'BE';
    if (tz === 'Europe/Vienna') return 'AT';
    if (tz === 'Africa/Luanda') return 'AO';

    return 'INTL';
}

export function resolveUserPaymentRegion(
    user?: Partial<
        Pick<
            UserEntity,
            'whatsapp' | 'timezone' | 'preferredMpesa' | 'preferredEmola' | 'lastPaymentMethod'
        >
    > | null,
): ResolvedUserPaymentRegion {
    const lastMethod = String(user?.lastPaymentMethod || '').trim().toLowerCase();
    const countryCode = detectCountryFromPhoneOrTimezone(
        user?.whatsapp,
        user?.timezone,
        user?.preferredMpesa,
        user?.preferredEmola,
        lastMethod,
    );

    switch (countryCode) {
        case 'MZ': {
            const preferredMethod =
                lastMethod === 'emola' || (user?.preferredEmola && !user?.preferredMpesa)
                    ? 'emola'
                    : 'mpesa';
            return {
                countryCode,
                preferredMethod,
                paymentMethodsLabelPt: 'M-Pesa, e-Mola ou Cartão Visa',
                paymentMethodsLabelEn: 'M-Pesa, e-Mola or Visa Card',
                lastMethodLabelPt: METHOD_LABEL_PT[lastMethod] || 'M-Pesa ou e-Mola',
                lastMethodLabelEn: METHOD_LABEL_EN[lastMethod] || 'M-Pesa or e-Mola',
                checkoutQuery: `country=MZ&method=${preferredMethod}`,
            };
        }
        case 'BR': {
            const preferredMethod = lastMethod === 'card' ? 'card' : 'pix';
            return {
                countryCode,
                preferredMethod,
                paymentMethodsLabelPt: 'PIX instantâneo ou Cartão de Crédito',
                paymentMethodsLabelEn: 'Instant PIX or Credit Card',
                lastMethodLabelPt: METHOD_LABEL_PT[lastMethod] || 'PIX instantâneo',
                lastMethodLabelEn: METHOD_LABEL_EN[lastMethod] || 'Instant PIX',
                checkoutQuery: `country=BR&method=${preferredMethod}`,
            };
        }
        case 'PT': {
            const preferredMethod =
                lastMethod === 'card' || lastMethod === 'amazon_pay' ? lastMethod : 'mb_way';
            return {
                countryCode,
                preferredMethod,
                paymentMethodsLabelPt: 'MB WAY, Cartão ou Amazon Pay',
                paymentMethodsLabelEn: 'MB WAY, Card or Amazon Pay',
                lastMethodLabelPt: METHOD_LABEL_PT[lastMethod] || 'MB WAY',
                lastMethodLabelEn: METHOD_LABEL_EN[lastMethod] || 'MB WAY',
                checkoutQuery: `country=PT&method=${preferredMethod}`,
            };
        }
        case 'ZA': {
            const preferredMethod = lastMethod === 'card' ? 'card' : 'payfast';
            return {
                countryCode,
                preferredMethod,
                paymentMethodsLabelPt: 'PayFast ou Cartão Visa/Mastercard',
                paymentMethodsLabelEn: 'PayFast or Visa / Mastercard',
                lastMethodLabelPt: METHOD_LABEL_PT[lastMethod] || 'PayFast',
                lastMethodLabelEn: METHOD_LABEL_EN[lastMethod] || 'PayFast',
                checkoutQuery: `country=ZA&method=${preferredMethod}`,
            };
        }
        case 'IT': {
            const preferredMethod = lastMethod === 'card' ? 'card' : 'satispay';
            return {
                countryCode,
                preferredMethod,
                paymentMethodsLabelPt: 'Satispay, Cartão ou Apple Pay',
                paymentMethodsLabelEn: 'Satispay, Card or Apple Pay',
                lastMethodLabelPt: METHOD_LABEL_PT[lastMethod] || 'Satispay',
                lastMethodLabelEn: METHOD_LABEL_EN[lastMethod] || 'Satispay',
                checkoutQuery: `country=IT&method=${preferredMethod}`,
            };
        }
        case 'BE': {
            const preferredMethod = lastMethod === 'card' ? 'card' : 'bancontact';
            return {
                countryCode,
                preferredMethod,
                paymentMethodsLabelPt: 'Bancontact ou Cartão Visa/Mastercard',
                paymentMethodsLabelEn: 'Bancontact or Visa / Mastercard',
                lastMethodLabelPt: METHOD_LABEL_PT[lastMethod] || 'Bancontact',
                lastMethodLabelEn: METHOD_LABEL_EN[lastMethod] || 'Bancontact',
                checkoutQuery: `country=BE&method=${preferredMethod}`,
            };
        }
        case 'AT': {
            const preferredMethod = lastMethod === 'card' ? 'card' : 'eps';
            return {
                countryCode,
                preferredMethod,
                paymentMethodsLabelPt: 'EPS ou Cartão Visa/Mastercard',
                paymentMethodsLabelEn: 'EPS or Visa / Mastercard',
                lastMethodLabelPt: METHOD_LABEL_PT[lastMethod] || 'EPS',
                lastMethodLabelEn: METHOD_LABEL_EN[lastMethod] || 'EPS',
                checkoutQuery: `country=AT&method=${preferredMethod}`,
            };
        }
        case 'AO':
            return {
                countryCode,
                preferredMethod: 'card',
                paymentMethodsLabelPt: 'Cartão Visa/Mastercard ou Cripto (USDT)',
                paymentMethodsLabelEn: 'Visa / Mastercard or Crypto (USDT)',
                lastMethodLabelPt: METHOD_LABEL_PT[lastMethod] || 'Cartão Visa',
                lastMethodLabelEn: METHOD_LABEL_EN[lastMethod] || 'Visa Card',
                checkoutQuery: 'country=AO&method=card',
            };
        default: {
            const preferredMethod = lastMethod === 'crypto' ? 'crypto' : 'card';
            return {
                countryCode: 'INTL',
                preferredMethod,
                paymentMethodsLabelPt: 'Cartão Visa/Mastercard, Apple Pay ou Cripto (USDT)',
                paymentMethodsLabelEn: 'Visa / Mastercard, Apple Pay or Crypto (USDT)',
                lastMethodLabelPt: METHOD_LABEL_PT[lastMethod] || 'Cartão Visa/Mastercard',
                lastMethodLabelEn: METHOD_LABEL_EN[lastMethod] || 'Visa / Mastercard',
                checkoutQuery: `method=${preferredMethod}`,
            };
        }
    }
}
