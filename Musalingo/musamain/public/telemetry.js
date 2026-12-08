(() => {
    const STORAGE_KEY = 'MusalingoTelemetryQueue';
    const ALLOWED_EVENTS = new Set([
        'lesson_started', 'question_answered', 'lesson_finished', 'lesson_abandoned',
        'practice_mode_started', 'practice_mode_finished', 'wordbank_opened',
        'wordbank_session_finished', 'match_started', 'match_finished',
        'coach_opened', 'coach_message_sent', 'coach_error', 'app_opened'
    ]);
    const ALLOWED_PROPS = new Set([
        'courseType', 'lessonKind', 'practiceMode', 'mode', 'questionType', 'isReview',
        'correct', 'totalQuestions', 'correctAnswers', 'outcome', 'durationMs'
    ]);
    const SAFE_VALUES = {
        courseType: new Set(['language', 'chess', 'math', 'music']),
        lessonKind: new Set(['lesson', 'practice', 'test', 'puzzle', 'endgame', 'review']),
        practiceMode: new Set(['words', 'listening', 'speaking', 'speed', 'mixed', 'mistakes', 'tactics', 'opening', 'endgame', 'addition', 'multiplication', 'division', 'notes', 'intervals', 'chords']),
        mode: new Set(['flashcards', 'quiz', 'bot', '1v1', 'friend', 'words', 'listening', 'speaking', 'speed', 'mixed', 'mistakes', 'tactics', 'opening', 'endgame', 'addition', 'multiplication', 'division', 'notes', 'intervals', 'chords']),
        questionType: new Set(['multiple-choice', 'fill-blank', 'arrange', 'listen', 'speak', 'spell', 'translate', 'translate-type', 'match-pairs', 'slider', 'graph', 'movement']),
        outcome: new Set(['won', 'lost', 'drawn'])
    };
    let queue = [];
    let flushing = false;

    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
        if (Array.isArray(saved)) queue = saved.slice(-500);
    } catch { }

    function persist() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(queue.slice(-500))); } catch { }
    }

    function flush() {
        if (flushing || !queue.length || !navigator.onLine) return;
        flushing = true;
        const batch = queue.slice(0, 20);
        fetch('/api/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ events: batch }),
            keepalive: true
        }).then(response => response.ok ? response.json() : null)
            .then(result => {
                if (result?.stored === true) {
                    queue.splice(0, batch.length);
                    persist();
                }
            })
            .catch(() => { })
            .finally(() => {
                flushing = false;
                if (queue.length >= 20) flush();
            });
    }

    function log(event, props = {}) {
        try {
            if (!ALLOWED_EVENTS.has(event)) return;
            const safeProps = {};
            if (props && typeof props === 'object' && !Array.isArray(props)) {
                for (const [key, value] of Object.entries(props)) {
                    if (!ALLOWED_PROPS.has(key)) continue;
                    if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
                        safeProps[key] = value;
                    } else if (typeof value === 'string' && SAFE_VALUES[key]?.has(value)) {
                        safeProps[key] = value;
                    }
                }
            }
            let uid = '';
            try { uid = localStorage.getItem('MusalingoUid') || ''; } catch { }
            if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) uid = '';
            queue.push({ event, props: safeProps, uid, ts: Date.now() });
            queue = queue.slice(-500);
            persist();
            if (queue.length >= 20) flush();
        } catch { }
    }

    window.MusalingoTelemetry = { log };
    window.setInterval(flush, 10000);
    window.addEventListener('online', flush);
    if (queue.length) flush();
})();
