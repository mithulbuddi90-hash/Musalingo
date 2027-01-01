/* ============================================================
   Musalingo — forms.js
   Page logic for forms.html. Loaded AFTER sounds.js.
   ============================================================ */

(function () {
    'use strict';

    const form = document.getElementById('mainForm');
    const messageEl = document.getElementById('formMessage');
    const submitBtn = document.getElementById('submitBtn');

    if (!form || !messageEl || !submitBtn) return;

    const requestedCourse = new URLSearchParams(window.location.search).get('course')?.trim().slice(0, 120);
    if (requestedCourse) {
        document.getElementById('formTitle').value = `Course request: ${requestedCourse}`.slice(0, 200);
        document.getElementById('formType').value = 'feature';
        document.getElementById('formContent').value =
            `Please consider adding a course for "${requestedCourse}".`;
    }

    function showMessage(text, type) {
        messageEl.textContent = text;
        messageEl.className = 'message' + (type ? ' ' + type : '');
    }

    function hideMessageLater(ms = 4000) {
        setTimeout(() => {
            messageEl.className = 'message';
        }, ms);
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const title = document.getElementById('formTitle').value.trim();
        const type = document.getElementById('formType').value;
        const content = document.getElementById('formContent').value.trim();

        if (!title || !content) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending...';

        const timestamp = new Date().toISOString();
        let profile = {};
        try {
            profile = JSON.parse(localStorage.getItem('MusalingoProfile') || '{}');
        } catch (error) {
            console.warn('[forms] Could not read the saved profile for context.', error);
        }

        const context = [
            'URL: ' + window.location.href,
            'Browser: ' + navigator.userAgent,
            'Time: ' + timestamp,
            'User: ' + (profile.email || 'guest')
        ].join('\n');
        const enrichedContent = `Content:\n${content}\n\n---\nContext:\n${context}`;

        // ---- save locally first (so we never lose the submission) ----
        let savedLocally = false;
        let localSaveError = null;
        try {
            const storedForms = JSON.parse(localStorage.getItem('MusalingoForms') || '[]');
            const existingForms = Array.isArray(storedForms) ? storedForms : [];
            existingForms.push({ id: Date.now(), title, type, content: enrichedContent, date: timestamp });
            localStorage.setItem('MusalingoForms', JSON.stringify(existingForms));
            savedLocally = true;
        } catch (error) {
            localSaveError = error;
            console.error('[forms] Could not save feedback locally.', error);
        }

        // ---- try to email ----
        try {
            const response = await fetch('/api/send-form', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, type, content: enrichedContent })
            });

            const result = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(result.error || 'Server error');
            }

            if (result.emailSent === false) {
                showMessage(
                    savedLocally
                        ? 'Saved locally and on the server. Email delivery is temporarily unavailable.'
                        : 'Saved on the server. Email delivery is temporarily unavailable.',
                    'success'
                );
                if (savedLocally) {
                    form.reset();
                    if (typeof SFX !== 'undefined') SFX.correct();
                }
            } else {
                showMessage(
                    savedLocally
                        ? 'Form sent successfully to email!'
                        : 'Form sent successfully to email, but could not be saved locally.',
                    'success'
                );
                if (typeof SFX !== 'undefined') SFX.correct();
                form.reset();
            }
        } catch (error) {
            showMessage(
                savedLocally
                    ? `Saved locally, but email could not be sent: ${error.message}`
                    : `Could not send or save the form: ${error.message}${localSaveError ? ' (Local storage is unavailable.)' : ''}`,
                'error'
            );
            if (typeof SFX !== 'undefined') SFX.error();
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Submit';
            hideMessageLater(4000);
        }
    });
})();