/* ============================================================
   Musalingo — Service Worker (v75)
   - Caches the app shell for offline use
   - Network-first for HTML (with 5s timeout)
   - Cache-first for static assets
   - Never caches API calls (/api/*)
   - Falls back to /offline.html when a page isn't cached
   ============================================================ */

const CACHE_VERSION = 'musalingo-v81';  // Update this to force a new cache

const APP_SHELL = [
    '/',
    '/index.html',
    '/started.html',
    '/signin.html',
    '/dashboard.html',
    '/dashboard.css',
    '/dashboard.js',
    '/catalog.html',
    '/sections.html',
    '/lesson.html',
    '/guidebook.html',
    '/quest.html',
    '/shop.html',
    '/profile.html',
    '/settings.html',
    '/streak.html',
    '/friends.html',
    '/offline.html',
    '/matches.html',
    '/coach.html',
    '/leaderboards.html',
    '/matches.css',
    '/coach.css',
    '/privacy-policy.html',
    '/terms-of-service.html',
    '/audience.js',
    '/course-curriculum.js',
    '/sections.js',
    '/lesson.js',              // ← REMOVED ?v=26
    '/lesson.css',
    '/coach.js',
    '/coach-page.js',
    '/coach-page.css',
    '/quest.css',
    '/streak.js',
    '/streak.css',
    '/questions.js',
    '/matches.js',             // ← REMOVED ?v=23
    '/telemetry.js',
    '/musalingo-icons.js',
    '/sounds.js',
    '/theme.js',
    '/friends.js',
    '/friends.css',
    '/styles.css',
    '/bloat.js',
    '/firebase.js',
    '/chess-rating.js',
    '/pwa.js',
    '/quest.js',
    '/quest-page.js',
    '/friends-quest-page.js',
    '/hearts.js',
    '/forms.html',
    '/forms.css',
    '/forms.js',
    '/practice.html',
    '/practice.js',
    '/sounds.html',
    '/player.html',
    '/letters.html',
    '/manifest.json',
    '/chessboard.css',
    '/chessboard.js',
    '/coming-soon.html',
    '/account-actions.js',
    '/engine/stockfish-19-lite-single.js',
    '/engine/stockfish-19-lite-single.wasm',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/more.svg',
    '/icons/icon-maskable-192.png',
    '/icons/icon-maskable-512.png',
    '/icons/logo.png',
    '/subscriptions.js',
    '/admin/',
    '/admin/index.html',
    '/admin/admin.css',
    '/admin/admin.js',
    '/catalog.css',
    '/catalog.js',
    '/coming-soon.css',
    '/coming-soon.js',
    '/guidebook.css',
    '/guidebook.js',
    '/index.css',
    '/leaderboards.css',
    '/leaderboards-redirect.js',
    '/leaderboards.js',
    '/lesson-inline.css',
    '/matches-init.js',
    '/offline-theme.js',
    '/offline.js',
    '/practice.css',
    '/privacy-policy.css',
    '/profile.css',
    '/profile.js',
    '/sections.css',
    '/settings.css',
    '/settings.js',
    '/shop.css',
    '/shop.js',
    '/signin.css',
    '/signin.js',
    '/signin-auth.js',
    '/sounds.css',
    '/sounds-page.js',
    '/player.js',
    '/letters-page.js',
    '/language-practice.css',
    '/language-practice-data.js',
    '/started.css',
    '/started.js',
    '/started-auth.js',
    '/terms-of-service.css',
];

// ---------- INSTALL ----------
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_VERSION).then((cache) => {
            return Promise.all(
                APP_SHELL.map((url) =>
                    cache.add(new Request(url, { cache: 'reload' })).catch((err) => {
                        console.warn('[sw] Could not cache:', url, err);
                    })
                )
            );
        }).then(() => self.skipWaiting())
    );
});

// ---------- ACTIVATE ----------
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys
                    .filter((key) => key !== CACHE_VERSION)
                    .map((key) => {
                        console.log('[sw] Deleting old cache:', key);
                        return caches.delete(key);
                    })
            ))
            .then(() => self.clients.claim())
    );
});

// ---------- FETCH ----------
self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);

    if (request.method !== 'GET') return;
    if (url.origin !== self.location.origin) return;

    // Never cache API calls — always go to network
    if (url.pathname.toLowerCase().startsWith('/api/')) {
        return;
    }

    // ---------- HTML ----------
    const isHtml = request.mode === 'navigate'
        || (request.headers.get('accept') || '').includes('text/html');

    if (isHtml) {
        const networkPromise = fetch(request).then((response) => {
            if (response.ok) {
                const clone = response.clone();
                caches.open(CACHE_VERSION)
                    .then((cache) => cache.put(request, clone))
                    .catch(() => { });
            }
            return response;
        });

        const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('SW: Network timeout')), 5000)
        );

        event.respondWith(
            Promise.race([networkPromise, timeoutPromise])
                .catch(() => {
                    return caches.match(request).then((cached) => {
                        if (cached) return cached;
                        return caches.match('/offline.html');
                    });
                })
        );
        return;
    }

    // Static code should update promptly; fall back to cache when offline.
    if (request.destination === 'script' || request.destination === 'style'
        || /\.(?:js|css)$/i.test(url.pathname)) {
        event.respondWith(
            fetch(request).then((response) => {
                if (response && response.ok && response.type === 'basic') {
                    const clone = response.clone();
                    caches.open(CACHE_VERSION)
                        .then((cache) => cache.put(request, clone))
                        .catch(() => {});
                }
                return response;
            }).catch(() => caches.match(request))
        );
        return;
    }

    // ---------- Static assets ----------
    event.respondWith(
        caches.match(request).then((cached) => {
            if (cached) return cached;

            return fetch(request)
                .then((response) => {
                    if (response && response.status === 200 && response.type === 'basic') {
                        const clone = response.clone();
                        caches.open(CACHE_VERSION)
                            .then((cache) => cache.put(request, clone))
                            .catch(() => { });
                    }
                    return response;
                })
                .catch((err) => {
                    console.warn('[sw] Fetch failed for:', request.url, err);

                    if (request.destination === 'image') {
                        return new Response('', {
                            status: 200,
                            headers: { 'Content-Type': 'image/png' }
                        });
                    }

                    throw err;
                });
        })
    );
});

// ---------- MESSAGE ----------
self.addEventListener('message', (event) => {
    if (event.data === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});