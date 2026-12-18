(async () => {
    let FB = null;
    try {
        FB = await import('./firebase.js');
    } catch (error) {
        console.warn('[leaderboards] Firebase unavailable:', error);
    }

    const profile = (() => {
        try {
            return JSON.parse(localStorage.getItem('MusalingoProfile') || '{}') || {};
        } catch {
            return {};
        }
    })();
    const localXp = Number(profile.xp) || 0;
    const streak = Number(profile.streak) || 0;
    const localName = profile.name && !/^guest( learner)?$/i.test(profile.name) ? String(profile.name) : 'You';
    let scope = 'online';
    let unsubscribe = null;

    const escapeHtml = (value) => String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');

    function render(entries) {
        const sorted = entries
            .map((entry) => ({
                name: entry.name || entry.profile?.username || 'Learner',
                xp: Number(entry.xp ?? entry.duolingo?.weeklyXp ?? entry.duolingo?.totalXp ?? 0) || 0,
                me: Boolean(entry.me)
            }))
            .sort((a, b) => b.xp - a.xp);
        const myRank = sorted.findIndex((entry) => entry.me) + 1;
        document.getElementById('leagueStatus').textContent =
            myRank > 0 ? `You're ranked #${myRank} of ${sorted.length} · ${localXp} XP` : `${sorted.length} players · ${localXp} XP`;
        document.getElementById('youStats').textContent = `${localXp} XP · ${streak}🔥`;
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
            render([{ name: localName, xp: localXp, me: true }]);
            return;
        }
        const uid = FB.auth.currentUser.uid;
        const friends = await FB.loadFriendsProfiles(uid);
        render([
            { name: localName, xp: localXp, me: true },
            ...friends.map((friend) => ({
                name: friend.profile?.username || friend.name || 'Learner',
                xp: friend.duolingo?.weeklyXp ?? friend.xp ?? 0
            }))
        ]);
    }

    function showOnline() {
        if (!FB?.listenToLeaderboard) {
            render([{ name: localName, xp: localXp, me: true }]);
            return;
        }
        if (unsubscribe) unsubscribe();
        unsubscribe = FB.listenToLeaderboard({
            field: 'duolingo.weeklyXp',
            max: 20,
            callback: (users) => {
                const uid = FB.auth?.currentUser?.uid;
                render(users.map((user) => ({
                    name: user.profile?.username || user.name || 'Learner',
                    xp: user.duolingo?.weeklyXp ?? user.xp ?? 0,
                    me: Boolean(uid && user.uid === uid)
                })));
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

    document.getElementById('onlineTab').addEventListener('click', () => setScope('online'));
    document.getElementById('friendsTab').addEventListener('click', () => setScope('friends'));
    setScope('online');
})();
