(async () => {
    let FB = null;
    try {
        FB = await import('./firebase.js');
    } catch (error) {
        console.warn('[leaderboards] Firebase unavailable:', error);
    }

    const LEAGUES = [
        ['bronze', 'Bronze', '🥉'],
        ['silver', 'Silver', '🥈'],
        ['gold', 'Gold', '🥇'],
        ['sapphire', 'Sapphire', '🔷'],
        ['ruby', 'Ruby', '♦️'],
        ['emerald', 'Emerald', '💚'],
        ['amethyst', 'Amethyst', '🔮'],
        ['pearl', 'Pearl', '⚪'],
        ['obsidian', 'Obsidian', '⬛'],
        ['diamond', 'Diamond', '💎']
    ];

    const profile = (() => {
        try {
            return JSON.parse(localStorage.getItem('MusalingoProfile') || '{}') || {};
        } catch {
            return {};
        }
    })();
    let league = String(profile.duolingo?.leagueTier || 'bronze').toLowerCase();
    if (!LEAGUES.some(([id]) => id === league)) league = 'bronze';
    let scope = 'online';
    let unsubscribe = null;

    const escapeHtml = (value) => String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');

    function leagueDetails(id) {
        return LEAGUES.find(([leagueId]) => leagueId === id) || LEAGUES[0];
    }

    function updateLeagueCard() {
        const [, name, icon] = leagueDetails(league);
        document.getElementById('leagueIcon').textContent = icon;
        document.getElementById('leagueTitle').textContent = `${name} League`;
    }

    function render(entries) {
        const sorted = entries
            .map((entry) => ({
                uid: entry.uid,
                name: entry.name || entry.profile?.username || 'Learner',
                xp: Number(entry.xp ?? entry.duolingo?.weeklyXp ?? entry.duolingo?.totalXp ?? 0) || 0,
                me: Boolean(entry.me)
            }))
            .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
        const uid = FB?.auth?.currentUser?.uid;
        if (uid && !sorted.some((entry) => entry.me || entry.uid === uid)) {
            const localXp = Number(profile.duolingo?.weeklyXp ?? profile.xp) || 0;
            sorted.push({ uid, name: 'You', xp: localXp, me: true });
            sorted.sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
        }
        const myRank = sorted.findIndex((entry) => entry.me) + 1;
        const currentXp = (sorted.find((entry) => entry.me)?.xp
            ?? Number(profile.duolingo?.weeklyXp ?? profile.xp)) || 0;
        document.getElementById('leagueStatus').textContent =
            myRank > 0 ? `You're ranked #${myRank} of ${sorted.length} · ${currentXp} XP` : `${sorted.length} players · ${currentXp} XP`;
        document.getElementById('youStats').textContent = `${currentXp} XP · ${Number(profile.streak) || 0}🔥`;
        document.getElementById('leaderList').innerHTML = sorted.map((entry, index) => `
            <div class="leader-row ${entry.me ? 'me' : ''}">
                <div class="rank">${index + 1}</div>
                <div class="leader-name">${escapeHtml(entry.me ? 'You' : entry.name)}</div>
                <div class="leader-xp">${entry.xp} XP</div>
            </div>
        `).join('');
    }

    async function showFriends() {
        if (!FB?.auth?.currentUser) {
            render([{ name: profile.name || 'You', xp: Number(profile.xp) || 0, me: true }]);
            return;
        }
        const uid = FB.auth.currentUser.uid;
        try {
            const friends = await FB.loadFriendsProfiles(uid);
            render([
                { uid, name: 'You', xp: Number(profile.duolingo?.weeklyXp ?? profile.xp) || 0, me: true },
                ...friends.map((friend) => ({
                    uid: friend.uid,
                    name: friend.profile?.username || friend.name || 'Learner',
                    xp: friend.duolingo?.weeklyXp ?? friend.xp ?? 0
                }))
            ]);
        } catch (error) {
            console.warn('[leaderboards] Could not load friends:', error);
            render([{ uid, name: 'You', xp: Number(profile.duolingo?.weeklyXp ?? profile.xp) || 0, me: true }]);
        }
    }

    function showOnline() {
        if (!FB?.listenToLeaderboard) {
            render([{ name: profile.name || 'You', xp: Number(profile.duolingo?.weeklyXp ?? profile.xp) || 0, me: true }]);
            return;
        }
        if (unsubscribe) unsubscribe();
        unsubscribe = FB.listenToLeaderboard({
            field: 'duolingo.weeklyXp',
            leagueTier: league,
            max: 20,
            callback: async (users) => {
                const uid = FB.auth?.currentUser?.uid;
                let entries = users.map((user) => ({
                    uid: user.uid,
                    name: user.profile?.username || user.name || 'Learner',
                    xp: user.duolingo?.weeklyXp ?? user.xp ?? 0,
                    me: Boolean(uid && user.uid === uid)
                }));
                if (uid && !entries.some((entry) => entry.me)) {
                    try {
                        const me = await FB.loadUserDocument(uid);
                        if (me) entries.push({
                            uid,
                            name: me.profile?.username || me.name || 'You',
                            xp: me.duolingo?.weeklyXp ?? me.xp ?? 0,
                            me: true
                        });
                    } catch (error) {
                        console.warn('[leaderboards] Could not load your ranking:', error);
                    }
                }
                render(entries);
            }
        });
    }

    function setScope(nextScope) {
        scope = nextScope;
        document.getElementById('onlineTab').classList.toggle('active', scope === 'online');
        document.getElementById('friendsTab').classList.toggle('active', scope === 'friends');
        document.getElementById('onlineTab').setAttribute('aria-selected', String(scope === 'online'));
        document.getElementById('friendsTab').setAttribute('aria-selected', String(scope === 'friends'));
        if (unsubscribe) unsubscribe();
        unsubscribe = null;
        if (scope === 'online') showOnline();
        else showFriends();
    }

    const picker = document.getElementById('leaguePicker');
    picker.innerHTML = LEAGUES.map(([id, name, icon]) =>
        `<button type="button" class="league-option ${id === league ? 'active' : ''}" data-league="${id}" aria-pressed="${id === league}">${icon} ${name}</button>`
    ).join('');
    picker.querySelectorAll('[data-league]').forEach((button) => {
        button.addEventListener('click', () => {
            league = button.dataset.league;
            picker.querySelectorAll('[data-league]').forEach((option) => {
                const active = option.dataset.league === league;
                option.classList.toggle('active', active);
                option.setAttribute('aria-pressed', String(active));
            });
            updateLeagueCard();
            setScope('online');
        });
    });

    document.getElementById('onlineTab').addEventListener('click', () => setScope('online'));
    document.getElementById('friendsTab').addEventListener('click', () => setScope('friends'));
    updateLeagueCard();
    setScope('online');
})();
