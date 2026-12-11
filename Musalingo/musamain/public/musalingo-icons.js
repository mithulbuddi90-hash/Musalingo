(function () {
    'use strict';

    const appIcons = {
        Learn: 'home',
        Practice: 'practice',
        Matches: 'matches',
        Leaderboards: 'leaderboard',
        Quests: 'achievements',
        Shop: 'shop',
        Profile: 'profile',
        Settings: 'settings',
        Chess: 'chess',
        Music: 'music',
        Sounds: 'sounds',
        Letters: 'letters'
    };

    const courseFlags = {
        telugu: 'in',
        hindi: 'in',
        assamese: 'in',
        bengali: 'in',
        bodo: 'in',
        dogri: 'in',
        gujarati: 'in',
        kannada: 'in',
        kashmiri: 'in',
        konkani: 'in',
        maithili: 'in',
        malayalam: 'in',
        manipuri: 'in',
        marathi: 'in',
        nepali: 'in',
        odia: 'in',
        punjabi: 'in',
        sanskrit: 'in',
        santali: 'in',
        sindhi: 'in',
        tamil: 'in',
        urdu: 'in',
        korean: 'kr',
        japanese: 'jp',
        chinese: 'cn',
        spanish: 'es',
        french: 'fr',
        german: 'de',
        italian: 'it',
        portuguese: 'pt',
        russian: 'ru',
        dutch: 'nl',
        arabic: 'sa',
        hebrew: 'il',
        turkish: 'tr',
        persian: 'ir',
        english: 'gb',
        'intermediate-english': 'gb',
        swahili: 'tz',
        latin: 'va'
    };

    function appIcon(label) {
        const name = appIcons[label];
        return name ? `icons/${name}.svg` : null;
    }

    function courseIcon(courseId) {
        if (courseId === 'chess') return 'icons/chess.svg';
        if (courseId === 'music') return 'icons/music.svg';
        if (courseId === 'math') return 'icons/math.svg';
        const code = courseFlags[courseId];
        return code ? `icons/flags/${code}.svg` : null;
    }

    function countryIcon(code) {
        if (!code) return null;
        return `icons/flags/${String(code).trim().toLowerCase()}.svg`;
    }

    function replaceContainer(container, src, alt) {
        if (!container || !src) return;
        if (container.dataset.svgSource === src) return;
        container.innerHTML = '';
        const image = document.createElement('img');
        image.className = 'musalingo-svg-icon';
        image.src = src;
        image.alt = alt || '';
        image.setAttribute('aria-hidden', alt ? 'false' : 'true');
        container.appendChild(image);
        container.dataset.svgSource = src;
    }

    function wireAppIcons(root = document) {
        root.querySelectorAll('.nav-item').forEach((item) => {
            const label = item.querySelector('.nav-label');
            const icon = item.querySelector('.nav-icon');
            if (!icon) return;
            const name = label?.textContent.trim() || item.getAttribute('aria-label') || '';
            const src = appIcon(name);
            if (src) replaceContainer(icon, src, name);
        });
    }

    function wireCourseIcons(root = document) {
        root.querySelectorAll('[data-course-id]').forEach((card) => {
            const courseId = card.dataset.courseId;
            const iconSelector = '.course-flag, .course-item-icon, .course-icon';
            const iconContainer = card.matches(iconSelector) ? card : card.querySelector(iconSelector);
            if (iconContainer) replaceContainer(iconContainer, courseIcon(courseId), `${courseId} course`);
        });

        const chip = root.getElementById ? root.getElementById('courseChipIcon') : null;
        if (chip) {
            try {
                const profile = JSON.parse(localStorage.getItem('MusalingoProfile') || '{}');
                const courseId = profile.activeCourseId || profile.courses?.[0]?.id;
                if (courseId) replaceContainer(chip, courseIcon(courseId), `${courseId} course`);
            } catch (error) {
                console.warn('[icons] Could not read the active course.', error);
            }
        }
    }

    function wireDynamicPracticeNav(root = document) {
        root.querySelectorAll('#dynamicNavItem').forEach((item) => {
            let courseId = null;
            try {
                const profile = JSON.parse(localStorage.getItem('MusalingoProfile') || '{}');
                const courses = Array.isArray(profile.courses) ? profile.courses : [];
                const activeCourse = courses.find((course) => course?.id === profile.activeCourseId) || courses[0];
                courseId = activeCourse?.id || null;
            } catch (error) {
                console.warn('[icons] Could not read the dynamic course navigation.', error);
            }

            const label = item.querySelector('.nav-label');
            const icon = item.querySelector('.nav-icon');
            if (!label || !icon) return;
            if (!courseId) {
                item.hidden = true;
                return;
            }

            if (courseId === 'chess') {
                if (label.textContent !== 'Matches') label.textContent = 'Matches';
                replaceContainer(icon, 'icons/matches.svg', 'Matches');
                item.href = 'matches.html';
            } else {
                const latinLanguages = ['spanish', 'french', 'german', 'italian', 'english', 'portuguese', 'dutch', 'latin', 'swahili'];
                if (latinLanguages.includes(courseId)) {
                    if (label.textContent !== 'Sounds') label.textContent = 'Sounds';
                    replaceContainer(icon, 'icons/sounds.svg', 'Sounds');
                    item.href = `sounds.html?courseId=${encodeURIComponent(courseId)}`;
                } else if (courseId) {
                    if (label.textContent !== 'Letters') label.textContent = 'Letters';
                    replaceContainer(icon, 'icons/letters.svg', 'Letters');
                    item.href = `letters.html?courseId=${encodeURIComponent(courseId)}`;
                }
            }
            item.hidden = false;
        });
    }

    function wirePracticeIcons(root = document) {
        const iconFiles = {
            '➕': 'icons/math-add.svg',
            '✖️': 'icons/math-multiply.svg',
            '➗': 'icons/math.svg',
            '📚': 'icons/learn.svg',
            '🎧': 'icons/sounds.svg',
            '🎵': 'icons/music.svg',
            '♟️': 'icons/chess.svg',
            '♘': 'icons/chess.svg',
            '♔': 'icons/chess.svg',
            '🔄': 'icons/practice.svg'
        };
        root.querySelectorAll('.card-icon').forEach((icon) => {
            const text = icon.textContent.trim();
            const src = iconFiles[text];
            if (src) replaceContainer(icon, src, text);
        });
    }

    window.MUSALINGO_ICONS = {
        appIcon,
        courseIcon,
        countryIcon,
        replaceContainer,
        wireAppIcons,
        wireCourseIcons,
        wireDynamicPracticeNav,
        wirePracticeIcons
    };

    wireAppIcons();
    wireCourseIcons();
    wireDynamicPracticeNav();
    wirePracticeIcons();

    const observer = new MutationObserver(() => {
        wireAppIcons();
        wireCourseIcons();
        wireDynamicPracticeNav();
        wirePracticeIcons();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
})();
