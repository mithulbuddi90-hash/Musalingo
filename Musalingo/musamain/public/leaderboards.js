(async () => {
    let FB = null;
    try { FB = await import('./firebase.js'); }
    catch (error) { console.warn('[leaderboards] Firebase unavailable:', error); }

    // id, name, icon, how many move up, how many move down
    const LEAGUES = [
        ['bronze', 'Bronze', '🥉', 20, 0], ['silver', 'Silver', '🥈', 15, 5],
        ['gold', 'Gold', '🥇', 10, 5], ['sapphire', 'Sapphire', '🔷', 7, 5],
        ['ruby', 'Ruby', '♦️', 7, 5], ['emerald', 'Emerald', '💚', 7, 5],
        ['amethyst', 'Amethyst', '🔮', 7, 5], ['pearl', 'Pearl', '⚪', 7, 5],
        ['obsidian', 'Obsidian', '⬛', 7, 5], ['diamond', 'Diamond', '💎', 0, 5]
    ];
    const SIZE = 30;
    const $ = (id) => document.getElementById(id);
    const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
    const write = (key, value) => { try { localStorage.setItem(key, value); } catch { } };

    let profile = {};
    try { profile = JSON.parse(read('MusalingoProfile') || '{}') || {}; } catch { }

    const indexOfLeague = (id) => Math.max(0, LEAGUES.findIndex((l) => l[0] === String(id || '').toLowerCase()));
    let tier = indexOfLeague(profile.duolingo?.leagueTier);
    let scope = 'online';
    let unsubscribe = null;
    let request = 0; // ignores late replies from an earlier tab or login

    const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    const uidNow = () => FB?.auth?.currentUser?.uid;
    // Weekly XP only: total XP must never appear on a weekly board
    const toEntry = (user, uid = user.uid) => ({
        uid,
        name: String(user.profile?.username || user.name || 'Learner'),
        xp: Number(user.duolingo?.weeklyXp) || 0,
        me: Boolean(uid && uid === uidNow())
    });
    const localMe = () => ({ ...toEntry(profile, uidNow()), me: true });

    function header() {
        const [, name, , up, down] = LEAGUES[tier];
        $('leagueTitle').textContent = `${name} League`;
        $('leagueRule').textContent = [up && `Top ${up} move up`, down && `bottom ${down} move down`]
            .filter(Boolean).join(', ');
        $('badges').innerHTML = LEAGUES.map(([, n, icon], i) =>
            `<span class="badge ${i === tier ? 'current' : i > tier ? 'locked' : ''}" role="img" aria-label="${n}${i > tier ? ', locked' : ''}" title="${n}">${i > tier ? '🔒' : icon}</span>`).join('');
        $('badges').querySelector('.current').scrollIntoView({ block: 'nearest', inline: 'center' });

        const last = read('MusalingoSeenLeague');
        if (last !== null && indexOfLeague(last) !== tier) {
            $('banner').textContent = tier > indexOfLeague(last)
                ? `🎉 You moved up to the ${name} League!`
                : `You moved down to the ${name} League. Earn XP to climb back.`;
            $('banner').hidden = false;
        }
        write('MusalingoSeenLeague', LEAGUES[tier][0]);
    }

    // Assumes the week ends Monday 00:00 UTC; match this to your server reset
    function tick() {
        const now = new Date();
        const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + ((8 - now.getUTCDay()) % 7 || 7));
        const mins = Math.floor((end - now) / 60000);
        const d = Math.floor(mins / 1440), h = Math.floor(mins / 60) % 24;
        $('timer').textContent = d ? `⏱ ${d}d ${h}h left` : `⏱ ${h}h ${mins % 60}m left`;
    }

    function render(entries, outsideTop = false) {
        const unique = [...new Map(entries.map((e) => [e.uid || e.name, e])).values()];
        unique.sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
        const league = scope === 'online';
        const [, , , up, down] = LEAGUES[tier];
        const count = unique.length;
        const demoteFrom = league && down && count >= up + down + 1 ? count - down : Infinity;
        const rank = unique.findIndex((e) => e.me) + 1;

        $('leagueStatus').textContent = outsideTop ? `You're outside the top ${SIZE}. Earn XP to get in.`
            : !uidNow() ? 'Sign in to see other learners.'
                : !league && count < 2 ? 'Add friends to compare your XP.'
                    : rank ? `You're #${rank} of ${count}` : '';

        $('leaderList').innerHTML = unique.map((e, i) => {
            const promote = league && up && i < up && e.xp > 0;
            const demote = i >= demoteFrom;
            const unranked = outsideTop && e.me;
            let row = `<li class="leader-row ${e.me ? 'me' : ''} ${unranked ? '' : promote ? 'up' : demote ? 'down' : ''}">
                <span class="rank">${unranked ? '–' : ['🥇', '🥈', '🥉'][i] || i + 1}</span>
                <span class="avatar" aria-hidden="true">${escapeHtml([...e.name][0].toUpperCase())}</span>
                <span class="leader-name">${escapeHtml(e.me ? 'You' : e.name)}</span>
                <span class="leader-xp">${e.xp} XP</span></li>`;
            const next = unique[i + 1];
            if (promote && next && (i === up - 1 || next.xp <= 0)) row += '<li class="zone up">▲ Promotion zone ▲</li>';
            if (i === demoteFrom - 1) row += '<li class="zone down">▼ Demotion zone ▼</li>';
            return row;
        }).join('');
    }

    async function load() {
        const id = ++request;
        unsubscribe?.();
        unsubscribe = null;
        for (const [button, name] of [['onlineTab', 'online'], ['friendsTab', 'friends']]) {
            $(button).classList.toggle('active', scope === name);
            $(button).setAttribute('aria-selected', String(scope === name));
        }
        $('leaderList').innerHTML = '';
        $('leagueStatus').textContent = 'Loading…';
        const fail = (error) => {
            console.warn('[leaderboards]', error);
            if (id !== request) return;
            render([localMe()]);
            $('leagueStatus').textContent = 'Couldn’t load rankings. Tap the tab to retry.';
        };
        const uid = uidNow();
        try {
            if (!uid || (scope === 'online' && !FB.listenToLeaderboard)) return render([localMe()]);
            if (scope === 'friends') {
                const friends = await FB.loadFriendsProfiles(uid);
                if (id === request) render([localMe(), ...friends.map((f) => toEntry(f))]);
                return;
            }
            unsubscribe = FB.listenToLeaderboard({
                field: 'duolingo.weeklyXp',
                leagueTier: LEAGUES[tier][0],
                max: SIZE,
                callback: async (users, error) => {
                    if (error) return fail(error);
                    try {
                        const entries = users.map((u) => toEntry(u));
                        let outside = false;
                        if (!entries.some((e) => e.me)) {
                            const doc = await FB.loadUserDocument(uid);
                            entries.push(doc ? toEntry(doc, uid) : localMe());
                            outside = users.length >= SIZE;
                        }
                        if (id === request) render(entries, outside);
                    } catch (error) { fail(error); }
                }
            });
        } catch (error) { fail(error); }
    }

    $('onlineTab').addEventListener('click', () => { scope = 'online'; load(); });
    $('friendsTab').addEventListener('click', () => { scope = 'friends'; load(); });
    header();
    tick();
    setInterval(tick, 60000);

    async function onUser(user) {
        if (user) {
            try {
                const doc = await FB.loadUserDocument(user.uid);
                if (doc) {
                    profile = doc;
                    tier = indexOfLeague(doc.duolingo?.leagueTier);
                    header();
                }
            } catch (error) { console.warn('[leaderboards]', error); }
        }
        load();
    }
    // Sign-in is restored after page load, so wait for it
    if (FB?.auth && FB?.onAuthStateChanged) FB.onAuthStateChanged(FB.auth, onUser);
    else load();
})();