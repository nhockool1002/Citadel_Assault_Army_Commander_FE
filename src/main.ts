import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './ui/hud.css';
import { loadAssets } from './engine/assets';
import { IsoGrid } from './engine/iso';
import { mulberry32 } from './engine/rng';
import { gateMaxHp, startBuild } from './game/buildings';
import { BUILDINGS, UNIT_IDS, type BuildingType } from './game/data';
import { beginRaid, finishRaid, raidDue, raidTemplate, settleMissedRaid } from './game/raid';
import { housingCapacity, tick } from './game/state';
import { loadState, saveState } from './game/storage';
import { getPlatform } from './platform';
import { BattlePlayback, garrisonActors } from './render/battle';
import { drawCharacter } from './render/characters';
import { drawAnimal, drawCrops } from './render/farm';
import { buildGround } from './render/ground';
import { attachInput } from './render/input';
import { Renderer, type Actor } from './render/renderer';
import { buildScene, type SceneObject } from './render/scene';
import { Hud, type HudView } from './ui/hud';
import type { HostActions } from './ui/panels';
import { buildWalkGrid, Citizens, findSites } from './world/citizens';
import { createStarterCity } from './world/city';
import { Herd } from './world/herd';
import { buildingPlacements, canPlace } from './world/placement';

async function start(): Promise<void> {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const platform = await getPlatform();
  document.documentElement.dataset.platform = platform.name;
  const state = await loadState(platform.storage, Date.now());
  const save = () => saveState(platform.storage, state);
  const missed = settleMissedRaid(state, Date.now());
  tick(state, Date.now()); // catch up on time away

  const city = createStarterCity(1);
  const spriteNames = new Set<string>(['battering_ram_y', 'ladder']);
  for (const p of city.placements) spriteNames.add(p.sprite);
  for (const def of Object.values(BUILDINGS)) for (const s of def.sprites) spriteNames.add(s);
  const assets = await loadAssets([...spriteNames]);
  const grid = new IsoGrid(city.size);

  // ----- The map: scenery from the city layout plus buildings from the game state -----
  let objects: SceneObject[] = [];
  const buildWorld = () => {
    objects = buildScene(grid, [...city.placements, ...buildingPlacements(state.buildings)], assets);
    const ground = buildGround(grid, city, objects), walk = buildWalkGrid(city, objects);
    const sites = findSites(city, walk, objects.map((o) => ({ x: o.x, y: o.y, fw: o.fw, fh: o.fh, sprite: o.placement.sprite, role: o.placement.role })));
    return { ground, walk, sites };
  };
  const buildingKey = () => state.buildings.map((b) => `${b.id}:${b.level}:${b.fresh ? 1 : 0}`).join(',');
  let world = buildWorld(), worldKey = buildingKey();

  // Walkers and animals use their own generators: they are decoration, not game logic.
  const citizens = new Citizens(city.size, world.walk, world.sites, assets.chars, mulberry32(99));
  const herd = new Herd(city.farm.pasture, mulberry32(7));
  const renderer = new Renderer(canvas, grid, world.ground, objects);
  renderer.resize();
  renderer.lookAt(21, 21);
  window.addEventListener('resize', () => renderer.resize());

  let garrison: Actor[] = [];
  let placing: { type: BuildingType; x: number; y: number; valid: boolean } | null = null;
  let battle: { playback: BattlePlayback; name: string; endsIn: number } | null = null;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Bring everything on screen in line with the game state, then save. */
  const sync = () => {
    if (buildingKey() !== worldKey) { world = buildWorld(); worldKey = buildingKey(); renderer.setScene(world.ground, objects); citizens.setWorld(world.walk, world.sites); }
    citizens.sync(state.jobs, state.idle);
    herd.sync(state.farm.animals);
    garrison = garrisonActors(city, assets, UNIT_IDS.map((unit) => ({ unit, count: state.army.units[unit] })));
    save();
  };
  const view = (): HudView => ({
    placing: placing ? { name: BUILDINGS[placing.type].name, valid: placing.valid } : null,
    battle: battle ? { name: battle.name, attackers: battle.playback.alive('attacker'), defenders: battle.playback.alive('defender'), gateHp: battle.playback.gateHp, gateMax: gateMaxHp(state) } : null,
  });

  const movePlacement = (x: number, y: number) => {
    if (!placing) return;
    const [w, h] = BUILDINGS[placing.type].size;
    placing.x = Math.round(x - w / 2); placing.y = Math.round(y - h / 2);
    placing.valid = canPlace(city, objects, placing.type, placing.x, placing.y);
    hud.update(Date.now(), view());
  };
  const endBattle = () => {
    if (!battle) return;
    battle = null;
    finishRaid(state, Date.now());
    citizens.alarm(null);
    sync(); hud.update(Date.now(), view()); hud.openPanel('report');
  };

  const host: HostActions = {
    zoom: (steps) => renderer.zoomBy(steps),
    changed: sync,
    startPlacement: (type) => { placing = { type, x: 0, y: 0, valid: false }; const centre = renderer.screenToTile(canvas.clientWidth / 2, canvas.clientHeight / 2); movePlacement(centre.x, centre.y); },
    confirmPlacement: () => {
      if (!placing?.valid) return;
      const built = startBuild(state, placing.type, placing.x, placing.y, Date.now());
      if (built) hud.toast(`Bắt đầu xây ${BUILDINGS[built.type].name.toLowerCase()}`);
      placing = null; sync(); hud.update(Date.now(), view());
    },
    cancelPlacement: () => { placing = null; hud.update(Date.now(), view()); },
    startRaid: () => {
      if (battle) return;
      placing = null;
      const template = raidTemplate(state), result = beginRaid(state, Date.now());
      if (!result) return;
      const playback = new BattlePlayback(result, city, assets, state.gateHp, { ram: template.ram, ladders: template.ladders }).bind(grid);
      battle = { playback, name: template.name, endsIn: 1.8 };
      hud.closePanel(); citizens.alarm(housingCapacity(state)); renderer.lookAt(city.gate.x + 3, city.gate.y - 1);
      save();
      if (still) { playback.skip(); endBattle(); } else hud.update(Date.now(), view());
    },
    skipBattle: () => { battle?.playback.skip(); endBattle(); },
  };
  const hud: Hud = new Hud(document.getElementById('hud')!, state, assets, host);
  attachInput(canvas, renderer, (cssX, cssY) => { if (placing) { const t = renderer.screenToTile(cssX, cssY); movePlacement(t.x, t.y); } });
  sync();
  document.getElementById('boot')?.remove();
  if (missed) hud.openPanel('report');

  window.setInterval(() => {
    const now = Date.now();
    tick(state, now);
    sync();
    if (!battle && !placing && raidDue(state, now)) host.startRaid();
    hud.update(now, view());
  }, 1000);
  platform.onPause(save);
  platform.onResume(() => { const now = Date.now(); if (!battle) { const report = settleMissedRaid(state, now); tick(state, now); sync(); if (report) hud.openPanel('report'); } hud.update(now, view()); });
  platform.onBack(() => { if (placing) { placing = null; hud.update(Date.now(), view()); return true; } return hud.closePanel(); });

  let last = performance.now(), time = 0;
  const frame = (now: number) => {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; // the first frame's timestamp can predate `last`
    if (!still) { time += dt; citizens.update(dt); herd.update(dt); }
    if (battle) {
      battle.playback.update(dt);
      if (battle.playback.done && (battle.endsIn -= dt) <= 0) endBattle();
    }
    const actors: Actor[] = [];
    for (const c of citizens.list) if (!c.hidden) actors.push({ x: c.x, y: c.y, draw: (g, px, py) => drawCharacter(g, assets.chars, px, py, { variant: c.variant, dir: c.dir, moving: c.moving, phase: c.phase }) });
    for (const a of herd.list) actors.push({ x: a.x, y: a.y, draw: (g, px, py) => drawAnimal(g, assets.farm.animals, px, py, a.kind, a.moving ? Math.floor(a.phase) & 1 : 0, a.facingLeft) });
    for (const a of battle ? battle.playback.actors() : garrison) actors.push(a);
    const ghost = placing, clock = Date.now();
    if (ghost) {
      const s = assets.sprites[BUILDINGS[ghost.type].sprites[0]];
      actors.push({ x: ghost.x + s.fw, y: ghost.y + s.fh, draw: (g) => { const p = grid.project(ghost.x, ghost.y); g.globalAlpha = 0.65; g.drawImage(s.image, Math.round(p.x + s.ax), Math.round(p.y + s.ay)); g.globalAlpha = 1; } });
    }
    renderer.render(time, actors, (g) => {
      drawCrops(g, grid, assets.farm.crops, state.farm.plots, city.farm.plots, clock);
      if (!ghost) return;
      const [w, h] = BUILDINGS[ghost.type].size, corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([dx, dy]) => grid.project(ghost.x + dx, ghost.y + dy));
      g.beginPath(); corners.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath();
      g.fillStyle = ghost.valid ? 'rgba(143,181,82,.55)' : 'rgba(220,90,52,.55)'; g.fill();
      g.strokeStyle = ghost.valid ? '#fff1b0' : '#1a1420'; g.lineWidth = 1; g.stroke();
    }, battle ? (g) => battle?.playback.overlay(g) : undefined);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

start().catch((error: unknown) => {
  const boot = document.getElementById('boot');
  if (boot) boot.textContent = `Không dựng được thành. Hãy tải lại trang. (${error instanceof Error ? error.message : String(error)})`;
  console.error(error);
});
