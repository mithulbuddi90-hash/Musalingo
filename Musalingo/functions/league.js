export const LEAGUE_ORDER = [
    'bronze', 'silver', 'gold', 'sapphire', 'ruby',
    'emerald', 'amethyst', 'pearl', 'obsidian', 'diamond'
];

export const LEAGUE_RULES = {
    bronze: { up: 20, down: 0 },
    silver: { up: 15, down: 5 },
    gold: { up: 10, down: 5 },
    sapphire: { up: 7, down: 5 },
    ruby: { up: 7, down: 5 },
    emerald: { up: 7, down: 5 },
    amethyst: { up: 7, down: 5 },
    pearl: { up: 7, down: 5 },
    obsidian: { up: 7, down: 5 },
    diamond: { up: 0, down: 5 }
};

export const COHORT_SIZE = 30;

function xpOf(user) {
    const xp = Number(user.duolingo?.weeklyXp);
    return Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
}

export function rankLeagueGroup(users, tier) {
    const tierIndex = LEAGUE_ORDER.indexOf(tier);
    if (tierIndex < 0) throw new TypeError(`Unknown league tier: ${tier}`);
    const rules = LEAGUE_RULES[tier];
    const ranked = [...users].sort((a, b) =>
        xpOf(b) - xpOf(a) || String(a.uid).localeCompare(String(b.uid))
    );
    const demoteFrom = rules.down && ranked.length >= rules.up + rules.down + 1
        ? ranked.length - rules.down
        : Infinity;

    return ranked.map((user, index) => {
        const promoted = rules.up > 0 && index < rules.up && xpOf(user) > 0;
        const demoted = index >= demoteFrom;
        const nextIndex = Math.max(0, Math.min(LEAGUE_ORDER.length - 1,
            tierIndex + (promoted ? 1 : demoted ? -1 : 0)));
        return { uid: user.uid, leagueTier: LEAGUE_ORDER[nextIndex], weeklyXp: xpOf(user) };
    });
}

export function splitIntoCohorts(users, tier, weekKey) {
    const sorted = [...users].sort((a, b) =>
        b.weeklyXp - a.weeklyXp || String(a.uid).localeCompare(String(b.uid))
    );
    const cohorts = [];
    for (let offset = 0; offset < sorted.length; offset += COHORT_SIZE) {
        cohorts.push({
            cohortId: `league-${tier}-${weekKey}-${cohorts.length + 1}`,
            users: sorted.slice(offset, offset + COHORT_SIZE)
        });
    }
    return cohorts;
}
