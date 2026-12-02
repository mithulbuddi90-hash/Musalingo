
        (() => {
            const messageBox = document.getElementById('message');
            const showSetupMessage = () => {
                messageBox.textContent = 'Account creation requires the Musalingo server. Run npm start from the musamain folder, then open ';
                const link = document.createElement('a');
                link.href = 'http://localhost:3000/started.html';
                link.textContent = 'http://localhost:3000/started.html';
                link.style.color = 'inherit';
                link.style.fontWeight = '700';
                messageBox.append(link, document.createTextNode('.'));
                messageBox.className = 'message error';
            };

            if (location.protocol === 'file:') {
                showSetupMessage();
                document.getElementById('signupForm').addEventListener('submit', event => event.preventDefault());
                document.querySelector('#signupForm button[type="submit"]').disabled = true;
                document.getElementById('googleBtn').disabled = true;
                document.getElementById('guestBtn').addEventListener('click', () => {
                    localStorage.setItem('MusalingoGuest', 'true');
                    localStorage.setItem('MusalingoLoggedIn', 'false');
                    localStorage.removeItem('MusalingoUser');
                    localStorage.removeItem('MusalingoUid');
                    let profile = {};
                    try {
                        profile = JSON.parse(localStorage.getItem('MusalingoProfile') || '{}');
                    } catch (error) {
                        console.warn('[signup] Could not read the local profile for guest navigation.', error);
                    }
                    location.href = Array.isArray(profile.courses) && profile.courses.length
                        ? 'dashboard.html'
                        : 'catalog.html';
                });
                return;
            }

            window.addEventListener('error', event => {
                if (window.musalAuthReady) return;
                console.error('[signup] Could not initialize authentication.', event.error || event.message);
                messageBox.textContent = 'Account creation could not start. Check your connection and make sure the Musalingo server is running, then reload this page.';
                messageBox.className = 'message error';
            });
        })();
    