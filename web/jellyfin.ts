import { asEntry, type Entry, type Item } from './model';

export interface ApiClient {
    getCurrentUserId(): string;
    serverId(): string;
    getUrl(path: string, options: Record<string, string>): string;
    getJSON<T>(url: string): Promise<T>;
    getScaledImageUrl(id: string, options: Record<string, unknown>): string;
}
type CardBuilder = { getCardsHtml(items: Item[], options: Record<string, unknown>): string };
declare global {
    interface Window {
        ApiClient?: ApiClient;
        JellyBall?: { version: string; renderer: string };
        Emby?: { Page?: { show(url: string): void } };
    }
}
let builder: CardBuilder | undefined;

/** Optional adapter for the original Jellyfin cards. No bundle names/IDs are hardcoded.
 * The normal webpack runtime and exports are preserved. If the builder changes, use
 * standard card markup below rather than breaking Jellyfin's startup.
 */
export function attachOriginalCards(): void {
    const root = window as unknown as Record<string, unknown>;
    const key = 'webpackChunk';
    const queue = (root[key] || []) as unknown[] & { push: (...args: unknown[]) => number };
    root[key] = queue;
    const seen = new WeakSet<object>();
    type Factory = (module: { exports: Record<string, unknown> }, ...args: unknown[]) => unknown;
    const wrap = (chunk: unknown) => {
        if (!Array.isArray(chunk) || !chunk[1] || typeof chunk[1] !== 'object') return;
        const modules = chunk[1] as Record<string, Factory>;
        for (const id of Object.keys(modules)) {
            const factory = modules[id];
            if (typeof factory !== 'function' || seen.has(factory) || !factory.toString().includes('getCardsHtml')) continue;
            const wrapped: Factory = function (this: unknown, module, ...args) {
                const result = factory.call(this, module, ...args);
                try {
                    for (const candidate of [module.exports, ...Object.values(module.exports)]) {
                        if (candidate && typeof (candidate as CardBuilder).getCardsHtml === 'function') {
                            builder = candidate as CardBuilder;
                            if (window.JellyBall) window.JellyBall.renderer = 'Jellyfin-Originalkarten';
                            break;
                        }
                    }
                } catch { /* Optional adapter must never break module initialization. */ }
                return result;
            };
            seen.add(wrapped);
            modules[id] = wrapped;
        }
    };
    queue.forEach(wrap);
    // Webpack replaces push during startup. The setter also wraps that replacement.
    const intercept = (next: (...args: unknown[]) => number) => (...args: unknown[]) => {
        args.forEach(wrap); return next.apply(queue, args);
    };
    let push = intercept(queue.push);
    Object.defineProperty(queue, 'push', {
        configurable: true,
        get: () => push,
        set: (next: (...args: unknown[]) => number) => { push = intercept(next); }
    });
}

export function identity(api: ApiClient): string {
    return `${api.serverId()}:${api.getCurrentUserId()}`;
}

export interface World { Count: number; Stride: number; Revision: string }
export async function worldRequest<T>(api: ApiClient, signal: AbortSignal, args: Record<string,string>): Promise<T> {
    const owner = identity(api);
    if (signal.aborted) throw new DOMException('Abgebrochen', 'AbortError');
    const result = await api.getJSON<T>(api.getUrl('JellyBall/World', args));
    if (signal.aborted || identity(api) !== owner) throw new DOMException('Abgebrochen', 'AbortError');
    return result;
}

// Keep a single batch in flight. Drop obsolete results after a fling or theme switch.
export class WindowData {
    private entries = new Map<number, Entry | null>();
    private wanted = new Set<number>();
    private active = false;
    private timer = 0;
    private abort = new AbortController();
    constructor(private api: ApiClient, private theme: string, private revision: string, private family: boolean,
        private redraw: () => void, private expired: () => void, private error: (failed: boolean) => void) {}
    get(slot: number) { return this.entries.get(slot); }
    update(slots: number[]) {
        this.wanted = new Set(slots);
        for (const index of this.entries.keys()) if (!this.wanted.has(index)) this.entries.delete(index);
        if (!this.active && !this.timer && this.entries.size < this.wanted.size) {
            this.timer = window.setTimeout(() => { this.timer = 0; void this.fetch(); }, 24);
        }
    }
    private async fetch() {
        const missing = [...this.wanted].filter(i => !this.entries.has(i)).slice(0,100);
        if (!missing.length || this.abort.signal.aborted) return;
        this.active = true;
        try {
            const result = await worldRequest<{Expired?: boolean; Items: { Slot:number; Category?:string; Item:Item }[]}>(
                this.api, this.abort.signal, { theme:this.theme, family:String(this.family), revision:this.revision, slots:missing.join(',') });
            if (result.Expired) { this.expired(); return; }
            const bySlot = new Map(result.Items.map(row => [row.Slot,row]));
            for (const index of missing) if (this.wanted.has(index)) {
                const row = bySlot.get(index);
                const entry = row ? asEntry(row.Item) : null;
                if (entry) entry.category = row?.Category;
                this.entries.set(index,entry);
            }
            this.error(false);
            this.redraw();
        } catch {
            if (!this.abort.signal.aborted) {
                this.error(true);
                this.timer = window.setTimeout(() => { this.timer = 0; void this.fetch(); }, 3000);
            }
        } finally { this.active = false; }
    }
    destroy() { clearTimeout(this.timer); this.abort.abort(); this.entries.clear(); }
}

export const escape = (text: unknown) => String(text ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function details(entry: Entry, api: ApiClient): string {
    return `#/details?id=${encodeURIComponent(entry.item.Id)}&serverId=${encodeURIComponent(api.serverId())}`;
}

export function card(entry: Entry, api: ApiClient, imageWidth: number): HTMLElement {
    const holder = document.createElement('div');
    if (builder) {
        try {
            holder.innerHTML = builder.getCardsHtml([{ ...entry.item, ServerId: api.serverId() }], {
                shape: 'portrait', width: imageWidth, showTitle: true, showYear: entry.item.Type !== 'Season',
                centerText: true, lines: 2,
                showParentTitle: true, serverId: api.serverId(), coverImage: true,
                disableHoverMenu: true, cardFooterAside: 'none'
            });
        } catch { holder.innerHTML = ''; }
    }
    if (!holder.firstElementChild) {
        // Same card classes and structural elements, inheriting theme and Custom CSS.
        // No imitation theme or hardcoded card colors/fonts.
        const title = entry.item.Type === 'Season' ?
            `${entry.item.SeriesName || ''} · ${entry.item.Name || ''}` : entry.item.Name || '';
        holder.innerHTML = `<div class="card portraitCard card-hoverable jb-fallback">
          <div class="cardBox cardBox-bottompadded"><div class="cardScalable">
            <div class="cardPadder cardPadder-portrait"></div>
            <a class="cardImageContainer coveredImage cardContent" href="${escape(details(entry, api))}" aria-label="${escape(title)}">
              <span class="cardImageIcon material-icons" aria-hidden="true">movie</span>
            </a></div>
            <div class="cardText cardTextCentered cardText-first"><bdi>${escape(title)}</bdi></div>
            <div class="cardText cardTextCentered cardText-secondary"><bdi>${escape(entry.year || '')}</bdi></div>
          </div></div>`;
        if (entry.item.UserData?.Played) {
            holder.querySelector('.cardImageContainer')!.insertAdjacentHTML('beforeend',
                '<div class="cardIndicators"><div class="playedIndicator indicator"><span class="material-icons indicatorIcon">check</span></div></div>');
        }
    }
    const element = holder.firstElementChild as HTMLElement;
    for (const image of element.querySelectorAll<HTMLElement>('[data-src],.cardImageContainer')) {
        image.removeAttribute('data-src');
        image.style.backgroundImage = '';
        image.classList.remove('lazy');
    }
    const image = element.querySelector<HTMLElement>('.cardImageContainer');
    if (image && entry.posterId) {
        image.dataset.jbPoster = api.getScaledImageUrl(entry.posterId, {
            type: 'Primary', maxWidth: imageWidth, quality: 85, tag: entry.posterTag
        });
    }
    element.classList.add('jb-card');
    element.setAttribute('role', 'option');
    element.setAttribute('tabindex', '-1');
    element.setAttribute('aria-label', [entry.item.SeriesName, entry.item.Name].filter(Boolean).join(' · '));
    for (const child of element.querySelectorAll<HTMLElement>('a,button,[tabindex]')) child.tabIndex = -1;
    return element;
}
