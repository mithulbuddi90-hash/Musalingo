
        /* ============================================================
           Musalingo — catalog page (Duolingo-style)
           ============================================================ */

        // ---------- SAFE JSON PARSE ----------
        function safeParse(key, fallback) {
            try {
                const item = localStorage.getItem(key);
                return item ? JSON.parse(item) : fallback;
            } catch (e) {
                console.warn(`Corrupted localStorage for ${key}, resetting.`);
                return fallback;
            }
        }

        // ---------- THEME ----------
        const savedTheme = safeParse('MusalingoSettings', { theme: 'light' });
        document.body.classList.toggle('dark-mode', savedTheme.theme === 'dark');

        // ---------- CURRICULUM (declared ONCE, guarded correctly) ----------
        const curriculum = window.MUSALINGO_CURRICULUM;
        const contentArea = document.getElementById('contentArea');

        if (!curriculum || typeof curriculum.getCourseLessons !== 'function' || !curriculum.courses) {
            contentArea.innerHTML = `
                <div class="empty-state">
                    Course list failed to load.<br>
                    Check your connection and reload the page.<br><br>
                    <a href="javascript:location.reload()">Reload</a>
                </div>`;
            throw new Error('[catalog] MUSALINGO_CURRICULUM not loaded');
        }

        const COURSE_ICONS = Object.fromEntries(
            Object.values(curriculum.courses).map(course => [course.id, course.icon || '📘'])
        );

        const courseCatalog = (Array.isArray(curriculum.catalogGroups) ? curriculum.catalogGroups : [])
            .map(group => ({
                audience: group.audience,
                speakerLanguage: group.audience.replace(/^For\s+/, '').replace(/\s+speakers?$/i, '').trim(),
                courses: (Array.isArray(group.courseIds) ? group.courseIds : [])
                    .map(id => curriculum.courses[id])
                    .filter(Boolean)
            }))
            .filter(group => group.courses.length > 0);

        // ---------- PROFILE ----------
        function createDefaultProfile() {
            return {
                email: '', name: 'Guest learner', streak: 0, diamonds: 100,
                lastActiveDate: null, lastLessonDate: null, streakStatus: 'inactive',
                selectedCourse: null, courses: [], inventory: []
            };
        }

        function loadProfile() {
            const s = localStorage.getItem('MusalingoProfile');
            if (!s) return createDefaultProfile();
            try {
                const p = JSON.parse(s);
                if (!p || typeof p !== 'object') return createDefaultProfile();
                p.courses = Array.isArray(p.courses) ? p.courses : [];
                p.inventory = Array.isArray(p.inventory) ? p.inventory : [];
                p.diamonds = Number(p.diamonds) || 100;
                return p;
            } catch { return createDefaultProfile(); }
        }

        function saveProfile(p) {
            localStorage.setItem('MusalingoProfile', JSON.stringify(p));
        }

        const profile = loadProfile();

        function getCatalogCourse(courseId) {
            const course = curriculum.courses[courseId];
            if (!course) return null;
            return { ...course, lessons: curriculum.getCourseLessons(courseId) };
        }

        function ensureProfileCourse(profile, courseId, speakerLanguage = 'English') {
            const cat = getCatalogCourse(courseId);
            if (!cat) return null;

            const existing = profile.courses.find(c => c.id === courseId);
            if (existing) {
                const saved = Array.isArray(existing.lessons) ? existing.lessons : [];
                existing.lessons = curriculum.getCourseLessons(courseId, saved, existing.learningProfile?.experience);
                existing.speakerLanguage = speakerLanguage;
                return existing;
            }

            const course = {
                id: cat.id,
                name: cat.name,
                icon: COURSE_ICONS[cat.id] || '📘',
                level: cat.level,
                description: cat.description,
                speakerLanguage,
                progress: 0,
                lessons: cat.lessons.map(l => ({ ...l, completed: false }))
            };
            profile.courses.push(course);
            saveProfile(profile);
            return course;
        }

        // ---------- FILTER TABS ----------
        let activeFilter = 'all';
        let audiencePickerOpen = false;
        const filterTabs = document.getElementById('filterTabs');
        const audienceToggle = document.getElementById('audienceToggle');
        const activeAudienceLabel = document.getElementById('activeAudienceLabel');
        const courseSearch = document.getElementById('courseSearch');

        function renderFilterTabs() {
            const tabs = [
                { id: 'all', label: 'All audiences' },
                ...courseCatalog.map((g, i) => ({ id: String(i), label: g.audience }))
            ];
            activeAudienceLabel.textContent = tabs.find(tab => tab.id === activeFilter)?.label || tabs[0].label;
            filterTabs.hidden = !audiencePickerOpen;
            audienceToggle.setAttribute('aria-expanded', String(audiencePickerOpen));
            audienceToggle.querySelector('.audience-toggle-label').textContent = audiencePickerOpen
                ? 'Hide audiences'
                : 'Show audiences';
            filterTabs.innerHTML = tabs.map(t => `
                <button class="filter-tab ${activeFilter === t.id ? 'active' : ''}"
                        type="button" data-filter="${t.id}"
                        aria-pressed="${activeFilter === t.id}">
                    ${t.label}
                </button>
            `).join('');

            filterTabs.querySelectorAll('.filter-tab').forEach(btn => {
                btn.addEventListener('click', () => {
                    activeFilter = btn.dataset.filter;
                    audiencePickerOpen = false;
                    renderFilterTabs();
                    renderCatalog();
                    audienceToggle.focus();
                    if (typeof SFX !== 'undefined') SFX.click();
                });
            });
        }

        audienceToggle.addEventListener('click', () => {
            audiencePickerOpen = !audiencePickerOpen;
            renderFilterTabs();
            if (typeof SFX !== 'undefined') SFX.click();
        });

        filterTabs.addEventListener('keydown', event => {
            if (event.key === 'Escape' && audiencePickerOpen) {
                audiencePickerOpen = false;
                renderFilterTabs();
                audienceToggle.focus();
            }
        });

        // ---------- COURSE CARD ----------
        // ── REAL LEARNER COUNT (fetches from Firestore) ──
        const learnerCounts = {}; // Cache to avoid repeated DB calls

            async function fetchRealLearnerCounts() {
                    try {
                        const fb = await import('./firebase.js');
                        // Use the Firestore client from your firebase.js
                        const { getFirestore, collection, getDocs, query, limit } = await import('https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js');
                        const db = getFirestore(fb.app);

                        // Fetch the first 500 user profiles (we only need the 'courses' array)
                        // This prevents reading the whole database and blowing up your quota.
                        const q = query(collection(db, 'users'), limit(500));
                        const snapshot = await getDocs(q);

                        snapshot.forEach(doc => {
                            const data = doc.data();
                            if (Array.isArray(data.courses)) {
                                data.courses.forEach(c => {
                                    if (c && c.id) {
                                        learnerCounts[c.id] = (learnerCounts[c.id] || 0) + 1;
                                    }
                                });
                            }
                        });

                        // Re-render the catalog now that we have real numbers
                        renderCatalog();
                    } catch (err) {
                        console.warn('[catalog] Could not fetch real learner counts:', err);
                        // If Firebase is offline or fails, fall back to showing no count
                        renderCatalog();
                    }
                }   

        function formatLearnerCount(courseId) {
            const count = learnerCounts[courseId] || 0;
            if (count === 0) return 'Check this amazing course!';
            if (count === 1) return '1 learner';
            if (count >= 1000000) return (count / 1000000).toFixed(1) + 'M learners';
            if (count >= 1000) return (count / 1000).toFixed(1) + 'K learners';
            return count + ' learners';
        }

        function renderCourseCard(course, speakerLanguage) {
            const icon = COURSE_ICONS[course.id] || '📘';
            const learners = formatLearnerCount(course.id);
            const badge = course.level || '';
            return `
                <button class="course-card" type="button"
                        data-course-id="${course.id}"
                        data-speaker-language="${speakerLanguage}"
                        aria-label="Add ${course.name}">
                    <div class="course-flag" aria-hidden="true">${icon}</div>
                    <div class="course-name">${course.name}</div>
                    <div class="course-learners">${learners}</div>
                    ${badge ? `<span class="course-badge">${badge}</span>` : ''}
                </button>
            `;
        }

        // ---------- RENDER CATALOG ----------
        function renderCatalog() {
            const searchTerm = courseSearch.value.trim().toLocaleLowerCase();
            const groups = (activeFilter === 'all'
                ? courseCatalog
                : [courseCatalog[Number(activeFilter)]].filter(Boolean))
                .map(group => ({
                    ...group,
                    courses: group.courses.filter(course => {
                        if (!searchTerm) return true;
                        return [
                            course.name,
                            course.description,
                            course.id,
                            group.audience,
                            group.speakerLanguage
                        ].some(value => String(value || '').toLocaleLowerCase().includes(searchTerm));
                    })
                }))
                .filter(group => group.courses.length > 0);

            if (!groups.length) {
                if (searchTerm) {
                    const empty = document.createElement('div');
                    empty.className = 'empty-state';

                    const message = document.createElement('p');
                    message.textContent = `No results found for "${courseSearch.value.trim()}".`;
                    empty.append(message);

                    const requestLink = document.createElement('a');
                    requestLink.className = 'request-course-btn';
                    requestLink.href = `forms.html?course=${encodeURIComponent(courseSearch.value.trim())}`;
                    requestLink.textContent = 'Request this course addition';
                    empty.append(requestLink);
                    contentArea.replaceChildren(empty);
                    return;
                }
                contentArea.innerHTML = `<div class="empty-state">No courses available right now.</div>`;
                return;
            }

            contentArea.innerHTML = groups.map(group => `
                <div class="section-label">${group.audience}</div>
                <div class="course-grid">
                    ${group.courses.map(c => renderCourseCard(c, group.speakerLanguage)).join('')}
                </div>
            `).join('');

            contentArea.querySelectorAll('.course-card').forEach(card => {
                card.addEventListener('click', () => {
                    if (typeof SFX !== 'undefined') SFX.click();
                    openCourseInterview(card.dataset.courseId, card.dataset.speakerLanguage);
                });
            });
        }

        courseSearch.addEventListener('input', () => {
            if (courseSearch.value.trim() && activeFilter !== 'all') {
                activeFilter = 'all';
                renderFilterTabs();
            }
            renderCatalog();
        });

        // ---------- INTERVIEW ----------
        const interviewBackdrop = document.getElementById('interviewBackdrop');
        const courseInterview = document.getElementById('courseInterview');
        const interviewTitle = document.getElementById('interviewTitle');
        const interviewIntro = document.getElementById('interviewIntro');
        const experienceLabel = document.getElementById('experienceLabel');
        const experienceAnswer = document.getElementById('experienceAnswer');
        let pendingCourseId = null;
        let pendingSpeakerLanguage = 'English';

        function openCourseInterview(id, speakerLanguage = 'English') {
            const course = getCatalogCourse(id);
            if (!course) return;
            pendingCourseId = id;
            pendingSpeakerLanguage = speakerLanguage || 'English';

            const isMath = course.id === 'math';
            const isChess = course.id === 'chess';

            interviewTitle.textContent = `Set up your ${course.name} path`;
            interviewIntro.textContent = isMath
                ? 'Choose the kind of Math practice that fits you best.'
                : isChess
                    ? 'Tell us your chess level so we can choose the right starting point.'
                    : 'A few quick answers will personalize your starting path.';

            experienceLabel.textContent = isMath
                ? 'What kind of Math do you want to learn?'
                : isChess
                    ? 'What is your Elo rating?'
                    : 'How much do you already know?';

            experienceAnswer.innerHTML = isMath
                ? `<option value="grade-1">Grade 1 Math</option>${Array.from({ length: 9 }, (_, i) => `<option value="grade-${i + 2}">Grade ${i + 2} Math</option>`).join('')}<option value="fun-math">Fun Math</option><option value="adult-math">Adult Math</option>`
                : isChess
                    ? '<option value="unrated">I do not have an Elo rating yet</option><option value="under-800">Under 800</option><option value="800-1000">800-1000</option><option value="1000-1200">1000-1200</option><option value="1200-1400">1200-1400</option><option value="1400-plus">1400+</option>'
                    : '<option value="new">I am completely new</option><option value="some">I know a few basics</option><option value="comfortable">I can hold simple conversations</option><option value="advanced">I want a challenge</option>';

            interviewBackdrop.hidden = false;
            experienceAnswer.focus();
        }

        function closeCourseInterview() {
            pendingCourseId = null;
            pendingSpeakerLanguage = 'English';
            interviewBackdrop.hidden = true;
            courseInterview.reset();
        }

        // ---------- BOOT ----------
        renderFilterTabs();
        renderCatalog(); // Render immediately with "Be the first learner!"
        fetchRealLearnerCounts(); // Fetch real numbers in the background and re-render

        document.getElementById('interviewCancel').addEventListener('click', closeCourseInterview);

        courseInterview.addEventListener('submit', (event) => {
            event.preventDefault();
            if (!pendingCourseId) return;

            const course = ensureProfileCourse(profile, pendingCourseId, pendingSpeakerLanguage);
            if (!course) { closeCourseInterview(); return; }

            const previousExperience = course.learningProfile?.experience || 'grade-1';
            const savedLessons = Array.isArray(course.lessons) ? course.lessons : [];

            course.learningProfile = {
                experience: experienceAnswer.value,
                eloRating: pendingCourseId === 'chess' ? experienceAnswer.value : null,
                reason: document.getElementById('reasonAnswer').value,
                goal: document.getElementById('goalAnswer').value
            };
            if (pendingCourseId === 'math') {
                const gradeChanged = previousExperience !== course.learningProfile.experience;
                course.lessons = curriculum.getCourseLessons(
                    course.id,
                    gradeChanged ? [] : savedLessons,
                    course.learningProfile.experience
                );
                if (gradeChanged) course.progress = 0;
            }

            saveProfile(profile);

            if (typeof SFX !== 'undefined') SFX.correct();

            window.location.href = `dashboard.html?courseId=${encodeURIComponent(pendingCourseId)}`;
        });
    