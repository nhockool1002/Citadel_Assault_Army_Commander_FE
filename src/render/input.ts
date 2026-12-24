import type { Renderer } from './renderer';

/** Something on the map that can be picked up and dragged (a building being placed). */
export interface DragTarget {
  /** Pointer went down at this point: return true to take the drag, false to let the map pan. */
  grab(cssX: number, cssY: number): boolean;
  move(cssX: number, cssY: number): void;
  drop(): void;
}

/** Drag to pan (or to move a grabbed object), pinch or wheel to step the zoom, arrow keys and +/- on a keyboard. */
export function attachInput(canvas: HTMLCanvasElement, renderer: Renderer, onTap?: (cssX: number, cssY: number) => void, drag?: DragTarget): void {
  const pointers = new Map<number, [number, number]>();
  let pinch: { d: number; x: number; y: number } | null = null, acc = 1;
  let press: { x: number; y: number; at: number } | null = null;
  /** The pointer that is carrying an object, if any. */
  let carrying: number | null = null;
  const zoomBy = (factor: number, x: number, y: number) => {
    acc *= factor;
    if (acc > 1.35) { acc = 1; renderer.zoomBy(1, x, y); } else if (acc < 0.74) { acc = 1; renderer.zoomBy(-1, x, y); }
  };
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); canvas.classList.add('dragging'); pinch = null;
    press = pointers.size === 1 ? { x: e.clientX, y: e.clientY, at: performance.now() } : null;
    if (pointers.size === 1 && drag?.grab(e.clientX, e.clientY)) carrying = e.pointerId;
    else if (carrying !== null) { carrying = null; drag?.drop(); } // a second finger turns it into a pinch
  });
  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    if (carrying === e.pointerId) drag?.move(e.clientX, e.clientY);
    else if (pointers.size === 1) renderer.pan(e.clientX - last[0], e.clientY - last[1]);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      if (pinch) { zoomBy(d / pinch.d, x, y); renderer.pan(x - pinch.x, y - pinch.y); }
      pinch = { d, x, y };
    }
  });
  const release = (e: PointerEvent) => { if (carrying === e.pointerId) { carrying = null; drag?.drop(); } pointers.delete(e.pointerId); pinch = null; if (!pointers.size) canvas.classList.remove('dragging'); };
  canvas.addEventListener('pointerup', (e) => {
    // A short press that barely moved is a tap, not a drag.
    if (press && performance.now() - press.at < 500 && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8) onTap?.(e.clientX, e.clientY);
    press = null; release(e);
  });
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.004), e.clientX, e.clientY); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLElement && e.target.closest('.sheet')) return;
    if (e.key === 'ArrowLeft') renderer.pan(60, 0); else if (e.key === 'ArrowRight') renderer.pan(-60, 0);
    else if (e.key === 'ArrowUp') renderer.pan(0, 60); else if (e.key === 'ArrowDown') renderer.pan(0, -60);
    else if (e.key === '+' || e.key === '=') renderer.zoomBy(1); else if (e.key === '-') renderer.zoomBy(-1);
  });
}
