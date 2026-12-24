/** Loads the sprite manifest, sprite images and the character atlas from public/assets. */
export interface SpriteDef {
  file: string;
  category: 'buildings' | 'walls' | 'props' | 'trees' | 'siege' | 'boats';
  /** Image size in px. */
  w: number;
  h: number;
  /** Offset of the image's top-left from the projected (x, y) of the footprint's far corner. */
  ax: number;
  ay: number;
  /** Footprint in tiles. */
  fw: number;
  fh: number;
}

export interface CharAtlasDef {
  cols: number;
  cell: number;
  footY: number;
  block: number;
  frames: number;
  dirs: string[];
  /** Costume kind → variant numbers in the atlas. */
  index: Record<string, number[]>;
}

export interface Assets {
  sprites: Record<string, SpriteDef & { image: HTMLImageElement }>;
  chars: CharAtlasDef & { image: HTMLImageElement };
}

const BASE = `${import.meta.env.BASE_URL}assets/`;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Không tải được ảnh: ${url}`));
    image.src = url;
  });
}

async function loadJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Không tải được ${url} (${response.status})`);
  return (await response.json()) as T;
}

export async function loadAssets(only?: readonly string[]): Promise<Assets> {
  const [manifest, charDef] = await Promise.all([
    loadJson<Record<string, SpriteDef>>(`${BASE}sprites/sprites.json`),
    loadJson<CharAtlasDef>(`${BASE}characters/chars.json`),
  ]);
  const names = only ?? Object.keys(manifest);
  const sprites: Assets['sprites'] = {};
  const [charImage] = await Promise.all([
    loadImage(`${BASE}characters/chars.png`),
    ...names.map(async (name) => {
      const def = manifest[name];
      if (!def) throw new Error(`Không có sprite "${name}" trong sprites.json`);
      sprites[name] = { ...def, image: await loadImage(`${BASE}sprites/${def.file}`) };
    }),
  ]);
  return { sprites, chars: { ...charDef, image: charImage } };
}
