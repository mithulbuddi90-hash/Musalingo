
        /* ============================================================
           Musalingo — profile page
           ============================================================ */

        // ── SAFE PARSE ──
        function safeParse(key, fallback) {
            try {
                const raw = localStorage.getItem(key);
                if (!raw) return fallback;
                const parsed = JSON.parse(raw);
                return parsed && typeof parsed === 'object' ? parsed : fallback;
            } catch (err) {
                console.warn(`[profile] Corrupted localStorage for ${key}; using defaults.`, err);
                return fallback;
            }
        }

        const DEFAULT_PROFILE = {
            name: 'Learner',
            email: '',
            streak: 0,
            diamonds: 0,
            xp: 0,
            hearts: 5,
            courses: [],
            friends: []
        };

        const stored = safeParse('MusalingoProfile', null);
        const profile = { ...DEFAULT_PROFILE, ...(stored || {}) };
        const courses = Array.isArray(profile.courses) ? profile.courses : [];
        const rawFriendUids = Array.isArray(profile.friends) ? profile.friends : [];

        const displayName = String(profile.name || 'Learner').trim() || 'Learner';
        const email = profile.email || localStorage.getItem('MusalingoUser') || 'Guest account';

        const completedLessons = courses.reduce((total, course) => {
            return total + (Array.isArray(course.lessons) ? course.lessons.filter(l => l && l.completed).length : 0);
        }, 0);

        // ── HEADER ──
        document.getElementById('profileName').textContent = displayName;
        document.getElementById('profileEmail').textContent = email;
        document.getElementById('avatar').textContent = (displayName[0] || 'L').toUpperCase();

        // ── STATS ──
        document.getElementById('streakValue').textContent = Number(profile.streak) || 0;
        document.getElementById('diamondValue').textContent = Number(profile.diamonds) || 0;
        document.getElementById('xpValue').textContent = Number(profile.xp) || 0;
        document.getElementById('lessonValue').textContent = completedLessons;

        // ── COURSES ──
        const courseList = document.getElementById('courseList');
        if (!courses.length) {
            courseList.innerHTML = '<div class="empty-state">No courses added yet.<br><a href="catalog.html">Choose a course →</a></div>';
        } else {
            courseList.innerHTML = courses.map(course => {
                const progress = Math.min(100, Math.max(0, Number(course.progress) || 0));
                const icon = course.icon || '📘';
                const name = String(course.name || course.id || 'Course');
                return `
                    <div class="course-row">
                        <div class="course-icon" aria-hidden="true">${escapeHtml(icon)}</div>
                        <div class="course-info">
                            <h3>${escapeHtml(name)}</h3>
                            <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}">
                                <div class="progress-fill" style="width:${progress}%"></div>
                            </div>
                        </div>
                        <span class="course-percent">${progress}%</span>
                    </div>
                `;
            }).join('');
        }

        // ── FRIENDS (async — reads real profiles from Firestore when signed in) ──
        const friendsList = document.getElementById('friendsList');
        const isSignedIn = localStorage.getItem('MusalingoLoggedIn') === 'true'
            && localStorage.getItem('MusalingoGuest') !== 'true';
        const uid = localStorage.getItem('MusalingoUid') || '';

        async function renderFriends() {
            if (!isSignedIn || !uid || rawFriendUids.length === 0) {
                friendsList.innerHTML = '<div class="empty-state">No friends yet.<br><a href="friends.html#friends">Add friends →</a></div>';
                return;
            }

            friendsList.innerHTML = '<div class="empty-state">Loading friends…</div>';

            try {
                const fb = await import('./firebase.js');
                const profiles = await fb.loadFriendsProfiles(uid);
                if (!Array.isArray(profiles) || profiles.length === 0) {
                    friendsList.innerHTML = '<div class="empty-state">No friends yet.<br><a href="friends.html#friends">Add friends →</a></div>';
                    return;
                }
                friendsList.innerHTML = profiles.map(f => {
                    const name = String(f.name || f.email || 'Friend');
                    const initial = name[0] ? name[0].toUpperCase() : '?';
                    const streak = Number(f.streak) || 0;
                    return `
                        <div class="friend-row">
                            <div class="friend-avatar" aria-hidden="true">${escapeHtml(initial)}</div>
                            <div class="friend-info">
                                <div class="friend-name">${escapeHtml(name)}</div>
                                <div class="friend-streak"><span class="fire">🔥</span> ${streak} day${streak === 1 ? '' : 's'} streak</div>
                            </div>
                        </div>
                    `;
                }).join('');
            } catch (err) {
                console.warn('[profile] Could not load friends:', err);
                friendsList.innerHTML = '<div class="empty-state">Could not load friends right now.<br><a href="friends.html#friends">Try the friends page →</a></div>';
            }
        }

        function escapeHtml(s) {
            return String(s ?? '').replace(/[&<>"']/g, c => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
            }[c]));
        }

        renderFriends();
    