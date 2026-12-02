
        /* ============================================================
           Musalingo — settings.js (inline)
           ============================================================ */

        // SAFE JSON PARSE
        function safeParse(key, fallback) {
            try {
                const item = localStorage.getItem(key);
                return item ? JSON.parse(item) : fallback;
            } catch (e) {
                console.warn(`Corrupted localStorage for ${key}, resetting.`);
                return fallback;
            }
        }

        /* ---------- DEFAULT STATE ---------- */
        const DEFAULT_SETTINGS = {
            theme: 'light',
            accent: '#EC96C7',
            shadow: '',
            notifications: true,
            sound: true,
            noGamification: false,
            noStreaks: false,
            noHearts: false,
            noLeaderboards: false,
            noNonsense: false,
            publicProfile: true,
            showFriends: true
        };

        /* ---------- LOAD ---------- */
        let profile = safeParse('MusalingoProfile', { courses: [] });
        if (!Array.isArray(profile.courses)) profile.courses = [];

        const settings = Object.assign({}, DEFAULT_SETTINGS, safeParse('MusalingoSettings', {}));
        let shadowWasCustomized = Boolean(settings.shadow);

        /* ---------- HELPERS ---------- */
        function darkenAccent(hex, amount) {
            if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#bd78a0';
            const channels = [1, 3, 5].map(index =>
                Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(index, index + 2), 16) * (1 - amount))))
            );
            return '#' + channels.map(c => c.toString(16).padStart(2, '0')).join('');
        }

        function showMessage(text, type = 'success') {
            const el = document.getElementById('message');
            el.textContent = text;
            el.className = `message ${type}`;
            if (type === 'success') {
                clearTimeout(showMessage._timer);
                showMessage._timer = setTimeout(() => {
                    el.className = 'message';
                }, 3000);
            }
        }

        function applyTheme(s) {
            const root = document.documentElement;
            const darkMode = s.theme === 'dark'
                || (s.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
            root.style.setProperty('--accent', s.accent);
            root.style.setProperty('--accent-dark', darkenAccent(s.accent, 0.2));
            root.style.setProperty('--accent-shadow', s.shadow || darkenAccent(s.accent, 0.2));
            root.style.setProperty('--bg', darkMode ? '#111827' : '#f7f8fc');
            root.style.setProperty('--card', darkMode ? '#1f2937' : '#ffffff');
            root.style.setProperty('--panel', darkMode ? '#1f2937' : '#ffffff');
            root.style.setProperty('--panel-2', darkMode ? '#273449' : '#f3f6fb');
            root.style.setProperty('--text', darkMode ? '#e5e7eb' : '#1f2937');
            root.style.setProperty('--muted', darkMode ? '#aeb9ca' : '#6b7280');
            root.style.setProperty('--border', darkMode ? '#374151' : '#e5e7eb');
            root.style.colorScheme = darkMode ? 'dark' : 'light';
            document.body.classList.toggle('dark-mode', darkMode);
            document.body.classList.toggle('light-mode', !darkMode);
        }

        function escapeHtml(s) {
            return String(s ?? '').replace(/[&<>"']/g, c => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
            }[c]));
        }

        /* ---------- COURSE LIST (With Reset Level) ---------- */
        function renderCourses() {
            const courseList = document.getElementById('courseList');
            if (!profile.courses.length) {
                courseList.innerHTML = '<p class="empty-courses">No courses added yet. Visit the dashboard to pick one.</p>';
                return;
            }
            courseList.innerHTML = profile.courses.map(course => `
                <div class="course-row">
                    <span>${escapeHtml(course.name || course.id)}</span>
                    <div class="course-actions">
                        <button class="btn-small btn-reset-level" type="button" data-reset-id="${escapeHtml(course.id)}">Reset Level</button>
                        <button class="btn-small btn-remove-course" type="button" data-course-id="${escapeHtml(course.id)}">Remove</button>
                    </div>
                </div>
            `).join('');

            // Handle Remove
            courseList.querySelectorAll('.btn-remove-course').forEach(button => {
                button.addEventListener('click', () => {
                    const courseId = button.dataset.courseId;
                    const course = profile.courses.find(item => item.id === courseId);
                    if (!course) return;
                    const lessonCount = Array.isArray(course.lessons) ? course.lessons.filter(l => l.completed).length : 0;
                    const warning = lessonCount > 0
                        ? `\n\nThis will also delete progress on ${lessonCount} completed lesson${lessonCount === 1 ? '' : 's'}.`
                        : '';
                    if (!confirm(`Remove ${course.name || course.id}?${warning}`)) return;
                    profile.courses = profile.courses.filter(item => item.id !== courseId);
                    if (profile.activeCourseId === courseId) profile.activeCourseId = null;
                    localStorage.setItem('MusalingoProfile', JSON.stringify(profile));
                    renderCourses();
                    showMessage(`Removed ${course.name || course.id}.`);
                    if (typeof SFX !== 'undefined') SFX.correct();
                });
            });

            // Handle Reset Level (Per Course)
            courseList.querySelectorAll('.btn-reset-level').forEach(button => {
                button.addEventListener('click', () => {
                    const courseId = button.dataset.resetId;
                    const course = profile.courses.find(item => item.id === courseId);
                    if (!course) return;
                    if (!confirm(`Reset your level for ${course.name || course.id}? You will start from Unit 1 again.`)) return;

                    delete course.learningProfile;
                    localStorage.setItem('MusalingoProfile', JSON.stringify(profile));

                    showMessage(`Level reset for ${course.name || course.id}. You can redo the interview next time.`);
                    if (typeof SFX !== 'undefined') SFX.correct();
                });
            });
        }

        /* ---------- POPULATE FORM ---------- */
        document.getElementById('nameInput').value = profile.name || '';
        document.getElementById('themeSelect').value = settings.theme;
        document.getElementById('accentPicker').value = settings.accent;
        document.getElementById('shadowPicker').value = settings.shadow || darkenAccent(settings.accent, 0.2);
        document.getElementById('soundToggle').checked = settings.sound !== false;
        document.getElementById('notificationsToggle').checked = settings.notifications !== false;
        document.getElementById('noGamification').checked = !!settings.noGamification;
        document.getElementById('noStreaks').checked = !!settings.noStreaks;
        document.getElementById('noHearts').checked = !!settings.noHearts;
        document.getElementById('noLeaderboards').checked = !!settings.noLeaderboards;
        document.getElementById('noNonsense').checked = !!settings.noNonsense;
        document.getElementById('publicProfile').checked = settings.publicProfile !== false;
        document.getElementById('showFriends').checked = settings.showFriends !== false;

        applyTheme(settings);
        renderCourses();

        /* ---------- LIVE PREVIEW ---------- */
        let previewSettings = { ...settings };
        const systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const updateSystemPreview = () => {
            if (previewSettings.theme === 'system') applyTheme(previewSettings);
        };
        if (systemThemeQuery.addEventListener) systemThemeQuery.addEventListener('change', updateSystemPreview);
        else systemThemeQuery.addListener(updateSystemPreview);

        document.getElementById('themeSelect').addEventListener('change', (e) => {
            previewSettings = { ...settings, theme: e.target.value };
            applyTheme(previewSettings);
            if (typeof SFX !== 'undefined') SFX.click();
        });

        document.getElementById('accentPicker').addEventListener('input', (e) => {
            const accent = e.target.value;
            if (!shadowWasCustomized) {
                document.getElementById('shadowPicker').value = darkenAccent(accent, 0.2);
            }
            const preview = {
                ...previewSettings,
                accent,
                shadow: shadowWasCustomized ? document.getElementById('shadowPicker').value : ''
            };
            previewSettings = preview;
            applyTheme(preview);
        });

        document.getElementById('shadowPicker').addEventListener('input', () => {
            shadowWasCustomized = true;
            previewSettings = {
                ...previewSettings,
                accent: document.getElementById('accentPicker').value,
                shadow: document.getElementById('shadowPicker').value
            };
            applyTheme(previewSettings);
        });

        document.getElementById('soundToggle').addEventListener('change', (e) => {
            if (e.target.checked && typeof SFX !== 'undefined') SFX.correct();
        });

        /* ---------- TEST SOUND BUTTON (Fixed) ---------- */
        document.getElementById('testSoundBtn').addEventListener('click', async () => {
            if (typeof SFX === 'undefined') {
                showMessage('Sound engine not loaded. Check that sounds.js exists.', 'error');
                return;
            }

            const currentSettings = safeParse('MusalingoSettings', {}) || {};
            const appSettings = safeParse('MusalingoAppSettings', {}) || {};
            const originalMainSound = currentSettings.sound;
            const originalAppSound = appSettings.sound;
            const hadMainSound = Object.prototype.hasOwnProperty.call(currentSettings, 'sound');
            const hadAppSound = Object.prototype.hasOwnProperty.call(appSettings, 'sound');

            currentSettings.sound = true;
            appSettings.sound = true;
            localStorage.setItem('MusalingoSettings', JSON.stringify(currentSettings));
            localStorage.setItem('MusalingoAppSettings', JSON.stringify(appSettings));

            try {
                if (!await SFX.unlock()) {
                    showMessage('Could not start audio. Try clicking the test button again.', 'error');
                    return;
                }
                SFX.correct();
            } finally {
                const restoreSound = (key, original, existed) => {
                    const saved = safeParse(key, {}) || {};
                    if (existed) saved.sound = original;
                    else delete saved.sound;
                    localStorage.setItem(key, JSON.stringify(saved));
                };
                restoreSound('MusalingoSettings', originalMainSound, hadMainSound);
                restoreSound('MusalingoAppSettings', originalAppSound, hadAppSound);
            }
        });

        /* ---------- SAVE ---------- */
        document.getElementById('saveBtn').addEventListener('click', () => {
            const displayName = document.getElementById('nameInput').value.trim();

            if (!displayName) {
                showMessage('Display name cannot be empty.', 'error');
                if (typeof SFX !== 'undefined') SFX.error();
                return;
            }

            const newSettings = {
                theme: document.getElementById('themeSelect').value,
                accent: document.getElementById('accentPicker').value,
                shadow: shadowWasCustomized ? document.getElementById('shadowPicker').value : '',
                sound: document.getElementById('soundToggle').checked,
                notifications: document.getElementById('notificationsToggle').checked,
                noGamification: document.getElementById('noGamification').checked,
                noStreaks: document.getElementById('noStreaks').checked,
                noHearts: document.getElementById('noHearts').checked,
                noLeaderboards: document.getElementById('noLeaderboards').checked,
                noNonsense: document.getElementById('noNonsense').checked,
                publicProfile: document.getElementById('publicProfile').checked,
                showFriends: document.getElementById('showFriends').checked
            };

            localStorage.setItem('MusalingoSettings', JSON.stringify(newSettings));
            const appSettings = safeParse('MusalingoAppSettings', {});
            appSettings.sound = newSettings.sound;
            appSettings.notifications = newSettings.notifications;
            localStorage.setItem('MusalingoAppSettings', JSON.stringify(appSettings));

            profile.name = displayName;
            localStorage.setItem('MusalingoProfile', JSON.stringify(profile));

            applyTheme(newSettings);
            showMessage('Settings saved!');

            if (typeof SFX !== 'undefined') {
                if (newSettings.sound) SFX.correct();
            }

            setTimeout(() => {
                window.location.href = 'dashboard.html';
            }, 600);
        });

        /* ---------- RESET PROGRESS ---------- */
        document.getElementById('resetBtn').addEventListener('click', () => {
            if (!confirm('Reset all learning progress?\n\nThis clears your courses and lesson history but keeps your name, theme, and settings.')) return;

            profile.courses = [];
            profile.streak = 0;
            profile.xp = 0;
            profile.lastLessonDate = null;
            profile.lastActiveDate = null;
            profile.streakStatus = 'inactive';
            profile.lessonDates = [];
            profile.activeCourseId = null;
            profile.dailyQuestDate = null;
            profile.dailyQuestProgress = { xp: 0, lessons: 0, practice: 0, accuracy: 0, streak: 0 };
            localStorage.setItem('MusalingoProfile', JSON.stringify(profile));

            renderCourses();
            showMessage('Progress reset. Your courses will need to be added again.');
            if (typeof SFX !== 'undefined') SFX.correct();
        });

        /* ---------- DELETE ALL DATA ---------- */
        document.getElementById('deleteBtn').addEventListener('click', () => {
            if (!confirm(
                'Delete ALL data?\n\nThis will remove:\n' +
                '• Your profile and courses\n' +
                '• All learning progress\n' +
                '• Login state (you will be signed out)\n\n' +
                'Your theme and sound settings will be kept.'
            )) return;

            const themeToKeep = localStorage.getItem('MusalingoSettings');
            const appSettingsToKeep = localStorage.getItem('MusalingoAppSettings');

            localStorage.clear();

            if (themeToKeep) localStorage.setItem('MusalingoSettings', themeToKeep);
            if (appSettingsToKeep) localStorage.setItem('MusalingoAppSettings', appSettingsToKeep);

            (async () => {
                try {
                    const { getAuth, signOut } = await import('https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js');
                    const { app } = await import('./firebase.js');
                    const auth = getAuth(app);
                    if (auth.currentUser) await signOut(auth);
                } catch (e) { /* firebase not available, ignore */ }
            })();

            showMessage('All data deleted. Redirecting…', 'error');
            setTimeout(() => {
                window.location.href = 'index.html';
            }, 800);
        });
    