import React from 'react';

interface BrandMarkProps {
    year?: number;
    accentColor?: string;
    inverted?: boolean;
}

/**
 * Stylized official Torex Journal logo (/apple-touch-icon.png) framed in a luminous
 * forest-green crest badge paired with stacked TOREX / JOURNAL wordmark (no WRAPPED badge).
 */
export const TorexWrappedBrandMark: React.FC<BrandMarkProps> = ({
    inverted = false,
}) => (
    <div style={{ display: 'flex', alignItems: 'center', width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
                style={{
                    width: 32,
                    height: 32,
                    borderRadius: 10,
                    padding: 3,
                    background: inverted
                        ? 'rgba(6,31,7,0.45)'
                        : 'radial-gradient(circle at 50% 30%, rgba(92,224,56,0.22), rgba(6,24,8,0.92))',
                    border: inverted
                        ? '1px solid rgba(255,255,255,0.34)'
                        : '1px solid rgba(108,224,34,0.42)',
                    boxShadow: inverted
                        ? '0 4px 12px rgba(0,0,0,0.25)'
                        : '0 0 14px rgba(92,224,56,0.22), inset 0 1px 0 rgba(255,255,255,0.16)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    boxSizing: 'border-box',
                }}
            >
                <img
                    src="/apple-touch-icon.png"
                    alt="Torex Journal"
                    style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        display: 'block',
                    }}
                />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <span
                    style={{
                        fontSize: 12,
                        fontWeight: 900,
                        letterSpacing: '0.16em',
                        lineHeight: 1.05,
                        color: '#FFFFFF',
                    }}
                >
                    TOREX
                </span>
                <span
                    style={{
                        fontSize: 9.5,
                        fontWeight: 700,
                        letterSpacing: '0.24em',
                        lineHeight: 1.15,
                        color: inverted ? 'rgba(255,255,255,0.82)' : '#7AE84E',
                    }}
                >
                    JOURNAL
                </span>
            </div>
        </div>
    </div>
);

interface TraderSealProps {
    firstName: string;
    handle: string;
    accentColor?: string;
    inverted?: boolean;
}

/**
 * Clean identity strip: First Name + Verified Checkmark icon + @handle (no avatar, no text badge).
 */
export const TraderIdentitySeal: React.FC<TraderSealProps> = ({
    firstName,
    handle,
    accentColor = '#5CE038',
    inverted = false,
}) => {
    const cleanFirst = String(firstName || 'Trader').trim().split(/\s+/)[0] || 'Trader';
    const checkFill = inverted ? '#FFFFFF' : accentColor;
    const checkStroke = inverted ? '#154E11' : '#050A06';

    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                paddingTop: 11,
                paddingBottom: 2,
                minHeight: 24,
                flexShrink: 0,
                boxSizing: 'border-box',
                borderTop: inverted
                    ? '1px solid rgba(255,255,255,0.26)'
                    : '1px solid rgba(255,255,255,0.12)',
                width: '100%',
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: '1 1 auto' }}>
                <span
                    style={{
                        display: 'block',
                        fontSize: 13,
                        fontWeight: 700,
                        lineHeight: 1.35,
                        padding: '1px 0',
                        color: '#FFFFFF',
                        letterSpacing: '-0.01em',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                    }}
                >
                    {cleanFirst}
                </span>
                <svg
                    width={15}
                    height={15}
                    viewBox="0 0 24 24"
                    fill="none"
                    style={{ display: 'block', flexShrink: 0 }}
                    aria-label="Verificado"
                >
                    <path
                        d="M12 2L14.6 4.1L17.9 3.9L19.1 7L21.9 8.9L21.1 12.2L21.9 15.5L19.1 17.4L17.9 20.5L14.6 20.3L12 22.4L9.4 20.3L6.1 20.5L4.9 17.4L2.1 15.5L2.9 12.2L2.1 8.9L4.9 7L6.1 3.9L9.4 4.1L12 2Z"
                        fill={checkFill}
                    />
                    <path
                        d="M8.8 12.2L11 14.4L15.4 9.8"
                        stroke={checkStroke}
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            </div>

            <span
                style={{
                    fontSize: 11,
                    fontWeight: 500,
                    lineHeight: 1.35,
                    color: inverted ? 'rgba(255,255,255,0.88)' : 'rgba(203,213,225,0.78)',
                    fontFamily: 'ui-monospace, "JetBrains Mono", SFMono-Regular, monospace',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                }}
            >
                @{handle}
            </span>
        </div>
    );
};
