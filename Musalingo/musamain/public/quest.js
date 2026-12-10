/* ============================================================
   Musalingo — quest.js (v3)
   Shared Quest System — defines window.MUSALINGO_QUESTS.
   Used by dashboard.html and quest.html.
   Must load BEFORE quest-page.js.
   ============================================================ */

(function () {
    'use strict';

    const QUEST_STORAGE_KEY = 'MusalingoProfile';
    const CHESS_QUEST_SCHEMA_VERSION = 2;
    const DEFAULT_PROGRESS = {
        lessons: 0,
        xp: 0,
        practice: 0,
        accuracy: 0,
        streak: 0,
        chessMatches: 0,
        chessWins: 0
    };

    function getTodayKey() {
        const today = new Date();
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        const day = String(today.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function getProgress(profile) {
        if (!profile) return { ...DEFAULT_PROGRESS };
        if (profile.dailyQuestDate !== getTodayKey()) {
            return { ...DEFAULT_PROGRESS };
        }
        const progress = profile.dailyQuestProgress || {};
        return {
            ...DEFAULT_PROGRESS,
            ...progress,
            ...(profile.dailyQuestSchemaVersion === CHESS_QUEST_SCHEMA_VERSION
                ? {}
                : { chessMatches: 0, chessWins: 0 })
        };
    }

    function getPool() {
        return [
            // ---- Lesson quests ----
            { id: 'lessons-1', icon: '🎯', title: 'Complete 1 lesson', detail: 'Finish one lesson today.', max: 1, type: 'lessons' },
            { id: 'lessons-2', icon: '📚', title: 'Complete 2 lessons', detail: 'Finish two lessons today.', max: 2, type: 'lessons' },
            { id: 'lessons-3', icon: '📖', title: 'Complete 3 lessons', detail: 'Finish three lessons today.', max: 3, type: 'lessons' },

            // ---- XP quests ----
            { id: 'xp-20', icon: '⭐', title: 'Earn 20 XP', detail: 'Earn XP from today\'s lessons.', max: 20, type: 'xp' },
            { id: 'xp-50', icon: '🌟', title: 'Earn 50 XP', detail: 'Earn 50 XP from today\'s lessons.', max: 50, type: 'xp' },
            { id: 'xp-100', icon: '💫', title: 'Earn 100 XP', detail: 'Earn 100 XP today.', max: 100, type: 'xp' },

            // ---- Practice quests ----
            { id: 'practice-5', icon: '⏱️', title: 'Practice for 5 minutes', detail: 'Build five minutes of practice today.', max: 5, type: 'practice' },
            { id: 'practice-10', icon: '⏱️', title: 'Practice for 10 minutes', detail: 'Build ten minutes of practice today.', max: 10, type: 'practice' },
            { id: 'practice-15', icon: '⏱️', title: 'Practice for 15 minutes', detail: 'Build fifteen minutes of practice today.', max: 15, type: 'practice' },

            // ---- Accuracy quests ----
            { id: 'accuracy-70', icon: '🎯', title: 'Get 70% accuracy in a lesson', detail: 'Reach 70% accuracy today.', max: 70, type: 'accuracy' },
            { id: 'accuracy-80', icon: '💯', title: 'Get 80% accuracy in a lesson', detail: 'Reach 80% accuracy today.', max: 80, type: 'accuracy' },
            { id: 'accuracy-90', icon: '🏅', title: 'Get 90% accuracy in a lesson', detail: 'Reach 90% accuracy today.', max: 90, type: 'accuracy' },

            // ---- Streak quests ----
            { id: 'streak-keep', icon: '🔥', title: 'Keep your learning streak', detail: 'Complete a lesson today.', max: 1, type: 'streak' },

            // ---- Chess quests ----
            { id: 'chess-1', icon: '♟️', title: 'Play 1 chess match', detail: 'Play a chess match today.', max: 1, type: 'chessMatches' },
            { id: 'chess-2', icon: '♞', title: 'Play 2 chess matches', detail: 'Play two chess matches today.', max: 2, type: 'chessMatches' },
            { id: 'chess-win-1', icon: '🏆', title: 'Win 1 chess match', detail: 'Beat your opponent in chess today.', max: 1, type: 'chessWins' },
            { id: 'chess-win-3', icon: '👑', title: 'Win 3 chess matches', detail: 'Win three chess matches today.', max: 3, type: 'chessWins' }
        ];
    }

    function getDailyQuests(profile) {
        const pool = getPool();
        const progress = getProgress(profile);

        // Pick 3 quests for today, deterministic per day
        const dayNumber = Math.floor(new Date(`${getTodayKey()}T00:00:00Z`).getTime() / 86400000);
        const start = dayNumber % pool.length;

        const selectedQuests = [
            pool[start],
            pool[(start + 5) % pool.length],
            pool[(start + 11) % pool.length]
        ];

        return selectedQuests.map(quest => {
            const currentVal = Number(progress[quest.type]) || 0;
            return {
                ...quest,
                current: currentVal,
                isComplete: currentVal >= quest.max
            };
        });
    }

    function grantDailyRewards(profile) {
        if (!profile) return { rewards: [], changed: false };

        const today = getTodayKey();
        let changed = false;

        if (profile.dailyQuestRewardDate !== today) {
            profile.dailyQuestRewardDate = today;
            profile.dailyQuestRewards = [];
            changed = true;
        }

        const rewards = Array.isArray(profile.dailyQuestRewards) ? profile.dailyQuestRewards : [];
        const todayQuests = getDailyQuests(profile);
        const completedIds = todayQuests
            .filter(quest => quest.isComplete)
            .map(quest => quest.id);

        profile.inventory = Array.isArray(profile.inventory) ? profile.inventory : [];

        completedIds.forEach(questId => {
            if (rewards.includes(questId)) return;
            profile.inventory.push('quest-chest');
            profile.diamonds = (Number(profile.diamonds) || 0) + 25;
            rewards.push(questId);
            changed = true;
            window.SFX?.reward?.();
        });

        // Mega chest when ALL 3 quests done
        if (completedIds.length === todayQuests.length && !rewards.includes('mega-chest')) {
            profile.inventory.push('mega-quest-chest');
            profile.diamonds = (Number(profile.diamonds) || 0) + 100;
            rewards.push('mega-chest');
            changed = true;
            window.SFX?.achievement?.();
        }

        profile.dailyQuestRewards = rewards;

        try {
            localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(profile));
        } catch (err) {
            console.warn('[quest] Could not save profile after granting rewards:', err);
        }

        return { rewards, changed };
    }

    /* ---------- helper for other pages to record activity ---------- */
    function bumpDailyProgress(field, amount = 1) {
        try {
            const raw = localStorage.getItem(QUEST_STORAGE_KEY);
            if (!raw) return;
            const profile = JSON.parse(raw);
            if (!profile || typeof profile !== 'object') return;

            const today = getTodayKey();
            if (profile.dailyQuestDate !== today) {
                profile.dailyQuestDate = today;
                profile.dailyQuestProgress = { ...DEFAULT_PROGRESS };
                profile.dailyQuestSchemaVersion = CHESS_QUEST_SCHEMA_VERSION;
            } else if (profile.dailyQuestSchemaVersion !== CHESS_QUEST_SCHEMA_VERSION) {
                profile.dailyQuestProgress = {
                    ...profile.dailyQuestProgress,
                    chessMatches: 0,
                    chessWins: 0
                };
                profile.dailyQuestSchemaVersion = CHESS_QUEST_SCHEMA_VERSION;
            }

            profile.dailyQuestProgress = profile.dailyQuestProgress || {};
            const prev = Number(profile.dailyQuestProgress[field]) || 0;
            profile.dailyQuestProgress[field] = field === 'accuracy'
                ? Math.max(prev, Number(amount) || 0)   // accuracy = best-of, not sum
                : prev + (Number(amount) || 0);

            localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(profile));
            return profile;
        } catch (err) {
            console.warn('[quest] bumpDailyProgress failed:', err);
            return null;
        }
    }

    window.MUSALINGO_QUESTS = {
        getTodayKey,
        getProgress,
        getPool,
        getDailyQuests,
        grantDailyRewards,
        bumpDailyProgress
    };

    console.log('[quest] MUSALINGO_QUESTS loaded with', getPool().length, 'quests in pool');
})();