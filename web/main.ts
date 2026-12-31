import { tr } from './model';
import { attachOriginalCards, identity, worldRequest, type World } from './jellyfin';
import { Ball, initialState, type BallState } from './ball';

declare const __JELLYBALL_VERSION__: string;
if (!window.JellyBall) {
    window.JellyBall = { version: __JELLYBALL_VERSION__, renderer: 'Jellyfin-CSS-Karten (Fallback)' };
    try { attachOriginalCards(); } catch (error) { console.warn('MediaSphere: optionaler Kartenadapter nicht verfügbar', error); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
}

function start() {
    let root: HTMLElement | undefined, ball: Ball | undefined, controller: AbortController | undefined;
    let cache: { world: World; state: BallState } | undefined;
    let opening = false, returning = false;
    let family = false;
    let nextState: BallState | undefined;
    const images = new Map<string, string>();
    const clearImages = () => {
        for (const url of images.values()) URL.revokeObjectURL(url);
        images.clear();
    };
    let lastOwner = '';
    const isRoute = () => {
        const [path, query] = location.hash.split('?');
        return /^#\/home(?:\.html)?$/.test(path) && new URLSearchParams(query || '').get('jellyball') === '1';
    };
    const close = () => {
        controller?.abort(); controller = undefined;
        ball?.destroy(); ball = undefined; root?.remove(); root = undefined; opening = false;
        document.body.classList.remove('jb-active');
        document.querySelectorAll<HTMLElement>('[data-jb-inert]').forEach(element => {
            element.removeAttribute('inert'); element.removeAttribute('data-jb-inert');
        });
    };
    const sync = async () => {
        const api = window.ApiClient;
        const owner = api?.getCurrentUserId() ? identity(api) : '';
        if (owner !== lastOwner) {
            family = false; nextState = undefined;
            close(); clearImages(); cache = undefined; returning = false; lastOwner = owner;
        }
        if (!isRoute() || !api || !owner) {
            if (root) close();
            return;
        }
        if (root || opening) return;
        opening = true;
        root = document.createElement('section'); root.id = 'jellyball'; root.className = 'libraryPage';
        root.setAttribute('aria-label', 'MediaSphere');
        root.innerHTML = '<p class="jb-message" role="status">' + tr('MediaSphere wird vorbereitet …','Preparing MediaSphere …') + '</p>';
        document.body.appendChild(root); document.body.classList.add('jb-active');
        document.querySelectorAll<HTMLElement>('.mainAnimatedPages, .skinBody .homePage').forEach(element => {
            if (!element.hasAttribute('inert')) { element.setAttribute('inert', ''); element.dataset.jbInert = '1'; }
        });
        const currentRoot = root, abort = new AbortController(); controller = abort;
        try {
            const resume = returning ? cache : undefined;
            returning = false;
            const state = nextState ?? resume?.state ?? initialState();
            nextState = undefined;
            state.family = family;
            const world = resume?.world ?? await worldRequest<World>(api, abort.signal, { theme: state.theme, family:String(family) });
            if (abort.signal.aborted) return;
            const changeFamily = () => {
                family = !family; cache = undefined; nextState = state;
                close(); void sync();
            };
            if (world.Count === 0) {
                currentRoot.innerHTML = '<p class="jb-message">' + tr('Keine Filme oder Staffeln mit Inhalt.','No movies or seasons with playable items.') + '</p>';
                if (family) {
                    const reset = document.createElement('button');
                    reset.textContent = tr('Family ausschalten','Turn Family off'); reset.className = 'raised emby-button';
                    reset.onclick = changeFamily; currentRoot.append(reset);
                }
                return;
            }
            if (!resume) {
                const slot = Math.floor(Math.random() * world.Count);
                state.x = slot % world.Stride;
                state.y = Math.floor(slot / world.Stride);
            }
            cache = { world, state };
            const reload = () => { close(); void sync(); };
            ball = new Ball(currentRoot, world, api, state, images, reload, () => { returning = true; }, changeFamily);
        } catch (error) {
            if (!abort.signal.aborted) {
                console.error('MediaSphere: Laden fehlgeschlagen', error);
                currentRoot.textContent = '';
                const message = document.createElement('p'); message.className = 'jb-message';
                message.textContent = tr('MediaSphere konnte die Bibliothek nicht laden. Bitte Verbindung und Anmeldung prüfen.','MediaSphere could not load the library. Check your connection and sign-in.');
                const retry = document.createElement('button'); retry.className = 'raised emby-button'; retry.textContent = tr('Erneut versuchen','Try again');
                retry.onclick = () => { close(); void sync(); };
                currentRoot.append(message, retry);
            }
        } finally { if (controller === abort) opening = false; }
    };
    const menu = () => {
        const home = /^#\/home(?:\.html)?(?:\?|$)/.test(location.hash);
        const active = isRoute();
        // Legacy TV tabs use numeric panel indices. Keep our action out of Jellyfin's panel list.
        for (const slider of document.querySelectorAll<HTMLElement>('.headerTabs .emby-tabs-slider')) {
            const favorite = slider.querySelector<HTMLElement>('.emby-tab-button[data-index="1"]');
            let button = slider.querySelector<HTMLButtonElement>('[data-jb-menu]');
            if (!home || !favorite || !window.ApiClient?.getCurrentUserId()) {
                button?.remove();
                continue;
            }
            if (!button) {
                button = document.createElement('button');
                button.type = 'button';
                button.className = 'emby-button show-focus jb-tv';
                button.dataset.jbMenu = 'tv';
                button.innerHTML = '<span class="emby-button-foreground"><span class="material-icons" aria-hidden="true">sports_basketball</span>MediaSphere</span>';
                button.onclick = () => {
                    returning = false;
                    if (isRoute()) root?.querySelector<HTMLElement>('.jb-stage')?.focus();
                    else location.hash = '#/home?jellyball=1';
                };
                favorite.after(button);
            }
        }
        // Jellyfin 12 can mount the modern navigation and a hidden legacy drawer together.
        for (const favorite of document.querySelectorAll<HTMLAnchorElement>('a.MuiButtonBase-root[href="#/home?tab=1"]')) {
            const existing = favorite.parentElement?.querySelector<HTMLElement>('[data-jb-menu]');
            if (existing) { existing.className = favorite.className; continue; }
            const link = document.createElement('a');
            link.className = favorite.className;
            link.dataset.jbMenu = '1';
            link.href = '#/home?jellyball=1';
            link.innerHTML = '<span class="material-icons" aria-hidden="true">sports_basketball</span> MediaSphere';
            link.addEventListener('click', () => {
                returning = false;
                if (isRoute()) { close(); void sync(); }
            });
            favorite.after(link);
        }
        const host = document.querySelector('.customMenuOptions') || document.querySelector('.libraryMenuOptions');
        if (host && !host.querySelector('[data-jb-menu]')) {
            const link = document.createElement('a');
            link.className = 'navMenuOption lnkMediaFolder'; link.dataset.jbMenu = '1';
            link.href = '#/home?jellyball=1';
            link.innerHTML = '<span class="material-icons navMenuOptionIcon" aria-hidden="true">sports_basketball</span><span class="navMenuOptionText">MediaSphere</span>';
            link.addEventListener('click', () => {
                returning = false;
                if (isRoute()) { close(); void sync(); }
            });
            host.appendChild(link);
        }
        for (const link of document.querySelectorAll('[data-jb-menu]')) {
            if (active) link.setAttribute('aria-current','page');
            else link.removeAttribute('aria-current');
        }
    };
    window.addEventListener('keydown', event => {
        const el = document.activeElement as HTMLElement | null;
        const button = el?.parentElement?.querySelector<HTMLButtonElement>('.jb-tv');
        if (!button) return;
        const favorite = button.previousElementSibling as HTMLElement;
        if (el === favorite && (event.key === 'ArrowRight' || event.keyCode === 39)) button.focus();
        else if (el === button && (event.key === 'ArrowLeft' || event.keyCode === 37)) favorite.focus();
        else if (el === button && (event.key === 'Enter' || event.key === 'Select' || event.keyCode === 13)) button.click();
        else return;
        event.preventDefault(); event.stopPropagation();
    }, true);
    document.addEventListener('click', event => {
        if (isRoute() && (event.target as Element)?.closest?.('.headerTabs .emby-tab-button')) location.hash = '#/home';
    }, true);
    let scheduled = false;
    const update = () => {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => { scheduled = false; menu(); void sync(); });
    };
    // Child-list only; transform/style updates never trigger this observer.
    const observer = new MutationObserver(records => {
        if (records.some(record => !(record.target as Element).closest?.('#jellyball'))) update();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('hashchange', update);
    window.addEventListener('popstate', update);
    window.addEventListener('pageshow', update);
    document.addEventListener('viewshow', update);
    // Invalidate per-user in-memory state when authentication storage changes in another tab.
    window.addEventListener('storage', () => { update(); });
    update();
}
