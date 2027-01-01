(() => {
    'use strict';

    const $ = (id) => document.getElementById(id);
    const courseTypeById = { chess: 'chess', math: 'math', music: 'music' };
    const routeType = new URLSearchParams(window.location.search).get('type');
    const allowedTypes = ['language', 'chess', 'math', 'music'];
    let profile = {};
    try {
        profile = JSON.parse(localStorage.getItem('MusalingoProfile') || '{}') || {};
    } catch (error) {
        console.warn('[coach-page] Could not read the saved profile.', error);
    }

    const courses = Array.isArray(profile.courses) ? profile.courses : [];
    const activeCourse = courses.find((course) => course?.id === profile.activeCourseId) || courses[0] || null;
    const courseType = allowedTypes.includes(routeType)
        ? routeType
        : courseTypeById[activeCourse?.id] || 'language';
    const courseId = courseType === 'language' ? activeCourse?.id || '' : courseType;
    const courseName = courseType === 'chess' ? 'Chess'
        : courseType === 'math' ? 'Math'
            : courseType === 'music' ? 'Music'
                : activeCourse?.name || 'Language';
    const targetLanguage = courseType === 'language' ? courseName : 'English';
    const audienceLanguage = activeCourse?.speakerLanguage || 'English';

    document.body.classList.toggle('dark-mode', (() => {
        try {
            return JSON.parse(localStorage.getItem('MusalingoSettings') || '{}').theme === 'dark';
        } catch (error) {
            console.warn('[coach-page] Could not read saved appearance settings.', error);
            return false;
        }
    })());

    const backLink = $('coachBackLink');
    if (courseType === 'chess') {
        backLink.href = 'matches.html';
        backLink.textContent = '← Back to chess';
    }

    const title = `${courseName} Coach`;
    $('coachPageTitle').textContent = title;
    $('coachTitle').textContent = '🤖 Musalingo Coach';
    $('coachPageDescription').textContent = courseType === 'language'
        ? `Practice ${targetLanguage}, ask questions, or get help with a phrase.`
        : `Ask your ${courseName.toLowerCase()} coach a question or get a helpful explanation.`;

    const starterChips = courseType === 'chess'
        ? [
            { label: '♟️ Explain a fork', text: 'Explain what a fork is in chess.' },
            { label: '♘ Opening tips', text: 'What are the most important opening principles?' },
            { label: '♔ Endgame basics', text: 'Explain king and pawn endgames simply.' }
        ]
        : courseType === 'math'
            ? [
                { label: '➗ Explain fractions', text: 'Explain fractions simply.' },
                { label: '🧮 Give me a problem', text: 'Give me one practice problem for my level.' }
            ]
            : courseType === 'music'
                ? [
                    { label: '🎵 What is an interval?', text: 'What is a musical interval?' },
                    { label: '🎼 Explain chords', text: 'Explain major and minor chords simply.' }
                ]
                : [
                    { label: '👋 Say hello', text: 'Hello! Can we practice a simple conversation?' },
                    { label: '💡 Teach me a phrase', text: 'Teach me one useful phrase for beginners.' },
                    { label: '✏️ Check my sentence', fill: 'Please check my sentence: ' }
                ];

    const factory = window.MusalingoCoach;
    if (!factory || typeof factory.createCoach !== 'function') {
        $('coachStatus').textContent = 'Coach unavailable';
        $('coachChat').textContent = 'The coach could not load. Reload the page and try again.';
        $('coachSend').disabled = true;
        $('coachMic').disabled = true;
        return;
    }

    const coach = factory.createCoach({
        courseType,
        courseId,
        courseName,
        targetLanguage,
        audienceLanguage,
        els: {
            chat: $('coachChat'),
            input: $('coachInput'),
            send: $('coachSend'),
            mic: $('coachMic'),
            status: $('coachStatus'),
            chips: $('coachChips'),
            voiceToggle: $('coachVoiceToggle'),
            speakSelect: $('coachSpeakLang')
        }
    });

    const greeting = courseType === 'language'
        ? `Hi! Let's practice ${targetLanguage}. Ask me a question or try one of the prompts below.`
        : `Hi! Ask me anything about ${courseName.toLowerCase()}.`;
    coach.init(greeting, starterChips);
    $('coachClear').addEventListener('click', () => coach.clear());
})();
