const INDIAN_LANGUAGE_IDS = [
    'assamese', 'bengali', 'bodo', 'dogri', 'gujarati', 'hindi', 'kannada', 'kashmiri',
    'konkani', 'maithili', 'malayalam', 'manipuri', 'marathi', 'nepali', 'odia',
    'punjabi', 'sanskrit', 'santali', 'sindhi', 'tamil', 'telugu', 'urdu'
];
const INDIAN_SPEAKER_NAMES = [
    'Assamese', 'Bengali', 'Bodo', 'Dogri', 'Gujarati', 'Hindi', 'Kannada', 'Kashmiri',
    'Konkani', 'Maithili', 'Malayalam', 'Manipuri', 'Marathi', 'Nepali', 'Odia',
    'Punjabi', 'Sanskrit', 'Santali', 'Sindhi', 'Tamil', 'Telugu', 'Urdu'
];
const baseCatalogGroups = [
    { audience: 'For English speakers', courseIds: ['japanese', 'spanish', 'french', 'hindi', 'arabic', 'italian', 'german', 'english', 'korean', 'telugu', 'tamil', 'kannada', 'bengali', 'marathi', 'malayalam', 'portuguese', 'chinese'] },
    { audience: 'For Spanish speakers', courseIds: ['english', 'german', 'italian', 'japanese'] },
    { audience: 'For French speakers', courseIds: ['english', 'german', 'italian'] },
    { audience: 'For Japanese speakers', courseIds: ['english', 'korean'] },
    { audience: 'For Hindi speakers', courseIds: ['english', 'hindi', 'italian', 'arabic', 'telugu', 'tamil', 'kannada', 'bengali', 'marathi', 'malayalam', 'japanese', 'korean', 'spanish', 'portuguese', 'chinese'] },
    { audience: 'For Telugu speakers', courseIds: ['english', 'hindi', 'tamil', 'kannada', 'bengali', 'marathi', 'malayalam', 'japanese', 'korean', 'spanish', 'portuguese', 'chinese'] },
    { audience: 'Special skill paths', courseIds: ['chess', 'math', 'music'] }
];
const catalogGroups = [
    ...baseCatalogGroups.map(group => group.audience === 'Special skill paths'
        ? group
        : { ...group, courseIds: [...new Set([...group.courseIds, ...INDIAN_LANGUAGE_IDS])] }),
    ...INDIAN_SPEAKER_NAMES
        .filter(name => !baseCatalogGroups.some(group => group.audience === `For ${name} speakers`))
        .map(name => ({ audience: `For ${name} speakers`, courseIds: [...INDIAN_LANGUAGE_IDS] }))
];

function buildCatalogGroups(courses, rawGroups = catalogGroups) {
    const known = ids => (Array.isArray(ids) ? ids : []).filter(id => {
        if (courses[id]) return true;
        console.warn(`[Musalingo] Catalog lists "${id}" but no course data exists for it; hiding it.`);
        return false;
    });
    if (Array.isArray(rawGroups) && rawGroups.length) {
        return rawGroups
            .map(group => ({ ...group, courseIds: known(group.courseIds) }))
            .filter(group => group.courseIds.length);
    }

    const skills = ['chess', 'math', 'music'].filter(id => courses[id]);
    const languages = Object.keys(courses).filter(id => !skills.includes(id) && id !== 'intermediate-english');
    return [
        { audience: 'For English speakers', courseIds: languages },
        { audience: 'Special skill paths', courseIds: skills }
    ].filter(group => group.courseIds.length);
}

function buildCourseCatalog(groups, courses) {
    return (Array.isArray(groups) ? groups : [])
        .map(group => ({
            audience: group.audience,
            speakerLanguage: group.audience.replace(/^For\s+/, '').replace(/\s+speakers?$/i, '').trim(),
            courses: (Array.isArray(group.courseIds) ? group.courseIds : [])
                .map(id => courses[id])
                .filter(Boolean)
        }))
        .filter(group => group.courses.length > 0);
}

function filterCourseCatalogGroups(groups, searchTerm) {
    const term = String(searchTerm || '').trim().toLocaleLowerCase();
    return groups
        .map(group => ({
            ...group,
            courses: group.courses.filter(course => {
                if (!term) return true;
                return [
                    course.name,
                    course.description,
                    course.id,
                    group.audience,
                    group.speakerLanguage
                ].some(value => String(value || '').toLocaleLowerCase().includes(term));
            })
        }))
        .filter(group => group.courses.length > 0);
}

function initCatalogPicker(groups, onChange = () => {}) {
    const filterTabs = document.getElementById('filterTabs');
    const audienceToggle = document.getElementById('audienceToggle');
    const activeAudienceLabel = document.getElementById('activeAudienceLabel');
    const toggleLabel = audienceToggle?.querySelector('.audience-toggle-label');
    if (!filterTabs || !audienceToggle || !activeAudienceLabel || !toggleLabel) {
        throw new Error('[audience] Catalog audience picker elements are missing.');
    }

    let activeFilter = 'all';
    let audiencePickerOpen = false;

    function render() {
        const tabs = [
            { id: 'all', label: 'All audiences' },
            ...groups.map((group, index) => ({ id: String(index), label: group.audience }))
        ];
        activeAudienceLabel.textContent = tabs.find(tab => tab.id === activeFilter)?.label || tabs[0].label;
        filterTabs.hidden = !audiencePickerOpen;
        audienceToggle.setAttribute('aria-expanded', String(audiencePickerOpen));
        toggleLabel.textContent = audiencePickerOpen ? 'Hide audiences' : 'Show audiences';
        filterTabs.innerHTML = tabs.map(tab => `
            <button class="filter-tab ${activeFilter === tab.id ? 'active' : ''}"
                    type="button" data-filter="${tab.id}"
                    aria-pressed="${activeFilter === tab.id}">
                ${tab.label}
            </button>
        `).join('');

        filterTabs.querySelectorAll('.filter-tab').forEach(button => {
            button.addEventListener('click', () => {
                activeFilter = button.dataset.filter;
                audiencePickerOpen = false;
                render();
                onChange();
                audienceToggle.focus();
                if (typeof SFX !== 'undefined') SFX.click();
            });
        });
    }

    audienceToggle.addEventListener('click', () => {
        audiencePickerOpen = !audiencePickerOpen;
        render();
        if (typeof SFX !== 'undefined') SFX.click();
    });

    filterTabs.addEventListener('keydown', event => {
        if (event.key === 'Escape' && audiencePickerOpen) {
            audiencePickerOpen = false;
            render();
            audienceToggle.focus();
        }
    });

    render();
    return {
        getActiveGroups() {
            return activeFilter === 'all' ? groups : [groups[Number(activeFilter)]].filter(Boolean);
        },
        showAll() {
            if (activeFilter === 'all') return false;
            activeFilter = 'all';
            render();
            return true;
        }
    };
}

window.MusalingoAudience = {
    languageCodes: {
        English: 'en',
        Spanish: 'es',
        French: 'fr',
        Japanese: 'ja',
        Hindi: 'hi',
        Telugu: 'te',
        Assamese: 'as',
        Bengali: 'bn',
        Bodo: 'brx',
        Dogri: 'doi',
        Gujarati: 'gu',
        Kannada: 'kn',
        Kashmiri: 'ks',
        Konkani: 'kok',
        Maithili: 'mai',
        Malayalam: 'ml',
        Manipuri: 'mni',
        Marathi: 'mr',
        Nepali: 'ne',
        Odia: 'or',
        Punjabi: 'pa',
        Sanskrit: 'sa',
        Santali: 'sat',
        Sindhi: 'sd',
        Tamil: 'ta',
        Urdu: 'ur'
    },
    languageNames: {
        Spanish: { English: 'inglés', Japanese: 'japonés', Spanish: 'español', French: 'francés', German: 'alemán', Italian: 'italiano', Hindi: 'hindi', Arabic: 'árabe', Korean: 'coreano', Telugu: 'telugu' },
        French: { English: 'anglais', Japanese: 'japonais', Spanish: 'espagnol', French: 'français', German: 'allemand', Italian: 'italien', Hindi: 'hindi', Arabic: 'arabe', Korean: 'coréen', Telugu: 'télougou' },
        Japanese: { English: '英語', Japanese: '日本語', Spanish: 'スペイン語', French: 'フランス語', German: 'ドイツ語', Italian: 'イタリア語', Hindi: 'ヒンディー語', Arabic: 'アラビア語', Korean: '韓国語', Telugu: 'テルグ語' },
        Hindi: { English: 'अंग्रेज़ी', Japanese: 'जापानी', Spanish: 'स्पैनिश', French: 'फ़्रेंच', German: 'जर्मन', Italian: 'इतालवी', Hindi: 'हिंदी', Arabic: 'अरबी', Korean: 'कोरियाई', Telugu: 'तेलुगु', Tamil: 'तमिल', Kannada: 'कन्नड़', Bengali: 'बंगाली', Marathi: 'मराठी', Malayalam: 'मलयालम', Portuguese: 'पुर्तगाली', Chinese: 'चीनी', Assamese: 'असमिया', Bodo: 'बोडो', Dogri: 'डोगरी', Gujarati: 'गुजराती', Kashmiri: 'कश्मीरी', Konkani: 'कोंकणी', Maithili: 'मैथिली', Manipuri: 'मणिपुरी', Nepali: 'नेपाली', Odia: 'ओड़िया', Punjabi: 'पंजाबी', Sanskrit: 'संस्कृत', Santali: 'संथाली', Sindhi: 'सिंधी', Urdu: 'उर्दू' },
        Telugu: { English: 'ఇంగ్లీష్', Japanese: 'జపనీస్', Spanish: 'స్పానిష్', French: 'ఫ్రెంచ్', German: 'జర్మన్', Italian: 'ఇటాలియన్', Hindi: 'హిందీ', Arabic: 'అరబిక్', Korean: 'కొరియన్', Telugu: 'తెలుగు', Tamil: 'తమిళం', Kannada: 'కన్నడ', Bengali: 'బంగ్లా', Marathi: 'మరాఠీ', Malayalam: 'మలయాళం', Portuguese: 'పోర్చుగీస్', Chinese: 'చైనీస్', Assamese: 'అస్సామీ', Bodo: 'బోడో', Dogri: 'డోగ్రీ', Gujarati: 'గుజరాతీ', Kashmiri: 'కాశ్మీరీ', Konkani: 'కొంకణి', Maithili: 'మైథిలీ', Manipuri: 'మణిపురి', Nepali: 'నేపాలీ', Odia: 'ఒడియా', Punjabi: 'పంజాబీ', Sanskrit: 'సంస్కృతం', Santali: 'సంతాలి', Sindhi: 'సింధీ', Urdu: 'ఉర్దూ' }
    },
    translations: {
        Spanish: { cat: 'gato', hello: 'hola', goodbye: 'adiós', 'thank you': 'gracias', please: 'por favor', friend: 'amigo', water: 'agua', house: 'casa', home: 'casa', book: 'libro', school: 'escuela', happy: 'feliz', food: 'comida', morning: 'mañana', night: 'noche', car: 'coche', music: 'música', rain: 'lluvia', well: 'bien', run: 'correr', door: 'puerta', table: 'mesa', apple: 'manzana', window: 'ventana', moon: 'luna', sun: 'sol', 'see you later': 'hasta luego' },
        French: { cat: 'chat', hello: 'bonjour', goodbye: 'au revoir', 'thank you': 'merci', please: 's’il vous plaît', friend: 'ami', water: 'eau', house: 'maison', home: 'maison', book: 'livre', school: 'école', happy: 'heureux', food: 'nourriture', morning: 'matin', night: 'nuit', car: 'voiture', music: 'musique', rain: 'pluie', well: 'bien', run: 'courir', door: 'porte', table: 'table', apple: 'pomme', window: 'fenêtre', moon: 'lune', sun: 'soleil' },
        Japanese: { cat: '猫', hello: 'こんにちは', goodbye: 'さようなら', 'thank you': 'ありがとう', please: 'お願いします', friend: '友達', water: '水', house: '家', home: '家', book: '本', school: '学校', happy: 'うれしい', food: '食べ物', morning: '朝', night: '夜', car: '車', music: '音楽', rain: '雨', well: '元気', run: '走る', door: 'ドア', table: 'テーブル', apple: 'りんご', window: '窓', moon: '月', sun: '太陽' },
        Hindi: { cat: 'बिल्ली', hello: 'नमस्ते', goodbye: 'अलविदा', 'thank you': 'धन्यवाद', please: 'कृपया', friend: 'मित्र', water: 'पानी', house: 'घर', home: 'घर', book: 'किताब', school: 'विद्यालय', happy: 'खुश', food: 'खाना', morning: 'सुबह', night: 'रात', car: 'गाड़ी', music: 'संगीत', rain: 'बारिश', well: 'अच्छा', run: 'दौड़ना', door: 'दरवाज़ा', table: 'मेज़', apple: 'सेब', window: 'खिड़की', moon: 'चाँद', sun: 'सूरज' },
        Telugu: { cat: 'పిల్లి', hello: 'నమస్కారం', goodbye: 'వీడ్కోలు', 'thank you': 'ధన్యవాదాలు', please: 'దయచేసి', friend: 'స్నేహితుడు', water: 'నీరు', house: 'ఇల్లు', home: 'ఇల్లు', book: 'పుస్తకం', school: 'పాఠశాల', happy: 'సంతోషంగా', food: 'ఆహారం', morning: 'ఉదయం', night: 'రాత్రి', car: 'కార్', music: 'సంగీతం', rain: 'వర్షం', well: 'బాగుంది', run: 'పరుగు', door: 'తలుపు', table: 'టేబుల్', apple: 'ఆపిల్', window: 'కిటికీ', moon: 'చంద్రుడు', sun: 'సూర్యుడు', 'see you later': 'తరవాత కలుద్దాం' },
        Tamil: { cat: 'பூனை', hello: 'வணக்கம்', goodbye: 'பிரியாவிடை', 'thank you': 'நன்றி', please: 'தயவுசெய்து', friend: 'நண்பன்', water: 'தண்ணீர்', house: 'வீடு', home: 'வீடு', book: 'புத்தகம்', school: 'பள்ளி', happy: 'மகிழ்ச்சி', food: 'உணவு', morning: 'காலை', night: 'இரவு', car: 'கார்', music: 'இசை', rain: 'மழை', run: 'ஓடு', door: 'கதவு', table: 'மேசை', apple: 'ஆப்பிள்', window: 'ஜன்னல்', moon: 'சந்திரன்', sun: 'சூரியன்' },
        Kannada: { cat: 'ಬೆಕ್ಕು', hello: 'ನಮಸ್ಕಾರ', goodbye: 'ವಿದಾಯ', 'thank you': 'ಧನ್ಯವಾದ', please: 'ದಯವಿಟ್ಟು', friend: 'ಸ್ನೇಹಿತ', water: 'ನೀರು', house: 'ಮನೆ', home: 'ಮನೆ', book: 'ಪುಸ್ತಕ', school: 'ಶಾಲೆ', happy: 'ಸಂತೋಷ', food: 'ಆಹಾರ', morning: 'ಬೆಳಿಗ್ಗೆ', night: 'ರಾತ್ರಿ', car: 'ಕಾರು', music: 'ಸಂಗೀತ', rain: 'ಮಳೆ', run: 'ಓಡು', door: 'ಬಾಗಿಲು', table: 'ಮೇಜು', apple: 'ಸೇಬು', window: 'ಕಿಟಕಿ', moon: 'ಚಂದ್ರ', sun: 'ಸೂರ್ಯ' },
        Bengali: { cat: 'বিৰুআল', hello: 'নমস্কার', goodbye: 'বিদায়', 'thank you': 'ধন্যবাদ', please: 'অনুগ্রহ করে', friend: 'বন্ধু', water: 'জল', house: 'বাড়ি', home: 'বাড়ি', book: 'বই', school: 'বিদ্যালয়', happy: 'খুশি', food: 'খাবার', morning: 'সকাল', night: 'রাত', car: 'গাড়ি', music: 'সঙ্গীত', rain: 'বৃষ্টি', run: 'দৌড়াও', door: 'দরজা', table: 'টেবিল', apple: 'আপেল', window: 'জানালা', moon: 'চাঁদ', sun: 'সূর্য' },
        Marathi: { cat: 'मांजर', hello: 'नमस्कार', goodbye: 'निरोप', 'thank you': 'धन्यवाद', please: 'कृपया', friend: 'मित्र', water: 'पाणी', house: 'घर', home: 'घर', book: 'पुस्तक', school: 'शाळा', happy: 'आनंदी', food: 'अन्न', morning: 'सकाळ', night: 'रात्र', car: 'गाडी', music: 'संगीत', rain: 'पाऊस', run: 'धाव', door: 'दरवाजा', table: 'टेबल', apple: 'सफरचंद', window: 'खिडकी', moon: 'चंद्र', sun: 'सूर्य' },
        Malayalam: { cat: 'പൂച്ച', hello: 'നമസ്കാരം', goodbye: 'വിട', 'thank you': 'നന്ദി', please: 'ദയവായി', friend: 'സുഹൃത്ത്', water: 'വെള്ളം', house: 'വീട്', home: 'വീട്', book: 'പുസ്തകം', school: 'പള്ളി', happy: 'സന്തോഷം', food: 'ഭക്ഷണം', morning: 'രാവിലെ', night: 'രാത്രി', car: 'കാർ', music: 'സംഗീതം', rain: 'മഴ', run: 'ഓട്', door: 'വാതിൽ', table: 'മേശ', apple: 'ആപ്പിൾ', window: 'ജാലകം', moon: 'ചന്ദ്രൻ', sun: 'സूर്യൻ' },
        Gujarati: { cat: 'બિલાડી', hello: 'નમસ્તે', goodbye: 'આવજો', 'thank you': 'આભાર', please: 'કૃપા કરીને', friend: 'મિત્ર', water: 'પાણી', house: 'ઘર', home: 'ઘર', book: 'પુસ્તક', school: 'શાળા', happy: 'ખુશ', food: 'ખોરાક', morning: 'સવાર', night: 'રાત', car: 'કાર', music: 'સંગીત', rain: 'વરસાદ', run: 'દોડ', door: 'દાર', table: 'ટેબલ', apple: 'સફરજન', window: 'બારી', moon: 'ચંદ્ર', sun: 'સૂર્ય' },
        Punjabi: { cat: 'ਬਿੱਲੀ', hello: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ', goodbye: 'ਅਲਵਿਦਾ', 'thank you': 'ਧੰਨਵਾਦ', please: 'ਕਿਰਪਾ ਕਰਕੇ', friend: 'ਦੋਸਤ', water: 'ਪਾਣੀ', house: 'ਘਰ', home: 'ਘਰ', book: 'ਕਿਤਾਬ', school: 'ਸਕੂਲ', happy: 'ਖੁਸ਼', food: 'ਖਾਣਾ', morning: 'ਸਵੇਰ', night: 'ਰਾਤ', car: 'ਕਾਰ', music: 'ਸੰਗੀਤ', rain: 'ਮੀਂਹ', run: 'ਦੌੜ', door: 'ਦਰਵਾਜ਼ਾ', table: 'ਮੇਜ਼', apple: 'ਸੇਬ', window: 'ਖਿੜਕੀ', moon: 'ਚੰਦ', sun: 'ਸੂਰਜ' },
        Odia: { cat: 'ବିରାଡି', hello: 'ନମସ୍କାର', goodbye: 'ବିଦାୟ', 'thank you': 'ଧନ୍ୟବାଦ', please: 'ଦୟାକରି', friend: 'ବନ୍ଧୁ', water: 'ପାଣି', house: 'ଘର', home: 'ଘର', book: 'ବହି', school: 'ବିଦ୍ୟାଳୟ', happy: 'ଖୁସି', food: 'ଖାଦ୍ୟ', morning: 'ସକାଳ', night: 'ରାତି', car: 'ଗାଡି', music: 'ସଙ୍ଗୀତ', rain: 'ବର୍ଷା', run: 'ଦୌଡ', door: 'ଦ୍ୱାର', table: 'ଟେବୁଲ', apple: 'ସେଓ', window: 'ଜାନଳା', moon: 'ଚନ୍ଦ୍ର', sun: 'ସୂର୍ଯ୍ୟ' },
        Assamese: { cat: 'মেকুৰী', hello: 'নমস্কাৰ', goodbye: 'বিদায়', 'thank you': 'ধন্যবাদ', please: 'অনুগ্ৰহ কৰি', friend: 'বন্ধু', water: 'পানী', house: 'ঘৰ', home: 'ঘৰ', book: 'কিতাপ', school: 'বিদ্যালয়', happy: 'খুশী', food: 'খাদ্য', morning: 'পুৱা', night: 'ৰাতি', car: 'গাড়ী', music: 'সংগীত', rain: 'বৃষ্টি', run: 'দৌৰ', door: 'দুৱাৰ', table: 'টেবুল', apple: 'আপেল', window: 'খিৰিকী', moon: 'চন্দ্ৰ', sun: 'সূৰ্য' },
        Urdu: { cat: 'بلی', hello: 'السلام علیکم', goodbye: 'خدا حافظ', 'thank you': 'شکریہ', please: 'براہ کرم', friend: 'دوست', water: 'پانی', house: 'گھر', home: 'گھر', book: 'کتاب', school: 'اسکول', happy: 'خوش', food: 'کھانا', morning: 'صبح', night: 'رات', car: 'گاڑی', music: 'موسیقی', rain: 'بارش', run: 'دوڑ', door: 'دروازہ', table: 'میز', apple: 'سیب', window: 'کھڑکی', moon: 'چاند', sun: 'سورج' },
        Nepali: { cat: 'बिरालो', hello: 'नमस्ते', goodbye: 'फेरि भेटौला', 'thank you': 'धन्यवाद', please: 'कृपया', friend: 'मित्र', water: 'पानी', house: 'घर', home: 'घर', book: 'किताब', school: 'विद्यालय', happy: 'खुशी', food: 'खाना', morning: 'बिहान', night: 'रात', car: 'गाडी', music: 'संगीत', rain: 'वर्षा', run: 'दौड', door: 'ढोका', table: 'टेबल', apple: 'स्याउ', window: 'झ्याल', moon: 'चन्द्रमा', sun: 'सूर्य' }
    },
    hints: {
        Spanish: { default: 'Tómate tu tiempo.', 'multiple-choice': 'Practica el vocabulario del tema.', listen: 'Escucha y elige la palabra correcta.', spell: 'Escucha y escribe la palabra.', speak: 'Di la frase en voz alta.', 'match-pairs': 'Une cada palabra con su significado.' },
        French: { default: 'Prenez votre temps.', 'multiple-choice': 'Entraînez-vous avec le vocabulaire du thème.', listen: 'Écoutez et choisissez le bon mot.', spell: 'Écoutez et écrivez le mot.', speak: 'Dites la phrase à voix haute.', 'match-pairs': 'Associez chaque mot à sa signification.' },
        Japanese: { default: '落ち着いて考えてください。', 'multiple-choice': 'テーマの単語を練習しましょう。', listen: '聞こえた単語を選んでください。', spell: '聞こえた単語を書いてください。', speak: 'フレーズを声に出してください。', 'match-pairs': '単語と意味を組み合わせてください。' },
        Telugu: { default: 'ఆలస్యం లేకుండా ఆలోచించండి.', 'multiple-choice': 'ఈ అంశంలోని పదాలను అభ్యసించండి.', listen: 'విని సరైన పదాన్ని ఎంచుకోండి.', spell: 'విని పదాన్ని రాయండి.', speak: 'వాక్యాన్ని గట్టిగా చెప్పండి.', 'match-pairs': 'ప్రతి పదాన్ని దాని అర్థంతో జతపరచండి.' },
        Hindi: { default: 'आराम से सोचें。', 'multiple-choice': 'इस विषय के शब्दों का अभ्यास करें।', listen: 'सुनकर सही शब्द चुनें।', spell: 'सुनकर शब्द लिखें।', speak: 'वाक्य को ज़ोर से बोलें।', 'match-pairs': 'शब्दों को उनके अर्थ से मिलाएँ।' },
        Tamil: { default: 'கவனமாகச் சிந்தியுங்கள்.', 'multiple-choice': 'இந்த தலைப்பின் சொற்களைப் பயிற்சி செய்யுங்கள்.', listen: 'கேட்டு சரியான சொல்லைத் தேர்வு செய்யுங்கள்.', spell: 'கேட்டு சொல்லை எழுதுங்கள்.', speak: 'வாக்கியத்தை உரக்கச் சொல்லுங்கள்.', 'match-pairs': 'சொற்களை அவற்றின் பொருளுடன் இணையுங்கள்.' },
        Kannada: { default: 'ಆಲೋಚಿಸಿ.', 'multiple-choice': 'ಈ ವಿಷಯದ ಪದಗಳನ್ನು ಅಭ್ಯಾಸ ಮಾಡಿ.', listen: 'ಕೇಳಿ ಸರಿಯಾದ ಪದವನ್ನು ಆಯ್ಕೆಮಾಡಿ.', spell: 'ಕೇಳಿ ಪದವನ್ನು ಬರೆಯಿರಿ.', speak: 'ವಾಕ್ಯವನ್ನು ಗಟ್ಟಿಯಾಗಿ ಹೇಳಿ.', 'match-pairs': 'ಪದಗಳನ್ನು ಅದರ ಅರ್ಥದೊಂದಿಗೆ ಸೇರಿಸಿ.' },
        Bengali: { default: 'সাবধানে চিন্তা করুন।', 'multiple-choice': 'এই বিষয়ের শব্দগুলো অনুশীলন করুন।', listen: 'শুনে সঠিক শব্দ বেছে নিন।', spell: 'শুনে শব্দটি লিখুন।', speak: 'বাক্যটি জোরে বলুন।', 'match-pairs': 'শব্দগুলিকে তাদের অর্থের সঙ্গে মিলান।' },
        Marathi: { default: 'काळजीपूर्वक विचार करा.', 'multiple-choice': 'या विषयातील शब्दांचा सराव करा.', listen: 'ऐकून योग्य शब्द निवडा.', spell: 'ऐकून शब्द लिहा.', speak: 'वाक्य मोठ्याने बोला.', 'match-pairs': 'शब्दांना त्यांचा अर्थ जुळवा.' },
        Malayalam: { default: 'ശാന്തമായി ചിന്തിക്കുക.', 'multiple-choice': 'ഈ വിഷയം സംബന്ധിച്ച വാക്കുകൾ പരിശീലിക്കുക.', listen: 'കേട്ട് ശരിയായ വാക്ക് തിരഞ്ഞെടുക്കുക.', spell: 'കേട്ട വാക്ക് എഴുതുക.', speak: 'വാക്യം ഉറക്കെ പറയുക.', 'match-pairs': 'വാക്കുകളും അർത്ഥവും ചേര்த்து കാണിക്കുക.' },
        Gujarati: { default: 'ધ્યાનથી વિચારો.', 'multiple-choice': 'આ વિષયના શબ્દોનો અભ્યાસ કરો.', listen: 'સાંભળી સાચો શબ્દ પસંદ કરો.', spell: 'સાંભળીને શબ્દ લખો.', speak: 'વાક્ય મોટે સ્વરે બોલો.', 'match-pairs': 'શબ્દોને તેમના अर्थ સાથે જોડો.' },
        Punjabi: { default: 'ਧਿਆਨ ਨਾਲ ਸੋਚੋ।', 'multiple-choice': 'ਇਸ ਵਿਸ਼ੇ ਦੇ ਸ਼ਬਦਾਂ ਦਾ ਅਭਿਆਸ ਕਰੋ।', listen: 'ਸੁਣ ਕੇ ਸਹੀ ਸ਼ਬਦ ਚੁਣੋ।', spell: 'ਸੁਣ ਕੇ ਸ਼ਬਦ ਲਿਖੋ।', speak: 'ਵਾਕ ਉੱਚੀ ਆਵਾਜ਼ ਵਿੱਚ ਬੋਲੋ।', 'match-pairs': 'ਸ਼ਬਦਾਂ ਨੂੰ ਉਨ੍ਹਾਂ ਦੇ ਅਰਥ ਨਾਲ ਮਿਲਾਓ।' },
        Odia: { default: 'ଧ୍ୟାନରେ ଭାବନ୍ତୁ।', 'multiple-choice': 'ଏହି ବିଷୟର ଶବ୍ଦଗୁଡ଼ିକ ଅଭ୍ୟାସ କରନ୍ତୁ।', listen: 'ଶୁଣି ଠିକ ଶବ୍ଦ ବାଛନ୍ତୁ।', spell: 'ଶୁଣି ଶବ୍ଦଟି ଲେଖନ୍ତୁ।', speak: 'ବାକ୍ୟଟି ବଡ଼ ପାଟିରେ କୁହନ୍ତୁ।', 'match-pairs': 'ଶବ୍ଦକୁ ତାର ଅର୍ଥ ସହ ମିଳାନ୍ତୁ।' },
        Assamese: { default: 'মনোযোগে চিন্তা কৰক।', 'multiple-choice': 'এই বিষয়ৰ শব্দসমূহ অভ্যাস কৰক।', listen: 'শুনি শুদ্ধ শব্দটো বাছি লওক।', spell: 'শুনি শব্দটো লিখক।', speak: 'বাক্যটো ডাঙৰকৈ কওক।', 'match-pairs': 'শব্দসমূহকে অৰ্থৰ সৈতে মিলাওক।' },
        Urdu: { default: 'غور سے سوچیں۔', 'multiple-choice': 'اس موضوع کے الفاظ کی مشق کریں۔', listen: 'سن کر درست لفظ چُنیں۔', spell: 'سن کر لفظ لکھیں۔', speak: 'جملہ زور سے بولیں۔', 'match-pairs': 'الفاظ کو ان کے معنی سے ملائیں۔' },
        Nepali: { default: 'ध्यानपूर्वक सोच्नुहोस्।', 'multiple-choice': 'यो विषयका शब्दहरूको अभ्यास गर्नुहोस्।', listen: 'सुनेर सही शब्द छान्नुहोस्।', spell: 'सुनेर शब्द लेख्नुहोस्।', speak: 'वाक्य ठूलो आवाजमा भन्नुहोस्।', 'match-pairs': 'शब्दलाई यसको अर्थसँग जोड्नुहोस्।' }
    },
    catalogGroups,
    buildCatalogGroups,
    buildCourseCatalog,
    filterCourseCatalogGroups,
    initCatalogPicker
};
