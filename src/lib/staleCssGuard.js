/**
 * Stale page guard.
 *
 * An installed app (iPhone home screen in particular) can bring back a page
 * that was saved before the latest release. That old page asks for the old
 * build's stylesheet, which no longer exists after a new deploy, so the page
 * shows up as plain unstyled text and links.
 *
 * globals.css sets the marker variable --tg-css-ok on :root. When the page has
 * loaded (or is restored from the back/forward cache) and the marker is
 * missing, the stylesheet did not arrive, so we reload once to fetch the
 * current page and its current files. A short sessionStorage window stops a
 * reload loop if the stylesheet is truly unreachable (for example offline).
 *
 * Keep this function plain ES5: it is sent to the browser as text with
 * Function.prototype.toString.
 */
export function staleCssGuard(win, options) {
    var opts = options || {};
    var key = 'tg-css-reload-at';
    var windowMs = opts.windowMs || 30000;

    function cssLoaded() {
        try {
            var value = win.getComputedStyle(win.document.documentElement).getPropertyValue('--tg-css-ok');
            return String(value || '').trim() !== '';
        } catch (e) {
            return true;
        }
    }

    function check() {
        if (cssLoaded()) return false;
        if (win.navigator && win.navigator.onLine === false) return false;
        var now = Date.now();
        try {
            var last = Number(win.sessionStorage.getItem(key) || 0);
            if (last && now - last < windowMs) return false;
            win.sessionStorage.setItem(key, String(now));
        } catch (e) {
            return false;
        }
        win.location.reload();
        return true;
    }

    if (opts.runNow) return check();

    if (win.document.readyState === 'complete') {
        check();
    } else {
        win.addEventListener('load', check);
    }
    win.addEventListener('pageshow', function (event) {
        if (event && event.persisted) check();
    });
    return false;
}

export const STALE_CSS_GUARD_SCRIPT = '(' + staleCssGuard.toString() + ')(window);';
