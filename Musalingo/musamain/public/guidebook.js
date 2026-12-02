
        // ============================================================
        //  Musalingo — guidebook page (rewritten)
        //  - Curated unit phrases (from GUIDES) + all lesson words
        //  - Reads theme + accent from settings (supports dark & light)
        //  - Read-only on MusalingoPracticeData (never writes)
        //  - Speech via sounds.js (SFX.pronounce) with browser fallback
        // ============================================================

        // ---------- 0. SAFE PARSE ----------
        function safeParse(key, fallback) {
            try {
                const raw = localStorage.getItem(key);
                if (!raw) return fallback;
                const parsed = JSON.parse(raw);
                return parsed && typeof parsed === 'object' ? parsed : fallback;
            } catch (err) {
                console.warn(`[guidebook] Corrupted localStorage for ${key}; using defaults.`, err);
                return fallback;
            }
        }

        function finiteInt(value, fallback) {
            const n = Number(value);
            return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
        }

        function esc(value) {
            return String(value ?? '')
                .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
        }

        // ---------- 1. SETTINGS (theme + accent) ----------
        const settings = safeParse('MusalingoSettings', {});

        // FIX: honor both 'dark' and 'light'. Previously only 'light' was handled,
        // which meant the page was dark-by-default even when a user picked 'dark'
        // and never flipped to light on 'light' + system preference.
        if (settings.theme === 'light') {
            document.body.classList.add('light-mode');
        } else if (settings.theme === 'dark') {
            document.body.classList.remove('light-mode');
        } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
            document.body.classList.add('light-mode');
        }

        if (settings.accent) {
            document.documentElement.style.setProperty('--accent', settings.accent);
            document.documentElement.style.setProperty('--accent-dark', darken(settings.accent, 0.2));
        }

        function darken(hex, amount) {
            const c = String(hex).replace('#', '');
            if (c.length !== 6) return hex;
            const r = parseInt(c.slice(0, 2), 16);
            const g = parseInt(c.slice(2, 4), 16);
            const b = parseInt(c.slice(4, 6), 16);
            const adj = v => Math.max(0, Math.min(255, Math.round(v * (1 - amount))));
            return '#' + adj(r).toString(16).padStart(2, '0')
                + adj(g).toString(16).padStart(2, '0')
                + adj(b).toString(16).padStart(2, '0');
        }

        // ---------- 2. URL PARAMS ----------
        const params = new URLSearchParams(window.location.search);
        const courseId = params.get('courseId') || 'japanese';
        const sectionNo = params.get('section') || '1';

        // ---------- 3. GUIDE DATA ----------
        // NOTE: fields renamed jp -> target. normalizeGuide() accepts both shapes so
        // older data (or other pages feeding GUIDE-like objects) keeps working.
        const GUIDES = {
            // ===== JAPANESE =====
            japanese: {
                1: {
                    title: 'Unit 1 Guidebook',
                    intro: 'Explore grammar tips and key phrases for this unit',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'こんにちは、はなです。', en: "Hello, I'm Hana." },
                        { target: 'こんばんは！', en: 'Good evening!' },
                        { target: 'なおみさん、またあした。', en: 'See you tomorrow, Naomi.' }
                    ],
                    tip: '<strong>Tip:</strong> こんにちは (konnichiwa) is used during the day. Use こんばんは (konbanwa) in the evening.'
                },
                2: {
                    title: 'Unit 2 Guidebook',
                    intro: 'Everyday phrases for greetings and goodbyes',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'おはようございます', en: 'Good morning' },
                        { target: 'ありがとう', en: 'Thank you' },
                        { target: 'さようなら', en: 'Goodbye' },
                        { target: 'すみません', en: 'Excuse me' }
                    ],
                    tip: '<strong>Tip:</strong> ありがとう (arigatou) is casual. Add ございます (gozaimasu) to make it formal.'
                },
                3: {
                    title: 'Unit 3 Guidebook',
                    intro: 'Polite expressions for daily situations',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'おねがいします', en: 'Please' },
                        { target: 'どういたしまして', en: "You're welcome" },
                        { target: 'いただきます', en: 'Thanks for the meal (before eating)' }
                    ],
                    tip: '<strong>Tip:</strong> いただきます is said before eating. ごちそうさま is said after.'
                }
            },

            // ===== SPANISH =====
            spanish: {
                1: {
                    title: 'Unidad 1 Guidebook',
                    intro: 'Saludos y presentaciones',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: '¡Hola!', en: 'Hello!' },
                        { target: '¿Cómo estás?', en: 'How are you?' },
                        { target: 'Mucho gusto', en: 'Nice to meet you' },
                        { target: 'Buenos días', en: 'Good morning' }
                    ],
                    tip: '<strong>Tip:</strong> Use "tú" with friends and "usted" in formal situations.'
                },
                2: {
                    title: 'Unidad 2 Guidebook',
                    intro: 'Frases para el día a día',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: '¿Dónde está?', en: 'Where is it?' },
                        { target: 'La cuenta, por favor', en: 'The bill, please' },
                        { target: 'Necesito ayuda', en: 'I need help' }
                    ],
                    tip: '<strong>Tip:</strong> "por favor" is a polite addition to any request.'
                },
                3: {
                    title: 'Unidad 3 Guidebook',
                    intro: 'Conversación básica',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'Lo siento', en: 'I am sorry' },
                        { target: 'No entiendo', en: 'I do not understand' },
                        { target: '¿Habla inglés?', en: 'Do you speak English?' }
                    ],
                    tip: '<strong>Tip:</strong> "Lo siento" is a general apology. Use "perdón" for smaller mistakes.'
                }
            },

            // ===== FRENCH =====
            french: {
                1: {
                    title: 'Unité 1 Guidebook',
                    intro: 'Salutations et présentations',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'Bonjour !', en: 'Hello!' },
                        { target: 'Comment ça va ?', en: 'How are you?' },
                        { target: 'Enchanté', en: 'Nice to meet you' }
                    ],
                    tip: '<strong>Tip:</strong> "Bonjour" works all day. Use "Bonsoir" in the evening.'
                },
                2: {
                    title: 'Unité 2 Guidebook',
                    intro: 'Phrases du quotidien',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'Merci beaucoup', en: 'Thank you very much' },
                        { target: "S'il vous plaît", en: 'Please (formal)' },
                        { target: 'Au revoir', en: 'Goodbye' }
                    ],
                    tip: '<strong>Tip:</strong> "S\'il vous plaît" for strangers, "s\'il te plaît" for friends.'
                },
                3: {
                    title: 'Unité 3 Guidebook',
                    intro: 'Expressions utiles',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'Où est la gare ?', en: 'Where is the station?' },
                        { target: 'Je ne comprends pas', en: 'I do not understand' },
                        { target: "Pouvez-vous m'aider ?", en: 'Can you help me?' }
                    ],
                    tip: '<strong>Tip:</strong> In French, "vous" is formal and "tu" is casual.'
                }
            },

            // ===== GERMAN =====
            german: {
                1: {
                    title: 'Einheit 1 Guidebook',
                    intro: 'Begrüßungen und Vorstellungen',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'Hallo!', en: 'Hello!' },
                        { target: 'Wie geht es dir?', en: 'How are you?' },
                        { target: 'Freut mich', en: 'Nice to meet you' }
                    ],
                    tip: '<strong>Tip:</strong> "Guten Tag" is formal. "Hallo" works with anyone.'
                },
                2: {
                    title: 'Einheit 2 Guidebook',
                    intro: 'Alltagsphrasen',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'Danke schön', en: 'Thank you very much' },
                        { target: 'Bitte', en: "Please / You're welcome" },
                        { target: 'Auf Wiedersehen', en: 'Goodbye' }
                    ],
                    tip: '<strong>Tip:</strong> "Bitte" means both "please" and "you\'re welcome".'
                },
                3: {
                    title: 'Einheit 3 Guidebook',
                    intro: 'Nützliche Ausdrücke',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'Wo ist der Bahnhof?', en: 'Where is the station?' },
                        { target: 'Ich verstehe nicht', en: 'I do not understand' },
                        { target: 'Können Sie mir helfen?', en: 'Can you help me?' }
                    ],
                    tip: '<strong>Tip:</strong> German nouns are always capitalized.'
                }
            },

            // ===== HINDI =====
            hindi: {
                1: {
                    title: 'इकाई 1 Guidebook',
                    intro: 'अभिवादन और परिचय',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'नमस्ते!', en: 'Hello!' },
                        { target: 'आप कैसे हैं?', en: 'How are you?' },
                        { target: 'मिलकर खुशी हुई', en: 'Nice to meet you' }
                    ],
                    tip: '<strong>Tip:</strong> नमस्ते works for both hello and goodbye.'
                },
                2: {
                    title: 'इकाई 2 Guidebook',
                    intro: 'रोज़मर्रा के वाक्य',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'धन्यवाद', en: 'Thank you' },
                        { target: 'कृपया', en: 'Please' },
                        { target: 'फिर मिलेंगे', en: 'See you again' }
                    ],
                    tip: '<strong>Tip:</strong> Use "आप" for respect, "तुम" for close friends.'
                },
                3: {
                    title: 'इकाई 3 Guidebook',
                    intro: 'उपयोगी वाक्यांश',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'स्टेशन कहाँ है?', en: 'Where is the station?' },
                        { target: 'मुझे समझ नहीं आया', en: 'I did not understand' },
                        { target: 'मेरी मदद करें', en: 'Please help me' }
                    ],
                    tip: '<strong>Tip:</strong> Hindi word order is Subject-Object-Verb.'
                }
            },

            // ===== ITALIAN =====
            italian: {
                1: {
                    title: 'Unità 1 Guidebook',
                    intro: 'Saluti e presentazioni',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'Ciao!', en: 'Hello!' },
                        { target: 'Come stai?', en: 'How are you?' },
                        { target: 'Piacere', en: 'Nice to meet you' }
                    ],
                    tip: '<strong>Tip:</strong> "Ciao" is casual. Use "Buongiorno" formally.'
                },
                2: {
                    title: 'Unità 2 Guidebook',
                    intro: 'Frasi quotidiane',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'Grazie mille', en: 'Thanks a lot' },
                        { target: 'Per favore', en: 'Please' },
                        { target: 'Arrivederci', en: 'Goodbye' }
                    ],
                    tip: '<strong>Tip:</strong> "Grazie" alone is fine; add "mille" for extra thanks.'
                },
                3: {
                    title: 'Unità 3 Guidebook',
                    intro: 'Espressioni utili',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: "Dov'è la stazione?", en: 'Where is the station?' },
                        { target: 'Non capisco', en: 'I do not understand' },
                        { target: 'Puoi aiutarmi?', en: 'Can you help me?' }
                    ],
                    tip: '<strong>Tip:</strong> "Lei" is formal, "tu" is informal.'
                }
            },

            // ===== ARABIC =====
            arabic: {
                1: {
                    title: 'الوحدة 1 Guidebook',
                    intro: 'التحيات والتعريفات',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'مرحبا!', en: 'Hello!' },
                        { target: 'كيف حالك؟', en: 'How are you?' },
                        { target: 'تشرفت بلقائك', en: 'Nice to meet you' }
                    ],
                    tip: '<strong>Tip:</strong> Arabic reads right to left.'
                },
                2: {
                    title: 'الوحدة 2 Guidebook',
                    intro: 'عبارات يومية',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'شكرا جزيلا', en: 'Thank you very much' },
                        { target: 'من فضلك', en: 'Please' },
                        { target: 'إلى اللقاء', en: 'Goodbye' }
                    ],
                    tip: '<strong>Tip:</strong> "شكرا" (shukran) is universal for thanks.'
                },
                3: {
                    title: 'الوحدة 3 Guidebook',
                    intro: 'عبارات مفيدة',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'أين المحطة؟', en: 'Where is the station?' },
                        { target: 'لا أفهم', en: 'I do not understand' },
                        { target: 'هل يمكنك مساعدتي؟', en: 'Can you help me?' }
                    ],
                    tip: '<strong>Tip:</strong> Arabic verbs change based on who is speaking.'
                }
            },

            // ===== ENGLISH =====
            english: {
                1: {
                    title: 'Unit 1 Guidebook',
                    intro: 'Greetings and introductions',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'Hello!', en: '¡Hola!' },
                        { target: 'How are you?', en: '¿Cómo estás?' },
                        { target: 'Nice to meet you', en: 'Mucho gusto' }
                    ],
                    tip: '<strong>Tip:</strong> English word order is Subject-Verb-Object.'
                },
                2: {
                    title: 'Unit 2 Guidebook',
                    intro: 'Everyday phrases',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'Thank you very much', en: 'Muchas gracias' },
                        { target: 'Please', en: 'Por favor' },
                        { target: 'Goodbye', en: 'Adiós' }
                    ],
                    tip: '<strong>Tip:</strong> "Please" and "thank you" make requests polite.'
                },
                3: {
                    title: 'Unit 3 Guidebook',
                    intro: 'Useful expressions',
                    art: '🧑‍🎨',
                    phrases: [
                        { target: 'Where is the station?', en: '¿Dónde está la estación?' },
                        { target: 'I do not understand', en: 'No entiendo' },
                        { target: 'Can you help me?', en: '¿Puedes ayudarme?' }
                    ],
                    tip: '<strong>Tip:</strong> Use "could" instead of "can" for polite requests.'
                }
            },

            // ===== CHESS =====
            chess: {
                1: {
                    title: 'Section 1 Guidebook',
                    intro: 'Piece movement and board basics',
                    art: '♟',
                    phrases: [
                        { target: 'Pawn', en: 'Moves forward 1 (or 2 from start). Captures diagonally.' },
                        { target: 'Knight', en: 'Moves in an L-shape: 2 + 1.' },
                        { target: 'Bishop', en: 'Moves diagonally, any distance.' },
                        { target: 'Rook', en: 'Moves in straight lines: ranks and files.' }
                    ],
                    tip: '<strong>Tip:</strong> Control the center four squares (d4, e4, d5, e5) early.'
                },
                2: {
                    title: 'Section 2 Guidebook',
                    intro: 'Captures and tactics',
                    art: '♞',
                    phrases: [
                        { target: 'Capture', en: "Move onto an enemy piece's square to take it." },
                        { target: 'Fork', en: 'Attack two pieces at once with one piece.' },
                        { target: 'Pin', en: 'Attack a piece so moving it exposes a bigger piece.' },
                        { target: 'Skewer', en: 'Attack a valuable piece so it must move, exposing a lesser one.' }
                    ],
                    tip: '<strong>Tip:</strong> Before every move, ask: "Is my piece safe there?"'
                },
                3: {
                    title: 'Section 3 Guidebook',
                    intro: 'Skewers, pins, and escaping them',
                    art: '🧔',
                    phrases: [
                        { target: 'Skewer', en: 'Attack the king first, then capture the piece behind.' },
                        { target: 'Absolute pin', en: 'Pinned piece cannot move — king is behind it.' },
                        { target: 'Relative pin', en: 'Pinned piece can move, but at a cost.' },
                        { target: 'Escape a pin', en: 'Move the king, block the line, or capture the attacker.' }
                    ],
                    tip: '<strong>Tip:</strong> Look for pins along the same rank, file, or diagonal.'
                },
                4: {
                    title: 'Section 4 Guidebook',
                    intro: 'Endgames and checkmate patterns',
                    art: '♔',
                    phrases: [
                        { target: 'Checkmate', en: 'King is in check and cannot escape.' },
                        { target: 'Stalemate', en: 'Player has no legal moves but is not in check — draw.' },
                        { target: 'Promotion', en: 'Pawn reaches the last rank and becomes a queen.' },
                        { target: 'King + pawn', en: 'Key endgame. Push the pawn, escort with the king.' }
                    ],
                    tip: '<strong>Tip:</strong> In king + pawn endgames, the king must lead the pawn.'
                }
            },

            // ===== MATH =====
            math: {
                1: {
                    title: 'Grade 1 Guidebook',
                    intro: 'Addition basics',
                    art: '➕',
                    phrases: [
                        { target: '2 + 3 = 5', en: 'Two plus three equals five.' },
                        { target: '4 + 4 = 8', en: 'Four plus four equals eight.' },
                        { target: '10 + 5 = 15', en: 'Ten plus five equals fifteen.' }
                    ],
                    tip: '<strong>Tip:</strong> Start with the bigger number and count up.'
                },
                2: {
                    title: 'Grade 2 Guidebook',
                    intro: 'Multiplication tables',
                    art: '✖️',
                    phrases: [
                        { target: '3 × 4 = 12', en: 'Three times four equals twelve.' },
                        { target: '5 × 6 = 30', en: 'Five times six equals thirty.' },
                        { target: '7 × 8 = 56', en: 'Seven times eight equals fifty-six.' }
                    ],
                    tip: '<strong>Tip:</strong> Learn 2×, 5×, 10× first — they are the easiest patterns.'
                },
                3: {
                    title: 'Grade 3 Guidebook',
                    intro: 'Division and fractions',
                    art: '➗',
                    phrases: [
                        { target: '12 ÷ 4 = 3', en: 'Twelve divided by four equals three.' },
                        { target: '1/2 = 0.5', en: 'One half equals zero point five.' },
                        { target: '3/4 = 0.75', en: 'Three quarters equals zero point seven five.' }
                    ],
                    tip: '<strong>Tip:</strong> Division is the opposite of multiplication.'
                }
            },

            // ===== MUSIC =====
            music: {
                1: {
                    title: 'Unit 1 Guidebook',
                    intro: 'Rhythm and beat',
                    art: '🎵',
                    phrases: [
                        { target: 'Do', en: 'First note of the scale' },
                        { target: 'Re', en: 'Second note' },
                        { target: 'Mi', en: 'Third note' }
                    ],
                    tip: '<strong>Tip:</strong> Clap on each beat to feel the rhythm.'
                },
                2: {
                    title: 'Unit 2 Guidebook',
                    intro: 'Continuing the scale',
                    art: '🎶',
                    phrases: [
                        { target: 'Fa', en: 'Fourth note' },
                        { target: 'Sol', en: 'Fifth note' },
                        { target: 'La', en: 'Sixth note' }
                    ],
                    tip: '<strong>Tip:</strong> The 5th note (Sol) is the strongest after Do.'
                },
                3: {
                    title: 'Unit 3 Guidebook',
                    intro: 'Completing the scale',
                    art: '🎼',
                    phrases: [
                        { target: 'Ti', en: 'Seventh note' },
                        { target: 'Do (high)', en: 'Octave — start of the next scale' }
                    ],
                    tip: '<strong>Tip:</strong> Ti creates tension that resolves to Do.'
                }
            }
        };

        // Accept both the new {target} shape and the old {jp} shape.
        function normalizeGuide(g) {
            if (!g || typeof g !== 'object') return null;
            const phrases = Array.isArray(g.phrases) ? g.phrases.map(p => ({
                target: String(p?.target ?? p?.jp ?? ''),
                en: String(p?.en ?? '')
            })).filter(p => p.target) : [];
            return {
                title: String(g.title || ''),
                intro: String(g.intro || ''),
                art: String(g.art || '🧑‍🎨'),
                phrases,
                tip: typeof g.tip === 'string' ? g.tip : ''
            };
        }

        function defaultGuide() {
            return {
                title: `Unit ${sectionNo} Guidebook`,
                intro: 'Explore grammar tips and key phrases for this unit',
                art: '🧑‍🎨',
                phrases: [],
                tip: ''
            };
        }

        const courseGuides = GUIDES[courseId] || {};
        const guide = normalizeGuide(courseGuides[sectionNo]) || defaultGuide();

        // ---------- 4. LESSON WORDS (read-only) ----------
        const LANGUAGE_CODES = {
            English: 'en-US', Spanish: 'es-ES', French: 'fr-FR', German: 'de-DE',
            Italian: 'it-IT', Japanese: 'ja-JP', Hindi: 'hi-IN', Arabic: 'ar-SA',
            Korean: 'ko-KR', Telugu: 'te-IN'
        };

        const COURSE_ID_TO_LANG = {
            japanese: 'Japanese', spanish: 'Spanish', french: 'French', german: 'German',
            italian: 'Italian', hindi: 'Hindi', arabic: 'Arabic', english: 'English',
            korean: 'Korean', telugu: 'Telugu', chinese: 'Chinese', portuguese: 'Portuguese',
            russian: 'Russian', turkish: 'Turkish',
            chess: 'English', math: 'English', music: 'English'
        };

        const COURSE_ID_TO_DISPLAY = {
            japanese: 'Japanese', spanish: 'Spanish', french: 'French', german: 'German',
            italian: 'Italian', hindi: 'Hindi', arabic: 'Arabic', english: 'English',
            korean: 'Korean', telugu: 'Telugu',
            chess: 'Chess', math: 'Math', music: 'Music'
        };

        const targetLanguage = COURSE_ID_TO_LANG[courseId] || 'English';
        const courseType = ['chess', 'math', 'music'].includes(courseId) ? courseId : 'language';

        // Resolve the learner's own language for localized meanings.
        function resolveLanguage(name) {
            const raw = String(name || '').trim();
            const table = [
                [/hindi|हिंदी|हिन्दी/i, 'Hindi'], [/telugu|తెలుగు/i, 'Telugu'], [/korean|한국어/i, 'Korean'],
                [/japanese|日本語|nihongo/i, 'Japanese'], [/arabic|العربية/i, 'Arabic'], [/spanish|español|espanol/i, 'Spanish'],
                [/french|français|francais/i, 'French'], [/german|deutsch/i, 'German'], [/italian|italiano/i, 'Italian'],
                [/english/i, 'English']
            ];
            for (const [pattern, language] of table) if (pattern.test(raw)) return language;
            return raw || 'English';
        }

        const profile = safeParse('MusalingoProfile', {});
        const activeCourse = (() => {
            const courses = Array.isArray(profile.courses) ? profile.courses.filter(c => c && typeof c === 'object') : [];
            if (!courses.length) return null;
            if (profile.activeCourseId) {
                const match = courses.find(c => c.id === profile.activeCourseId);
                if (match) return match;
            }
            return courses[0];
        })();
        const audienceLanguage = resolveLanguage(activeCourse?.speakerLanguage || 'English');

        function localizeMeaning(meaning) {
            const text = String(meaning ?? '').trim();
            const dictionary = window.MusalingoAudience?.translations?.[audienceLanguage];
            return dictionary?.[text.toLowerCase()] || text;
        }

        function isMastered(word) { return (Number(word.box) || 1) >= 4; }

        function getLessonWords() {
            const practice = safeParse('MusalingoPracticeData', {});
            const words = Array.isArray(practice.words) ? practice.words : [];
            return words
                .filter(w => w && typeof w === 'object'
                    && w.courseId === courseId
                    && typeof w.word === 'string' && w.word
                    && typeof w.meaning === 'string' && w.meaning
                    && !w.starter)
                // If a word carries a unit/section, prefer those that match this page.
                // Words without unit metadata are shown for all sections (graceful fallback).
                .filter(w => {
                    const u = w.unit ?? w.section;
                    if (u == null) return true;
                    return String(u) === String(sectionNo);
                })
                .sort((a, b) => (Number(a.box) || 1) - (Number(b.box) || 1)
                    || (a.lastPracticed || 0) - (b.lastPracticed || 0));
        }

        function getStarterWords() {
            if (courseType !== 'language') return [];
            const map = window.MusalingoQuestions?.englishTranslations?.[targetLanguage];
            if (!map || typeof map !== 'object') return [];
            return Object.entries(map).map(([word, meaning]) => ({
                key: `${courseId}|${word}`,
                courseId,
                word,
                meaning,
                pronunciation: '',
                seen: 0,
                correct: 0,
                wrong: 0,
                box: 1,
                starter: true
            }));
        }

        function getBankWords() {
            const mine = getLessonWords();
            const known = new Set(mine.map(w => w.key));
            const allPractice = (safeParse('MusalingoPracticeData', {}).words || []);
            const progressed = new Map(
                allPractice.filter(w => w && w.courseId === courseId).map(w => [w.key, w])
            );
            const starters = getStarterWords()
                .filter(w => !known.has(w.key))
                .map(w => progressed.get(w.key) || w);
            return [...mine, ...starters];
        }

        function speak(text, language, rate = 0.9) {
            const value = String(text || '').trim();
            if (!value) return;
            try {
                if (window.SFX && typeof window.SFX.pronounce === 'function') {
                    window.SFX.pronounce(value, { lang: language, rate });
                    return;
                }
            } catch (err) { /* fall through */ }
            try {
                if (!('speechSynthesis' in window)) return;
                window.speechSynthesis.cancel();
                const u = new SpeechSynthesisUtterance(value);
                u.lang = LANGUAGE_CODES[language] || 'en-US';
                u.rate = rate;
                window.speechSynthesis.speak(u);
            } catch (err) { /* no voice */ }
        }

        // ---------- 5. RENDER ----------
        document.getElementById('guideTitle').textContent = guide.title;
        document.getElementById('guideIntro').textContent = guide.intro;
        document.getElementById('heroArt').textContent = guide.art || '🧑‍🎨';

        document.getElementById('backLink').href =
            `sections.html?courseId=${encodeURIComponent(courseId)}`;

        // Practice CTA — pass course + section so practice can land on the right course.
        const practiceUrl = `practice.html?courseId=${encodeURIComponent(courseId)}&section=${encodeURIComponent(sectionNo)}`;
        document.getElementById('practiceCta').href = practiceUrl;
        document.getElementById('footerPracticeCta').href = practiceUrl;

        // --- Curated phrases ---
        const phraseList = document.getElementById('phraseList');
        const phrasesCount = document.getElementById('phrasesCount');
        if (!guide.phrases.length) {
            phraseList.innerHTML = `<div class="hint"><strong>No key phrases yet</strong>This unit doesn't have curated phrases. Check the words below from your lessons.</div>`;
            phrasesCount.textContent = '';
        } else {
            phrasesCount.textContent = `${guide.phrases.length} phrase${guide.phrases.length === 1 ? '' : 's'}`;
            phraseList.innerHTML = guide.phrases.map((p, i) => `
                <div class="phrase" data-idx="${i}">
                    <button class="speaker-btn" data-idx="${i}" aria-label="Play audio">🔊</button>
                    <div class="phrase-text">
                        <div class="phrase-target">${esc(p.target)}</div>
                        <div class="phrase-en">${esc(p.en)}</div>
                    </div>
                </div>
            `).join('');
        }

        // --- Lesson words ---
        const wordList = document.getElementById('wordList');
        const wordsCount = document.getElementById('wordsCount');
        const bank = getBankWords();
        if (!bank.length) {
            wordList.innerHTML = `<div class="hint"><strong>No words from your lessons yet</strong>Finish a lesson and every new word will show up here with its translation.</div>`;
            wordsCount.textContent = '';
        } else {
            const mineCount = bank.filter(w => !w.starter).length;
            const mastered = bank.filter(isMastered).length;
            wordsCount.textContent = `${bank.length} word${bank.length === 1 ? '' : 's'} · ${mineCount} from your lessons · ${mastered} mastered`;
            wordList.innerHTML = bank.map((w, i) => {
                const meaning = localizeMeaning(w.meaning);
                const masteredBadge = isMastered(w) ? '<span class="badge mastered">★ Mastered</span>' : '<span class="badge learning">Learning</span>';
                const starterBadge = w.starter ? '<span class="badge starter">Starter</span>' : '';
                const stats = (!w.starter && (w.correct || w.wrong))
                    ? `<span class="badge stat">✓${finiteInt(w.correct, 0)} ✗${finiteInt(w.wrong, 0)}</span>`
                    : '';
                return `
                    <div class="phrase" data-word-idx="${i}">
                        <button class="speaker-btn" data-word-idx="${i}" aria-label="Listen to ${esc(w.word)}">🔊</button>
                        <div class="phrase-text">
                            <div class="phrase-target">${esc(w.word)}${w.pronunciation ? ` <span style="color:var(--muted);font-weight:600;font-size:.8rem;">${esc(w.pronunciation)}</span>` : ''}</div>
                            <div class="phrase-en">${esc(meaning)}</div>
                            <div class="word-meta">${masteredBadge}${starterBadge}${stats}</div>
                        </div>
                    </div>
                `;
            }).join('');
        }

        // --- Tip ---
        if (guide.tip) {
            const tipBlock = document.getElementById('tipBlock');
            tipBlock.innerHTML = guide.tip;
            tipBlock.hidden = false;
        }

        // --- Footer CTA ---
        if (bank.length || guide.phrases.length) {
            const footer = document.getElementById('footerCta');
            footer.hidden = false;
            document.getElementById('footerCtaTitle').textContent =
                courseType === 'language' ? `Ready to make these ${bank.length} words stick?` : 'Ready to practice?';
            document.getElementById('footerCtaCopy').textContent =
                courseType === 'language'
                    ? 'Review them as flashcards or a quick quiz in Practice.'
                    : `Open Practice for ${COURSE_ID_TO_DISPLAY[courseId] || 'this course'}.`;
        }

        // ---------- 6. EVENT HANDLERS ----------
        // Curated phrases: tap anywhere on row or the speaker button.
        phraseList.addEventListener('click', (e) => {
            const btn = e.target.closest('.speaker-btn');
            const row = e.target.closest('.phrase');
            if (!btn && !row) return;
            const idx = Number((btn || row).dataset.idx);
            const phrase = guide.phrases[idx];
            if (!phrase) return;
            speak(phrase.target, targetLanguage, 0.85);
        });

        // Lesson words: same interaction pattern.
        wordList.addEventListener('click', (e) => {
            const btn = e.target.closest('.speaker-btn');
            const row = e.target.closest('.phrase');
            if (!btn && !row) return;
            const idx = Number((btn || row).dataset.wordIdx);
            const word = bank[idx];
            if (!word) return;
            speak(word.word, targetLanguage, 0.85);
        });

        // "Play all" — queue curated phrases, then fall back to first 5 words.
        const speakAllBtn = document.getElementById('speakAllBtn');
        if (speakAllBtn) {
            speakAllBtn.addEventListener('click', () => {
                const items = guide.phrases.length
                    ? guide.phrases.map(p => p.target)
                    : bank.slice(0, 5).map(w => w.word);
                if (!items.length) return;
                let i = 0;
                const next = () => {
                    if (i >= items.length) return;
                    const text = items[i++];
                    speak(text, targetLanguage, 0.85);
                    // Rough pacing: ~350ms per word + 800ms buffer. Good enough for
                    // SFX.pronounce; if SFX exposes an onend hook, swap this out.
                    setTimeout(next, 350 * Math.max(1, String(text).split(/\s+/).length) + 800);
                };
                next();
            });
        }
    