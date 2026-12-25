/* Friends Quest integration for quest.html. */

const partnerSelect = document.getElementById('friendsQuestPartner');
const questContent = document.getElementById('friendsQuestContent');
const questStatus = document.getElementById('friendsQuestStatus');

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    }[character]));
}

function showStatus(message, type = '') {
    if (!questStatus) return;
    questStatus.textContent = message;
    questStatus.className = `friends-quest-status${type ? ` ${type}` : ''}`;
    questStatus.hidden = !message;
}

function showMessage(message) {
    if (questContent) {
        questContent.innerHTML = `<p class="friends-quest-message">${escapeHtml(message)}</p>`;
    }
}

function formatTime(endsAtMs) {
    const remaining = Math.max(0, Number(endsAtMs) - Date.now());
    const days = Math.floor(remaining / 86400000);
    const hours = Math.floor((remaining % 86400000) / 3600000);
    return `${days}d ${hours}h left`;
}

async function boot() {
    let fb;
    try {
        fb = await import('./firebase.js');
    } catch (error) {
        console.error('[quest] Firebase failed to load Friends Quest:', error);
        showMessage('Could not connect to Friends Quest. Reload the page to try again.');
        return;
    }

    try {
        const user = fb.auth.currentUser || await new Promise((resolve, reject) => {
            let unsubscribe = () => {};
            unsubscribe = fb.onAuthStateChanged(fb.auth, (currentUser) => {
                unsubscribe();
                resolve(currentUser);
            }, reject);
        });

        if (!user?.uid) {
            showMessage('Sign in and add a friend to start a Friends Quest.');
            if (partnerSelect) partnerSelect.disabled = true;
            return;
        }

        const friends = await fb.loadFriendsProfiles(user.uid);
        if (!friends.length) {
            showMessage('Add a friend to start a shared 5-day quest.');
            if (partnerSelect) partnerSelect.disabled = true;
            return;
        }

        if (!partnerSelect || !questContent) {
            throw new Error('Friends Quest page elements are missing.');
        }

        partnerSelect.innerHTML = friends.map(friend =>
            `<option value="${escapeHtml(friend.uid)}">${escapeHtml(friend.name || friend.email || 'Friend')}</option>`
        ).join('');
        partnerSelect.disabled = false;

        const preferenceKey = `MusalingoFriendsQuestPartner_${user.uid}`;
        const preferredUid = localStorage.getItem(preferenceKey);
        const selectedFriend = friends.find(friend => friend.uid === preferredUid) || friends[0];
        partnerSelect.value = selectedFriend.uid;

        let activeFriendUid = '';
        let unsubscribeQuest = null;

        function renderQuest(quest, friend) {
            if (!quest) {
                showMessage('This shared quest is not available yet.');
                return;
            }

            const progress = quest.progress && typeof quest.progress === 'object' ? quest.progress : {};
            const mine = Math.max(0, Number(progress[user.uid]) || 0);
            const theirs = Math.max(0, Number(progress[friend.uid]) || 0);
            const total = mine + theirs;
            const goal = Math.max(1, Number(quest.goalXp) || 500);
            const percent = Math.min(100, Math.round((total / goal) * 100));
            const claimed = Boolean(quest.claimed?.[user.uid]);
            const friendName = escapeHtml(friend.name || friend.email || 'your friend');

            questContent.innerHTML = `
                <div class="friends-quest-progress-copy">
                    <span>Earn ${goal} XP together</span>
                    <span>${Math.min(total, goal)} / ${goal} XP · ${formatTime(quest.endsAtMs)}</span>
                </div>
                <div class="friends-quest-progress-bar" role="progressbar"
                    aria-label="Friends Quest progress" aria-valuemin="0"
                    aria-valuemax="${goal}" aria-valuenow="${Math.min(total, goal)}">
                    <div style="width:${percent}%"></div>
                </div>
                <div class="friends-quest-progress-copy">
                    <span>You: ${mine} XP</span>
                    <span>${friendName}: ${theirs} XP</span>
                </div>
                ${quest.completed
                    ? `<button type="button" id="claimFriendsQuest" ${claimed ? 'disabled' : ''}>${claimed ? 'Reward claimed' : 'Claim 50 gems + 2× XP boost'}</button>`
                    : '<p class="friends-quest-message">Both friends contribute XP by completing lessons.</p>'}
            `;
            showStatus('');

            document.getElementById('claimFriendsQuest')?.addEventListener('click', async (event) => {
                const button = event.currentTarget;
                button.disabled = true;
                showStatus('');
                try {
                    const reward = await fb.claimFriendsQuestReward(user.uid, friend.uid);
                    if (!reward?.alreadyClaimed) {
                        const profile = fb.loadLocalProfile();
                        fb.saveLocalProfile({
                            ...profile,
                            diamonds: (Number(profile.diamonds) || 0) + 50,
                            friendsQuestBoostExpiresAt: reward.boostExpiresAt
                        });
                        window.SFX?.boostActivated?.();
                        showStatus('Reward claimed: 50 gems and a 24-hour 2× XP boost.', 'success');
                    } else {
                        showStatus('You have already claimed this quest reward.');
                    }
                } catch (error) {
                    console.error('[quest] Friends Quest reward claim failed:', error);
                    showStatus(error.message || 'Could not claim the Friends Quest reward.', 'error');
                    button.disabled = false;
                }
            });
        }

        async function selectFriend(friend) {
            if (unsubscribeQuest) unsubscribeQuest();
            unsubscribeQuest = null;
            activeFriendUid = friend.uid;
            localStorage.setItem(preferenceKey, friend.uid);
            showMessage('Loading your shared quest…');
            showStatus('');
            try {
                await fb.ensureFriendsQuest(user.uid, friend.uid, 500);
                if (activeFriendUid !== friend.uid) return;
                unsubscribeQuest = fb.listenToFriendsQuest(user.uid, friend.uid, quest => {
                    if (activeFriendUid === friend.uid) renderQuest(quest, friend);
                });
            } catch (error) {
                console.error('[quest] Friends Quest setup failed:', error);
                if (activeFriendUid === friend.uid) {
                    showMessage('Friends Quest could not be loaded. Try again later.');
                    showStatus(error.message || 'Could not load the shared quest.', 'error');
                }
            }
        }

        partnerSelect.addEventListener('change', () => {
            const friend = friends.find(item => item.uid === partnerSelect.value);
            if (friend) selectFriend(friend);
        });
        window.addEventListener('pagehide', () => {
            if (unsubscribeQuest) unsubscribeQuest();
        }, { once: true });

        await selectFriend(selectedFriend);
    } catch (error) {
        console.error('[quest] Friends Quest failed to initialize:', error);
        showMessage('Friends Quest could not be loaded. Reload the page to try again.');
        showStatus(error.message || 'Could not initialize Friends Quest.', 'error');
    }
}

boot();
