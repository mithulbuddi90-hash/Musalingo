(function applyBloatSettings() {
    let settings = {};
    try {
        settings = JSON.parse(localStorage.getItem('MusalingoSettings') || '{}') || {};
    } catch (e) {
        console.warn('[bloat.js] Corrupted settings, using defaults.');
    }

    function hide(element) {
        if (!element) return;
        element.hidden = true;
        element.style.display = 'none';
    }

    if (settings.noGamification) {
        document.body.classList.add('no-gamification');
        hide(document.getElementById('diamondLink')?.closest('.stat-pill'));
        hide(document.getElementById('heartLink')?.closest('.stat-pill'));
        hide(document.getElementById('dailyQuestList')?.closest('.mini-card'));
        hide(document.getElementById('shopGrid'));
        hide(document.getElementById('diamondInfo')?.closest('.pill-row'));
        hide(document.getElementById('questList'));
        hide(document.getElementById('rewardPanel'));

        const shopSubtitle = document.getElementById('shopSubtitle');
        if (document.getElementById('shopGrid') && shopSubtitle) {
            shopSubtitle.textContent = 'Rewards are turned off in Remove Bloat settings.';
            const shopMessage = document.getElementById('shopMessage');
            if (shopMessage) shopMessage.textContent = 'The shop is disabled while gamification is turned off.';
        }
        const questSubtitle = document.getElementById('questSubtitle');
        if (questSubtitle) questSubtitle.textContent = 'Quests are turned off in Remove Bloat settings.';

        document.querySelectorAll('.nav-item, .nav a').forEach(link => {
            if (/^(shop|quests?)$/i.test(link.textContent.trim())) hide(link);
        });
        document.querySelectorAll('.path-chest').forEach(hide);
        const xpStat = document.getElementById('completionXp')?.closest('.completion-stat');
        hide(xpStat);
        const lessonStatus = document.getElementById('statusText');
        if (lessonStatus) lessonStatus.textContent = 'Complete the lesson to save your learning progress.';
        ['diamondValue', 'xpValue'].forEach(id => {
            hide(document.getElementById(id)?.closest('.stat'));
        });
    }

    if (settings.noHearts) {
        hide(document.getElementById('heartLink')?.closest('.stat-pill'));
    }

    if (settings.noStreaks) {
        document.body.classList.add('no-streaks');
        hide(document.getElementById('streakSection'));
        hide(document.getElementById('streakLink')?.closest('.stat-pill'));
        hide(document.getElementById('streakValue')?.closest('.stat'));
        document.querySelectorAll('.friend-streak').forEach(hide);
        document.querySelectorAll('.nav-item, .nav a').forEach(link => {
            if (/^streaks?$/i.test(link.textContent.trim())) hide(link);
        });
    }

    if (settings.noLeaderboards) {
        document.body.classList.add('no-leaderboards');
        document.querySelectorAll('.nav-item, .nav a').forEach(link => {
            if (/^leaderboards?$/i.test(link.textContent.trim())) hide(link);
        });
    }

    const pageName = window.location.pathname.match(/\/(dashboard|settings)\.html$/)?.[1];
    const isGuest = localStorage.getItem('MusalingoGuest') === 'true';
    let hasShownPrompt = false;
    try {
        hasShownPrompt = sessionStorage.getItem(`MusalingoGuestPromptShown:${pageName}`) === 'true';
    } catch {
        hasShownPrompt = false;
    }

    if (isGuest && pageName && !hasShownPrompt) {
        const overlay = document.createElement('div');
        overlay.className = 'guest-progress-overlay';
        overlay.innerHTML = `
            <section class="guest-progress-dialog" role="dialog" aria-modal="true"
                aria-labelledby="guest-progress-title" aria-describedby="guest-progress-description">
                <button class="guest-progress-close" type="button" aria-label="Close">×</button>
                <div class="guest-progress-icon" aria-hidden="true">🔒</div>
                <h2 id="guest-progress-title">Save your progress</h2>
                <p id="guest-progress-description">
                    You're using a guest account. Sign in so your learning progress is saved and available on every device.
                </p>
                <div class="guest-progress-actions">
                    <a class="guest-progress-sign-in" href="signin.html">Sign in</a>
                    <button class="guest-progress-later" type="button">Maybe later</button>
                </div>
            </section>
        `;

        const close = () => {
            overlay.remove();
            document.body.classList.remove('guest-progress-open');
        };

        overlay.querySelector('.guest-progress-close').addEventListener('click', close);
        overlay.querySelector('.guest-progress-later').addEventListener('click', close);
        overlay.addEventListener('click', event => {
            if (event.target === overlay) close();
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && overlay.isConnected) close();
        }, { once: true });

        document.body.append(overlay);
        document.body.classList.add('guest-progress-open');
        try {
            sessionStorage.setItem(`MusalingoGuestPromptShown:${pageName}`, 'true');
        } catch {
            console.warn('[bloat.js] Could not remember the guest progress prompt.');
        }
        overlay.querySelector('.guest-progress-close').focus();
    }
})();
