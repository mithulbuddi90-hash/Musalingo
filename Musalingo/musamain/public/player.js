(() => {
    const soundGroups = {
        feedbackSounds: [
            ['correct', '✅', 'Correct', 'Two-note ding'],
            ['wrong', '❌', 'Wrong', 'Two-tone buzzer'],
            ['complete', '🎉', 'Complete', 'Four-note fanfare'],
            ['error', '⚠️', 'Error', 'Generic buzz'],
            ['click', '🖱️', 'Click', 'Short UI blip'],
            ['tap', '👆', 'Tap', 'Piece select'],
            ['heartsLost', '💔', 'Hearts lost', 'Descending cue'],
            ['matchCorrect', '🟢', 'Pair matched', 'Soft ascending chime'],
            ['matchWrong', '🔴', 'Wrong pair', 'Low thud'],
            ['matchComplete', '🏅', 'Pairs complete', 'Triple chime'],
            ['lessonStart', '🚀', 'Lesson start', 'Warm pickup'],
            ['lessonStart', '🤝', 'Friend match start', 'Same warm lesson pickup'],
            ['lessonStart', '🌐', 'Online match start', 'Same warm lesson pickup'],
            ['hint', '💡', 'Hint', 'Guiding chime']
        ],
        rewardSounds: [
            ['xpEarned', '⭐', 'XP earned', 'Bright ascending notes'],
            ['streak', '🔥', 'Streak', 'Rising fanfare'],
            ['levelUp', '⬆️', 'Level up', 'Four-note fanfare'],
            ['achievement', '🏆', 'Achievement', 'Celebration arpeggio'],
            ['reward', '🎁', 'Reward', 'Opening chime'],
            ['notification', '🔔', 'Notification', 'Double ping'],
            ['gemEarned', '💎', 'Gem earned', 'Sparkly chime'],
            ['heartRestored', '❤️', 'Heart restored', 'Recovery cue'],
            ['boostActivated', '⚡', '2× XP boost', 'Bright power-up arpeggio'],
            ['cashRegister', '🛒', 'Shop purchase', 'Cash-register tones']
        ],
        chessSounds: [
            ['move', '♟️', 'Move', '440 Hz click'],
            ['capturePawn', '♙', 'Capture pawn', '330 Hz'],
            ['captureMinor', '♘', 'Capture knight/bishop', '440 Hz'],
            ['captureRook', '♖', 'Capture rook', '587 Hz'],
            ['captureQueen', '♕', 'Capture queen', '784 Hz'],
            ['check', '👑', 'Check', 'Double beep'],
            ['win', '🏆', 'Win', 'Rising triad'],
            ['lose', '😔', 'Lose', 'Descending minor'],
            ['moveOpponent', '👤', 'Opponent move', 'Lower pitch'],
            ['captureOpponent', '♙', 'Opponent captures pawn', '220 Hz slide', 'P'],
            ['captureOpponent', '♘', 'Opponent captures knight/bishop', '294 Hz slide', 'N'],
            ['captureOpponent', '♖', 'Opponent captures rook', '392 Hz slide', 'R'],
            ['captureOpponent', '♕', 'Opponent captures queen', '523 Hz slide', 'Q']
        ]
    };

    const languages = [
        ['Japanese', 'こんにちは'],
        ['Spanish', 'hola'],
        ['French', 'bonjour'],
        ['German', 'hallo'],
        ['Italian', 'ciao'],
        ['Hindi', 'नमस्ते'],
        ['Arabic', 'مرحبا'],
        ['Korean', '안녕하세요'],
        ['Telugu', 'నమస్కారం'],
        ['English', 'hello']
    ];

    const status = document.getElementById('playerStatus');
    let selectedLanguage = languages[0][0];
    let rate = 0.85;

    function setStatus(message) {
        status.textContent = message;
    }

    function play(name, argument) {
        if (typeof window.SFX?.[name] !== 'function') {
            setStatus(`${name} is not available.`);
            return;
        }
        window.SFX.unlock?.();
        window.SFX[name](argument);
        setStatus(`Played ${name}${argument ? ` (${argument})` : ''}.`);
    }

    Object.entries(soundGroups).forEach(([containerId, sounds]) => {
        const container = document.getElementById(containerId);
        sounds.forEach(([name, emoji, label, description, argument]) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'sound-btn';
            button.innerHTML = `
                <span class="emoji">${emoji}</span>
                <span class="label">${label}<span class="sub">${description}</span></span>`;
            button.addEventListener('click', () => play(name, argument));
            container.appendChild(button);
        });
    });

    const languageChips = document.getElementById('languageChips');
    const ttsInput = document.getElementById('ttsInput');

    languages.forEach(([language, example], index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `chip${index === 0 ? ' active' : ''}`;
        button.textContent = language;
        button.addEventListener('click', () => {
            languageChips.querySelectorAll('.chip').forEach(chip => chip.classList.remove('active'));
            button.classList.add('active');
            selectedLanguage = language;
            ttsInput.value = example;
            setStatus(`Language changed to ${language}.`);
        });
        languageChips.appendChild(button);
    });

    ttsInput.value = languages[0][1];

    function speak() {
        const text = ttsInput.value.trim();
        if (!text) {
            setStatus('Enter text to pronounce.');
            ttsInput.focus();
            return;
        }
        if (typeof window.SFX?.pronounce !== 'function') {
            setStatus('Pronunciation is not available.');
            return;
        }
        window.SFX.unlock?.();
        const started = window.SFX.pronounce(text, { lang: selectedLanguage, rate });
        setStatus(started ? `Speaking “${text}” in ${selectedLanguage}.` : 'Could not start pronunciation.');
    }

    document.getElementById('speakBtn').addEventListener('click', speak);
    ttsInput.addEventListener('keydown', event => {
        if (event.key === 'Enter') speak();
    });
    document.getElementById('slowRateBtn').addEventListener('click', () => { rate = 0.5; speak(); });
    document.getElementById('normalRateBtn').addEventListener('click', () => { rate = 0.85; speak(); });
    document.getElementById('fastRateBtn').addEventListener('click', () => { rate = 1.2; speak(); });
    document.getElementById('stopBtn').addEventListener('click', () => {
        window.SFX?.cancelSpeech?.();
        setStatus('Stopped pronunciation.');
    });

    function updateStatus() {
        const hasSfx = typeof window.SFX !== 'undefined';
        const hasContext = Boolean(window.AudioContext || window.webkitAudioContext);
        const hasTts = typeof window.SFX?.pronounce === 'function' && 'speechSynthesis' in window;
        let settings = {};
        try {
            settings = JSON.parse(localStorage.getItem('MusalingoSettings') || '{}');
        } catch {}

        const statusItems = [
            ['statusSfx', hasSfx, hasSfx ? 'loaded' : 'missing'],
            ['statusSound', settings.sound !== false, settings.sound !== false ? 'on' : 'muted'],
            ['statusCtx', hasContext, hasContext ? 'available' : 'unsupported'],
            ['statusTts', hasTts, hasTts ? 'ready' : 'unavailable']
        ];

        statusItems.forEach(([id, active, label]) => {
            const element = document.getElementById(id);
            element.textContent = `${id === 'statusSfx' ? 'SFX' : id === 'statusSound' ? 'Sound' : id === 'statusCtx' ? 'AudioContext' : 'TTS'}: ${label}`;
            element.className = `status-pill ${active ? 'on' : 'off'}`;
        });
    }

    updateStatus();
})();
