import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './ui/hud.css';
import { loadAssets } from './engine/assets';
import { IsoGrid } from './engine/iso';
import { mulberry32 } from './engine/rng';
import { population, tick } from './game/state';
import { loadState, saveState } from './game/storage';
import { getPlatform } from './platform';
import { buildGround } from './render/ground';
import { drawCharacter } from './render/characters';
import { drawAnimal, drawCrops } from './render/farm';
import { attachInput } from './render/input';
import { Renderer, type Actor } from './render/renderer';
import { buildScene } from './render/scene';
import { Hud } from './ui/hud';
import { buildWalkGrid, Citizens } from './world/citizens';
import { createStarterCity } from './world/city';
import { Herd } from './world/herd';

async function start(): Promise<void> {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const platform = await getPlatform();
  document.documentElement.dataset.platform = platform.name;
  const state = await loadState(platform.storage, Date.now());
  const save = () => saveState(platform.storage, state);
  tick(state, Date.now()); // catch up on time away

  const city = createStarterCity(1);
  const assets = await loadAssets([...new Set(city.placements.map((p) => p.sprite))]);
  const grid = new IsoGrid(city.size);
  const objects = buildScene(grid, city, assets);
  const ground = buildGround(grid, city, objects);

  // Ambient walkers use their own generator: they are decoration, not game logic.
  const citizens = new Citizens(city.size, buildWalkGrid(city, objects), assets.chars, mulberry32(99));
  citizens.spawn(population(state));

  const herd = new Herd(city.farm.pasture, mulberry32(7));
  herd.sync(state.farm.animals);

  const renderer = new Renderer(canvas, grid, ground, objects);
  renderer.resize();
  renderer.lookAt(17, 17);
  attachInput(canvas, renderer);
  window.addEventListener('resize', () => renderer.resize());

  const hud = new Hud(document.getElementById('hud')!, state, assets.farm, { zoom: (steps) => renderer.zoomBy(steps), changed: () => { herd.sync(state.farm.animals); save(); } });
  document.getElementById('boot')?.remove();

  window.setInterval(() => { const now = Date.now(); tick(state, now); hud.update(now); }, 1000);
  window.setInterval(save, 10000);
  platform.onPause(save);
  platform.onResume(() => { const now = Date.now(); tick(state, now); hud.update(now); });
  platform.onBack(() => hud.closePanel());

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = performance.now(), time = 0;
  const frame = (now: number) => {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; // the first frame's timestamp can predate `last`
    if (!still) { time += dt; citizens.update(dt); herd.update(dt); }
    const actors: Actor[] = [];
    for (const c of citizens.list) actors.push({ x: c.x, y: c.y, draw: (g, px, py) => drawCharacter(g, assets.chars, px, py, { variant: c.variant, dir: c.dir, moving: c.moving, phase: c.phase }) });
    for (const a of herd.list) actors.push({ x: a.x, y: a.y, draw: (g, px, py) => drawAnimal(g, assets.farm.animals, px, py, a.kind, a.moving ? Math.floor(a.phase) & 1 : 0, a.facingLeft) });
    const clock = Date.now();
    renderer.render(time, actors, (g) => drawCrops(g, grid, assets.farm.crops, state.farm.plots, city.farm.plots, clock));
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

start().catch((error: unknown) => {
  const boot = document.getElementById('boot');
  if (boot) boot.textContent = `Không dựng được thành. Hãy tải lại trang. (${error instanceof Error ? error.message : String(error)})`;
  console.error(error);
});
