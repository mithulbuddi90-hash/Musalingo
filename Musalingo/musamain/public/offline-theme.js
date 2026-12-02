
        // Apply theme as early as possible to avoid a flash of light mode.
        // We inject the class on <html> and let CSS take over.
        (function applyEarlyTheme() {
            try {
                const settings = JSON.parse(localStorage.getItem('MusalingoSettings') || '{}');
                const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
                const isDark = value => value.theme === 'dark'
                    || (value.theme === 'system' && systemTheme.matches);
                document.documentElement.classList.toggle('dark-mode', isDark(settings));
                // Match the manifest theme color for a seamless feel
                const meta = document.createElement('meta');
                meta.name = 'theme-color';
                meta.content = isDark(settings) ? '#111827' : '#EC96C7';
                document.head.appendChild(meta);
                const updateSystemTheme = () => {
                    if (settings.theme !== 'system') return;
                    const dark = systemTheme.matches;
                    document.documentElement.classList.toggle('dark-mode', dark);
                    document.body?.classList.toggle('dark-mode', dark);
                    meta.content = dark ? '#111827' : '#EC96C7';
                };
                if (systemTheme.addEventListener) systemTheme.addEventListener('change', updateSystemTheme);
                else systemTheme.addListener(updateSystemTheme);
            } catch (e) { /* ignore */ }
        })();
    