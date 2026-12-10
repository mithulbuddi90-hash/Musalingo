import { auth, onAuthStateChanged } from '../firebase.js';
import { signOut } from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js';

const accessStatus = document.querySelector('#access-status');
const signInLink = document.querySelector('#signin-link');
const adminContent = document.querySelector('#admin-content');
const signOutButton = document.querySelector('#signout-button');
const telemetryStatus = document.querySelector('#telemetry-status');
let telemetryRefreshId = null;
let authCheckId = 0;

function renderBars(containerId, rows) {
    const container = document.getElementById(containerId);
    container.replaceChildren();
    const max = Math.max(1, ...rows.map(row => row.value));
    if (!rows.length || rows.every(row => row.value === 0)) {
        const empty = document.createElement('p');
        empty.className = 'empty-chart';
        empty.textContent = 'No data yet';
        container.append(empty);
        return;
    }
    rows.forEach(row => {
        const item = document.createElement('div');
        item.className = 'bar-item';
        const caption = document.createElement('div');
        caption.className = 'bar-caption';
        const label = document.createElement('span');
        label.className = 'chart-label';
        label.textContent = row.label;
        const count = document.createElement('span');
        count.className = 'bar-count';
        count.textContent = `${row.value}${row.detail ? ` · ${row.detail}` : ''}`;
        caption.append(label, count);
        const track = document.createElement('div');
        track.className = 'bar-track';
        track.setAttribute('role', 'img');
        track.setAttribute('aria-label', `${row.label}: ${row.value}`);
        const fill = document.createElement('div');
        fill.className = 'bar-fill';
        fill.style.width = `${Math.max(1, row.value / max * 100)}%`;
        track.append(fill);
        item.append(caption, track);
        container.append(item);
    });
}

function renderDetails(containerId, entries) {
    const container = document.getElementById(containerId);
    container.replaceChildren();
    entries.forEach(([label, value]) => {
        const item = document.createElement('div');
        item.className = 'detail-item';
        const title = document.createElement('span');
        title.textContent = label;
        const count = document.createElement('strong');
        count.textContent = String(value);
        item.append(title, count);
        container.append(item);
    });
}

function renderTelemetry(data) {
    const metrics = document.querySelector('#telemetry-metrics');
    metrics.replaceChildren();
    [
        ['Events', data.totals.events],
        ['Unique users', data.totals.uniqueUsers],
        ['DAU', data.activeUsers.dau],
        ['MAU', data.activeUsers.mau],
        ['DAU / MAU', `${Math.round(data.activeUsers.stickiness * 100)}%`],
        ['Lessons finished', data.lessonDropoff.finished],
        ['Coach messages', data.coach.messages]
    ].forEach(([label, value]) => {
        const card = document.createElement('article');
        card.className = 'metric-card';
        const name = document.createElement('span');
        name.className = 'metric-label';
        name.textContent = label;
        const count = document.createElement('strong');
        count.className = 'metric-value';
        count.textContent = String(value);
        card.append(name, count);
        metrics.append(card);
    });

    renderBars('telemetry-daily', data.daily.map(day => ({
        label: day.date.slice(5),
        value: day.events,
        detail: `${day.uniqueUsers} users`
    })));
    renderBars('telemetry-questions', Object.entries(data.questionTypes)
        .map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value));
    renderBars('telemetry-practice', Object.entries(data.practiceModes)
        .map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value));
    renderDetails('telemetry-lessons', [
        ['Started', data.lessonDropoff.started],
        ['Finished', data.lessonDropoff.finished],
        ['Abandoned', data.lessonDropoff.abandoned],
        ['Dropoff', `${data.lessonDropoff.dropoff} (${Math.round(data.lessonDropoff.dropoffRate * 100)}%)`]
    ]);
    renderDetails('telemetry-coach', [
        ['Opens', data.coach.opens], ['Messages', data.coach.messages], ['Errors', data.coach.errors]
    ]);
    renderDetails('telemetry-chess', [
        ['Started', data.chess.started], ['Finished', data.chess.finished],
        ['Won', data.chess.outcomes.won], ['Lost', data.chess.outcomes.lost], ['Drawn', data.chess.outcomes.drawn]
    ]);
    telemetryStatus.textContent = data.totals.events
        ? `Last ${data.days} days · Updated ${new Date().toLocaleTimeString()}`
        : 'No data yet';
}

async function refreshTelemetry(user, checkId) {
    try {
        const idToken = await user.getIdToken();
        const response = await fetch('/api/admin/telemetry/summary?days=14', {
            headers: { Authorization: `Bearer ${idToken}` },
            cache: 'no-store'
        });
        if (checkId !== authCheckId) return;
        if (!response.ok) throw new Error(`Telemetry request failed (HTTP ${response.status}).`);
        renderTelemetry(await response.json());
    } catch (error) {
        if (checkId !== authCheckId) return;
        console.error('[admin] Could not load telemetry:', error);
        telemetryStatus.textContent = 'Could not load telemetry. Check the connection and try again.';
    }
}

onAuthStateChanged(auth, async (user) => {
    const checkId = ++authCheckId;
    if (telemetryRefreshId) clearInterval(telemetryRefreshId);
    telemetryRefreshId = null;
    adminContent.hidden = true;
    signInLink.hidden = Boolean(user);
    signOutButton.hidden = !user;

    if (!user) {
        accessStatus.textContent = 'Sign in with an administrator account to continue.';
        return;
    }

    accessStatus.textContent = 'Verifying administrator access...';

    try {
        const idToken = await user.getIdToken();
        const response = await fetch('/api/admin/access', {
            headers: { Authorization: `Bearer ${idToken}` },
            cache: 'no-store'
        });

        if (checkId !== authCheckId) return;

        if (response.status === 403) {
            accessStatus.textContent = 'This account does not have administrator access.';
            return;
        }
        if (!response.ok) {
            throw new Error(`Admin access check failed (HTTP ${response.status}).`);
        }

        const result = await response.json();
        if (result.authorized !== true) {
            throw new Error('The server did not confirm administrator access.');
        }

        accessStatus.textContent = `Signed in as ${user.email || 'administrator'}.`;
        adminContent.hidden = false;
        await refreshTelemetry(user, checkId);
        telemetryRefreshId = setInterval(() => refreshTelemetry(user, checkId), 60000);
    } catch (error) {
        if (checkId !== authCheckId) return;
        console.error('[admin] Could not verify access:', error);
        accessStatus.textContent = 'Could not verify admin access. Check your connection and try again.';
    }
});

signOutButton.addEventListener('click', async () => {
    signOutButton.disabled = true;
    try {
        await signOut(auth);
    } catch (error) {
        console.error('[admin] Sign-out failed:', error);
        accessStatus.textContent = 'Could not sign out. Please try again.';
    } finally {
        signOutButton.disabled = false;
    }
});
