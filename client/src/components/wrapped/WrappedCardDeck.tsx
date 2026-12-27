import React, { useRef } from 'react';
import {
    AnimatePresence,
    animate,
    motion,
    PanInfo,
    useMotionValue,
    useReducedMotion,
} from 'framer-motion';
import { WrappedCardCanvas } from './WrappedCardCanvas';
import {
    TradingWrappedReport,
    WrappedAspect,
    WrappedCardId,
    WrappedCardMeta,
} from './types';

interface WrappedCardDeckProps {
    report: TradingWrappedReport;
    cardDeck: WrappedCardMeta[];
    activeIndex: number;
    direction: 1 | -1;
    aspect: WrappedAspect;
    privacyMode: boolean;
    locale: 'pt' | 'en';
    showSafeZones?: boolean;
    onNext: () => void;
    onPrev: () => void;
    onHoldChange?: (holding: boolean) => void;
}

const SMOOTH_EASE = [0.22, 1, 0.36, 1] as const;

const DECK_SPRING = {
    type: 'spring' as const,
    stiffness: 190,
    damping: 26,
    mass: 0.95,
};

const STACK_SLOTS = [
    { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, brightness: 1, zIndex: 30 },
    { x: 15, y: 11, scale: 0.945, rotate: 2.5, opacity: 0.84, brightness: 0.78, zIndex: 20 },
    { x: 28, y: 21, scale: 0.89, rotate: 5, opacity: 0.52, brightness: 0.58, zIndex: 10 },
] as const;

function getAmbientGlow(cardId: WrappedCardId, isPositiveYear: boolean): string {
    switch (cardId) {
        case 'timing':
            return 'rgba(167, 139, 250, 0.22)';
        case 'asset':
            return 'rgba(245, 184, 46, 0.24)';
        case 'best-trade':
            return 'rgba(56, 189, 248, 0.22)';
        case 'result':
        case 'poster':
            return isPositiveYear
                ? 'rgba(92, 224, 56, 0.24)'
                : 'rgba(245, 184, 46, 0.24)';
        case 'archetype':
            return 'rgba(92, 224, 56, 0.32)';
        default:
            return 'rgba(92, 224, 56, 0.24)';
    }
}

interface DeckCardItemProps {
    card: WrappedCardMeta;
    offset: number;
    direction: 1 | -1;
    canGoNext: boolean;
    canGoPrev: boolean;
    report: TradingWrappedReport;
    aspect: WrappedAspect;
    privacyMode: boolean;
    locale: 'pt' | 'en';
    showSafeZones?: boolean;
    reducedMotion: boolean;
    onNext: () => void;
    onPrev: () => void;
    onHoldChange?: (holding: boolean) => void;
}

const DeckCardItem: React.FC<DeckCardItemProps> = ({
    card,
    offset,
    direction,
    canGoNext,
    canGoPrev,
    report,
    aspect,
    privacyMode,
    locale,
    showSafeZones,
    reducedMotion,
    onNext,
    onPrev,
    onHoldChange,
}) => {
    const isEn = locale === 'en';
    const isTop = offset === 0;
    const slot = STACK_SLOTS[Math.min(offset, STACK_SLOTS.length - 1)];
    const dragTilt = useMotionValue(0);
    const wasDraggingRef = useRef(false);

    const handleDragStart = () => {
        wasDraggingRef.current = true;
        onHoldChange?.(true);
    };

    const handleDrag = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
        const clamped = Math.max(-10, Math.min(10, info.offset.x * 0.045));
        dragTilt.set(clamped);
    };

    const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
        onHoldChange?.(false);
        const goForward = (info.offset.x < -70 || info.velocity.x < -360) && canGoNext;
        const goBack = (info.offset.x > 70 || info.velocity.x > 360) && canGoPrev;

        if (goForward) {
            onNext();
        } else if (goBack) {
            onPrev();
        } else {
            animate(dragTilt, 0, DECK_SPRING);
        }

        window.setTimeout(() => {
            wasDraggingRef.current = false;
        }, 120);
    };

    const initialState = reducedMotion
        ? { opacity: 0 }
        : offset === 0 && direction < 0
        ? {
              x: -320,
              y: 18,
              scale: 0.94,
              rotate: -11,
              opacity: 0,
              filter: 'brightness(1)',
          }
        : offset === 0
        ? {
              x: 20,
              y: 14,
              scale: 0.93,
              rotate: 3,
              opacity: 0,
              filter: 'brightness(0.85)',
          }
        : {
              x: slot.x + 12,
              y: slot.y + 10,
              scale: slot.scale - 0.04,
              rotate: slot.rotate + 2,
              opacity: 0,
              filter: 'brightness(0.5)',
          };

    const animateState = reducedMotion
        ? {
              x: slot.x,
              y: slot.y,
              scale: slot.scale,
              rotate: slot.rotate,
              opacity: slot.opacity,
              zIndex: slot.zIndex,
              transition: { duration: 0.25 },
          }
        : {
              x: slot.x,
              y: slot.y,
              scale: slot.scale,
              rotate: slot.rotate,
              opacity: slot.opacity,
              filter: `brightness(${slot.brightness})`,
              zIndex: slot.zIndex,
              transition: {
                  x: DECK_SPRING,
                  y: DECK_SPRING,
                  scale: DECK_SPRING,
                  rotate: DECK_SPRING,
                  opacity: { duration: 0.42, ease: SMOOTH_EASE },
                  filter: { duration: 0.42, ease: SMOOTH_EASE },
              },
          };

    const exitVariants = {
        exit: (dir: number) => {
            if (reducedMotion) {
                return { opacity: 0, transition: { duration: 0.2 } };
            }
            if (dir >= 0) {
                return {
                    x: -340,
                    y: 22,
                    rotate: -12.5,
                    scale: 0.92,
                    opacity: 0,
                    zIndex: 40,
                    transition: { duration: 0.48, ease: SMOOTH_EASE },
                };
            }
            return {
                x: 40,
                y: 30,
                rotate: 7,
                scale: 0.84,
                opacity: 0,
                zIndex: 5,
                transition: { duration: 0.36, ease: SMOOTH_EASE },
            };
        },
    };

    const dragProps =
        isTop && !reducedMotion
            ? {
                  drag: 'x' as const,
                  dragConstraints: { left: 0, right: 0 },
                  dragElastic: 0.44,
                  dragSnapToOrigin: true,
                  whileDrag: { scale: 1.015 },
                  onDragStart: handleDragStart,
                  onDrag: handleDrag,
                  onDragEnd: handleDragEnd,
              }
            : {};

    return (
        <motion.div
            custom={direction}
            variants={exitVariants}
            initial={initialState}
            animate={animateState}
            exit="exit"
            {...dragProps}
            onPointerDown={() => isTop && onHoldChange?.(true)}
            onPointerUp={() => isTop && onHoldChange?.(false)}
            onPointerCancel={() => isTop && onHoldChange?.(false)}
            onClick={offset === 1 ? onNext : undefined}
            className={
                isTop
                    ? 'absolute inset-0 cursor-grab active:cursor-grabbing'
                    : offset === 1
                    ? 'absolute inset-0 cursor-pointer'
                    : 'absolute inset-0 pointer-events-none'
            }
            style={{
                transformOrigin: '50% 65%',
                touchAction: isTop ? 'pan-y' : 'auto',
                willChange: 'transform, opacity',
            }}
        >
            <motion.div
                style={{
                    rotate: isTop ? dragTilt : 0,
                    width: '100%',
                    height: '100%',
                }}
            >
                <WrappedCardCanvas
                    report={report}
                    cardId={card.id}
                    aspect={aspect}
                    privacyMode={privacyMode}
                    locale={locale}
                    showSafeZones={isTop && showSafeZones}
                />

                {isTop && (
                    <>
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                if (wasDraggingRef.current) return;
                                onPrev();
                            }}
                            aria-label={isEn ? 'Previous card' : 'Cartão anterior'}
                            className="sm:hidden absolute inset-y-0 left-0 w-1/3 bg-transparent cursor-pointer"
                        />
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                if (wasDraggingRef.current) return;
                                onNext();
                            }}
                            aria-label={isEn ? 'Next card' : 'Próximo cartão'}
                            className="sm:hidden absolute inset-y-0 right-0 w-1/3 bg-transparent cursor-pointer"
                        />
                    </>
                )}
            </motion.div>
        </motion.div>
    );
};

export const WrappedCardDeck: React.FC<WrappedCardDeckProps> = ({
    report,
    cardDeck,
    activeIndex,
    direction,
    aspect,
    privacyMode,
    locale,
    showSafeZones = false,
    onNext,
    onPrev,
    onHoldChange,
}) => {
    const reducedMotion = Boolean(useReducedMotion());
    const cardWidth = aspect === 'story' ? 360 : 400;
    const cardHeight = aspect === 'story' ? 640 : 500;

    const activeCard = cardDeck[activeIndex] || cardDeck[0];
    const glowColor = getAmbientGlow(activeCard.id, report.isPositiveYear);

    const visibleIndices = [activeIndex, activeIndex + 1, activeIndex + 2].filter(
        (i) => i >= 0 && i < cardDeck.length,
    );

    return (
        <div
            className="relative shrink-0 select-none"
            style={{
                width: cardWidth,
                height: cardHeight,
                perspective: 1200,
            }}
        >
            {/* Soft ambient glow behind the deck matching the active card */}
            <div
                aria-hidden
                className="pointer-events-none absolute -inset-10 rounded-[48px] blur-3xl opacity-80"
                style={{
                    background: `radial-gradient(circle at 50% 45%, ${glowColor}, transparent 68%)`,
                    transition: 'background 700ms ease',
                }}
            />

            <AnimatePresence initial={false} custom={direction}>
                {visibleIndices.map((idx) => {
                    const card = cardDeck[idx];
                    const offset = idx - activeIndex;
                    return (
                        <DeckCardItem
                            key={card.id}
                            card={card}
                            offset={offset}
                            direction={direction}
                            canGoNext={activeIndex < cardDeck.length - 1}
                            canGoPrev={activeIndex > 0}
                            report={report}
                            aspect={aspect}
                            privacyMode={privacyMode}
                            locale={locale}
                            showSafeZones={showSafeZones}
                            reducedMotion={reducedMotion}
                            onNext={onNext}
                            onPrev={onPrev}
                            onHoldChange={onHoldChange}
                        />
                    );
                })}
            </AnimatePresence>
        </div>
    );
};
