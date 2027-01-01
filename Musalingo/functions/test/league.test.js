import test from 'node:test';
import assert from 'node:assert/strict';
import { rankLeagueGroup, splitIntoCohorts } from '../league.js';

function players(count, xp = 10) {
    return Array.from({ length: count }, (_, index) => ({
        uid: `user-${String(index).padStart(2, '0')}`,
        duolingo: { weeklyXp: xp }
    }));
}

test('promotion skips zero-XP users even inside the promotion places', () => {
    const ranked = rankLeagueGroup([
        { uid: 'active', duolingo: { weeklyXp: 20 } },
        { uid: 'zero', duolingo: { weeklyXp: 0 } }
    ], 'bronze');

    assert.deepEqual(ranked.map((player) => [player.uid, player.leagueTier]), [
        ['active', 'silver'],
        ['zero', 'bronze']
    ]);
});

test('demotion is disabled until a group has up + down + 1 players', () => {
    assert.equal(rankLeagueGroup(players(20), 'silver')
        .filter((player) => player.leagueTier === 'bronze').length, 0);
    assert.equal(rankLeagueGroup(players(21), 'silver')
        .filter((player) => player.leagueTier === 'bronze').length, 5);
});

test('silver through obsidian move the configured counts and diamond only demotes', () => {
    const upCounts = {
        silver: 15,
        gold: 10,
        sapphire: 7,
        ruby: 7,
        emerald: 7,
        amethyst: 7,
        pearl: 7,
        obsidian: 7
    };
    for (const [tier, up] of Object.entries(upCounts)) {
        const results = rankLeagueGroup(players(31), tier);
        const lastPromoted = `user-${String(up - 1).padStart(2, '0')}`;
        assert.equal(results.filter((player) => player.leagueTier !== tier && player.uid <= lastPromoted).length, up);
        assert.equal(results.filter((player) => player.leagueTier !== tier && player.uid >= 'user-26').length, 5);
    }
    const diamond = rankLeagueGroup(players(31), 'diamond');
    assert.equal(diamond.filter((player) => player.leagueTier === 'obsidian').length, 5);
    assert.equal(diamond.filter((player) => player.leagueTier === 'diamond').length, 26);
});

test('new cohorts are capped at 30 and ordered by weekly XP', () => {
    const ranked = players(31).map((player, index) => ({
        ...player,
        duolingo: { weeklyXp: index }
    }));
    const cohorts = splitIntoCohorts(ranked.map((player) => ({
        uid: player.uid,
        weeklyXp: player.duolingo.weeklyXp
    })), 'silver', '2027-01-04');

    assert.deepEqual(cohorts.map((cohort) => cohort.users.length), [30, 1]);
    assert.equal(cohorts[0].users[0].weeklyXp, 30);
    assert.equal(cohorts[1].users[0].weeklyXp, 0);
});
