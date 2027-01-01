
        import { ensureChessRatings } from './chess-rating.js';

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
        let isSignedIn = localStorage.getItem('MusalingoLoggedIn') === 'true'
            && localStorage.getItem('MusalingoGuest') !== 'true';
        let uid = localStorage.getItem('MusalingoUid') || '';

        let displayName = String(profile.name || 'Learner').trim() || 'Learner';
        let email = isSignedIn
            ? profile.email || localStorage.getItem('MusalingoUser') || 'Account'
            : 'Guest account';
        let googlePhotoUrl = '';

        const completedLessons = courses.reduce((total, course) => {
            return total + (Array.isArray(course.lessons) ? course.lessons.filter(l => l && l.completed).length : 0);
        }, 0);

        // ── HEADER ──
        function renderIdentity() {
            document.getElementById('profileName').textContent = displayName;
            document.getElementById('profileEmail').textContent = email;
        }

        renderIdentity();

        const avatar = document.getElementById('avatar');
        const avatarInput = document.getElementById('avatarInput');
        const chooseAvatarBtn = document.getElementById('chooseAvatarBtn');
        const removeAvatarBtn = document.getElementById('removeAvatarBtn');
        const avatarMessage = document.getElementById('avatarMessage');

        function setAvatarMessage(message, state = '') {
            avatarMessage.textContent = message;
            avatarMessage.dataset.state = state;
        }

        function renderAvatar() {
            avatar.replaceChildren();
            const photo = typeof profile.avatar === 'string'
                && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(profile.avatar)
                ? profile.avatar
                : googlePhotoUrl;

            if (photo) {
                const image = document.createElement('img');
                image.src = photo;
                image.alt = '';
                avatar.appendChild(image);
                avatar.setAttribute('aria-label', `${displayName}'s profile photo`);
            } else {
                avatar.textContent = (displayName[0] || 'L').toUpperCase();
                avatar.setAttribute('aria-label', `Profile initial: ${avatar.textContent}`);
            }
            chooseAvatarBtn.textContent = photo ? 'Change photo' : 'Add photo';
            removeAvatarBtn.hidden = !photo;
        }

        async function prepareAvatar(file) {
            if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
                throw new Error('Choose a photo image file such as JPEG, PNG, or WebP.');
            }
            if (file.size > 10 * 1024 * 1024) {
                throw new Error('Choose an image smaller than 10 MB.');
            }

            const objectUrl = URL.createObjectURL(file);
            try {
                const image = new Image();
                await new Promise((resolve, reject) => {
                    image.onload = resolve;
                    image.onerror = () => reject(new Error('This image could not be opened. Try another photo.'));
                    image.src = objectUrl;
                });

                const maxEdge = 320;
                const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
                const context = canvas.getContext('2d');
                if (!context) throw new Error('Photo editing is not supported in this browser.');

                context.fillStyle = '#fff';
                context.fillRect(0, 0, canvas.width, canvas.height);
                context.drawImage(image, 0, 0, canvas.width, canvas.height);
                const photo = canvas.toDataURL('image/jpeg', 0.75);
                if (photo.length > 180000) {
                    throw new Error('This photo could not be compressed enough. Try a smaller image.');
                }
                return photo;
            } finally {
                URL.revokeObjectURL(objectUrl);
            }
        }

        async function saveAvatar(photo) {
            const updatedProfile = { ...profile, avatar: photo };
            try {
                localStorage.setItem('MusalingoProfile', JSON.stringify(updatedProfile));
            } catch (error) {
                console.warn('[profile] Could not save the photo on this device:', error);
                throw new Error('Could not save the photo on this device. Check browser storage and try again.');
            }

            Object.assign(profile, updatedProfile);
            renderAvatar();

            if (isSignedIn && uid) {
                try {
                    const { upsertSignedInUserDocument } = await import('./firebase.js');
                    await upsertSignedInUserDocument(uid, email, { avatar: photo });
                    return 'Photo saved and synced to your account.';
                } catch (error) {
                    console.warn('[profile] Photo saved locally, but cloud sync failed:', error);
                    return 'Photo saved on this device, but account sync failed. Check your connection and try again.';
                }
            }
            return 'Photo saved on this device.';
        }

        renderAvatar();
        chooseAvatarBtn.addEventListener('click', () => avatarInput.click());
        avatarInput.addEventListener('change', async () => {
            const file = avatarInput.files?.[0];
            if (!file) return;

            chooseAvatarBtn.disabled = true;
            removeAvatarBtn.disabled = true;
            setAvatarMessage('Preparing photo…');
            try {
                const photo = await prepareAvatar(file);
                setAvatarMessage(await saveAvatar(photo), 'success');
            } catch (error) {
                console.warn('[profile] Could not update profile photo:', error);
                setAvatarMessage(error.message || 'Could not save this photo. Try another image.', 'error');
            } finally {
                chooseAvatarBtn.disabled = false;
                removeAvatarBtn.disabled = false;
                avatarInput.value = '';
            }
        });
        removeAvatarBtn.addEventListener('click', async () => {
            chooseAvatarBtn.disabled = true;
            removeAvatarBtn.disabled = true;
            try {
                setAvatarMessage(await saveAvatar(null), 'success');
            } catch (error) {
                console.warn('[profile] Could not remove profile photo:', error);
                setAvatarMessage(error.message || 'Could not remove this photo.', 'error');
            } finally {
                chooseAvatarBtn.disabled = false;
                removeAvatarBtn.disabled = false;
            }
        });

        // ── STATS ──
        document.getElementById('streakValue').textContent = Number(profile.streak) || 0;
        document.getElementById('diamondValue').textContent = Number(profile.diamonds) || 0;
        document.getElementById('xpValue').textContent = Number(profile.xp) || 0;
        document.getElementById('lessonValue').textContent = completedLessons;

        const chessCourse = courses.find(course => course && course.id === 'chess');
        if (chessCourse) {
            const ratings = ensureChessRatings(profile);
            document.getElementById('chessRatingsSection').hidden = false;
            document.getElementById('profilePuzzleRating').textContent = String(ratings.puzzle);
            document.getElementById('profileMatchRating').textContent = String(ratings.match);
        }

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
                        <div class="course-icon" data-course-id="${escapeHtml(course.id || '')}" aria-hidden="true">${escapeHtml(icon)}</div>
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

        async function syncAuthProfile() {
            try {
                const { auth, onAuthStateChanged } = await import('./firebase.js');
                onAuthStateChanged(auth, user => {
                    isSignedIn = Boolean(user) && localStorage.getItem('MusalingoGuest') !== 'true';
                    uid = isSignedIn ? user.uid : '';

                    if (isSignedIn) {
                        displayName = String(user.displayName || profile.name || 'Learner').trim() || 'Learner';
                        email = user.email || user.phoneNumber || 'Account';
                        const signedInWithGoogle = user.providerData.some(
                            provider => provider.providerId === 'google.com'
                        );
                        googlePhotoUrl = signedInWithGoogle && /^https:\/\//i.test(user.photoURL || '')
                            ? user.photoURL
                            : '';
                    } else {
                        displayName = String(profile.name || 'Learner').trim() || 'Learner';
                        email = 'Guest account';
                        googlePhotoUrl = '';
                    }

                    renderIdentity();
                    renderAvatar();
                    renderFriends();
                });
            } catch (error) {
                console.warn('[profile] Could not sync Firebase account details:', error);
            }
        }

        function escapeHtml(s) {
            return String(s ?? '').replace(/[&<>"']/g, c => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
            }[c]));
        }

        renderFriends();
        syncAuthProfile();
    