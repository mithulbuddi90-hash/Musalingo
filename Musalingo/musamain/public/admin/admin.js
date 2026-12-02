import { auth, onAuthStateChanged } from '../firebase.js';
import { signOut } from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js';

const accessStatus = document.querySelector('#access-status');
const signInLink = document.querySelector('#signin-link');
const adminContent = document.querySelector('#admin-content');
const signOutButton = document.querySelector('#signout-button');
let authCheckId = 0;

onAuthStateChanged(auth, async (user) => {
    const checkId = ++authCheckId;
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
