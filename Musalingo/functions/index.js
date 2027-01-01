import { randomUUID } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { FieldPath, FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import {
    COHORT_SIZE,
    LEAGUE_ORDER,
    rankLeagueGroup,
    splitIntoCohorts
} from './league.js';

initializeApp();
const db = getFirestore();
const USERS = 'users';
const GROUP_STATES = 'leagueGroupState';
const WEEK_RUNS = 'leagueWeekRuns';

function validTier(tier) {
    return LEAGUE_ORDER.includes(tier);
}

async function assignLeagueMembership(userRef) {
    await db.runTransaction(async (transaction) => {
        const userSnap = await transaction.get(userRef);
        if (!userSnap.exists) return;

        const duolingo = userSnap.get('duolingo') || {};
        const tier = validTier(duolingo.leagueTier) ? duolingo.leagueTier : 'bronze';
        if (validTier(duolingo.leagueTier) && duolingo.cohortId) return;

        const stateRef = db.collection(GROUP_STATES).doc(tier);
        const stateSnap = await transaction.get(stateRef);
        const state = stateSnap.exists ? stateSnap.data() : {};
        let cohortId = state.cohortId;
        let memberCount = Number(state.memberCount) || 0;
        if (!cohortId || memberCount >= COHORT_SIZE) {
            cohortId = `league-${tier}-${randomUUID()}`;
            memberCount = 0;
        }

        transaction.set(stateRef, { cohortId, memberCount: memberCount + 1 });
        transaction.update(userRef, {
            'duolingo.leagueTier': tier,
            'duolingo.cohortId': cohortId,
            'duolingo.weeklyXp': Math.max(0, Math.floor(Number(duolingo.weeklyXp) || 0))
        });
    });
}

export const assignNewLearnerToLeague = onDocumentCreated('users/{uid}', async (event) => {
    const uid = event.params.uid;
    await assignLeagueMembership(db.collection(USERS).doc(uid));
});

export const ensureLeagueMembership = onCall(async (request) => {
    if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to join a league.');
    const userRef = db.collection(USERS).doc(request.auth.uid);
    await assignLeagueMembership(userRef);
    const userSnap = await userRef.get();
    if (!userSnap.exists) throw new HttpsError('not-found', 'The user profile is not available.');
    const duolingo = userSnap.get('duolingo') || {};
    return { leagueTier: duolingo.leagueTier, cohortId: duolingo.cohortId };
});

async function loadAllUsers() {
    const users = [];
    let cursor = null;
    while (true) {
        let page = db.collection(USERS)
            .orderBy(FieldPath.documentId())
            .limit(500);
        if (cursor) page = page.startAfter(cursor);
        const snapshot = await page.get();
        if (snapshot.empty) break;
        users.push(...snapshot.docs.map((doc) => ({ ...doc.data(), uid: doc.id })));
        cursor = snapshot.docs[snapshot.docs.length - 1];
        if (snapshot.size < 500) break;
    }
    return users;
}

function currentWeekKey(date = new Date()) {
    return date.toISOString().slice(0, 10);
}

export const resetWeeklyLeagues = onSchedule({
    schedule: 'every monday 00:00',
    timeZone: 'UTC',
    timeoutSeconds: 540,
    memory: '1GiB',
    maxInstances: 1
}, async () => {
    const weekKey = currentWeekKey();
    const runRef = db.collection(WEEK_RUNS).doc(weekKey);
    const runSnap = await runRef.get();
    const runStatus = runSnap.get('status');
    if (runStatus === 'complete' || runStatus === 'running' || runStatus === 'failed') {
        if (runStatus !== 'complete') {
            console.error(`[leagues] Weekly reset for ${weekKey} is already ${runStatus}; inspect the run before retrying.`);
        }
        return;
    }

    await runRef.set({ status: 'running', startedAt: FieldValue.serverTimestamp() });
    try {
        let users = await loadAllUsers();
        for (const user of users) {
            if (!validTier(user.duolingo?.leagueTier) || !user.duolingo?.cohortId) {
                await assignLeagueMembership(db.collection(USERS).doc(user.uid));
            }
        }
        users = await loadAllUsers();

        const groups = new Map();
        for (const user of users) {
            const tier = validTier(user.duolingo?.leagueTier) ? user.duolingo.leagueTier : 'bronze';
            const key = `${tier}/${user.duolingo?.cohortId || 'unassigned'}`;
            if (!groups.has(key)) groups.set(key, { tier, users: [] });
            groups.get(key).users.push(user);
        }

        const tierByUid = new Map();
        const xpByUid = new Map();
        for (const { tier, users: groupUsers } of groups.values()) {
            for (const result of rankLeagueGroup(groupUsers, tier)) {
                tierByUid.set(result.uid, result.leagueTier);
                xpByUid.set(result.uid, result.weeklyXp);
            }
        }

        const usersByTier = new Map(LEAGUE_ORDER.map((tier) => [tier, []]));
        for (const user of users) {
            const targetTier = tierByUid.get(user.uid) || 'bronze';
            usersByTier.get(targetTier).push({
                uid: user.uid,
                weeklyXp: xpByUid.get(user.uid) || 0,
                targetTier
            });
        }

        const updates = [];
        const lastCohortByTier = new Map();
        for (const tier of LEAGUE_ORDER) {
            const cohorts = splitIntoCohorts(usersByTier.get(tier), tier, weekKey);
            for (const cohort of cohorts) {
                for (const user of cohort.users) {
                    updates.push({
                        uid: user.uid,
                        tier,
                        cohortId: cohort.cohortId
                    });
                }
            }
            const lastCohort = cohorts[cohorts.length - 1];
            lastCohortByTier.set(tier, lastCohort
                ? { cohortId: lastCohort.cohortId, memberCount: lastCohort.users.length }
                : { cohortId: null, memberCount: COHORT_SIZE });
        }

        for (let offset = 0; offset < updates.length; offset += 450) {
            const batch = db.batch();
            for (const update of updates.slice(offset, offset + 450)) {
                batch.update(db.collection(USERS).doc(update.uid), {
                    'duolingo.leagueTier': update.tier,
                    'duolingo.cohortId': update.cohortId,
                    'duolingo.weeklyXp': 0
                });
            }
            await batch.commit();
        }

        const finalBatch = db.batch();
        for (const [tier, state] of lastCohortByTier) {
            finalBatch.set(db.collection(GROUP_STATES).doc(tier), state);
        }
        finalBatch.set(runRef, {
            status: 'complete',
            completedAt: FieldValue.serverTimestamp(),
            playerCount: updates.length
        }, { merge: true });
        await finalBatch.commit();
    } catch (error) {
        await runRef.set({
            status: 'failed',
            failedAt: FieldValue.serverTimestamp(),
            error: String(error?.message || error).slice(0, 500)
        }, { merge: true });
        throw error;
    }
});
