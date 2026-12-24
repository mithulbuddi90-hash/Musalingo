
        import {
            auth,
            clearGuestMode,
            setGuestMode,
            upsertSignedInUserDocument,
            loadLocalProfile,
            signInWithEmailAndPassword,
            sendPasswordResetEmail,
            signInWithGooglePopup,
            // signInWithMicrosoftPopup,
            createPhoneVerifier,
            startPhoneSignIn
        } from './firebase.js';
        const form = document.getElementById('loginForm');
        const emailInput = document.getElementById('email');
        const passwordInput = document.getElementById('password');
        const messageBox = document.getElementById('message');
        const resetBtn = document.getElementById('resetBtn');
        const forgotPasswordBtn = document.getElementById('forgotPasswordBtn');
        const guestBtn = document.getElementById('guestBtn');
        const googleBtn = document.getElementById('googleBtn');
        // const microsoftBtn = document.getElementById('microsoftBtn');
        const phoneForm = document.getElementById('phoneForm');
        const phoneBox = document.querySelector('.phone-box');
        const otpForm = document.getElementById('otpForm');
        const phoneInput = document.getElementById('phoneInput');
        const otpInput = document.getElementById('otpInput');

        let phoneConfirmationResult = null;

        function isPhoneNumber(value) {
            const cleaned = value.replace(/\s+/g, '');
            return !cleaned.includes('@') && /^[+]?\d[\d\s()-]{9,}$/.test(cleaned);
        }

        function showMessage(text, type, isHtml = false) {
            if (isHtml) {
                messageBox.innerHTML = text;
            } else {
                messageBox.textContent = text;
            }
            messageBox.className = `message ${type}`;
        }

        function redirectAfterAuth() {
            const profile = loadLocalProfile();
            const hasCourses = Array.isArray(profile.courses) && profile.courses.length > 0;
            window.location.href = hasCourses ? 'dashboard.html' : 'catalog.html';
        }

        async function finishAuthSession(user, source = 'account') {
            const profile = loadLocalProfile();
            await upsertSignedInUserDocument(user.uid, user.email || user.phoneNumber || `${user.uid}@auth.local`, {
                ...profile,
                name: user.displayName || profile.name || (source === 'phone' ? 'Phone user' : 'Learner'),
                email: user.email || profile.email || `${user.uid}@auth.local`,
                friends: Array.isArray(profile.friends) ? profile.friends : [],
                courses: Array.isArray(profile.courses) ? profile.courses : [],
                inventory: Array.isArray(profile.inventory) ? profile.inventory : []
            });
            clearGuestMode();
            localStorage.setItem('MusalingoLoggedIn', 'true');
            localStorage.setItem('MusalingoUser', user.email || user.phoneNumber || `${user.uid}@auth.local`);

            // Send welcome email on first login (silent — never blocks sign-in)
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

        resetBtn.addEventListener('click', function () {
            form.reset();
            phoneForm.reset();
            otpForm.reset();
            otpForm.classList.add('hidden');
            messageBox.textContent = '';
            messageBox.className = 'message';
        });

        forgotPasswordBtn.addEventListener('click', async function () {
            const email = emailInput.value.trim().toLowerCase();
            if (!email || !email.includes('@')) {
                showMessage('Enter your email address above, then select Forgot password?.', 'error');
                emailInput.focus();
                return;
            }

            forgotPasswordBtn.disabled = true;
            try {
                await sendPasswordResetEmail(auth, email);
                showMessage('Password reset email sent. Check your inbox and spam folder.', 'success');
            } catch (error) {
                if (error?.code === 'auth/user-not-found') {
                    showMessage('No account found for that email.', 'error');
                } else if (error?.code === 'auth/invalid-email') {
                    showMessage('Enter a valid email address.', 'error');
                } else {
                    showMessage(error.message || 'Unable to send the password reset email.', 'error');
                }
            } finally {
                forgotPasswordBtn.disabled = false;
            }
        });

        guestBtn.addEventListener('click', function () {
            setGuestMode();
            localStorage.removeItem('MusalingoLoggedIn');
            localStorage.removeItem('MusalingoUser');
            redirectAfterAuth();
        });

        googleBtn.addEventListener('click', async function () {
            try {
                const result = await signInWithGooglePopup();
                await finishAuthSession(result.user, 'google');
            } catch (error) {
                showMessage(error.message || 'Google sign-in failed.', 'error');
            }
        });

        // microsoftBtn.addEventListener('click', async function () {
        //     try {
        //         const result = await signInWithMicrosoftPopup();
        //         await finishAuthSession(result.user, 'microsoft');
        //     } catch (error) {
        //         showMessage(error.message || 'Microsoft sign-in failed.', 'error');
        //     }
        // });

        phoneForm.addEventListener('submit', async function (event) {
            event.preventDefault();
            const phoneNumber = phoneInput.value.trim();
            if (!phoneNumber) {
                showMessage('Please enter your phone number.', 'error');
                return;
            }

            try {
                phoneBox.style.display = 'block';
                const verifier = createPhoneVerifier('recaptcha-container');
                phoneConfirmationResult = await startPhoneSignIn(phoneNumber, verifier);
                otpForm.classList.remove('hidden');
                showMessage('OTP sent. Please enter the code.', 'success');
            } catch (error) {
                showMessage(error.message || 'Unable to send phone verification code.', 'error');
            }
        });

        otpForm.addEventListener('submit', async function (event) {
            event.preventDefault();
            const otpCode = otpInput.value.trim();
            if (!phoneConfirmationResult || !otpCode) {
                showMessage('Please enter the OTP sent to your phone.', 'error');
                return;
            }

            try {
                const result = await phoneConfirmationResult.confirm(otpCode);
                await finishAuthSession(result.user, 'phone');
            } catch (error) {
                showMessage(error.message || 'OTP verification failed.', 'error');
            }
        });

        form.addEventListener('submit', async function (event) {
            event.preventDefault();

            const enteredValue = emailInput.value.trim();
            const password = passwordInput.value;

            if (!enteredValue) {
                showMessage('Please enter your email or phone number.', 'error');
                return;
            }

            if (isPhoneNumber(enteredValue)) {
                try {
                    phoneBox.style.display = 'block';
                    phoneInput.value = enteredValue;
                    const verifier = createPhoneVerifier('recaptcha-container');
                    phoneConfirmationResult = await startPhoneSignIn(enteredValue, verifier);
                    otpForm.classList.remove('hidden');
                    showMessage('OTP sent. Please enter the code below.', 'success');
                } catch (error) {
                    showMessage(error.message || 'Unable to send phone verification code.', 'error');
                }
                return;
            }

            const email = enteredValue.toLowerCase();

            if (!password.trim()) {
                showMessage('Please enter your password.', 'error');
                return;
            }

            try {
                const userCredential = await signInWithEmailAndPassword(auth, email, password);
                await finishAuthSession(userCredential.user);
            } catch (error) {
                const code = error?.code || '';

                if (code === 'auth/user-not-found') {
                    showMessage('No account found for that email. <a href="started.html">Create one first</a>.', 'error', true);
                } else if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
                    showMessage('Email or password is incorrect. Please try again.', 'error');
                } else {
                    showMessage(error.message || 'Unable to sign in right now.', 'error');
                }
            }
        });
        window.musalAuthReady = true;
    