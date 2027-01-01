/* ============================================================
   Musalingo — firebase.js (v5)

   Changes vs v4:
   - loadLocalProfile() deduplicates courses by id
   - saveLocalProfile() deduplicates courses before writing
   - upsertSignedInUserDocument() deduplicates courses before Firestore sync
   - Sign-in guards against null email (phone-only users)
   - upsertSignedInUserDocument() retries once on transient Firestore errors
   - _pendingProfileWrites guard prevents double-writes on rapid sign-in
   - Errors from profile save now throw (surface in sign-in flow)
   - streakFreezes capped at 3 (preserved from v4)
   - getLocalDateKey() local-timezone-safe date (preserved from v4)
   ============================================================ */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js';
import {
    getAuth,
    onAuthStateChanged,
    signInWithPopup,
    signInAnonymously,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    sendPasswordResetEmail,
    updateProfile,
    signOut,
    GoogleAuthProvider,
    OAuthProvider,
    RecaptchaVerifier,
    signInWithPhoneNumber
} from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js';
import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    deleteDoc,
    collection,
    query,
    where,
    orderBy,
    limit,
    getDocs,
    addDoc,
    onSnapshot,
    runTransaction,
    serverTimestamp,
    arrayUnion,
    arrayRemove,
    writeBatch
} from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js';
import {
    getFunctions,
    httpsCallable
} from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-functions.js';
import { applyChessMatchResult } from './chess-rating.js';

/* ============================================================
   FIREBASE CONFIG — fetched from backend at runtime.
   ============================================================ */

const configRes = await fetch('/api/firebase-config', { cache: 'no-store' });
if (!configRes.ok) {
    throw new Error(
        '[firebase] Could not load /api/firebase-config (HTTP ' +
        configRes.status + '). ' +
        'Make sure server.js is running and VITE_FIREBASE_* env vars are set.'
    );
}

let firebaseConfig;
try {
    firebaseConfig = await configRes.json();
} catch (e) {
    throw new Error('[firebase] /api/firebase-config returned invalid JSON.');
}

if (!firebaseConfig || !firebaseConfig.apiKey || !firebaseConfig.projectId) {
    throw new Error(
        '[firebase] /api/firebase-config returned incomplete config. ' +
        'Missing VITE_FIREBASE_API_KEY or VITE_FIREBASE_PROJECT_ID.'
    );
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const functions = getFunctions(app, 'us-central1');

export const MUSALINGO_KEYS = {
    guest: 'MusalingoGuest',
    loggedIn: 'MusalingoLoggedIn',
    user: 'MusalingoUser',
    uid: 'MusalingoUid',
    profile: 'MusalingoProfile'
};

export {
    app,
    auth,
    db,
    onAuthStateChanged,
    signInAnonymously,
    signOut,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    sendPasswordResetEmail,
    updateProfile
};

/* ============================================================
   AUTH / PROFILE CORE
   ============================================================ */

export function normalizeEmail(value = '') {
    return String(value || '').trim().toLowerCase();
}

function safeNumber(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
}

function getLocalDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function isGuestMode() {
    const guestFlag = localStorage.getItem(MUSALINGO_KEYS.guest) === 'true';
    const loggedInFlag = localStorage.getItem(MUSALINGO_KEYS.loggedIn) === 'true';
    return guestFlag || (!loggedInFlag && !auth.currentUser);
}

export function setGuestMode() {
    localStorage.setItem(MUSALINGO_KEYS.guest, 'true');
    localStorage.setItem(MUSALINGO_KEYS.loggedIn, 'false');
    localStorage.removeItem(MUSALINGO_KEYS.user);
    localStorage.removeItem(MUSALINGO_KEYS.uid);
}

export function clearGuestMode() {
    localStorage.removeItem(MUSALINGO_KEYS.guest);
    localStorage.setItem(MUSALINGO_KEYS.loggedIn, 'true');
}

/* ---------- Courses dedupe helper ---------- */

function dedupeCoursesById(courses) {
    if (!Array.isArray(courses)) return [];
    const seen = new Map();
    for (const course of courses) {
        if (course && typeof course === 'object' && course.id) {
            seen.set(course.id, course);
        }
    }
    return [...seen.values()];
}

/* Sanitizes every field that consumers rely on being numeric.
   Also deduplicates the courses array by id. */
export function loadLocalProfile() {
    let raw = {};
    try {
        raw = JSON.parse(localStorage.getItem(MUSALINGO_KEYS.profile) || 'null') || {};
    } catch {
        raw = {};
    }

    // Dedupe courses by id — keep last occurrence (most recent progress)
    if (Array.isArray(raw.courses)) {
        raw.courses = dedupeCoursesById(raw.courses);
    }

    return {
        ...raw,
        uid: localStorage.getItem(MUSALINGO_KEYS.uid) || raw.uid || '',
        email: normalizeEmail(raw.email || localStorage.getItem(MUSALINGO_KEYS.user) || ''),
        name: String(raw.name || 'Learner').slice(0, 40),
        streak: Math.max(0, Math.floor(safeNumber(raw.streak, 0))),
        diamonds: Math.max(0, Math.floor(safeNumber(raw.diamonds, 0))),
        hearts: Math.min(5, Math.max(0, Math.floor(safeNumber(raw.hearts, 5)))),
        xp: Math.max(0, Math.floor(safeNumber(raw.xp, 0))),
        streakFreezes: Math.min(3, Math.max(0, Math.floor(safeNumber(raw.streakFreezes, 0)))),
        practiceMinutes: Math.max(0, Math.floor(safeNumber(raw.practiceMinutes, 0))),
        friends: Array.isArray(raw.friends) ? raw.friends.filter(x => typeof x === 'string') : [],
        courses: Array.isArray(raw.courses) ? raw.courses : [],
        inventory: Array.isArray(raw.inventory) ? raw.inventory.filter(x => typeof x === 'string') : [],
        streakFreezeDates: Array.isArray(raw.streakFreezeDates) ? raw.streakFreezeDates.filter(x => typeof x === 'string') : [],
        lessonDates: Array.isArray(raw.lessonDates) ? raw.lessonDates.filter(x => typeof x === 'string') : [],

        // AI Teacher (Q1 2027) — placeholder for future feature
        aiTeacherMinutesUsed: Math.max(0, Math.floor(safeNumber(raw.aiTeacherMinutesUsed, 0))),
        aiTeacherMinutesCap: Math.max(0, Math.floor(safeNumber(raw.aiTeacherMinutesCap, 0))),
        aiTeacherLastResetDate: raw.aiTeacherLastResetDate || null,

        // Video Calls (Q2 2027) — placeholder for future feature
        videoMinutesUsed: Math.max(0, Math.floor(safeNumber(raw.videoMinutesUsed, 0))),
        videoMinutesCap: Math.max(0, Math.floor(safeNumber(raw.videoMinutesCap, 0))),
        videoLastResetDate: raw.videoLastResetDate || null
    };
}

export function saveLocalProfile(profile) {
    const merged = {
        ...loadLocalProfile(),
        ...profile,
        friends: Array.isArray(profile?.friends) ? profile.friends : [],
        courses: Array.isArray(profile?.courses) ? profile.courses : [],
        inventory: Array.isArray(profile?.inventory) ? profile.inventory : [],
        streakFreezes: Math.min(3, Math.max(0, Math.floor(safeNumber(profile?.streakFreezes, 0)))),
        streakFreezeDates: Array.isArray(profile?.streakFreezeDates)
            ? profile.streakFreezeDates.filter((date) => typeof date === 'string')
            : []
    };

    // Dedupe courses by id — keep last occurrence (most recent progress)
    merged.courses = dedupeCoursesById(merged.courses);

    localStorage.setItem(MUSALINGO_KEYS.profile, JSON.stringify(merged));
    if (merged.uid) localStorage.setItem(MUSALINGO_KEYS.uid, merged.uid);
    if (merged.email) localStorage.setItem(MUSALINGO_KEYS.user, merged.email);
    return merged;
}

function latestActivityDate(profile) {
    return [profile.lastLessonDate, profile.lastActiveDate]
        .filter((date) => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date))
        .sort()
        .at(-1) || null;
}

function createChessRewardUpdate(profile, gameId, xpReward, awardXp, updateStreak, today, outcome, opponentRating) {
    const rewardedGames = Array.isArray(profile.chessRewardedGameIds)
        ? profile.chessRewardedGameIds.filter((id) => typeof id === 'string')
        : [];
    if (rewardedGames.includes(gameId)) return { alreadyRewarded: true, profile };

    const updated = { ...profile };
    const ratingChange = applyChessMatchResult(updated, { gameId, outcome, opponentRating });
    updated.streakFreezes = Math.min(3, Math.max(0, Math.floor(Number(updated.streakFreezes) || 0)));
    updated.streakFreezeDates = Array.isArray(updated.streakFreezeDates)
        ? updated.streakFreezeDates.filter((date) => typeof date === 'string')
        : [];
    const streakWasPaused = updated.streakStatus === 'paused';
    const previousActivityDate = latestActivityDate(updated);
    let streakAdvanced = false;

    if (updateStreak && !streakWasPaused) {
        let streak = Math.max(0, Math.floor(Number(updated.streak) || 0));
        if (!previousActivityDate) {
            streak = 1;
            streakAdvanced = true;
        } else if (previousActivityDate < today) {
            const previousTime = Date.parse(`${previousActivityDate}T00:00:00Z`);
            const todayTime = Date.parse(`${today}T00:00:00Z`);
            const dayGap = Math.floor((todayTime - previousTime) / 86400000);
            if (dayGap === 1) {
                streak += 1;
                streakAdvanced = true;
            } else if (dayGap > 1) {
                const missedDays = dayGap - 1;
                const freezes = updated.streakFreezes;
                if (freezes >= missedDays) {
                    updated.streakFreezes = freezes - missedDays;
                    for (let offset = 1; offset <= missedDays; offset++) {
                        const missedDate = new Date(previousTime + offset * 86400000).toISOString().slice(0, 10);
                        if (!updated.streakFreezeDates.includes(missedDate)) updated.streakFreezeDates.push(missedDate);
                    }
                    streak += missedDays + 1;
                } else {
                    streak = 1;
                }
                streakAdvanced = true;
            }
        }

        updated.streak = streak;
        updated.lastLessonDate = today;
        updated.lastActiveDate = today;
        updated.streakStatus = 'active';
    }

    if (awardXp) {
        updated.xp = Math.max(0, Math.floor(Number(updated.xp) || 0)) + xpReward;
        if (updated.dailyQuestDate !== today) {
            updated.dailyQuestDate = today;
            updated.dailyQuestProgress = { lessons: 0, xp: 0, practice: 0, accuracy: 0, streak: 0 };
        } else {
            updated.dailyQuestProgress = updated.dailyQuestProgress && typeof updated.dailyQuestProgress === 'object'
                ? { ...updated.dailyQuestProgress }
                : { lessons: 0, xp: 0, practice: 0, accuracy: 0, streak: 0 };
        }
        updated.dailyQuestProgress.xp = Math.max(0, Math.floor(Number(updated.dailyQuestProgress.xp) || 0)) + xpReward;
        updated.dailyQuestProgress.streak = Math.max(
            Math.floor(Number(updated.dailyQuestProgress.streak) || 0),
            updated.streak > 0 ? 1 : 0
        );
    }

    updated.chessRewardedGameIds = [...rewardedGames, gameId].slice(-500);
    return {
        alreadyRewarded: false,
        profile: updated,
        xpEarned: awardXp ? xpReward : 0,
        matchRating: ratingChange.rating,
        matchRatingDelta: ratingChange.delta,
        streakAdvanced,
        streak: Math.max(0, Math.floor(Number(updated.streak) || 0)),
        streakPaused: streakWasPaused,
        streakEnabled: updateStreak
    };
}

export async function awardChessMatchReward({ gameId, outcome, awardXp = true, updateStreak = true, opponentRating = 1000 }) {
    if (!gameId || !['won', 'drawn', 'lost'].includes(outcome)) {
        throw new Error('A match ID and valid chess result are required to award match rewards.');
    }
    if (!Number.isFinite(Number(opponentRating))) {
        throw new Error('A valid opponent rating is required to update the chess Match rating.');
    }

    const rewardId = String(gameId);
    const rewardXp = { won: 50, drawn: 40, lost: 30 }[outcome];
    const normalizedOpponentRating = Math.max(100, Math.min(4000, Math.round(Number(opponentRating))));
    const today = getLocalDateKey();
    const localProfile = loadLocalProfile();
    const currentUser = auth.currentUser;

    if (!currentUser || isGuestMode()) {
        const result = createChessRewardUpdate(localProfile, rewardId, rewardXp, awardXp, updateStreak, today, outcome, normalizedOpponentRating);
        if (!result.alreadyRewarded) saveLocalProfile(result.profile);
        return result;
    }

    const profileRef = doc(db, 'users', currentUser.uid);
    const result = await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(profileRef);
        const remoteProfile = snapshot.exists() ? snapshot.data() : {};
        const localDate = latestActivityDate(localProfile);
        const remoteDate = latestActivityDate(remoteProfile);
        const baseProfile = { ...localProfile, ...remoteProfile };

        if (localDate && (!remoteDate || localDate > remoteDate)) {
            baseProfile.streak = localProfile.streak;
            baseProfile.streakStatus = localProfile.streakStatus;
            baseProfile.lastLessonDate = localProfile.lastLessonDate;
            baseProfile.lastActiveDate = localProfile.lastActiveDate;
            baseProfile.streakFreezes = localProfile.streakFreezes;
            baseProfile.streakFreezeDates = localProfile.streakFreezeDates;
        } else if (localDate && remoteDate === localDate) {
            baseProfile.streak = Math.max(
                Math.floor(Number(localProfile.streak) || 0),
                Math.floor(Number(remoteProfile.streak) || 0)
            );
        }
        baseProfile.xp = Math.max(
            Math.floor(Number(localProfile.xp) || 0),
            Math.floor(Number(remoteProfile.xp) || 0)
        );
        baseProfile.lessonDates = [...new Set([
            ...(Array.isArray(remoteProfile.lessonDates) ? remoteProfile.lessonDates : []),
            ...(Array.isArray(localProfile.lessonDates) ? localProfile.lessonDates : [])
        ])];

        const update = createChessRewardUpdate(baseProfile, rewardId, rewardXp, awardXp, updateStreak, today, outcome, normalizedOpponentRating);
        if (update.alreadyRewarded) return update;

        transaction.set(profileRef, {
            xp: update.profile.xp || 0,
            streak: update.profile.streak || 0,
            streakStatus: update.profile.streakStatus || 'inactive',
            lastLessonDate: update.profile.lastLessonDate || null,
            lastActiveDate: update.profile.lastActiveDate || null,
            streakFreezes: update.profile.streakFreezes || 0,
            streakFreezeDates: update.profile.streakFreezeDates || [],
            lessonDates: update.profile.lessonDates,
            dailyQuestDate: update.profile.dailyQuestDate || null,
            dailyQuestProgress: update.profile.dailyQuestProgress || null,
            chessRewardedGameIds: update.profile.chessRewardedGameIds,
            chessRatings: update.profile.chessRatings,
            chessMatchRatedGameIds: update.profile.chessMatchRatedGameIds,
            updatedAt: serverTimestamp()
        }, { merge: true });

        return update;
    });

    if (!result.alreadyRewarded) {
        saveLocalProfile(result.profile);
    } else {
        const snapshot = await getDoc(profileRef);
        if (snapshot.exists()) saveLocalProfile({ ...localProfile, ...snapshot.data() });
    }
    return result;
}

export function getCurrentSignedInUser() {
    const user = auth.currentUser;
    if (user) return user;
    const savedEmail = normalizeEmail(localStorage.getItem(MUSALINGO_KEYS.user));
    const savedUid = localStorage.getItem(MUSALINGO_KEYS.uid);
    return savedEmail ? { email: savedEmail, uid: savedUid || 'guest' } : null;
}

/* ============================================================
   USER DOCUMENT — merge remote + local without data loss
   ============================================================ */

/**
 * In-flight write dedupe guard.
 * Prevents two simultaneous calls for the same uid from both
 * writing to Firestore (which can happen on rapid sign-in retries).
 */
const _pendingProfileWrites = new Map();

/**
 * Merges the local profile with the remote Firestore profile
 * and writes the result back to Firestore. Retries once on
 * transient network errors.
 *
 * @param {string} uid
 * @param {string} email - may be empty for phone-auth users
 * @param {object} extraProfile
 */
export async function upsertSignedInUserDocument(uid, email, extraProfile = {}) {
    if (!uid) throw new Error('[firebase] upsertSignedInUserDocument: uid is required');
    if (!auth.currentUser || auth.currentUser.uid !== uid) {
        throw new Error('[firebase] upsertSignedInUserDocument: signed-in UID mismatch');
    }
    if (!extraProfile || typeof extraProfile !== 'object' || Array.isArray(extraProfile)) extraProfile = {};

    // If a write is already in flight for this uid, wait for it
    if (_pendingProfileWrites.has(uid)) {
        console.log('[firebase] Profile write already in flight, waiting…');
        return _pendingProfileWrites.get(uid);
    }

    const writePromise = (async () => {
        const localProfile = loadLocalProfile();

        let remote = null;
        try {
            const snap = await getDoc(doc(db, 'users', uid));
            if (snap.exists()) remote = snap.data();
        } catch (e) {
            console.warn('[firebase] could not read remote profile:', e);
        }

        // Merge friends / courses / inventory without data loss
        const mergedFriends = [...new Set([
            ...(Array.isArray(remote?.friends) ? remote.friends : []),
            ...(Array.isArray(extraProfile.friends) ? extraProfile.friends : []),
            ...(Array.isArray(localProfile.friends) ? localProfile.friends : [])
        ].filter((friendUid) => typeof friendUid === 'string'))];

        const mergedCourses = dedupeCoursesById(
            (Array.isArray(extraProfile.courses) && extraProfile.courses.length > 0)
                ? extraProfile.courses
                : (Array.isArray(remote?.courses) ? remote.courses : localProfile.courses)
        );

        const mergedInventory = (Array.isArray(extraProfile.inventory) && extraProfile.inventory.length > 0)
            ? extraProfile.inventory
            : (Array.isArray(remote?.inventory) ? remote.inventory : (Array.isArray(localProfile.inventory) ? localProfile.inventory : []));

        // Phone-only users have no email — fall back to a synthetic one
        const safeEmail = normalizeEmail(email) || remote?.email || localProfile.email || `${uid}@phone.local`;

        const profile = {
            ...localProfile,
            ...(remote || {}),
            ...extraProfile,
            uid,
            email: safeEmail,
            name: extraProfile.name || remote?.name || localProfile.name || 'Learner',
            profile: {
                ...(remote?.profile || {}),
                username: extraProfile.name || remote?.profile?.username || remote?.name || localProfile.name || 'Learner',
                avatar: extraProfile.avatar || remote?.profile?.avatar || localProfile.avatar || '',
                createdAt: remote?.profile?.createdAt || serverTimestamp()
            },
            sync: {
                ...(remote?.sync || {}),
                currentCourse: extraProfile.currentCourse ?? remote?.sync?.currentCourse ?? localProfile.currentCourse ?? null,
                completedLessons: [...new Set([
                    ...(Array.isArray(remote?.sync?.completedLessons) ? remote.sync.completedLessons : []),
                    ...(Array.isArray(localProfile.completedLessons) ? localProfile.completedLessons : [])
                ])],
                settings: { ...(localProfile.settings || {}), ...(remote?.sync?.settings || {}) }
            },
            duolingo: {
                totalXp: 0,
                weeklyXp: 0,
                leagueTier: 'bronze',
                streakCount: 0,
                lastActiveDate: null,
                hearts: 5,
                lastHeartLostAt: null,
                ...(remote?.duolingo || {})
            },
            chess: {
                rating: 1200,
                wins: 0,
                losses: 0,
                ...(remote?.chess || {})
            },
            streak: Math.max(0, Math.floor(safeNumber(
                extraProfile.streak ?? remote?.streak ?? localProfile.streak, 0
            ))),
            diamonds: Math.max(0, Math.floor(safeNumber(
                extraProfile.diamonds ?? remote?.diamonds ?? localProfile.diamonds, 0
            ))),
            hearts: Math.min(5, Math.max(0, Math.floor(safeNumber(
                extraProfile.hearts ?? remote?.hearts ?? localProfile.hearts, 5
            )))),
            friends: mergedFriends,
            courses: mergedCourses,
            inventory: mergedInventory,
            updatedAt: serverTimestamp()
        };

        // Write to Firestore with one retry on transient network errors
        let lastError = null;
        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                await setDoc(doc(db, 'users', uid), profile, { merge: true });
                lastError = null;
                break;
            } catch (err) {
                lastError = err;
                const isTransient =
                    err?.code === 'unavailable' ||
                    err?.code === 'deadline-exceeded' ||
                    err?.code === 'resource-exhausted' ||
                    /network|timeout/i.test(err?.message || '');
                if (attempt === 1 && isTransient) {
                    console.warn('[firebase] Transient Firestore error, retrying in 1s…', err.code);
                    await new Promise(r => setTimeout(r, 1000));
                    continue;
                }
                break;
            }
        }

        if (lastError) {
            throw new Error(`[firebase] Could not save profile to Firestore: ${lastError.code || lastError.message}`);
        }

        // Single write to localStorage. saveLocalProfile handles uid/email keys.
        saveLocalProfile(profile);
        localStorage.setItem(MUSALINGO_KEYS.loggedIn, 'true');
        localStorage.removeItem(MUSALINGO_KEYS.guest);

        return profile;
    })();

    _pendingProfileWrites.set(uid, writePromise);
    try {
        return await writePromise;
    } finally {
        _pendingProfileWrites.delete(uid);
    }
}

export async function loadUserDocument(uid) {
    if (!uid) return null;
    try {
        const snap = await getDoc(doc(db, 'users', uid));
        return snap.exists() ? snap.data() : null;
    } catch (e) {
        console.warn('[firebase] loadUserDocument failed:', e);
        return null;
    }
}

export async function findUserByEmail(email) {
    const cleanedEmail = normalizeEmail(email);
    if (!cleanedEmail) return null;
    try {
        const q = query(collection(db, 'users'), where('email', '==', cleanedEmail), limit(1));
        const snapshot = await getDocs(q);
        if (snapshot.empty) return null;
        return { uid: snapshot.docs[0].id, ...snapshot.docs[0].data() };
    } catch (e) {
        console.warn('[firebase] findUserByEmail failed:', e);
        return null;
    }
}

export async function findUserByUid(uid) {
    if (!uid) return null;
    try {
        const snap = await getDoc(doc(db, 'users', uid));
        return snap.exists() ? { uid, ...snap.data() } : null;
    } catch (e) {
        console.warn('[firebase] findUserByUid failed:', e);
        return null;
    }
}

export function listenToUserDocument(uid, callback) {
    if (!uid) return () => { };
    return onSnapshot(
        doc(db, 'users', uid),
        (snap) => callback(snap.exists() ? { uid, ...snap.data() } : null),
        (err) => console.warn('[firebase] listenToUserDocument error:', err)
    );
}

/* ============================================================
   AUTH PROVIDERS
   ============================================================ */

export function createGoogleProvider() {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return provider;
}

export function createMicrosoftProvider() {
    return new OAuthProvider('microsoft.com');
}

export function createPhoneVerifier(containerId = 'recaptcha-container') {
    return new RecaptchaVerifier(auth, containerId, {
        size: 'normal',
        callback: () => { },
        'expired-callback': () => { }
    });
}

export function signInWithGooglePopup() {
    return signInWithPopup(auth, createGoogleProvider());
}

export function signInWithMicrosoftPopup() {
    return signInWithPopup(auth, createMicrosoftProvider());
}

export function startPhoneSignIn(phoneNumber, verifier) {
    return signInWithPhoneNumber(auth, phoneNumber, verifier);
}

export function listenForAuthChanges(callback) {
    return onAuthStateChanged(auth, callback);
}

/* ============================================================
   FRIENDS
   ============================================================ */

function invalidateFriendsCache(uid) {
    try {
        if (uid) localStorage.removeItem(`MusalingoFriendsCache_${uid}`);
    } catch { /* ignore */ }
}

export async function sendFriendRequest({ fromUid, fromEmail, fromName, toEmail }) {
    const user = auth.currentUser;
    if (!user) return { status: 'error', message: 'Sign in first.' };
    if (fromUid && fromUid !== user.uid) return { status: 'error', message: 'Cannot send as another user.' };
    fromUid = user.uid;

    const target = await findUserByEmail(toEmail);
    if (!target || !target.uid) {
        return { status: 'error', message: 'No Musalingo account found for that email.' };
    }
    if (target.uid === fromUid) {
        return { status: 'error', message: 'You cannot add yourself.' };
    }

    const myDoc = await loadUserDocument(fromUid);
    if ((myDoc?.friends || []).includes(target.uid)) {
        return { status: 'already_friends' };
    }

    try {
        const pendingOut = await getDocs(query(
            collection(db, 'friendRequests'),
            where('fromUid', '==', fromUid),
            where('toUid', '==', target.uid),
            where('status', '==', 'pending')
        ));
        if (!pendingOut.empty) return { status: 'already_pending' };

        const pendingIn = await getDocs(query(
            collection(db, 'friendRequests'),
            where('fromUid', '==', target.uid),
            where('toUid', '==', fromUid),
            where('status', '==', 'pending')
        ));
        if (!pendingIn.empty) {
            await acceptFriendRequest(pendingIn.docs[0].id, fromUid, target.uid);
            return { status: 'auto_accepted' };
        }

        await addDoc(collection(db, 'friendRequests'), {
            fromUid,
            fromEmail: normalizeEmail(fromEmail),
            fromName: fromName || 'Learner',
            toUid: target.uid,
            toEmail: target.email || normalizeEmail(toEmail),
            status: 'pending',
            createdAt: serverTimestamp()
        });

        return { status: 'sent', targetName: target.name || toEmail };
    } catch (e) {
        console.warn('[firebase] sendFriendRequest failed:', e);
        return { status: 'error', message: e.message || 'Request failed.' };
    }
}

export async function acceptFriendRequest(requestId, accepterUid, requesterUid) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] Sign in to accept a friend request.');
    if (accepterUid && accepterUid !== user.uid) throw new Error('[firebase] Cannot accept as another user.');

    const requestRef = doc(db, 'friendRequests', requestId);
    const requestSnap = await getDoc(requestRef);
    if (!requestSnap.exists()) throw new Error('[firebase] Friend request not found.');
    const request = requestSnap.data();
    if (request.toUid !== user.uid) throw new Error('[firebase] You cannot accept this request.');
    if (request.status !== 'pending') throw new Error('[firebase] Friend request is no longer pending.');
    if (!request.fromUid) throw new Error('[firebase] Friend request is missing requester UID.');

    const batch = writeBatch(db);
    batch.update(requestRef, { status: 'accepted', acceptedAt: serverTimestamp() });
    batch.update(doc(db, 'users', user.uid), { friends: arrayUnion(request.fromUid) });
    await batch.commit();
    invalidateFriendsCache(user.uid);
    invalidateFriendsCache(request.fromUid);
}

export async function declineFriendRequest(requestId) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] Sign in to decline a friend request.');
    const requestRef = doc(db, 'friendRequests', requestId);
    const requestSnap = await getDoc(requestRef);
    if (!requestSnap.exists()) throw new Error('[firebase] Friend request not found.');
    const request = requestSnap.data();
    if (request.toUid !== user.uid) throw new Error('[firebase] You cannot decline this request.');
    await updateDoc(requestRef, { status: 'declined', declinedAt: serverTimestamp() });
}

export async function cancelFriendRequest(requestId) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] Sign in to cancel a friend request.');
    const requestRef = doc(db, 'friendRequests', requestId);
    const requestSnap = await getDoc(requestRef);
    if (!requestSnap.exists()) return;
    const request = requestSnap.data();
    if (request.fromUid !== user.uid) throw new Error('[firebase] You cannot cancel this request.');
    if (request.status !== 'pending') throw new Error('[firebase] Only pending requests can be cancelled.');
    await deleteDoc(requestRef);
}

export async function removeFriend(myUid, friendUid) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] Sign in to remove a friend.');
    if (myUid && myUid !== user.uid) throw new Error('[firebase] Cannot remove friends for another user.');
    if (!friendUid) return;

    await updateDoc(doc(db, 'users', user.uid), { friends: arrayRemove(friendUid) });

    const incoming = await getDocs(query(
        collection(db, 'friendRequests'),
        where('toUid', '==', user.uid),
        where('status', '==', 'accepted')
    ));
    const outgoing = await getDocs(query(
        collection(db, 'friendRequests'),
        where('fromUid', '==', user.uid),
        where('status', '==', 'accepted')
    ));
    const related = [...incoming.docs, ...outgoing.docs].filter((requestDoc) => {
        const request = requestDoc.data();
        return (request.fromUid === user.uid && request.toUid === friendUid)
            || (request.toUid === user.uid && request.fromUid === friendUid);
    });
    await Promise.all(related.map((requestDoc) => deleteDoc(doc(db, 'friendRequests', requestDoc.id))));

    invalidateFriendsCache(user.uid);
    invalidateFriendsCache(friendUid);
}

function friendsQuestId(a, b) {
    return [String(a || ''), String(b || '')].sort().join('_');
}

export async function ensureFriendsQuest(myUid, friendUid, goalXp = 500) {
    const user = auth.currentUser;
    if (!user || user.uid !== myUid) throw new Error('[firebase] Sign in to start a Friends Quest.');
    if (!friendUid || friendUid === myUid) throw new Error('[firebase] Choose a different friend.');

    const questId = friendsQuestId(myUid, friendUid);
    const questRef = doc(db, 'friendsQuests', questId);
    const snap = await getDoc(questRef);
    const now = Date.now();
    const existing = snap.exists() ? snap.data() : null;

    if (existing && existing.status === 'active' && Number(existing.endsAtMs) > now) {
        return { id: questId, ...existing };
    }

    const quest = {
        participants: [myUid, friendUid].sort(),
        goalXp: Math.max(100, Math.floor(Number(goalXp) || 500)),
        progress: { [myUid]: 0, [friendUid]: 0 },
        claimed: {},
        status: 'active',
        completed: false,
        startedAtMs: now,
        endsAtMs: now + (5 * 24 * 60 * 60 * 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    };
    await setDoc(questRef, quest);
    return { id: questId, ...quest };
}

export function listenToFriendsQuest(myUid, friendUid, callback) {
    if (!myUid || !friendUid || typeof callback !== 'function') return () => {};
    return onSnapshot(doc(db, 'friendsQuests', friendsQuestId(myUid, friendUid)), (snap) => {
        callback(snap.exists() ? { id: snap.id, ...snap.data() } : null);
    }, (error) => console.warn('[firebase] friends quest listener error:', error));
}

export async function bumpFriendsQuestXp(uid, amount = 0) {
    const user = auth.currentUser;
    if (!user || user.uid !== uid) return;
    const xp = Math.max(0, Math.floor(Number(amount) || 0));
    if (!xp) return;

    const quests = await getDocs(query(collection(db, 'friendsQuests'), where('participants', 'array-contains', uid)));
    await Promise.all(quests.docs.map((questDoc) => runTransaction(db, async (transaction) => {
        const snap = await transaction.get(questDoc.ref);
        if (!snap.exists()) return;
        const quest = snap.data();
        if (quest.status !== 'active' || quest.completed || Number(quest.endsAtMs) <= Date.now()) return;
        const progress = quest.progress && typeof quest.progress === 'object' ? { ...quest.progress } : {};
        progress[uid] = Math.max(0, Number(progress[uid]) || 0) + xp;
        const total = Object.values(progress).reduce((sum, value) => sum + (Number(value) || 0), 0);
        transaction.update(questDoc.ref, {
            progress,
            completed: total >= (Number(quest.goalXp) || 500),
            updatedAt: serverTimestamp()
        });
    })));
}

export async function claimFriendsQuestReward(myUid, friendUid) {
    const user = auth.currentUser;
    if (!user || user.uid !== myUid) throw new Error('[firebase] Sign in to claim the quest reward.');

    const questId = friendsQuestId(myUid, friendUid);
    const questRef = doc(db, 'friendsQuests', questId);
    const userRef = doc(db, 'users', myUid);

    return runTransaction(db, async (transaction) => {
        const questSnap = await transaction.get(questRef);
        const userSnap = await transaction.get(userRef);
        if (!questSnap.exists()) throw new Error('[firebase] Friends Quest not found.');
        const quest = questSnap.data();
        if (!quest.completed) throw new Error('[firebase] Friends Quest is not complete.');
        if (!Array.isArray(quest.participants) || !quest.participants.includes(myUid)) {
            throw new Error('[firebase] You are not a participant.');
        }
        if (quest.claimed?.[myUid]) {
            return { alreadyClaimed: true };
        }

        const claimed = { ...(quest.claimed || {}), [myUid]: true };
        const userData = userSnap.exists() ? userSnap.data() : {};
        const diamonds = Math.max(0, Math.floor(Number(userData.diamonds) || 0)) + 50;
        const boostExpiresAt = Date.now() + (24 * 60 * 60 * 1000);

        transaction.update(questRef, { claimed, updatedAt: serverTimestamp() });
        transaction.set(userRef, {
            diamonds,
            friendsQuestBoostExpiresAt: boostExpiresAt,
            updatedAt: serverTimestamp()
        }, { merge: true });
        return { diamonds, boostExpiresAt };
    });
}

export function listenToIncomingRequests(myUid, callback) {
    if (!myUid) return () => { };
    const q = query(
        collection(db, 'friendRequests'),
        where('toUid', '==', myUid),
        where('status', '==', 'pending')
    );
    return onSnapshot(
        q,
        (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (err) => console.warn('[firebase] listenToIncomingRequests error:', err)
    );
}

export function listenToOutgoingRequests(myUid, callback) {
    if (!myUid) return () => { };
    const q = query(
        collection(db, 'friendRequests'),
        where('fromUid', '==', myUid),
        where('status', '==', 'pending')
    );
    return onSnapshot(
        q,
        (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (err) => console.warn('[firebase] listenToOutgoingRequests error:', err)
    );
}

export async function syncAcceptedFriendRequests() {
    const user = auth.currentUser;
    if (!user) return;

    const outgoing = await getDocs(query(
        collection(db, 'friendRequests'),
        where('fromUid', '==', user.uid),
        where('status', '==', 'accepted')
    ));
    const counterpartIds = [...new Set(outgoing.docs
        .map((requestDoc) => requestDoc.data().toUid)
        .filter(Boolean))];
    if (counterpartIds.length) {
        await Promise.all(counterpartIds.map((uid) =>
            updateDoc(doc(db, 'users', user.uid), { friends: arrayUnion(uid) })));
    }
    invalidateFriendsCache(user.uid);
}

export async function syncFriendshipState() {
    const user = auth.currentUser;
    if (!user) return;

    const [incoming, outgoing] = await Promise.all([
        getDocs(query(collection(db, 'friendRequests'), where('toUid', '==', user.uid), where('status', '==', 'accepted'))),
        getDocs(query(collection(db, 'friendRequests'), where('fromUid', '==', user.uid), where('status', '==', 'accepted')))
    ]);
    const acceptedIds = new Set();
    incoming.docs.forEach((requestDoc) => {
        const request = requestDoc.data();
        if (request.fromUid) acceptedIds.add(request.fromUid);
    });
    outgoing.docs.forEach((requestDoc) => {
        const request = requestDoc.data();
        if (request.toUid) acceptedIds.add(request.toUid);
    });

    const userSnap = await getDoc(doc(db, 'users', user.uid));
    const currentFriends = userSnap.exists() && Array.isArray(userSnap.data().friends)
        ? userSnap.data().friends
        : [];
    const staleFriends = currentFriends.filter((uid) => !acceptedIds.has(uid));
    if (staleFriends.length) {
        await Promise.all(staleFriends.map((uid) =>
            updateDoc(doc(db, 'users', user.uid), { friends: arrayRemove(uid) })));
    }
    invalidateFriendsCache(user.uid);
}

/* ---------- Friend profile helpers ---------- */

export async function loadFriendsProfiles(myUid) {
    if (!myUid) return [];

    const cacheKey = `MusalingoFriendsCache_${myUid}`;
    try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
            const { data, timestamp } = JSON.parse(cached);
            if (Date.now() - timestamp < 5 * 60 * 1000 && Array.isArray(data)) {
                return data;
            }
        }
    } catch { /* ignore */ }

    const me = await loadUserDocument(myUid);
    const friendUids = Array.isArray(me?.friends) ? me.friends : [];
    if (!friendUids.length) return [];

    const profiles = await Promise.all(friendUids.map(async (fuid) => {
        try {
            const snap = await getDoc(doc(db, 'users', fuid));
            return snap.exists() ? { uid: fuid, ...snap.data() } : null;
        } catch {
            return null;
        }
    }));

    const validProfiles = profiles.filter(Boolean);

    try {
        localStorage.setItem(cacheKey, JSON.stringify({
            data: validProfiles,
            timestamp: Date.now()
        }));
    } catch { /* ignore */ }

    return validProfiles;
}

export async function loadFriendProfile(friendUid) {
    if (!friendUid) return null;
    try {
        const snap = await getDoc(doc(db, 'users', friendUid));
        return snap.exists() ? { uid: friendUid, ...snap.data() } : null;
    } catch (e) {
        console.warn('[firebase] loadFriendProfile failed:', e);
        return null;
    }
}

/* ============================================================
   LIVE CHESS (FRIEND GAMES)
   ============================================================ */

const CHESS_GAMES = 'chessGames';
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export async function createFriendChessGame({
    myUid, myEmail, myName,
    friendUid, friendEmail, friendName,
    myColor = 'white',
    fen = START_FEN,
    timeMinutes = 10,
    timeIncrement = 0
}) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] Sign in to create a chess game.');
    if (!myUid || myUid !== user.uid) throw new Error('[firebase] Invalid chess creator.');
    if (!friendUid) throw new Error('Missing friend uid');
    if (friendUid === user.uid) throw new Error('[firebase] Cannot create a game with yourself.');

    const me = {
        uid: myUid,
        email: normalizeEmail(myEmail || ''),
        name: myName || 'Player'
    };
    const them = {
        uid: friendUid,
        email: normalizeEmail(friendEmail || ''),
        name: friendName || 'Friend'
    };
    const white = myColor === 'white' ? me : them;
    const black = myColor === 'black' ? me : them;

    const ref = await addDoc(collection(db, CHESS_GAMES), {
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        status: 'pending',
        white,
        black,
        inviterUid: myUid,
        invitedFriendUid: friendUid,
        timeMinutes,
        timeIncrement,
        fen,
        turn: 'w',
        moves: [],
        result: null,
        resultReason: null,
        drawOfferFrom: null
    });

    return ref.id;
}

export async function acceptFriendChessGame(gameId, myUid) {
    const user = auth.currentUser;
    if (!user || (myUid && myUid !== user.uid)) throw new Error('[firebase] Invalid chess participant.');
    const gameSnap = await getDoc(doc(db, CHESS_GAMES, gameId));
    if (!gameSnap.exists()) throw new Error('[firebase] Chess game not found.');
    const game = gameSnap.data();
    if (game.status !== 'pending') throw new Error('[firebase] Chess game is no longer pending.');
    if (game.invitedFriendUid !== user.uid) throw new Error('[firebase] You are not the invited player.');
    if (game.white?.uid !== user.uid && game.black?.uid !== user.uid) {
        throw new Error('[firebase] You are not a participant in this game.');
    }
    await updateDoc(doc(db, CHESS_GAMES, gameId), {
        status: 'active',
        updatedAt: serverTimestamp()
    });
    return {
        color: game.white?.uid === user.uid ? 'white' : 'black'
    };
}

export async function abortFriendChessGame(gameId, myUid) {
    const user = auth.currentUser;
    if (!user || (myUid && myUid !== user.uid)) throw new Error('[firebase] Invalid chess participant.');
    const gameSnap = await getDoc(doc(db, CHESS_GAMES, gameId));
    if (!gameSnap.exists()) throw new Error('[firebase] Chess game not found.');
    const game = gameSnap.data();
    if (game.white?.uid !== user.uid && game.black?.uid !== user.uid) {
        throw new Error('[firebase] You are not a participant in this game.');
    }
    await updateDoc(doc(db, CHESS_GAMES, gameId), {
        status: 'aborted',
        updatedAt: serverTimestamp()
    });
}

export async function pushChessMove(gameId, { from, to, promo, san, fen, turn, by }) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] Sign in to move.');
    if (!gameId || !from || !to || !fen) throw new Error('[firebase] Game and move fields are required.');
    const gameSnap = await getDoc(doc(db, CHESS_GAMES, gameId));
    if (!gameSnap.exists()) throw new Error('[firebase] Chess game not found.');
    const game = gameSnap.data();
    if (game.status !== 'active') throw new Error('[firebase] Chess game is not active.');
    if (game.white?.uid !== user.uid && game.black?.uid !== user.uid) {
        throw new Error('[firebase] You are not a participant in this game.');
    }

    const expectedUid = game.turn === 'w' ? game.white?.uid : game.black?.uid;
    if (expectedUid !== user.uid) throw new Error('[firebase] It is not your turn.');
    if (turn !== (game.turn === 'w' ? 'b' : 'w')) throw new Error('[firebase] Invalid next turn.');
    const currentColor = game.white?.uid === user.uid ? 'white' : 'black';
    const currentSide = game.white?.uid === user.uid ? 'w' : 'b';
    if (by && by !== user.uid && by !== currentColor && by !== currentSide) throw new Error('[firebase] Invalid move player.');
    await updateDoc(doc(db, CHESS_GAMES, gameId), {
        fen,
        turn,
        moves: arrayUnion({
            from,
            to,
            promo: promo || null,
            san: san || '',
            by: user.uid,
            at: Date.now()
        }),
        updatedAt: serverTimestamp()
    });
}

export async function sendFriendChessChat(gameId, text) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] Sign in to chat.');
    const message = String(text || '').trim().slice(0, 240);
    if (!message) return;
    await updateDoc(doc(db, CHESS_GAMES, gameId), {
        chat: arrayUnion({
            uid: user.uid,
            name: user.displayName || 'Player',
            text: message,
            sentAt: Date.now()
        }),
        updatedAt: serverTimestamp()
    });
}

export async function finishChessGame(gameId, { result, reason }) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] Sign in to finish a chess game.');
    const gameSnap = await getDoc(doc(db, CHESS_GAMES, gameId));
    if (!gameSnap.exists()) throw new Error('[firebase] Chess game not found.');
    const game = gameSnap.data();
    if (game.status !== 'active') throw new Error('[firebase] Chess game is not active.');
    if (game.white?.uid !== user.uid && game.black?.uid !== user.uid) {
        throw new Error('[firebase] You are not a participant in this game.');
    }
    await updateDoc(doc(db, CHESS_GAMES, gameId), {
        status: 'finished',
        result,
        resultReason: reason,
        updatedAt: serverTimestamp()
    });
}

export async function offerChessDraw(gameId, fromUid) {
    const user = auth.currentUser;
    if (!user || fromUid !== user.uid) throw new Error('[firebase] Invalid draw participant.');
    const gameSnap = await getDoc(doc(db, CHESS_GAMES, gameId));
    if (!gameSnap.exists()) throw new Error('[firebase] Chess game not found.');
    const game = gameSnap.data();
    if (game.status !== 'active') throw new Error('[firebase] Chess game is not active.');
    if (game.white?.uid !== user.uid && game.black?.uid !== user.uid) {
        throw new Error('[firebase] You are not a participant in this game.');
    }
    await updateDoc(doc(db, CHESS_GAMES, gameId), {
        drawOfferFrom: user.uid,
        updatedAt: serverTimestamp()
    });
}

export async function clearChessDrawOffer(gameId) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] Sign in to clear a draw offer.');
    const gameSnap = await getDoc(doc(db, CHESS_GAMES, gameId));
    if (!gameSnap.exists()) throw new Error('[firebase] Chess game not found.');
    const game = gameSnap.data();
    if (game.white?.uid !== user.uid && game.black?.uid !== user.uid) {
        throw new Error('[firebase] You are not a participant in this game.');
    }
    await updateDoc(doc(db, CHESS_GAMES, gameId), {
        drawOfferFrom: null,
        updatedAt: serverTimestamp()
    });
}

export function listenToChessGame(gameId, callback) {
    if (!gameId) return () => { };
    return onSnapshot(
        doc(db, CHESS_GAMES, gameId),
        (snap) => callback(snap.exists() ? { id: snap.id, ...snap.data() } : null),
        (err) => console.warn('[firebase] listenToChessGame error:', err)
    );
}

export function listenToMyChessInvites(myUid, callback) {
    if (!myUid) return () => { };
    const q = query(
        collection(db, CHESS_GAMES),
        where('invitedFriendUid', '==', myUid),
        where('status', '==', 'pending')
    );
    return onSnapshot(
        q,
        (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (err) => console.warn('[firebase] listenToMyChessInvites error:', err)
    );
}

export async function loadMyRecentChessResults(myUid, max = 20) {
    if (!myUid) return [];
    try {
        const q = query(
            collection(db, CHESS_GAMES),
            where('status', '==', 'finished'),
            orderBy('updatedAt', 'desc'),
            limit(max)
        );
        const snap = await getDocs(q);
        return snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((g) => g.white?.uid === myUid || g.black?.uid === myUid);
    } catch (e) {
        console.warn('[firebase] loadMyRecentChessResults failed:', e);
        return [];
    }
}

/* ============================================================
   AUTH, DUOLINGO STATE, LEADERBOARDS, AND MATCHES (SPARK)
   ============================================================ */

export async function signInGuest() {
    setGuestMode();
    try {
        return await signInAnonymously(auth);
    } catch (error) {
        await signOut(auth);
        throw error;
    }
}

export async function signOutCurrentUser() {
    await signOut(auth);
    localStorage.removeItem(MUSALINGO_KEYS.guest);
    localStorage.removeItem(MUSALINGO_KEYS.loggedIn);
}

export function mergeLocalAndCloudState(localState = {}, cloudData = {}) {
    const localSync = localState.sync || {};
    const cloudSync = cloudData.sync || {};
    return {
        currentCourse: cloudSync.currentCourse ?? localSync.currentCourse ?? localState.currentCourse ?? null,
        completedLessons: [...new Set([
            ...(Array.isArray(localSync.completedLessons) ? localSync.completedLessons : []),
            ...(Array.isArray(cloudSync.completedLessons) ? cloudSync.completedLessons : []),
            ...(Array.isArray(localState.completedLessons) ? localState.completedLessons : [])
        ])],
        settings: { ...(localSync.settings || localState.settings || {}), ...(cloudSync.settings || {}) }
    };
}

export async function syncUserState(state = {}) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] A signed-in user is required');
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const cloud = snap.exists() ? snap.data() : {};
    const merged = mergeLocalAndCloudState(state, cloud);
    await setDoc(ref, { sync: merged, updatedAt: serverTimestamp() }, { merge: true });
    const localProfile = loadLocalProfile();
    saveLocalProfile({ ...localProfile, currentCourse: merged.currentCourse, completedLessons: merged.completedLessons, settings: merged.settings });
    return merged;
}

export async function loadUserState(uid) {
    if (!uid) return null;
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
        profile: data.profile || null,
        sync: data.sync || null,
        duolingo: data.duolingo || null,
        chess: data.chess || null
    };
}

export async function awardLessonXp({ xp = 10, exercise = false } = {}) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] A signed-in user is required');
    const amount = Math.max(0, Math.floor(Number(xp) || 0));
    if (amount > 100) throw new RangeError('[firebase] A lesson XP award cannot exceed 100 XP.');
    const idToken = await user.getIdToken();
    const response = await fetch('/api/award-lesson-xp', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({
            xp: amount,
            exercise: Boolean(exercise),
            eventId: crypto.randomUUID()
        })
    });
    let result;
    try {
        result = await response.json();
    } catch {
        throw new Error(`[firebase] XP award failed (HTTP ${response.status}).`);
    }
    if (!response.ok) {
        throw new Error(`[firebase] ${result.error || `XP award failed (HTTP ${response.status})`}`);
    }
    return result;
}

export async function deductHeart() {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] A signed-in user is required');
    const ref = doc(db, 'users', user.uid);
    return runTransaction(db, async (transaction) => {
        const snap = await transaction.get(ref);
        const data = snap.exists() ? snap.data() : {};
        const duolingo = data.duolingo || {};
        const regenerated = calculateRegeneratedHearts(duolingo);
        const hearts = Math.max(0, regenerated.hearts - 1);
        transaction.set(ref, {
            duolingo: {
                ...duolingo,
                hearts,
                lastHeartLostAt: hearts < 5 ? serverTimestamp() : (duolingo.lastHeartLostAt || null)
            },
            updatedAt: serverTimestamp()
        }, { merge: true });
        return hearts;
    });
}

export function calculateRegeneratedHearts(duolingo = {}, now = new Date(), intervalMinutes = 30, maxHearts = 5) {
    let hearts = Math.min(maxHearts, Math.max(0, Math.floor(Number(duolingo.hearts) || 0)));
    const lostAt = duolingo.lastHeartLostAt;
    if (hearts >= maxHearts || !lostAt) return { hearts, nextHeartAt: null };
    const millis = typeof lostAt?.toMillis === 'function' ? lostAt.toMillis()
        : typeof lostAt === 'string' ? Date.parse(lostAt) : Number(lostAt) || 0;
    if (!millis) return { hearts, nextHeartAt: null };
    const elapsed = Math.max(0, now.getTime() - millis);
    const interval = intervalMinutes * 60000;
    const regenerated = Math.floor(elapsed / interval);
    hearts = Math.min(maxHearts, hearts + regenerated);
    return {
        hearts,
        nextHeartAt: hearts >= maxHearts ? null : new Date(millis + (regenerated + 1) * interval)
    };
}

export function listenToLeaderboard({ field = 'duolingo.weeklyXp', leagueTier = null, max = 20, callback }) {
    if (typeof callback !== 'function') throw new TypeError('[firebase] callback is required');
    const user = auth.currentUser;
    if (!leagueTier) throw new TypeError('[firebase] leagueTier is required.');
    if (!user) return () => {};
    const safeMax = Math.min(30, Math.max(1, Math.floor(Number(max) || 30)));
    let active = true;
    let unsubscribe = () => {};

    const start = async () => {
        try {
            await httpsCallable(functions, 'ensureLeagueMembership')();
            if (!active || auth.currentUser?.uid !== user.uid) return;
            const memberSnap = await getDoc(doc(db, 'users', user.uid));
            const member = memberSnap.exists() ? memberSnap.data() : null;
            if (!member?.duolingo?.cohortId || member.duolingo.leagueTier !== leagueTier) {
                throw new Error('[firebase] League membership is unavailable or has changed.');
            }
            const q = query(
                collection(db, 'users'),
                where('duolingo.leagueTier', '==', leagueTier),
                where('duolingo.cohortId', '==', member.duolingo.cohortId),
                orderBy(field, 'desc'),
                limit(safeMax)
            );
            if (!active) return;
            unsubscribe = onSnapshot(q,
                snap => callback(snap.docs.map(d => ({ uid: d.id, ...d.data() }))),
                err => {
                    console.warn('[firebase] leaderboard listener error:', err);
                    callback(null, err);
                });
        } catch (error) {
            if (active) {
                console.warn('[firebase] Could not start leaderboard listener:', error);
                callback(null, error);
            }
        }
    };
    void start();
    return () => {
        active = false;
        unsubscribe();
    };
}

export async function findOrCreateWaitingMatch(timeMinutes = 10, timeIncrement = 0) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] A signed-in user is required');
    const matches = collection(db, 'matches');
    const snap = await getDocs(query(matches, where('status', '==', 'waiting'), limit(20)));
    const candidates = snap.docs.filter(d =>
        d.data().whiteUid !== user.uid &&
        d.data().blackUid == null &&
        (d.data().timeMinutes ?? 10) === timeMinutes &&
        (d.data().timeIncrement ?? 0) === timeIncrement
    );
    for (const candidate of candidates) {
        try {
            await runTransaction(db, async transaction => {
                const ref = doc(db, 'matches', candidate.id);
                const current = await transaction.get(ref);
                if (!current.exists()) throw new Error('MATCH_UNAVAILABLE');
                const match = current.data();
                if (match.status !== 'waiting' || match.blackUid != null || match.whiteUid === user.uid) {
                    throw new Error('MATCH_UNAVAILABLE');
                }
                transaction.update(ref, {
                    blackUid: user.uid,
                    status: 'active',
                    updatedAt: serverTimestamp()
                });
            });
            return candidate.id;
        } catch (error) {
            if (error?.message !== 'MATCH_UNAVAILABLE') throw error;
        }
    }
    const created = await addDoc(matches, {
        whiteUid: user.uid,
        blackUid: null,
        status: 'waiting',
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        timeMinutes,
        timeIncrement,
        turn: 'w',
        moves: [],
        winnerUid: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    });
    return created.id;
}

export function listenToMatch(matchId, callback) {
    if (!matchId || typeof callback !== 'function') return () => {};
    return onSnapshot(doc(db, 'matches', matchId),
        snap => callback(snap.exists() ? { id: snap.id, ...snap.data() } : null),
        err => console.warn('[firebase] match listener error:', err));
}

export async function submitMatchMove(matchId, move = {}) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] A signed-in user is required');
    if (!move.fen || !['w', 'b'].includes(move.nextTurn)) throw new Error('[firebase] fen and nextTurn are required');
    const ref = doc(db, 'matches', matchId);
    await runTransaction(db, async transaction => {
        const snap = await transaction.get(ref);
        if (!snap.exists()) throw new Error('[firebase] Match not found');
        const match = snap.data();
        if (match.status !== 'active') throw new Error('[firebase] Match is not active');
        const expectedUid = match.turn === 'w' ? match.whiteUid : match.blackUid;
        if (expectedUid !== user.uid) throw new Error('[firebase] It is not this player\'s turn');
        const moves = [...(Array.isArray(match.moves) ? match.moves : [])];
        if (typeof move.san === 'string' && move.san) moves.push(move.san);
        const finished = move.status === 'finished';
        transaction.update(ref, {
            fen: move.fen,
            turn: move.nextTurn,
            moves,
            status: finished ? 'finished' : 'active',
            winnerUid: finished ? (move.winnerUid || null) : null,
            updatedAt: serverTimestamp()
        });
    });
}

export async function sendMatchChat(matchId, text) {
    const user = auth.currentUser;
    if (!user) throw new Error('[firebase] Sign in to chat.');
    const message = String(text || '').trim().slice(0, 240);
    if (!message) return;
    await updateDoc(doc(db, 'matches', matchId), {
        chat: arrayUnion({
            uid: user.uid,
            name: user.displayName || 'Player',
            text: message,
            sentAt: Date.now()
        }),
        updatedAt: serverTimestamp()
    });
}

/* ============================================================
   LEARNING PROGRESS
   ============================================================ */

export async function saveLearningProgress(courseId, lessonId, payload = {}) {
    const user = auth.currentUser;

    // Guest path — local only.
    if (!user || isGuestMode()) {
        const profile = loadLocalProfile();
        const courseIndex = profile.courses.findIndex((course) => course.id === courseId);
        const courseData = courseIndex >= 0
            ? profile.courses[courseIndex]
            : { id: courseId, lessons: [] };

        if (!Array.isArray(courseData.lessons)) courseData.lessons = [];

        const lessonIndex = courseData.lessons.findIndex((lesson) => lesson.id === lessonId);
        const lessonEntry = { id: lessonId, ...payload, updatedAt: new Date().toISOString() };

        if (lessonIndex >= 0) {
            courseData.lessons[lessonIndex] = { ...courseData.lessons[lessonIndex], ...lessonEntry };
        } else {
            courseData.lessons.push(lessonEntry);
        }

        if (courseIndex >= 0) profile.courses[courseIndex] = courseData;
        else profile.courses.push(courseData);

        saveLocalProfile(profile);
        return profile;
    }

    // Signed-in path — merge with remote first.
    const existing = await loadUserDocument(user.uid);
    const profile = { ...(existing || loadLocalProfile()) };
    const courses = Array.isArray(profile.courses) ? profile.courses : [];
    const courseIndex = courses.findIndex((course) => course.id === courseId);
    const courseData = courseIndex >= 0 ? courses[courseIndex] : { id: courseId, lessons: [] };

    if (!Array.isArray(courseData.lessons)) courseData.lessons = [];

    const lessonIndex = courseData.lessons.findIndex((lesson) => lesson.id === lessonId);
    const lessonEntry = { id: lessonId, ...payload, updatedAt: new Date().toISOString() };

    if (lessonIndex >= 0) {
        courseData.lessons[lessonIndex] = { ...courseData.lessons[lessonIndex], ...lessonEntry };
    } else {
        courseData.lessons.push(lessonEntry);
    }

    if (courseIndex >= 0) courses[courseIndex] = courseData;
    else courses.push(courseData);

    profile.courses = dedupeCoursesById(courses);
    await updateDoc(doc(db, 'users', user.uid), {
        courses: profile.courses,
        updatedAt: serverTimestamp()
    });
    saveLocalProfile(profile);
    return profile;
}

export default app;