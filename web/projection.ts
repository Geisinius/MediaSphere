// Orthographic projection of a plane normalized onto a sphere. One lens
// deforms the whole grid. Adjacent cards share exactly the same corner rays.
export interface Point { x: number; y: number }
export function lens(width: number, height: number, curve: number) {
    const strength = .68 * curve;
    const k = strength * 4 / (width * width + height * height);
    return {
        // Inverse mapping at the viewport corners bounds all visible cells.
        extent: 1 / Math.sqrt(1 - strength),
        project(x: number, y: number): Point {
            const scale = 1 / Math.sqrt(1 + k * (x * x + y * y));
            return { x: x * scale, y: y * scale };
        }
    };
}

// Project a DOM rectangle onto the four points in clockwise order.
// The perspective divide is encoded in the last row of the CSS matrix.
export function quad(w: number, h: number, a: Point, b: Point, c: Point, d: Point) {
    const bx = b.x - c.x, by = b.y - c.y, dx = d.x - c.x, dy = d.y - c.y;
    const sx = a.x - b.x + c.x - d.x, sy = a.y - b.y + c.y - d.y;
    const det = bx * dy - dx * by;
    const g = (sx * dy - dx * sy) / det;
    const f = (bx * sy - sx * by) / det;
    return [
        (b.x * (1 + g) - a.x) / w, (b.y * (1 + g) - a.y) / w, 0, g / w,
        (d.x * (1 + f) - a.x) / h, (d.y * (1 + f) - a.y) / h, 0, f / h,
        0, 0, 1, 0, a.x, a.y, 0, 1
    ];
}
