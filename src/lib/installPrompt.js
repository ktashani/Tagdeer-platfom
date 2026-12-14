/**
 * Shared holder for the browser's install prompt (W1 follow-up).
 *
 * Chrome and Edge fire `beforeinstallprompt` once per page load, and the saved
 * event can be used only once. Both the install banner (`InstallPrompt`) and the
 * header button (`InstallAppButton`) need it, so the event is captured here,
 * as early as this module loads, and shared through a tiny subscribe/snapshot
 * store that works with React's `useSyncExternalStore`.
 */

let deferredPrompt = null;
let installed = false;
let attached = false;
const listeners = new Set();

const SERVER_SNAPSHOT = Object.freeze({ deferredPrompt: null, installed: false });
let snapshot = SERVER_SNAPSHOT;

function emit() {
    snapshot = { deferredPrompt, installed };
    listeners.forEach((listener) => listener());
}

function handleBeforeInstallPrompt(event) {
    // Keep the browser's own mini-infobar away; we show our own button.
    event.preventDefault();
    deferredPrompt = event;
    emit();
}

function handleAppInstalled() {
    deferredPrompt = null;
    installed = true;
    emit();
}

export function attachInstallListeners() {
    if (attached || typeof window === 'undefined') return;
    attached = true;
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
}

// Start listening as soon as the client bundle evaluates this module, so an
// event fired before React mounts is not lost.
attachInstallListeners();

export function subscribeInstall(listener) {
    attachInstallListeners();
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function getInstallSnapshot() {
    return snapshot;
}

export function getServerInstallSnapshot() {
    return SERVER_SNAPSHOT;
}

/**
 * Opens the browser's install dialog.
 * @returns {Promise<'accepted'|'dismissed'|'unavailable'|'error'>}
 */
export async function promptInstall() {
    const event = deferredPrompt;
    if (!event) return 'unavailable';

    // A saved event can be prompted only once, so release it straight away.
    deferredPrompt = null;
    emit();

    try {
        await event.prompt();
        const choice = await event.userChoice;
        if (choice?.outcome === 'accepted') {
            installed = true;
            emit();
            return 'accepted';
        }
        return 'dismissed';
    } catch {
        return 'error';
    }
}

/** Test helper: clears the saved prompt and installed flag between tests. */
export function __resetInstallStoreForTests() {
    deferredPrompt = null;
    installed = false;
    emit();
}
