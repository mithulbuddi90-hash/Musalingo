/* ============================================================
   Musalingo — quest-page.js
   Page logic for quest.html. Loaded AFTER quest.js and sounds.js.
   Does NOT define MUSALINGO_QUESTS — that's quest.js's job.
   ============================================================ */

(function () {
    'use strict';

    /* ---------- safe localStorage parse ---------- */
    function safeParse(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return fallback;
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : fallback;
        } catch (err) {
            console.warn('[quest] Corrupted localStorage for ' + key + '; using defaults.', err);
            return fallback;
        }
    }

    const profile = safeParse('MusalingoProfile', { courses: [] });
    const settings = safeParse('MusalingoSettings', {});
    profile.inventory = Array.isArray(profile.inventory) ? profile.inventory : [];

    /* ---------- DOM (null-safe) ---------- */
    const $ = (id) => document.getElementById(id);
    const subtitleEl = $('questSubtitle');
    const listEl = $('questList');
    const noteEl = $('questNote');
    const rewardPanel = $('rewardPanel');
    const rewardList = $('rewardList');
    const ringEl = $('questRing');
    const ringCountEl = $('questRingCount');
    const progressTitleEl = $('questProgressTitle');
    const progressTextEl = $('questProgressText');
    const progressFillEl = $('questProgressFill');
    const speechEl = $('questSpeech');

    /* ---------- helpers ---------- */
    function escapeHtml(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
        }[c]));
    }

    function clamp01(n) {
        return Math.max(0, Math.min(1, n));
    }

    function setSpeech(text) {
        if (speechEl) speechEl.textContent = text;
    }

    function setText(el, text) {
        if (el) el.textContent = text;
    }

    function showRewardPanel(show) {
        if (rewardPanel) rewardPanel.hidden = !show;
    }

    /* ---------- quest system loader ---------- */
    function loadQuestSystem() {
        const Q = window.MUSALINGO_QUESTS;
        if (!Q || typeof Q.getDailyQuests !== 'function') {
            return { ok: false, reason: 'missing' };
        }
        return { ok: true, Q };
    }

    /* ---------- render: quest list ---------- */
    function renderQuestList(quests) {
        if (!listEl) return;
        listEl.innerHTML = quests.map(quest => {
            const isComplete = !!quest.isComplete;
            const max = Number(quest.max) || 1;
            const current = Number(quest.current) || 0;
            const pct = Math.round(clamp01(current / max) * 100);
            const shown = Math.min(current, max);
            const aria = `${quest.title}${isComplete ? ' completed' : ' not completed'}`;
            return `
                <article class="quest-card${isComplete ? ' completed' : ''}" role="status" aria-label="${escapeHtml(aria)}">
                    <div class="quest-icon" aria-hidden="true">${escapeHtml(quest.icon || '🎯')}</div>
                    <div class="quest-copy">
                        <h2>${escapeHtml(quest.title || 'Quest')}</h2>
                        <p>${escapeHtml(quest.detail || '')}</p>
                        <div class="quest-mini-bar" aria-hidden="true">
                            <div class="quest-mini-fill" style="width:${pct}%"></div>
                        </div>
                        <div class="quest-mini-label">${shown} / ${max}</div>
                    </div>
                    <span class="tick" aria-hidden="true">✓</span>
                </article>
            `;
        }).join('');
    }

    /* ---------- render: progress ring + bar ---------- */
    function renderProgress(completedCount, total) {
        const safeTotal = total > 0 ? total : 1;
        const pctDone = completedCount / safeTotal;

        if (ringEl) ringEl.style.setProperty('--pct', String(pctDone * 100));
        setText(ringCountEl, `${completedCount}/${total}`);
        if (progressFillEl) progressFillEl.style.width = `${pctDone * 100}%`;

        if (completedCount === total && total > 0) {
            setText(progressTitleEl, 'All quests complete! 🎉');
            setText(progressTextEl, 'Mega Chest unlocked — come back tomorrow for new quests.');
            setSpeech('You did it! Mega Chest unlocked! 🎉');
        } else if (completedCount === 0) {
            setText(progressTitleEl, 'Let’s get started!');
            setText(progressTextEl, 'Finish all three quests to unlock the Mega Chest.');
            setSpeech('Let’s crush today’s quests!');
        } else {
            const left = total - completedCount;
            setText(progressTitleEl, 'Keep going!');
            setText(progressTextEl, `${left} quest${left === 1 ? '' : 's'} left to unlock the Mega Chest.`);
            setSpeech('Nice progress — keep going!');
        }
    }

    /* ---------- render: rewards ---------- */
    function renderRewards() {
        const rewards = Array.isArray(profile.dailyQuestRewards) ? profile.dailyQuestRewards : [];
        if (!rewards.length) {
            showRewardPanel(false);
            return;
        }
        showRewardPanel(true);
        if (!rewardList) return;
        rewardList.innerHTML = rewards.map(reward => reward === 'mega-chest'
            ? '<div class="reward-card mega"><span class="chest-icon">👑</span><div><strong>Mega Chest</strong><span>+100 diamonds</span></div></div>'
            : '<div class="reward-card"><span class="chest-icon">🎁</span><div><strong>Quest Chest</strong><span>+25 diamonds</span></div></div>'
        ).join('');
    }

    /* ---------- noGamification state ---------- */
    function renderDisabledState() {
        setText(subtitleEl, 'Quests are turned off in Remove Bloat settings.');
        if (noteEl) noteEl.hidden = true;
        showRewardPanel(false);
        if (listEl) listEl.innerHTML =
            '<div class="note">Turn gamification back on to see daily quests.</div>';
        setSpeech('Quests are off right now.');
        // Hide the progress row so it doesn't show 0/3 misleadingly
        const progressRow = document.querySelector('.quest-progress-row');
        if (progressRow) progressRow.hidden = true;
    }

    /* ---------- failed-to-load state ---------- */
    function renderLoadFailure(reason) {
        console.error('[quest-page] Quest system not available:', reason);
        setText(subtitleEl, 'Quest system failed to load. Reload the page.');
        setSpeech('Oops — try reloading.');
        if (listEl) {
            listEl.innerHTML =
                '<div class="note">Could not load quests. Check that <code>quest.js</code> is loaded before <code>quest-page.js</code>.</div>';
        }
        showRewardPanel(false);
        const progressRow = document.querySelector('.quest-progress-row');
        if (progressRow) progressRow.hidden = true;
    }

    /* ---------- main render ---------- */
    function renderQuests() {
        if (settings.noGamification) {
            renderDisabledState();
            return;
        }

        const loaded = loadQuestSystem();
        if (!loaded.ok) {
            renderLoadFailure(loaded.reason);
            return;
        }

        const Q = loaded.Q;

        let quests;
        try {
            quests = Q.getDailyQuests(profile);
        } catch (err) {
            console.error('[quest-page] getDailyQuests threw:', err);
            renderLoadFailure('getDailyQuests threw');
            return;
        }

        if (!Array.isArray(quests)) {
            renderLoadFailure('getDailyQuests did not return an array');
            return;
        }

        const completedCount = quests.filter(q => q && q.isComplete).length;

        // Grant rewards (quest.js handles persistence). Guard in case it's missing.
        if (typeof Q.grantDailyRewards === 'function') {
            try {
                Q.grantDailyRewards(profile);
            } catch (err) {
                console.warn('[quest-page] grantDailyRewards failed:', err);
            }
        }

        renderQuestList(quests);
        renderProgress(completedCount, quests.length);
        renderRewards();

        // Restore the progress row in case a previous render hid it
        const progressRow = document.querySelector('.quest-progress-row');
        if (progressRow) progressRow.hidden = false;
    }

    /* ---------- boot ---------- */
    function boot() {
        try {
            renderQuests();
        } catch (err) {
            console.error('[quest-page] render failed:', err);
            setText(subtitleEl, 'Could not load quests. Reload to try again.');
            setSpeech('Something went wrong.');
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();