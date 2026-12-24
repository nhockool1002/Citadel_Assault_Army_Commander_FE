import type { Assets, MountAtlas } from '../engine/assets';

export interface CharPose {
  variant: number;
  /** 0–7: S, SE, E, NE, N, NW, W, SW. */
  dir: number;
  moving: boolean;
  phase: number;
  /** 0–1: toppling over (1 = lying on the ground). */
  fall?: number;
  /** Optional soldier gear, drawn as pixel overlays. */
  gear?: { spear?: boolean; shield?: boolean; bow?: boolean; plume?: string };
  /** Draw from this single-costume sheet (the player's recoloured soldiers) instead of the atlas variant. */
  sheet?: CanvasImageSource | null;
  /** Riding: the mount is drawn under the character. */
  mount?: MountAtlas;
  noShadow?: boolean;
}

/**
 * Draws one character from the atlas with its feet at (px, py).
 * Atlas layout: one 384×384 block per costume variant; rows are directions, columns are walk frames.
 */
export function drawCharacter(g: CanvasRenderingContext2D, chars: Assets['chars'], px: number, py: number, pose: CharPose): void {
  const { cell, footY, block, cols } = chars, image = pose.sheet ?? chars.image;
  const ox = pose.sheet ? 0 : (pose.variant % cols) * block, oy = pose.sheet ? 0 : Math.floor(pose.variant / cols) * block;
  if (pose.mount && !pose.fall) {
    // Row 0 is the side view (mirrored for west-facing), row 1 head-on (walking south), row 2 from behind (north).
    const m = pose.mount, [w, h] = m.cell, row = pose.dir === 0 ? 1 : pose.dir === 4 ? 2 : 0, left = row === 0 && pose.dir >= 5, f = pose.moving ? Math.floor((pose.phase * m.frames) / (2 * Math.PI)) % m.frames : 0;
    g.fillStyle = 'rgba(26,20,32,.4)'; g.fillRect(px - 15, py - 1, 31, 3); g.fillRect(px - 11, py - 2, 23, 5);
    drawCharacter(g, chars, px + (row ? 0 : left ? 2 : -2), py - 12 - (f & 1), { ...pose, mount: undefined, moving: false, noShadow: true });
    g.save(); g.translate(px, py); if (left) g.scale(-1, 1);
    g.drawImage(m.image, f * w, row * h, w, h, -w / 2, -m.footY, w, h);
    g.restore();
    return;
  }
  const frame = pose.moving ? Math.floor((pose.phase * 8) / (2 * Math.PI)) & 7 : 0;
  const side = pose.dir >= 5 ? -1 : 1, back = pose.dir >= 3 && pose.dir <= 5, gear = pose.gear;
  const rect = (x: number, y: number, w: number, h: number, colour: string) => { g.fillStyle = colour; g.fillRect(px + x, py + y, w, h); };
  if (pose.fall) {
    g.save(); g.translate(px, py - 2 * pose.fall); g.rotate((pose.fall * Math.PI) / 2 * side);
    g.drawImage(image, ox + frame * cell, oy + pose.dir * cell, cell, cell, -cell / 2, -footY, cell, cell);
    g.restore();
    return;
  }
  if (!pose.noShadow) { rect(-8, -1, 17, 3, 'rgba(26,20,32,.4)'); rect(-5, -2, 11, 5, 'rgba(26,20,32,.4)'); }
  const spear = () => { rect(side * 9, -46, 1, 44, '#3d2a26'); rect(side * 9 - 1, -50, 3, 4, '#d9d6cc'); rect(side * 9, -52, 1, 2, '#f4efe2'); rect(side * 9 - 1, -45, 3, 2, gear?.plume ?? '#dc5a34'); };
  const shield = (colour: string) => { rect(-side * 12, -26, 7, 9, colour); rect(-side * 12 + 1, -27, 5, 11, colour); rect(-side * 12 + 2, -23, 3, 3, '#c9a03a'); };
  if (gear?.spear && back) spear();
  if (gear?.shield && back) shield('#2f3f66');
  g.drawImage(image, ox + frame * cell, oy + pose.dir * cell, cell, cell, px - cell / 2, py - footY, cell, cell);
  if (gear?.spear && !back) spear();
  if (gear?.shield && !back) shield('#4a6494');
  if (gear?.bow) { const bx = side * 10; rect(bx, -31, 1, 13, '#7a5433'); rect(bx - side, -33, 1, 2, '#7a5433'); rect(bx - side, -18, 1, 2, '#7a5433'); rect(bx - 2 * side, -32, 1, 14, '#d9d6cc'); }
}
