// Only the latest viewport gets work. Keep identical series covers in one request.
export class Posters {
    constructor(private cache: Map<string, string>, private redraw: () => void) {}
    private show(image: HTMLElement, url: string) {
        image.dataset.jbLoaded = image.dataset.jbPoster!;
        image.style.backgroundImage = `url(${JSON.stringify(url)})`;
        image.querySelector('.cardImageIcon')?.remove();
        delete image.dataset.jbPoster;
    }
    private wanted = new Map<string, { distance: number; targets: HTMLElement[] }>();
    private active = new Map<string, () => void>();
    private failures = new Map<string, number>();
    private retrying = new Map<string, number>();
    private timer = 0;
    private visible = new Set<string>();

    begin() { this.wanted.clear(); this.visible.clear(); }
    add(image: HTMLElement, distance: number) {
        const url = image.dataset.jbPoster || image.dataset.jbLoaded;
        if (!url) return;
        this.visible.add(url);
        if (image.dataset.jbLoaded) return;
        const cached = this.cache.get(url);
        if (cached) { this.show(image, cached); return; }
        let job = this.wanted.get(url);
        if (!job) this.wanted.set(url, job = { distance, targets: [] });
        job.distance = Math.min(job.distance, distance);
        job.targets.push(image);
    }
    flush(count: number) {
        for (const [url, blob] of this.cache) {
            if (this.cache.size <= Math.min(100,count*2)) break;
            if (!this.visible.has(url)) { URL.revokeObjectURL(blob); this.cache.delete(url); }
        }
        for (const [url, cancel] of this.active) if (!this.wanted.has(url)) cancel();
        for (const url of this.failures.keys()) if (!this.wanted.has(url)) this.failures.delete(url);
        // Coalesce transient cards during a fling without delaying the first frame.
        if (!this.timer && this.wanted.size && this.active.size < 3) {
            this.timer = window.setTimeout(() => { this.timer = 0; this.pump(); }, 40);
        }
    }
    private pump() {
        while (this.active.size < 3) {
            let next = '', best = Infinity;
            for (const [url, job] of this.wanted) {
                if (job.distance < best && !this.active.has(url) && (this.failures.get(url) || 0) < 2 && !this.retrying.has(url)) {
                    next = url; best = job.distance;
                }
            }
            if (!next) return;
            this.load(next);
        }
    }
    private load(url: string) {
        const img = new Image();
        const request = new AbortController();
        let objectUrl = '';
        const stop = () => {
            clearTimeout(timeout);
            img.onload = img.onerror = null;
            this.active.delete(url);
        };
        const cancel = () => {
            stop(); request.abort(); img.removeAttribute('src');
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
        const fail = () => {
            cancel();
            const count = (this.failures.get(url) || 0) + 1;
            this.failures.set(url, count);
            if (count === 1) this.retrying.set(url, window.setTimeout(() => {
                this.retrying.delete(url); this.pump();
            }, 1200));
            this.pump();
        };
        const timeout = window.setTimeout(fail, 12000);
        this.active.set(url, cancel);
        img.onload = () => {
            stop();
            this.cache.set(url, objectUrl);
            for (const target of this.wanted.get(url)?.targets || []) {
                this.show(target, objectUrl);
            }
            this.wanted.delete(url);
            this.redraw();
            this.pump();
        };
        img.onerror = fail;
        // Use the same bytes for decode and CSS, even when HTTP caching is disabled.
        fetch(url, { signal: request.signal }).then(response => {
            if (!response.ok) throw new Error('Poster nicht verfügbar');
            return response.blob();
        }).then(blob => {
            if (request.signal.aborted) return;
            objectUrl = URL.createObjectURL(blob);
            img.src = objectUrl;
        }).catch(() => { if (!request.signal.aborted) fail(); });
    }
    destroy() {
        clearTimeout(this.timer);
        for (const cancel of this.active.values()) cancel();
        for (const timer of this.retrying.values()) clearTimeout(timer);
        this.wanted.clear();
    }
}
