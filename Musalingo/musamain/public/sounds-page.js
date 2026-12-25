(() => {
    const profile = (() => {
        try {
            return JSON.parse(localStorage.getItem('MusalingoProfile') || '{}');
        } catch {
            return {};
        }
    })();
    const params = new URLSearchParams(location.search);
    const requestedCourseId = params.get('courseId');
    const activeCourse = profile.courses?.find(course => course.id === requestedCourseId)
        || profile.courses?.find(course => course.id === profile.activeCourseId)
        || profile.courses?.[0];
    const courseId = activeCourse?.id || requestedCourseId || 'english';
    const courseName = activeCourse?.name || courseId.replace(/(^|-)([a-z])/g, (_, __, letter) => letter.toUpperCase());

    const phraseSets = {
        spanish: ['hola', 'gracias', 'por favor', '¿cómo estás?', 'hasta luego'],
        french: ['bonjour', 'merci', 's’il vous plaît', 'comment ça va ?', 'au revoir'],
        german: ['hallo', 'danke', 'bitte', 'wie geht es dir?', 'auf Wiedersehen'],
        italian: ['ciao', 'grazie', 'per favore', 'come stai?', 'arrivederci'],
        portuguese: ['olá', 'obrigado', 'por favor', 'como vai?', 'até logo'],
        dutch: ['hallo', 'bedankt', 'alsjeblieft', 'hoe gaat het?', 'tot ziens'],
        latin: ['salve', 'gratias', 'quaeso', 'quomodo vales?', 'vale'],
        swahili: ['hujambo', 'asante', 'tafadhali', 'habari gani?', 'kwa heri'],
        japanese: ['こんにちは', 'ありがとう', 'お願いします', '元気ですか？', 'さようなら'],
        korean: ['안녕하세요', '감사합니다', '부탁드립니다', '잘 지내세요?', '안녕히 가세요'],
        hindi: ['नमस्ते', 'धन्यवाद', 'कृपया', 'आप कैसे हैं?', 'अलविदा'],
        telugu: ['నమస్కారం', 'ధన్యవాదాలు', 'దయచేసి', 'మీరు ఎలా ఉన్నారు?', 'వీడ్కోలు'],
        tamil: ['வணக்கம்', 'நன்றி', 'தயவு செய்து', 'நீங்கள் எப்படி?', 'பிரியாவிடை'],
        kannada: ['ನಮಸ್ಕಾರ', 'ಧನ್ಯವಾದಗಳು', 'ದಯವಿಟ್ಟು', 'ಹೇಗಿದ್ದೀರಿ?', 'ವಿದಾಯ'],
        bengali: ['নমস্কার', 'ধন্যবাদ', 'দয়া করে', 'আপনি কেমন আছেন?', 'বিদায়'],
        marathi: ['नमस्कार', 'धन्यवाद', 'कृपया', 'तू कसा आहेस?', 'निरोप'],
        malayalam: ['നമസ്കാരം', 'നന്ദി', 'ദയവായി', 'സുഖമാണോ?', 'വിട'],
        gujarati: ['નમસ્તે', 'આભાર', 'કૃપા કરીને', 'તમે કેમ છો?', 'વિદાય'],
        punjabi: ['ਸਤ ਸ੍ਰੀ ਅਕਾਲ', 'ਧੰਨਵਾਦ', 'ਕਿਰਪਾ ਕਰਕੇ', 'ਤੁਸੀਂ ਕਿਵੇਂ ਹੋ?', 'ਅਲਵਿਦਾ'],
        odia: ['ନମସ୍କାର', 'ଧନ୍ୟବାଦ', 'ଦୟାକରି', 'ଆପଣ କେମିତି ଅଛନ୍ତି?', 'ବିଦାୟ'],
        assamese: ['নমস্কাৰ', 'ধন্যবাদ', 'অনুগ্ৰহ কৰি', 'আপুনি কেনে আছে?', 'বিদায়'],
        arabic: ['مرحبا', 'شكرا', 'من فضلك', 'كيف حالك؟', 'مع السلامة'],
        chinese: ['你好', '谢谢', '请', '你好吗？', '再见'],
        english: ['hello', 'thank you', 'please', 'how are you?', 'goodbye']
    };

    const courseNameElement = document.getElementById('courseName');
    const phraseGrid = document.getElementById('phraseGrid');
    const customText = document.getElementById('customText');
    const status = document.getElementById('speechStatus');
    const phrases = phraseSets[courseId] || phraseSets.english;

    courseNameElement.textContent = courseName;
    document.getElementById('backLink').href = `dashboard.html?courseId=${encodeURIComponent(courseId)}`;
    const lesson = window.MUSALINGO_CURRICULUM?.getCourseLessons(courseId)
        ?.find(item => !item.isJump && !item.isTest && item.kind !== 'sounds' && item.kind !== 'letters');
    if (lesson) {
        const params = new URLSearchParams({
            courseId,
            lessonId: lesson.id,
            review: '1',
            practiceMode: 'sounds'
        });
        document.getElementById('practiceLink').href = `lesson.html?${params}`;
    }

    function speak(text) {
        if (!window.SFX?.pronounce) {
            status.textContent = 'Audio is not available on this device.';
            return;
        }
        window.SFX.unlock?.();
        const started = window.SFX.pronounce(text, { lang: courseName, rate: 0.75 });
        status.textContent = started ? `Playing: “${text}”` : 'Could not play this phrase.';
    }

    phrases.forEach((phrase, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'practice-card';
        button.innerHTML = `
            <span class="symbol">${phrase}</span>
            <span class="name">Phrase ${index + 1}</span>
            <span class="hint">Tap to hear the phrase at a slower pace.</span>
            <span class="listen">Listen 🔊</span>`;
        button.addEventListener('click', () => speak(phrase));
        phraseGrid.appendChild(button);
    });

    document.getElementById('speakCustom').addEventListener('click', () => {
        const text = customText.value.trim();
        if (!text) {
            status.textContent = 'Enter a word or phrase first.';
            customText.focus();
            return;
        }
        speak(text);
    });

    customText.addEventListener('keydown', event => {
        if (event.key === 'Enter') document.getElementById('speakCustom').click();
    });
})();
