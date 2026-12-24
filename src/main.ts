import './ui/hud.css';
import { loadAssets } from './engine/assets';
import { IsoGrid } from './engine/iso';
import { mulberry32 } from './engine/rng';
import { population, tick } from './game/state';
import { loadState, saveState } from './game/storage';
import { buildGround } from './render/ground';
import { attachInput } from './render/input';
import { Renderer } from './render/renderer';
import { buildScene } from './render/scene';
import { Hud } from './ui/hud';
import { buildWalkGrid, Citizens } from './world/citizens';
import { createStarterCity } from './world/city';

async function start(): Promise<void> {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const state = loadState(Date.now());
  tick(state, Date.now()); // catch up on time away

  const city = createStarterCity(1);
  const assets = await loadAssets([...new Set(city.placements.map((p) => p.sprite))]);
  const grid = new IsoGrid(city.size);
  const objects = buildScene(grid, city, assets);
  const ground = buildGround(grid, city, objects);

  // Ambient walkers use their own generator: they are decoration, not game logic.
  const citizens = new Citizens(city.size, buildWalkGrid(city, objects), assets.chars, mulberry32(99));
  citizens.spawn(population(state));

  const renderer = new Renderer(canvas, grid, assets, ground, objects);
  renderer.resize();
  renderer.lookAt(17, 17);
  attachInput(canvas, renderer);
  window.addEventListener('resize', () => renderer.resize());

  const hud = new Hud(document.getElementById('hud')!, state, { zoom: (steps) => renderer.zoomBy(steps), changed: () => saveState(state) });
  document.getElementById('boot')?.remove();

  window.setInterval(() => { const now = Date.now(); tick(state, now); hud.update(now); }, 1000);
  window.setInterval(() => saveState(state), 10000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveState(state); });

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = performance.now(), time = 0;
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!still) { time += dt; citizens.update(dt); }
    renderer.render(time, citizens.list);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

start().catch((error: unknown) => {
  const boot = document.getElementById('boot');
  if (boot) boot.textContent = `Không dựng được thành. Hãy tải lại trang. (${error instanceof Error ? error.message : String(error)})`;
  console.error(error);
});
