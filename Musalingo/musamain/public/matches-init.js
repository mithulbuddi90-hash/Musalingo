
        (function bridgeMusalingoIdentity() {
            let profile = {};
            try { profile = JSON.parse(localStorage.getItem('MusalingoProfile') || '{}') || {}; } catch (e) { }
            const activeId = profile.activeCourseId || (profile.courses && profile.courses[0] && profile.courses[0].id) || null;
            if (activeId && activeId !== 'chess') {
                document.getElementById('courseGuard').style.display = 'block';
                document.getElementById('appMain').style.display = 'none';
            }
            const displayName =
                (profile.name && !/^guest( learner)?$/i.test(profile.name) && profile.name) ||
                (localStorage.getItem('MusalingoUser') || '').split('@')[0] ||
                'Player';
            const badge = document.getElementById('userBadge');
            if (badge) {
                badge.textContent = '@' + displayName;
                badge.title = displayName + ' — view profile';
            }
            window.__musalingoPlayerName = displayName;
        })();
    