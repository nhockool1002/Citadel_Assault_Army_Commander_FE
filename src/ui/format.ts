import type { Assets, GridAtlas } from '../engine/assets';

export const num = (n: number): string => Math.floor(n).toLocaleString('vi-VN');
/** For the narrow top bar: 12.500 becomes 12,5k so every stat stays on screen. */
export const short = (n: number): string => (n < 10000 ? num(n) : `${(Math.floor(n / 100) / 10).toLocaleString('vi-VN', { maximumFractionDigits: n < 100000 ? 1 : 0 })}k`);
export const rate = (n: number): string => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
export const clock = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000)), pad = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
};

/** A sprite cut from a grid atlas, shown at a whole-number scale. */
export function sprite(atlas: GridAtlas, kind: string, column: number, scale = 2): string {
  const [w, h] = atlas.cell, row = Math.max(0, atlas.rows.indexOf(kind)), cols = atlas.image.width / w, rows = atlas.image.height / h;
  return `<span class="sprite" style="width:${w * scale}px;height:${h * scale}px;background-image:url('${atlas.url}');background-size:${cols * w * scale}px ${rows * h * scale}px;background-position:-${column * w * scale}px -${row * h * scale}px"></span>`;
}

/** A character from the costume atlas, facing the camera. */
export function charSprite(chars: Assets['chars'], variant: number): string {
  const x = (variant % chars.cols) * chars.block, y = Math.floor(variant / chars.cols) * chars.block;
  return `<span class="sprite" style="width:${chars.cell}px;height:${chars.cell}px;background-image:url('${chars.image.src}');background-position:-${x}px -${y}px"></span>`;
}

/** One of the player's own soldiers, in the chosen uniform colour. */
export function soldierSprite(chars: Assets['chars']): string {
  if (!chars.player) return charSprite(chars, 24);
  return `<span class="sprite" style="width:${chars.cell}px;height:${chars.cell}px;background-image:url('${chars.player.src}');background-position:0 0"></span>`;
}

/** A building sprite as a small thumbnail. */
export const thumb = (assets: Assets, name: string): string => {
  const s = assets.sprites[name];
  return s ? `<img class="thumb" src="${s.image.src}" alt="" width="${s.w}" height="${s.h}">` : '';
};

/** A win estimate in words and a rounded figure. The battle itself is still rolled when it happens. */
export function odds(share: number): string {
  const [label, tone] = share >= 0.9 ? ['Áp đảo', 'good'] : share >= 0.65 ? ['Lợi thế', 'good'] : share >= 0.4 ? ['Cân sức', ''] : share >= 0.15 ? ['Yếu thế', 'bad'] : ['Rất nguy hiểm', 'bad'];
  return `<small class="forecast ${tone}">Ước tính thắng khoảng ${Math.round(share * 20) * 5}% · ${label}</small>`;
}

/** Remembers the last answers of a costly estimate, so a panel redrawn every second does not recompute it. */
export function memo<T>(limit = 64): (key: string, compute: () => T) => T {
  const cache = new Map<string, T>();
  return (key, compute) => {
    if (!cache.has(key)) { if (cache.size >= limit) cache.clear(); cache.set(key, compute()); }
    return cache.get(key)!;
  };
}
