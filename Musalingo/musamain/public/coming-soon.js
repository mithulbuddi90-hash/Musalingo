
        // Customize the message based on the ?feature= URL param
        (function customize() {
            const params = new URLSearchParams(window.location.search);
            const feature = params.get('feature');
            if (!feature) return;

            const labels = {
                online: { title: 'Online multiplayer is on its way', art: '🌐', message: 'Play live chess against learners around the world. We\'re building the matchmaking backend now.' },
                tournaments: { title: 'Tournaments are on their way', art: '🏆', message: 'Compete in scheduled tournaments with other learners. Coming in a future update.' },
                subscriptions: { title: 'Subscriptions are coming soon', art: '💎', message: 'We\'re working on Super Musalingo, with an ad-free experience and more ways to practice.' },
                shop: { title: 'Shop is being refreshed', art: '🛍️', message: 'We\'re rebuilding the shop with better rewards and more variety. Check back soon.' },
                leaderboards: { title: 'Leaderboards are on their way', art: '🛡️', message: 'Weekly leagues, friend rankings, and global leaderboards are being built.' },
                sounds: { title: 'Sounds practice is coming', art: '🎧', message: 'Phonetic practice and pronunciation drills are on the roadmap.' },
                letters: { title: 'Letters practice is coming', art: '🔤', message: 'Character and script practice is on the roadmap for languages that use non-Latin scripts.' }
            };

            const config = labels[feature];
            if (!config) return;

            document.getElementById('featureTitle').textContent = config.title;
            document.getElementById('featureMessage').textContent = config.message;
            document.querySelector('.art').textContent = config.art;
            document.title = config.title + ' - Musalingo';
        })();
    