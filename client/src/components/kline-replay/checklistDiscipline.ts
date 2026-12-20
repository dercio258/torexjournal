import { ReplayOrder } from './types';

export interface PreEntryChecklistRule {
    id: string;
    labelPt: string;
    labelEn: string;
}

export const DEFAULT_PRE_ENTRY_RULES: PreEntryChecklistRule[] = [
    {
        id: 'htf_trend',
        labelPt: 'Tendência HTF alinhada',
        labelEn: 'HTF trend aligned',
    },
    {
        id: 'zone_confluence',
        labelPt: 'Zona / Confluência confirmada',
        labelEn: 'Valid zone / confluence',
    },
    {
        id: 'risk_rr',
        labelPt: 'Risco e R:R dentro do plano',
        labelEn: 'Risk & R:R within plan',
    },
];

export interface DisciplineStreakStats {
    currentStreak: number;
    bestStreak: number;
    inPlanCount: number;
    offPlanCount: number;
    trackedCount: number;
    disciplineRatePct: number | null;
}

export function evaluatePreEntryChecklist(
    enabled: boolean,
    checkedRuleIds: string[],
    totalRules: number = DEFAULT_PRE_ENTRY_RULES.length
): { planFollowed?: boolean; checklistScore?: number } {
    if (!enabled || totalRules <= 0) {
        return {};
    }
    const uniqueChecked = Math.min(totalRules, new Set(checkedRuleIds).size);
    const checklistScore = Math.round((uniqueChecked / totalRules) * 100);
    return {
        planFollowed: uniqueChecked === totalRules,
        checklistScore,
    };
}

export function computeDisciplineStreak(orders: ReplayOrder[]): DisciplineStreakStats {
    const ordered = [...orders]
        .filter((o) => o.status !== 'CANCELLED' && o.status !== 'CLOSED' && !o.isPartialClose)
        .sort((a, b) => a.openedAt - b.openedAt);

    let currentStreak = 0;
    let bestStreak = 0;
    let inPlanCount = 0;
    let offPlanCount = 0;

    for (const ord of ordered) {
        const explicit =
            typeof ord.planFollowed === 'boolean'
                ? ord.planFollowed
                : ord.psychCheck?.followingPlan === 'Sim'
                  ? true
                  : ord.psychCheck?.followingPlan === 'Não'
                    ? false
                    : null;

        if (explicit === null) continue;
        if (explicit) {
            inPlanCount += 1;
            currentStreak += 1;
            if (currentStreak > bestStreak) bestStreak = currentStreak;
        } else {
            offPlanCount += 1;
            currentStreak = 0;
        }
    }

    const trackedCount = inPlanCount + offPlanCount;
    return {
        currentStreak,
        bestStreak,
        inPlanCount,
        offPlanCount,
        trackedCount,
        disciplineRatePct: trackedCount > 0 ? Math.round((inPlanCount / trackedCount) * 100) : null,
    };
}
