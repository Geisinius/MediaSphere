import type { World } from './jellyfin';

export const mod = (x: number, n: number) => ((x % n) + n) % n;
export function candidates(world:World, x:number, y:number, rx:number, ry:number, w:number, h:number) {
    const cells = new Map<number, {x:number; y:number; distance:number}>();
    for (let cy = Math.ceil(y-ry); cy <= y+ry; cy++) {
        for (let cx = Math.ceil(x-rx); cx <= x+rx; cx++) {
            const index = mod(cy * world.Stride + cx, world.Count);
            const distance = ((cx-x)*w)**2 + ((cy-y)*h)**2;
            // A small library may wrap inside the viewport. Keep only the closest copy.
            if (distance < (cells.get(index)?.distance ?? Infinity)) cells.set(index, {x:cx,y:cy,distance});
        }
    }
    return cells;
}
