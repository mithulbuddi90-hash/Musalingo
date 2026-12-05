
/* ── log helpers ── */
const logEl = document.getElementById('log');
function log(msg, type = 'info') {
    const t = new Date().toTimeString().slice(0, 8);
    const e = document.createElement('div');
    e.className = 'entry';
    e.innerHTML = `<span class="time">${t}</span><span class="type-${type}">${esc(msg)}</span>`;
    logEl.appendChild(e);
    logEl.scrollTop = logEl.scrollHeight;
    while (logEl.children.length > 100) logEl.removeChild(logEl.firstChild);
}
function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
}
function safeParse(key, fb) {
    try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? v : fb; } catch { return fb; }
}

/* ── status pills ── */
function refreshStatus() {
    const hasSfx = typeof window.SFX !== 'undefined';
    const sp = document.getElementById('statusSfx');
    sp.textContent = `SFX: ${hasSfx ? 'loaded' : 'missing'}`;
    sp.className = 'status-pill ' + (hasSfx ? 'on' : 'off');

    const s = safeParse('MusalingoSettings', {}), a = safeParse('MusalingoAppSettings', {});
    const on = s.sound !== false && a.sound !== false;
    const ss = document.getElementById('statusSound');
    ss.textContent = `Sound: ${on ? 'on' : 'muted'}`;
    ss.className = 'status-pill ' + (on ? 'on' : 'off');

    let ctxState = 'n/a';
    try { const C = window.AudioContext || window.webkitAudioContext; ctxState = C ? 'available' : 'unsupported'; } catch {}
    const sc = document.getElementById('statusCtx');
    sc.textContent = `AudioContext: ${ctxState}`;
    sc.className = 'status-pill ' + (ctxState === 'available' ? 'on' : 'off');

    const hasTTS = typeof window.SFX?.pronounce === 'function', hasSpeech = 'speechSynthesis' in window;
    const st = document.getElementById('statusTTS');
    st.textContent = `TTS: ${hasTTS && hasSpeech ? 'ready' : hasTTS ? 'partial' : 'missing'}`;
    st.className = 'status-pill ' + (hasTTS && hasSpeech ? 'on' : 'off');
}

const SFX_LABELS = {
    correct: 'Two-note ding', wrong: 'Sawtooth buzz', complete: 'Fanfare',
    move: 'Own piece', moveOpponent: 'Opponent', capture: 'Capture', capturePawn: 'Cap pawn',
    captureMinor: 'Cap knight/bishop', captureRook: 'Cap rook', captureQueen: 'Cap queen',
    check: 'Check', win: 'Win', lose: 'Lose', error: 'Error', click: 'Click',
    tap: 'Tap', heartsLost: 'Heart lost', gemEarned: 'Gem',
    matchCorrect: 'Pair matched', matchWrong: 'Wrong pair', matchComplete: 'All pairs done',
    lessonStart: 'Lesson start', hint: 'Hint', xpEarned: 'XP earned', streak: 'Streak',
    levelUp: 'Level up', achievement: 'Achievement', reward: 'Reward',
    notification: 'Notification', heartRestored: 'Heart restored'
};

let isMuted = false;

function playSfxByName(name, arg) {
    if (typeof window.SFX === 'undefined') { log(`SFX not loaded`, 'err'); return; }
    if (typeof window.SFX[name] !== 'function') { log(`SFX.${name}() does not exist`, 'err'); return; }
    try { window.SFX.unlock(); } catch {}
    try {
        if (arg !== undefined) window.SFX[name](arg); else window.SFX[name]();
        log(`Played SFX.${name}(${arg !== undefined ? `"${arg}"` : ''}) — ${SFX_LABELS[name] || ''}`, 'ok');
    } catch (err) { log(`SFX.${name}() threw: ${err.message}`, 'err'); }
}

document.querySelectorAll('[data-sfx]').forEach(btn => {
    btn.addEventListener('click', () => playSfxByName(btn.dataset.sfx));
});
document.querySelectorAll('[data-sfx-arg]').forEach(btn => {
    btn.addEventListener('click', () => playSfxByName(btn.dataset.sfxArg, btn.dataset.sfxArgValue));
});

/* ── language chips ── */
let currentLang = 'Japanese', currentRate = 0.85;
const EXAMPLES = { Japanese: 'こんにちは', Spanish: 'hola', French: 'bonjour', German: 'hallo', Italian: 'ciao', Hindi: 'नमस्ते', Arabic: 'مرحبا', Korean: '안녕하세요', Telugu: 'హలో', English: 'hello' };
document.querySelectorAll('#langChips .chip').forEach(c => {
    c.addEventListener('click', () => {
        document.querySelectorAll('#langChips .chip').forEach(x => x.classList.remove('active'));
        c.classList.add('active');
        currentLang = c.dataset.lang;
        document.getElementById('ttsInput').placeholder = EXAMPLES[currentLang] || 'Type text…';
        log(`Language → ${currentLang}`, 'info');
    });
});
document.getElementById('ttsInput').value = EXAMPLES[currentLang];

function speakCurrent() {
    const text = document.getElementById('ttsInput').value.trim();
    if (!text) { log('Nothing to speak.', 'err'); return; }
    if (typeof window.SFX?.pronounce !== 'function') { log('SFX.pronounce() not available', 'err'); return; }
    try { window.SFX.unlock(); } catch {}
    try { window.SFX.pronounce(text, { lang: currentLang, rate: currentRate }); log(`Speaking "${text}" in ${currentLang} at ${currentRate}×`, 'ok'); }
    catch (err) { log(`Speak failed: ${err.message}`, 'err'); }
}
document.getElementById('speakBtn').addEventListener('click', speakCurrent);
document.getElementById('ttsInput').addEventListener('keydown', e => { if (e.key === 'Enter') speakCurrent(); });
document.getElementById('normalRateBtn').addEventListener('click', () => { currentRate = 0.85; log('Rate 0.85×', 'info'); speakCurrent(); });
document.getElementById('slowRateBtn').addEventListener('click',   () => { currentRate = 0.5;  log('Rate 0.5×',  'info'); speakCurrent(); });
document.getElementById('fastRateBtn').addEventListener('click',   () => { currentRate = 1.2;  log('Rate 1.2×',  'info'); speakCurrent(); });
document.getElementById('cancelSpeechBtn').addEventListener('click', () => {
    if (typeof window.SFX?.cancelSpeech === 'function') { window.SFX.cancelSpeech(); log('Speech cancelled.', 'info'); }
});

/* ── system ── */
document.getElementById('unlockBtn').addEventListener('click', () => { if (window.SFX?.unlock) { window.SFX.unlock(); log('Audio unlocked.', 'ok'); refreshStatus(); } });
document.getElementById('toggleMuteBtn').addEventListener('click', () => {
    isMuted = !isMuted;
    try { const s = safeParse('MusalingoSettings', {}); s.sound = !isMuted; localStorage.setItem('MusalingoSettings', JSON.stringify(s)); } catch {}
    document.getElementById('toggleMuteBtn').textContent = isMuted ? '🔊 Unmute' : '🔇 Toggle mute';
    log(isMuted ? 'Muted.' : 'Unmuted.', 'info');
    refreshStatus();
});
document.getElementById('showSettingsBtn').addEventListener('click', () => {
    log(`Settings: ${localStorage.getItem('MusalingoSettings') || '{}'}`, 'info');
    log(`SFX.isEnabled(): ${typeof window.SFX?.isEnabled === 'function' ? window.SFX.isEnabled() : '?'}`, 'info');
});

/* ═══════════════════════════════════════════════════
   LESSON PREVIEW  — interactive Duolingo-style demo
   ═══════════════════════════════════════════════════ */
const previewQuestions = [
    {
        type: 'choice',
        subject: 'Japanese',
        prompt: 'What does "こんにちは" mean?',
        options: ['Hello', 'Goodbye', 'Thank you', 'Sorry'],
        answer: 'Hello',
        explanation: '"こんにちは" (Konnichiwa) is the standard daytime greeting in Japanese — literally "as for today".'
    },
    {
        type: 'choice',
        subject: 'Spanish',
        prompt: 'Which word means "water" in Spanish?',
        options: ['Leche', 'Agua', 'Pan', 'Café'],
        answer: 'Agua',
        explanation: '"Agua" is water. Notice the feminine article "el" is used because "agua" starts with a stressed "a".'
    },
    {
        type: 'match',
        subject: 'Japanese',
        prompt: 'Match each word with its meaning.',
        pairs: [
            { left: 'ありがとう', right: 'Thank you' },
            { left: 'さようなら', right: 'Goodbye' },
            { left: 'おはよう',   right: 'Good morning' },
        ]
    },
    {
        type: 'choice',
        subject: 'French',
        prompt: 'Complete the sentence: "Je _____ étudiant."',
        options: ['suis', 'es', 'est', 'sommes'],
        answer: 'suis',
        explanation: '"Je suis" = "I am". French verbs conjugate differently for each pronoun: je suis, tu es, il/elle est…'
    },
    {
        type: 'chessMove',
        subject: 'Chess',
        prompt: 'Move the white knight from g1 to f3.',
        from: 'g1',
        answer: 'f3',
        legalTargets: ['e2', 'f3', 'h3'],
        pieces: { e1: 'wK', g1: 'wN', e8: 'bK' },
        explanation: 'Knights move in an L-shape: two squares in one direction, then one square sideways.'
    },
    {
        type: 'chessMove',
        subject: 'Chess',
        prompt: 'Capture the black rook with your white rook.',
        from: 'a1',
        answer: 'a8',
        legalTargets: ['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8'],
        pieces: { a1: 'wR', e1: 'wK', a8: 'bR', e8: 'bK' },
        explanation: 'The rook moves along a file or rank. The squares between the rooks are clear, so a1 to a8 captures the black rook.'
    }
];

let lpIdx = 0, lpHearts = 5, lpCorrect = 0, lpChecked = false, lpSelected = null;
// match-pairs state
let lpMatchSel = null, lpMatchDone = 0;

const lpMain    = document.getElementById('lpMain');
const lpBottom  = document.getElementById('lpBottom');
const lpFeed    = document.getElementById('lpFeedback');
const lpAction  = document.getElementById('lpAction');
const lpHeartsEl = document.getElementById('lpHearts');
const lpFill    = document.getElementById('lpProgressFill');

function lpReset() { lpBottom.dataset.state = ''; lpFeed.innerHTML = ''; lpAction.textContent = 'Check'; lpAction.disabled = true; lpAction.onclick = lpCheck; }

function lpRender() {
    lpChecked = false; lpSelected = null; lpMatchSel = null; lpMatchDone = 0;
    lpReset();
    const total = previewQuestions.length;
    lpFill.style.width = `${(lpIdx / total) * 100}%`;
    lpHeartsEl.textContent = `❤️ ${lpHearts}`;
    const q = previewQuestions[lpIdx];
    if (q.type === 'match') { lpRenderMatch(q); return; }
    if (q.type === 'chessMove') { lpRenderChess(q, total); return; }
    lpMain.innerHTML = `
        <div class="lp-subject">${esc(q.subject)} • Question ${lpIdx + 1} of ${total}</div>
        <div class="lp-prompt">${esc(q.prompt)}</div>
        <div class="lp-options" id="lpOpts"></div>`;
    const opts = document.getElementById('lpOpts');
    q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'lp-option';
        btn.innerHTML = `<span class="lp-key">${i + 1}</span><span>${esc(opt)}</span>`;
        btn.addEventListener('click', () => {
            if (lpChecked) return;
            opts.querySelectorAll('.lp-option').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            lpSelected = opt;
            lpAction.disabled = false;
            playSfxByName('click');
        });
        opts.appendChild(btn);
    });
}

function lpRenderChess(q, total) {
    const pieceNames = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
    const pieceFallbacks = {
        wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
        bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟'
    };
    lpMain.innerHTML = `
        <div class="lp-subject">${esc(q.subject)} • Question ${lpIdx + 1} of ${total}</div>
        <div class="lp-prompt">${esc(q.prompt)}</div>
        <div class="chess-lesson-layout lp-chess-layout">
            <div class="board-wrap lp-chess-board-wrap">
                <div class="board-container">
                    <div class="board-ranks" aria-hidden="true"></div>
                    <div class="board lp-chess-board" role="group" aria-label="Interactive chess board"></div>
                    <div class="board-files" aria-hidden="true"></div>
                </div>
            </div>
            <div class="lp-chess-copy">
                <p class="board-copy">Tap the highlighted piece, then choose a legal destination.</p>
                <p class="board-feedback" id="lpChessFeedback" aria-live="polite"></p>
            </div>
        </div>`;

    const ranks = lpMain.querySelector('.board-ranks');
    const files = lpMain.querySelector('.board-files');
    const board = lpMain.querySelector('.lp-chess-board');
    const feedback = document.getElementById('lpChessFeedback');
    const fileNames = 'abcdefgh';
    const rankNames = ['8', '7', '6', '5', '4', '3', '2', '1'];
    let sourceSelected = false;
    rankNames.forEach(rank => {
        const label = document.createElement('span');
        label.className = 'coord-text';
        label.textContent = rank;
        ranks.appendChild(label);
    });
    fileNames.split('').forEach(file => {
        const label = document.createElement('span');
        label.className = 'coord-text';
        label.textContent = file;
        files.appendChild(label);
    });

    function renderSquare(square, row, column) {
        const pieceCode = q.pieces[square];
        const isLight = (column + Number(square[1])) % 2 === 1;
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = `square ${isLight ? 'light' : 'dark'} lp-chess-square`;
        cell.dataset.square = square;
        cell.setAttribute('aria-label', pieceCode
            ? `${square}, ${pieceCode[0] === 'w' ? 'white' : 'black'} ${pieceNames[pieceCode[1]]}`
            : `${square}, empty square`);
        if (square === q.from) {
            cell.classList.add('origin');
            cell.title = 'Piece to move';
        }
        if (pieceCode) {
            const piece = document.createElement('span');
            piece.className = `piece lesson-piece-fallback ${pieceCode[0] === 'w' ? 'white-piece' : 'black-piece'}`;
            const svg = window.SVG_PIECES && window.SVG_PIECES[pieceCode];
            if (svg) {
                piece.classList.remove('lesson-piece-fallback', 'white-piece', 'black-piece');
                piece.innerHTML = svg;
            } else {
                piece.textContent = pieceFallbacks[pieceCode];
            }
            cell.appendChild(piece);
        }
        cell.addEventListener('click', () => {
            if (lpChecked) return;
            if (square === q.from) {
                sourceSelected = true;
                lpSelected = null;
                board.querySelectorAll('.lp-chess-square').forEach(button => button.classList.remove('selected', 'legal'));
                cell.classList.add('selected');
                q.legalTargets.forEach(target => board.querySelector(`[data-square="${target}"]`)?.classList.add('legal'));
                feedback.textContent = 'Now choose one of the highlighted legal squares.';
                lpAction.disabled = true;
                playSfxByName('tap');
                return;
            }
            if (!sourceSelected) {
                feedback.textContent = 'Tap the highlighted piece first.';
                playSfxByName('click');
                return;
            }
            if (!q.legalTargets.includes(square)) {
                feedback.textContent = 'Choose a highlighted legal square.';
                playSfxByName('click');
                return;
            }
            lpSelected = square;
            board.querySelectorAll('.lp-chess-square').forEach(button => button.classList.remove('selected'));
            cell.classList.add('selected');
            feedback.textContent = `Destination ${square} selected. Press Check.`;
            lpAction.disabled = false;
            playSfxByName('click');
        });
        board.appendChild(cell);
    }

    for (let row = 0; row < 8; row++) {
        for (let column = 0; column < 8; column++) {
            renderSquare(`${fileNames[column]}${8 - row}`, row, column);
        }
    }
}

function lpRenderMatch(q) {
    const total = previewQuestions.length;
    lpFill.style.width = `${(lpIdx / total) * 100}%`;
    lpHeartsEl.textContent = `❤️ ${lpHearts}`;
    const pairs = [...q.pairs];
    const lefts  = [...pairs].sort(() => Math.random() - .5);
    const rights = [...pairs].sort(() => Math.random() - .5);
    lpMain.innerHTML = `
        <div class="lp-subject">${esc(q.subject)} • Question ${lpIdx + 1} of ${total}</div>
        <div class="lp-prompt">${esc(q.prompt)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:4px" id="lpMatchGrid"></div>
        <p style="color:var(--muted);font-size:.82rem;margin-top:12px;text-align:center">Tap a left word, then its match on the right.</p>`;
    const grid = document.getElementById('lpMatchGrid');
    const correctMap = new Map(pairs.map(p => [p.left, p.right]));
    let leftSel = null, rightSel = null;

    function mkBtn(text, side) {
        const b = document.createElement('button');
        b.className = 'lp-option'; b.style.justifyContent = 'center';
        b.dataset.val = text; b.dataset.side = side;
        b.innerHTML = `<span>${esc(text)}</span>`;
        b.addEventListener('click', () => {
            if (b.disabled) return;
            const allBtns = [...grid.querySelectorAll('.lp-option:not([disabled])')];
            if (side === 'left') {
                allBtns.filter(x => x.dataset.side === 'left').forEach(x => x.classList.remove('selected'));
                b.classList.add('selected'); leftSel = b;
            } else {
                allBtns.filter(x => x.dataset.side === 'right').forEach(x => x.classList.remove('selected'));
                b.classList.add('selected'); rightSel = b;
            }
            playSfxByName('click');
            if (leftSel && rightSel) checkPair();
        });
        return b;
    }

    function checkPair() {
        const lv = leftSel.dataset.val, rv = rightSel.dataset.val;
        const ok = correctMap.get(lv) === rv;
        if (ok) {
            [leftSel, rightSel].forEach(b => { b.classList.remove('selected'); b.classList.add('correct'); b.disabled = true; });
            playSfxByName('matchCorrect');
            lpMatchDone++;
            if (lpMatchDone === pairs.length) {
                lpCorrect++;
                playSfxByName('matchComplete');
                lpBottom.dataset.state = 'correct';
                lpFeed.innerHTML = `<div class="lp-feedback-title">All pairs matched!</div><div class="lp-feedback-detail">${esc(q.explanation || 'Great job!')}</div>`;
                lpAction.textContent = lpIdx < previewQuestions.length - 1 ? 'Continue' : 'Finish';
                lpAction.disabled = false;
                lpAction.onclick = lpNext;
            }
        } else {
            [leftSel, rightSel].forEach(b => b.classList.add('wrong'));
            playSfxByName('matchWrong');
            lpHearts = Math.max(0, lpHearts - 1);
            lpHeartsEl.textContent = `❤️ ${lpHearts}`;
            setTimeout(() => {
                [leftSel, rightSel].forEach(b => { b.classList.remove('wrong', 'selected'); });
                leftSel = null; rightSel = null;
            }, 500);
            return;
        }
        leftSel = null; rightSel = null;
    }

    const leftCol  = document.createElement('div'); leftCol.style.cssText  = 'display:flex;flex-direction:column;gap:10px';
    const rightCol = document.createElement('div'); rightCol.style.cssText = 'display:flex;flex-direction:column;gap:10px';
    lefts.forEach(p  => leftCol.appendChild(mkBtn(p.left,   'left')));
    rights.forEach(p => rightCol.appendChild(mkBtn(p.right, 'right')));
    grid.appendChild(leftCol);
    grid.appendChild(rightCol);
    lpAction.disabled = true;
}

function lpCheck() {
    if (lpChecked) return;
    const q = previewQuestions[lpIdx];
    lpChecked = true;
    document.querySelectorAll('.lp-option, .lp-chess-square').forEach(b => { b.disabled = true; });
    const ok = lpSelected === q.answer;
    if (ok) {
        lpCorrect++;
        if (q.type === 'chessMove') {
            const from = document.querySelector(`.lp-chess-square[data-square="${q.from}"]`);
            const to = document.querySelector(`.lp-chess-square[data-square="${q.answer}"]`);
            const piece = from?.querySelector('.piece');
            const pieceCode = q.pieces[q.from];
            to?.querySelector('.piece')?.remove();
            if (piece && to) to.appendChild(piece);
            if (from) {
                from.classList.remove('origin');
                from.setAttribute('aria-label', `${q.from}, empty square`);
            }
            if (to && pieceCode) {
                const color = pieceCode[0] === 'w' ? 'white' : 'black';
                const name = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' }[pieceCode[1]];
                to.setAttribute('aria-label', `${q.answer}, ${color} ${name}`);
            }
            to?.classList.add('correct-square');
            const capturedPiece = q.pieces[q.answer];
            if (capturedPiece) playSfxByName('capture', capturedPiece[1]);
            else playSfxByName('move');
        } else {
            document.querySelector('.lp-option.selected')?.classList.add('correct');
        }
        lpBottom.dataset.state = 'correct';
        lpFeed.innerHTML = `<div class="lp-feedback-title">${q.type === 'chessMove' ? 'Correct move!' : 'Correct!'}</div><div class="lp-feedback-detail">${esc(q.explanation || '')}</div>`;
        playSfxByName('correct');
    } else {
        if (q.type === 'chessMove') {
            document.querySelector(`.lp-chess-square[data-square="${lpSelected}"]`)?.classList.add('wrong-square');
            document.querySelector(`.lp-chess-square[data-square="${q.answer}"]`)?.classList.add('correct-square');
        } else {
            document.querySelector('.lp-option.selected')?.classList.add('wrong');
            const cb = [...document.querySelectorAll('.lp-option')].find(b => b.querySelector('span:last-child')?.textContent === q.answer);
            if (cb) cb.classList.add('correct');
        }
        lpHearts = Math.max(0, lpHearts - 1);
        lpHeartsEl.textContent = `❤️ ${lpHearts}`;
        lpBottom.dataset.state = 'wrong';
        const answerText = q.type === 'chessMove' ? `${q.from} → ${q.answer}` : q.answer;
        lpFeed.innerHTML = `<div class="lp-feedback-title">Correct answer: ${esc(answerText)}</div><div class="lp-feedback-detail">${esc(q.explanation || '')}</div>`;
        playSfxByName('wrong');
    }
    lpAction.textContent = lpIdx < previewQuestions.length - 1 ? 'Continue' : 'Finish';
    lpAction.disabled = false;
    lpAction.onclick = lpNext;
}

function lpNext() {
    playSfxByName('click');
    lpIdx++;
    if (lpIdx < previewQuestions.length) { lpRender(); return; }
    // completion
    lpFill.style.width = '100%';
    lpBottom.dataset.state = '';
    lpFeed.innerHTML = '';
    const acc = Math.round((lpCorrect / previewQuestions.length) * 100);
    lpMain.innerHTML = `
        <div class="lp-complete-title">Lesson Complete!</div>
        <div class="lp-complete-sub">You finished the preview lesson.</div>
        <div class="lp-stats">
            <div class="lp-stat green"><span>Total XP</span><strong>+${lpCorrect * 5} XP</strong></div>
            <div class="lp-stat"><span>Accuracy</span><strong>${acc}%</strong></div>
            <div class="lp-stat"><span>Hearts Left</span><strong>❤️ ${lpHearts}</strong></div>
        </div>`;
    playSfxByName('complete');
        window.setTimeout(() => playSfxByName('xpEarned'), 650);
    lpAction.disabled = false;
    lpAction.textContent = 'Practice Again';
    lpAction.onclick = () => {
        lpIdx = 0; lpHearts = 5; lpCorrect = 0; lpRender();
        playSfxByName('lessonStart');
    };
}

document.getElementById('lpRestart').addEventListener('click', () => {
    lpIdx = 0; lpHearts = 5; lpCorrect = 0; lpRender();
    playSfxByName('lessonStart');
});
lpRender();

/* ── boot ── */
refreshStatus();
setInterval(refreshStatus, 2000);
document.addEventListener('click', () => { try { window.SFX?.unlock?.(); } catch {} }, { once: true });
log('Sound Player ready. Tap any sound to test.', 'ok');
