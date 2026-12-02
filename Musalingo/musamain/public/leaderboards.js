
        const profile = JSON.parse(localStorage.getItem('MusalingoProfile') || '{}');
        const xp = Number(profile.xp) || 0;
        const streak = Number(profile.streak) || 0;
        const name = (profile.name && !/^guest( learner)?$/i.test(profile.name)) ? profile.name : 'You';

        // Sample leaderboard — replace with Firestore aggregation post-beta
        const sample = [
            { name: 'Wren', xp: 1125 },
            { name: 'Kai', xp: 940 },
            { name: 'Aster', xp: 820 },
            { name: 'Juno', xp: 760 },
            { name: 'Sage', xp: 690 },
            { name: 'Rowan', xp: 610 },
            { name: 'Iris', xp: 540 }
        ];

        // Insert the user into the sorted list by XP
        const all = [...sample, { name, xp, me: true }]
            .sort((a, b) => b.xp - a.xp);

        const myRank = all.findIndex(p => p.me) + 1;
        document.getElementById('leagueStatus').textContent = `You're ranked #${myRank} of ${all.length} · ${xp} XP`;
        document.getElementById('youStats').textContent = `${xp} XP · ${streak}🔥`;

        document.getElementById('leaderList').innerHTML = all.map((p, i) => `
            <div class="leader-row ${p.me ? 'me' : ''}">
                <div class="rank">${i + 1}</div>
                <div class="leader-name">${p.me ? 'You' : p.name}</div>
                <div class="leader-xp">${p.xp} XP</div>
            </div>
        `).join('');
    