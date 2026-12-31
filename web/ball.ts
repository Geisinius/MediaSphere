import { card, details, WindowData, type World, type ApiClient } from './jellyfin';
import { candidates, mod } from './layout';
import { Planet } from './planet';
import { vignette } from './edge';
import { themes, type Entry, type Theme } from './model';
import { Posters } from './posters';

export interface BallState { theme: Theme; x: number; y: number; family: boolean; planet: number; zoom:number }
interface VisibleCell { entry: Entry; x: number; y: number; key: string }
export function initialState(): BallState {
    const keys = Object.keys(themes) as Theme[];
    let zoom = 100;
    try { zoom = Math.max(65, Math.min(160, Number(localStorage.getItem('mediasphere-zoom')) || 100)); } catch {}
    let planet=100;
    try {
        const saved=localStorage.getItem('mediasphere-curve');
        if(saved!==null && Number.isFinite(Number(saved))) planet=Math.max(0,Math.min(200,Number(saved)));
    } catch {}
    return { theme: keys[Math.floor(Math.random() * keys.length)], x: 0, y: 0, family:false, planet, zoom };
}

export class Ball {
    private data!: WindowData;
    private stage: HTMLElement;
    private planet: Planet;
    private status: HTMLElement;
    private selection: HTMLElement;
    private nodes = new Map<string, { element: HTMLElement; slot: HTMLElement; visible: VisibleCell; image: HTMLElement | null }>();
    private posters: Posters;
    private sample: HTMLElement;
    private placeholders = new Map<number,HTMLElement>();
    private selected?: VisibleCell;
    private frame = 0;
    private lastTime = 0;
    private vx = 0;
    private vy = 0;
    private target?: { x: number; y: number };
    private drag?: { id: number; x: number; y: number; time: number; distance: number };
    private suppressClick = false;
    private destroyed = false;
    private cleanup: (() => void)[] = [];
    private width = 1;
    private height = 1;
    private stepX = 180;
    private stepY = 295;
    private sizeChanged = true;
    private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    private lastSelected = '';

    constructor(private root: HTMLElement, private world: World, private api: ApiClient,
        public state: BallState, images: Map<string, string>, private reload: () => void, private leaving: () => void, changeFamily: () => void) {
        this.posters = new Posters(images, () => this.wake());
        root.innerHTML = `<div class="jb-toolbar">
          <div class="jb-heading"><h2 class="sectionTitle"><i class="material-icons" aria-hidden="true">sports_basketball</i>MediaSphere</h2><span class="jb-status"></span></div>
          <label class="jb-theme"><span>Thema</span>
            <select class="emby-select emby-select-withcolor" aria-label="Thema"></select>
            <i class="material-icons" aria-hidden="true">expand_more</i>
          </label>
          <button type="button" class="jb-family" role="switch" aria-checked="${state.family}"
            title="Blendet bekannte Freigaben ab 16 aus. Unbekannte bleiben sichtbar.">Family<span></span></button>
          <label class="jb-slider">Krümmung <span aria-hidden="true">100 %</span>
            <input aria-label="Krümmung" type="range" min="0" max="200" step="5" value="100" class="jb-planet"></label>
          <label class="jb-slider">Zoom <span aria-hidden="true"></span>
            <input aria-label="Zoom" type="range" min="65" max="160" step="5" class="jb-zoom"></label>
          <button type="button" class="paper-icon-button-light jb-enter" title="Zurück zu den Postern" aria-label="Zurück zu den Postern">
            <i class="material-icons" aria-hidden="true">grid_view</i>
          </button>
          <span class="jb-selection" aria-live="polite"></span>
        </div>
        <div class="jb-stage" tabindex="0" role="listbox" aria-label="MediaSphere: mit Pfeiltasten bewegen, Enter öffnet Details, Escape öffnet Einstellungen"></div>`;
        this.stage = root.querySelector('.jb-stage')!;
        vignette(this.stage);
        // Measure the client's portrait layout in its normal library context.
        // The probe has no poster URL, so measuring never downloads a hidden poster.
        const probe = document.createElement('div');
        probe.className = 'jb-probe itemsContainer padded-left padded-right vertical-wrap';
        probe.setAttribute('aria-hidden', 'true');
        this.sample = card({item:{ Id:'00000000000000000000000000000000', Type:'Movie', Name:'…', ProductionYear:2000 }}, api, 240);
        this.sample.removeAttribute('role');
        this.sample.classList.remove('jb-card');
        for (const img of this.sample.querySelectorAll<HTMLElement>('.cardImageContainer,[data-src]')) {
            img.style.backgroundImage = ''; img.removeAttribute('data-src');
        }
        probe.appendChild(this.sample);
        root.appendChild(probe);
        this.status = root.querySelector('.jb-status')!;
        this.selection = root.querySelector('.jb-selection')!;
        const select = root.querySelector('select')!;
        for (const [value, label] of Object.entries(themes)) {
            const option = document.createElement('option'); option.value = value; option.textContent = label;
            select.appendChild(option);
        }
        select.value = state.theme;
        this.listen(select, 'change', () => {
            state.theme = select.value as Theme;
            this.vx = this.vy = 0; this.target = undefined;
            this.build(); this.wake(); this.stage.focus();
        });
        this.listen(root.querySelector('.jb-enter')!, 'click', () => this.stage.focus());
        this.listen(root.querySelector('.jb-family')!, 'click', changeFamily);
        this.planet = new Planet(this.stage, images, () => this.wake());
        for (const key of ['planet','zoom'] as const) {
            const slider = root.querySelector<HTMLInputElement>(`.jb-${key}`)!;
            slider.value = String(state[key]);
            const update = () => {
                state[key] = slider.valueAsNumber;
                slider.previousElementSibling!.textContent = `${slider.value} %`;
                slider.setAttribute('aria-valuetext', `${slider.value} %`);
                slider.style.setProperty('--jb-fill',`${100*(state[key]-Number(slider.min))/(Number(slider.max)-Number(slider.min))}%`);
            };
            update();
            this.listen(slider, 'input', () => {
                update();
                try { localStorage.setItem(key==='zoom'?'mediasphere-zoom':'mediasphere-curve',slider.value); } catch {}
                this.measure(); this.wake();
            });
        }
        this.build();
        // The TV client may autofocus a newly mounted card after the initial render.
        this.listen(this.stage, 'focusin', e => {
            if (e.target !== this.stage) this.stage.focus();
        });
        this.listen(window, 'keydown', e => {
            if (document.activeElement === this.stage) this.key(e as KeyboardEvent);
        }, { capture: true });
        this.listen(root.querySelector('.jb-toolbar')!, 'keydown', e => {
            const event = e as KeyboardEvent;
            if (event.key === 'Escape' || event.keyCode === 10009 || event.key === 'Backspace') {
                event.preventDefault(); event.stopPropagation(); location.hash = '#/home';
            }
        });
        this.listen(this.stage, 'pointerdown', e => this.down(e as PointerEvent));
        this.listen(this.stage, 'pointermove', e => this.move(e as PointerEvent));
        this.listen(this.stage, 'pointerup', e => this.up(e as PointerEvent, false));
        this.listen(this.stage, 'pointercancel', e => this.up(e as PointerEvent, true));
        this.listen(this.stage, 'lostpointercapture', () => { this.drag = undefined; });
        this.listen(this.stage, 'click', e => this.click(e as MouseEvent), true);
        this.listen(this.stage, 'wheel', e => {
            const event = e as WheelEvent; event.preventDefault();
            this.target = undefined;
            const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? this.height : 1;
            this.state.x += event.deltaX * unit / this.stepX;
            this.state.y += event.deltaY * unit / this.stepY;
            this.wake();
        }, { passive: false });
        this.listen(window, 'resize', () => { this.measure(); this.wake(); });
        if (typeof ResizeObserver !== 'undefined') {
            const resize = new ResizeObserver(() => { this.measure(); this.wake(); });
            resize.observe(this.stage);
            resize.observe(this.sample);
            const header = this.header();
            if (header) resize.observe(header);
            this.cleanup.push(() => resize.disconnect());
        }
        this.listen(document, 'visibilitychange', () => {
            this.vx = this.vy = 0; this.drag = undefined;
            if (document.hidden) { cancelAnimationFrame(this.frame); this.frame = 0; }
            else this.wake();
        });
        this.measure(); this.wake();
        this.stage.focus();
    }

    private listen(target: EventTarget, name: string, fn: EventListener, options?: AddEventListenerOptions | boolean) {
        target.addEventListener(name, fn, options);
        this.cleanup.push(() => target.removeEventListener(name, fn, options));
    }

    private build() {
        this.data?.destroy();
        this.selected = undefined;
        this.selection.textContent = '';
        const status = `${this.world.Count.toLocaleString('de-DE')} Elemente`;
        this.data = new WindowData(this.api, this.state.theme, this.world.Revision, this.state.family,
            () => this.wake(), this.reload, failed => { this.status.textContent = failed ? 'Verbindung unterbrochen – neuer Versuch …' : status; });
        for (const node of this.nodes.values()) node.slot.remove();
        for (const slot of this.placeholders.values()) slot.remove();
        this.placeholders.clear();
        this.nodes.clear();
        this.status.textContent = status;
        this.lastSelected = '';
    }

    private header() {
        return Array.from(document.querySelectorAll<HTMLElement>('.skinHeader, .MuiAppBar-root, header'))
            .find(e => e.getBoundingClientRect().height > 0);
    }

    private measure() {
        this.sizeChanged = true;
        const header = this.header();
        const bottom = header?.getBoundingClientRect().bottom || 64;
        this.root.style.top = `${Math.max(0, bottom)}px`;
        const rect = this.stage.getBoundingClientRect();
        this.width = Math.max(1, rect.width); this.height = Math.max(1, rect.height);
        const sample = this.sample.getBoundingClientRect();
        const poster = this.sample.querySelector('.cardScalable')?.getBoundingClientRect();
        if (poster && poster.width > 0 && poster.height > 0 && sample.width > 60 && sample.width < this.width * .8) {
            this.stepX = sample.width * this.state.zoom / 100;
            // Text, margin and padding keep their theme sizes when zooming.
            this.stepY = sample.height + (this.stepX - sample.width) * poster.height / poster.width;
        } else {
            this.stepX = Math.round(Math.min(245, Math.max(138, this.width / 9)) * this.state.zoom / 100);
            this.stepY = Math.round((this.stepX - 12) * 1.5) + 52;
        }
    }

    private wake() {
        if (!this.frame && !this.destroyed && !document.hidden) {
            this.lastTime = performance.now();
            this.frame = requestAnimationFrame(time => this.tick(time));
        }
    }

    private tick(time: number) {
        this.frame = 0;
        if (this.destroyed) return;
        const dt = Math.min(40, time - this.lastTime); this.lastTime = time;
        if (this.target) {
            const f = this.reduced ? 1 : 1 - Math.exp(-dt / 75);
            this.state.x += (this.target.x - this.state.x) * f;
            this.state.y += (this.target.y - this.state.y) * f;
            if (Math.hypot(this.target.x - this.state.x, this.target.y - this.state.y) < 0.005) {
                this.state.x = this.target.x; this.state.y = this.target.y; this.target = undefined;
            }
        } else if (!this.drag) {
            this.state.x += this.vx * dt; this.state.y += this.vy * dt;
            const friction = this.reduced ? 0 : Math.exp(-dt / 220);
            this.vx *= friction; this.vy *= friction;
            if (Math.abs(this.vx) < 0.00002) this.vx = 0;
            if (Math.abs(this.vy) < 0.00002) this.vy = 0;
        }
        // Keep continuous view coordinates. Only the item lookup wraps.
        this.render();
        if (this.target || this.vx || this.vy) this.frame = requestAnimationFrame(t => this.tick(t));
    }

    private render() {
        const extent = this.planet.begin(this.width, this.height, this.state.planet/100);
        const radiusX = this.width / this.stepX / 2 * extent + .5;
        const radiusY = this.height / this.stepY / 2 * extent + .5;
        const {x,y} = this.state;
        const {Stride, Count} = this.world;
        const cells = candidates(this.world,x,y,radiusX,radiusY,this.stepX,this.stepY);
        const visible: number[] = [];
        const loading = new Set<number>();
        const ahead = new Set<number>();
        const retained = new Set<string>();
        this.posters.begin();
        let closest: VisibleCell | undefined;
        const center = mod(Math.round(y)*Stride + Math.round(x), Count);
        for (const [index, point] of cells) {
            const dx = (point.x - x) * this.stepX;
            const dy = (point.y - y) * this.stepY;
            const w = this.stepX, h = this.stepY;
            const transform = this.planet.transform(dx,dy,w,h);
            if (!transform) continue;
            visible.push(index);
            ahead.add(mod(index+Stride,Count)); ahead.add(mod(index-Stride,Count));
            ahead.add(mod(index+1,Count)); ahead.add(mod(index-1,Count));
            const entry = this.data.get(index);
            if (!entry) {
                loading.add(index);
                let slot = this.placeholders.get(index);
                if (!slot) {
                    slot = document.createElement('div');
                    slot.className = 'jb-slot jb-loading';
                    slot.setAttribute('aria-hidden','true');
                    slot.innerHTML = '<div class="cardBox"><div class="cardScalable"><div class="cardPadder cardPadder-portrait"></div></div></div>';
                    this.stage.appendChild(slot);
                    this.placeholders.set(index,slot);
                }
                slot.style.width = `${w}px`;
                slot.style.height = `${h}px`;
                slot.style.transform = transform;
                continue;
            }
            const item = { entry, x:point.x, y:point.y, key:String(index) };
            if (index === center) closest = item;
            retained.add(item.key);
            let node = this.nodes.get(item.key);
            if (!node) {
                const element = card(entry, this.api, devicePixelRatio > 1.25 ? 640 : 480);
                element.dataset.jbKey = item.key;
                element.id = `jb-option-${this.nodes.size}-${Math.floor(Math.random() * 1e9)}`;
                const slot = document.createElement('div');
                slot.className = 'jb-slot itemsContainer vertical-wrap';
                slot.appendChild(element);
                this.stage.appendChild(slot);
                node = { element, slot, visible: item, image: element.querySelector<HTMLElement>('[data-jb-poster]') };
                this.nodes.set(item.key, node);
            }
            if (node.image) this.posters.add(node.image, point.distance);
            node.visible = item;
            const style = node.slot.style;
            if (!style.width || this.sizeChanged) {
                style.width = `${w}px`;
                style.height = `${h}px`;
            }
            style.transform = transform;
            if (node.image) this.planet.poster(node.image, dx, dy, w, h, index===center, this.sizeChanged);
        }
        if (visible.length > 100) {
            // At extreme zoom or resolution keep one full viewport within one batch.
            const factor = Math.sqrt(visible.length/96);
            this.stepX *= factor;
            this.stepY *= factor;
            this.sizeChanged = true;
            this.render();
            return;
        }
        for (const [index,slot] of this.placeholders) {
            if (!loading.has(index)) { slot.remove(); this.placeholders.delete(index); }
        }
        const limit = Math.min(100, visible.length*2);
        for (const slot of visible) ahead.delete(slot);
        const wanted = visible.slice();
        for (const slot of ahead) {
            if (wanted.length >= limit) break;
            wanted.push(slot);
        }
        this.data.update(wanted);
        this.sizeChanged = false;
        this.posters.flush(visible.length);
        for (const [key, node] of this.nodes) {
            if (!retained.has(key)) { node.slot.remove(); this.nodes.delete(key); }
            else {
                const selected = key === closest?.key;
                node.element.classList.toggle('jb-selected', selected);
                if (node.element.getAttribute('aria-selected') !== String(selected)) node.element.setAttribute('aria-selected', String(selected));
            }
        }
        this.planet.end();
        this.selected = closest;
        if (closest) {
            const node = this.nodes.get(closest.key)!;
            this.stage.setAttribute('aria-activedescendant', node.element.id);
            if (this.lastSelected !== closest.entry.item.Id) {
                const item = closest.entry.item;
                const title = [item.SeriesName, item.Name].filter(Boolean).join(' · ');
                this.selection.textContent = this.selection.title = [closest.entry.category,title].filter(Boolean).join(' – ');
                this.lastSelected = item.Id;
            }
        } else {
            this.stage.removeAttribute('aria-activedescendant');
            this.lastSelected = '';
            this.selection.title = this.selection.textContent = this.data.get(center) === null ? 'Nicht mehr verfügbar' : 'Lädt …';
        }
    }

    private cardControl(target: EventTarget | null) {
        if (!(target instanceof Element)) return false;
        const control = target.closest('button, [role="button"], input, select, textarea, [data-action]:not([data-action="link"])');
        return !!control?.closest('.jb-card');
    }
    private down(event: PointerEvent) {
        if (event.button !== 0 || !event.isPrimary) return;
        this.target = undefined; this.vx = this.vy = 0; this.suppressClick = false;
        // Keep the original target for buttons, including icons inside them.
        if (this.cardControl(event.target)) return;
        event.preventDefault(); this.stage.focus();
        this.stage.setPointerCapture(event.pointerId);
        this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now(), distance: 0 };
        this.stage.classList.add('jb-dragging');
    }
    private move(event: PointerEvent) {
        const drag = this.drag;
        if (!drag || drag.id !== event.pointerId) return;
        const now = performance.now(), dt = Math.max(8, now - drag.time);
        const dx = (drag.x - event.clientX) / this.stepX, dy = (drag.y - event.clientY) / this.stepY;
        drag.distance += Math.hypot(drag.x - event.clientX, drag.y - event.clientY);
        this.state.x += dx; this.state.y += dy;
        this.vx = Math.max(-0.02, Math.min(0.02, dx / dt));
        this.vy = Math.max(-0.02, Math.min(0.02, dy / dt));
        drag.x = event.clientX; drag.y = event.clientY; drag.time = now;
        this.wake();
    }
    private up(event: PointerEvent, cancel: boolean) {
        if (!this.drag || this.drag.id !== event.pointerId) return;
        this.suppressClick = cancel || this.drag.distance > 7;
        if (cancel || performance.now() - this.drag.time > 100) this.vx = this.vy = 0;
        // Pointer capture retargets clicks to the stage; hit-test an intentional tap here.
        const hit = !this.suppressClick ? document.elementFromPoint(event.clientX, event.clientY) : null;
        let tap = this.cardControl(hit) ? null : hit?.closest<HTMLElement>('.jb-card');
        if (hit && !this.cardControl(hit) && !hit.closest('.cardText')) {
            const point = this.planet.point(event.clientX,event.clientY);
            if (point) {
                const x=Math.round(this.state.x+point.x/this.stepX);
                const y=Math.round(this.state.y+point.y/this.stepY);
                const node=this.nodes.get(String(mod(y*this.world.Stride+x,this.world.Count)));
                tap=node && node.visible.x===x && node.visible.y===y ? node.element : null;
            }
        }
        this.drag = undefined; this.stage.classList.remove('jb-dragging');
        if (this.stage.hasPointerCapture(event.pointerId)) this.stage.releasePointerCapture(event.pointerId);
        this.wake();
        if (tap?.dataset.jbKey) {
            const node = this.nodes.get(tap.dataset.jbKey);
            if (node) { this.suppressClick = true; this.activate(node.visible); }
        }
    }
    private click(event: MouseEvent) {
        if (this.cardControl(event.target)) return;
        event.preventDefault(); event.stopImmediatePropagation();
        if (this.suppressClick) { this.suppressClick = false; return; }
        const element = (event.target as Element).closest<HTMLElement>('.jb-card');
        const node = element?.dataset.jbKey ? this.nodes.get(element.dataset.jbKey) : undefined;
        if (node) this.activate(node.visible);
    }
    private activate(item: VisibleCell) {
        this.state.x = item.x; this.state.y = item.y;
        this.leaving();
        const url = details(item.entry, this.api);
        if (window.Emby?.Page?.show) window.Emby.Page.show(url);
        else location.hash = url;
    }
    private key(event: KeyboardEvent) {
        if (event.key === 'Escape' || event.key === 'Backspace' || event.keyCode === 10009) {
            event.preventDefault(); event.stopPropagation(); this.root.querySelector('select')!.focus(); return;
        }
        if (event.key === 'Enter' || event.key === ' ' || event.keyCode === 13 || event.key === 'Select') {
            event.preventDefault(); event.stopPropagation();
            if (this.selected) this.activate(this.selected);
            return;
        }
        const vectors: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const direction = vectors[event.key] || vectors[['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'][event.keyCode - 37]];
        if (!direction) return;
        event.preventDefault(); event.stopPropagation(); this.vx = this.vy = 0;
        const origin = this.target || this.selected || this.state;
        this.target = { x: Math.round(origin.x) + direction[0], y: Math.round(origin.y) + direction[1] };
        this.wake();
    }

    destroy() {
        this.data.destroy();
        this.planet.destroy();
        this.posters.destroy();
        this.destroyed = true; cancelAnimationFrame(this.frame);
        this.cleanup.forEach(fn => fn()); this.nodes.clear(); this.root.textContent = '';
    }
}
