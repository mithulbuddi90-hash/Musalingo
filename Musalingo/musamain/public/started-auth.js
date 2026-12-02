
        import {
            auth,
            clearGuestMode,
            setGuestMode,
            upsertSignedInUserDocument,
            createUserWithEmailAndPassword,
            updateProfile,
            signInWithGooglePopup,
            // signInWithMicrosoftPopup,
            loadLocalProfile
        } from './firebase.js';
        const form = document.getElementById('signupForm');
        const messageBox = document.getElementById('message');
        const guestBtn = document.getElementById('guestBtn');
        const googleBtn = document.getElementById('googleBtn');
        // const microsoftBtn = document.getElementById('microsoftBtn');

        function showMessage(text, type) {
            messageBox.textContent = text;
            messageBox.className = `message ${type}`;
        }

        function redirectAfterAuth() {
            const profile = loadLocalProfile();
            const hasCourses = Array.isArray(profile.courses) && profile.courses.length > 0;
            window.location.href = hasCourses ? 'dashboard.html' : 'catalog.html';
        }

        async function finishAuthCreate(user, displayName = 'Learner') {
            const profile = loadLocalProfile();
            await upsertSignedInUserDocument(user.uid, user.email || `${user.uid}@auth.local`, {
                ...profile,
                name: displayName || profile.name || 'Learner',
                email: user.email || `${user.uid}@auth.local`,
                friends: Array.isArray(profile.friends) ? profile.friends : [],
                courses: Array.isArray(profile.courses) ? profile.courses : [],
                inventory: Array.isArray(profile.inventory) ? profile.inventory : []
            });
            clearGuestMode();
            localStorage.setItem('MusalingoLoggedIn', 'true');
            localStorage.setItem('MusalingoUser', user.email || `${user.uid}@auth.local`);

            // Send welcome email on first login (silent — never blocks sign-up)
            if (user.email) {
                try {
                    const token = await user.getIdToken();
                    fetch('/api/welcome', {
                        method: 'POST',
                        headers: { Authorization: `Bearer ${token}` }
                    }).catch(() => { });
                } catch (_) { }
            }

            redirectAfterAuth();
        }

        guestBtn.addEventListener('click', function () {
            setGuestMode();
            localStorage.removeItem('MusalingoLoggedIn');
            localStorage.removeItem('MusalingoUser');
            redirectAfterAuth();
        });

        googleBtn.addEventListener('click', async function () {
            try {
                const result = await signInWithGooglePopup();
                await finishAuthCreate(result.user, result.user.displayName || 'Google user');
            } catch (error) {
                showMessage(error.message || 'Google sign-up failed.', 'error');
            }
        });

        // microsoftBtn.addEventListener('click', async function () {
        //     try {
        //         const result = await signInWithMicrosoftPopup();
        //         await finishAuthCreate(result.user, result.user.displayName || 'Microsoft user');
        //     } catch (error) {
        //         showMessage(error.message || 'Microsoft sign-up failed.', 'error');
        //     }
        // });

        form.addEventListener('submit', function (event) {
            event.preventDefault();

            const name = document.getElementById('name').value.trim();
            const email = document.getElementById('email').value.trim().toLowerCase();
            const password = document.getElementById('password').value;

            if (!name || !email || !password) {
                showMessage('Please fill in all fields.', 'error');
                return;
            }

            if (password.length < 6) {
                showMessage('Password must be at least 6 characters long.', 'error');
                return;
            }

            createUserWithEmailAndPassword(auth, email, password)
                .then(async (userCredential) => {
                    await updateProfile(userCredential.user, { displayName: name });
                    await finishAuthCreate(userCredential.user, name);
                    showMessage(`Account created successfully for ${userCredential.user.email}!`, 'success');
                    form.reset();
                })
                .catch((error) => {
                    const code = error?.code || '';
                    const message = code === 'auth/email-already-in-use'
                        ? 'An account already exists for that email. Sign in instead.'
                        : code === 'auth/weak-password'
                            ? 'Password must be at least 6 characters long.'
                            : error.message || 'Unable to create account right now.';
                    showMessage(message, 'error');
                });
        });
        window.musalAuthReady = true;
    