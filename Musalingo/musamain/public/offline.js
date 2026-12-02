
        // ---------- THEME ----------
        // Sync body class with <html> class (set by the early script in <head>)
        if (document.documentElement.classList.contains('dark-mode')) {
            document.body.classList.add('dark-mode');
        }

        // Watch for changes to the saved theme (e.g. another tab changed it)
        window.addEventListener('storage', (e) => {
            if (e.key === 'MusalingoSettings') {
                try {
                    const settings = JSON.parse(e.newValue || '{}');
                    const dark = settings.theme === 'dark'
                        || (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
                    document.documentElement.classList.toggle('dark-mode', dark);
                    document.body.classList.toggle('dark-mode', dark);
                } catch (err) { /* ignore */ }
            }
        });

        // ---------- ONLINE / OFFLINE STATUS ----------
        const statusEl = document.getElementById('status');
        const statusText = document.getElementById('statusText');
        const retryBtn = document.getElementById('retryBtn');
        const retryLabel = document.getElementById('retryLabel');
        const retryHint = document.getElementById('retryHint');

        let retryTimer = null;
        let checkingConnection = false;

        function updateStatus() {
            const online = navigator.onLine;
            if (online) {
                statusEl.classList.add('online');
                statusText.textContent = 'Back online — reconnecting…';
            } else {
                statusEl.classList.remove('online');
                statusText.textContent = 'No internet connection';
            }
            return online;
        }

        async function canReachApp() {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 5000);
            try {
                const response = await fetch(`/api/health?check=${Date.now()}`, {
                    cache: 'no-store',
                    signal: controller.signal
                });
                return response.ok;
            } catch {
                return false;
            } finally {
                clearTimeout(timeout);
            }
        }

        async function triggerRetry(countdown = 3) {
            if (checkingConnection) return;
            checkingConnection = true;
            // Show spinner and countdown
            retryBtn.classList.add('loading');
            retryLabel.textContent = 'Checking connection…';
            retryHint.textContent = 'Checking whether the app can be reached…';
            const reachable = await canReachApp();
            checkingConnection = false;
            if (!reachable) {
                retryBtn.classList.remove('loading');
                retryLabel.textContent = 'Try again';
                statusEl.classList.remove('online');
                statusText.textContent = 'The app server is still unreachable';
                retryHint.textContent = 'Check your connection, then try again.';
                return;
            }

            retryLabel.innerHTML = '<span class="spinner"></span>Reconnecting…';
            let remaining = countdown;
            retryHint.textContent = `Retrying in ${remaining}s…`;

            clearInterval(retryTimer);
            retryTimer = setInterval(() => {
                remaining -= 1;
                if (remaining <= 0) {
                    clearInterval(retryTimer);
                    retryHint.textContent = 'Reloading…';
                    window.location.reload();
                    return;
                }
                retryHint.textContent = `Retrying in ${remaining}s…`;
            }, 1000);
        }

        retryBtn.addEventListener('click', () => {
            triggerRetry(1);
            if (!navigator.onLine) {
                retryHint.textContent = 'Checking your connection…';
                // Shake the status pill to give feedback
                statusEl.style.transition = 'transform 0.1s';
                let shakes = 0;
                const shake = setInterval(() => {
                    statusEl.style.transform = shakes % 2 === 0 ? 'translateX(-3px)' : 'translateX(3px)';
                    shakes++;
                    if (shakes > 5) {
                        clearInterval(shake);
                        statusEl.style.transform = '';
                    }
                }, 60);
            }
        });

        // Auto-retry when the browser reports we're back online
        window.addEventListener('online', () => {
            updateStatus();
            triggerRetry(2);
        });

        // Update immediately when the network drops
        window.addEventListener('offline', () => {
            updateStatus();
            retryHint.textContent = '';
            clearInterval(retryTimer);
            retryBtn.classList.remove('loading');
            retryLabel.textContent = 'Try again';
        });

        // ---------- KEYBOARD SHORTCUT ----------
        // Press R or Enter to retry
        document.addEventListener('keydown', (e) => {
            if (e.key === 'r' || e.key === 'R') {
                if (document.activeElement === document.body) {
                    retryBtn.click();
                }
            }
        });

        // ---------- INITIAL STATE ----------
        const isOnline = updateStatus();
        if (isOnline) {
            triggerRetry(1);
        }

        // Focus the retry button on load for keyboard users
        retryBtn.focus({ preventScroll: true });
    