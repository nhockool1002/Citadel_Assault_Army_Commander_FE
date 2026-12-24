import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './ui/hud.css';
import { ApiError, getApi, type BattleClaim } from './api';
import type { PvpAttack } from './api/types';
import { now, syncClock } from './engine/clock';
import { showAuth } from './ui/auth';
import { loadAssets } from './engine/assets';
import { IsoGrid } from './engine/iso';
import { mulberry32 } from './engine/rng';
import { inkFor, stampEmblem, tintReds } from './engine/tint';
import { gateMaxHp, startBuild } from './game/buildings';
import { landTiles } from './game/city';
import { BUILDINGS, EMBLEMS, IDENTITY_TOKEN, ITEMS, UNIT_IDS, UNITS, colourHex, type BuildingType } from './game/data';
import { assaultDue, beginAssault, finishAssault, settleMissedAssault } from './game/expedition';
import { beginRaid, finishRaid, raidDue, raidTemplate, settleMissedRaid } from './game/raid';
import { createInitialState, housingCapacity, tick } from './game/state';
import { getPlatform } from './platform';
import { simulate } from './sim/battle';
import { BattlePlayback, garrisonActors } from './render/battle';
import { gateDoor, Parade, Patrol, patrolSize } from './render/march';
import { drawWork } from './render/work';
import { drawHair, lookOf } from './render/looks';
import { isPlant, plant, PLANTS, type PlantKind } from './game/decor';
import { saying, type Speaker } from './game/sayings';
import { play as sound, setSound, soundOn, unlockSound } from './engine/sound';
import { drawCharacter } from './render/characters';
import { drawAnimal, drawCrops, drawEggs } from './render/farm';
import { collectEgg } from './game/farm';
import { buildGround, drawShadows, type Ground } from './render/ground';
import { attachInput } from './render/input';
import { Renderer, type Actor } from './render/renderer';
import { buildScene, type SceneObject } from './render/scene';
import { Hud, type HudView } from './ui/hud';
import type { HostActions } from './ui/panels';
import { createCamp } from './world/camp';
import { buildWalkGrid, Citizens, findSites } from './world/citizens';
import { createStarterCity, type CityLayout, type Placement } from './world/city';
import { eggAt, eggSpots, Herd } from './world/herd';
import { buildingPlacements, canPlace, plantPlacements } from './world/placement';

/** A map ready to draw: the player's city, or a camp under assault. */
interface Stage { city: CityLayout; grid: IsoGrid; objects: SceneObject[]; ground: Ground }

async function start(): Promise<void> {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const platform = await getPlatform();
  document.documentElement.dataset.platform = platform.name;
  // Everything the server will own goes through the API: who the player is, their city, the world around it.
  const api = getApi(platform.storage), boot = document.getElementById('boot');
  // Timers follow the server's clock; if it cannot be reached the device's clock stands in.
  await api.serverTime().then(syncClock, () => { /* offline: keep the device clock */ });
  let session = await api.resume();
  if (!session) { // nobody signed in on this device: ask before anything else
    if (boot) boot.hidden = true;
    session = await showAuth(api);
    if (boot) boot.hidden = false;
  }
  const player = session;
  const [saved, camps, wallet] = await Promise.all([api.loadCity(player), api.listCamps(player), api.syncWallet(player)]);
  const state = saved ?? createInitialState(now());
  state.kimNgan = wallet.kimNgan; // the server's figure, never the saved one
  /** Set once the player's data has been wiped: nothing may be saved over the clean slate before the reload. */
  let wiped = false;
  const save = () => { if (!wiped) void api.saveCity(player, state); };
  const fail = (error: unknown) => hud.toast(error instanceof ApiError ? error.message : 'Có lỗi xảy ra. Vui lòng thử lại.');
  /** Send a finished battle for checking. The game does not wait for the answer. */
  const submit = (claim: BattleClaim) => { void api.submitBattle(player, claim).then((r) => { if (!r.accepted) console.warn('Máy chủ không công nhận kết quả trận', claim.kind); }).catch(() => { /* offline: the save carries the outcome */ }); };
  const missedRaid = settleMissedRaid(state, now()), missedAssault = settleMissedAssault(state, now());
  tick(state, now()); // catch up on time away

  // Every sprite either map can use: city and camp scenery, all building levels, siege gear.
  const spriteNames = new Set<string>(['battering_ram_y', 'ladder', 'siege_tower_y', 'cannon_sw', 'cannon_ne', 'flag_red']);
  for (const layout of [createStarterCity(1), createCamp(3, 1)]) for (const p of layout.placements) spriteNames.add(p.sprite);
  for (const def of Object.values(BUILDINGS)) for (const s of [...def.sprites, ...(def.variants ?? []).flat()]) spriteNames.add(s);
  spriteNames.delete('flag_player'); // made below, from the red flag
  const assets = await loadAssets([...spriteNames]);
  assets.sprites.flag_player = { ...assets.sprites.flag_red };

  /** Recolour the player's soldiers and flag. The sprites are swapped in place, so nothing needs rebuilding. */
  let colourKey = '';
  const applyColours = async () => {
    const key = `${state.colours.flag}/${state.colours.uniform}/${state.colours.emblem}`;
    if (key === colourKey) return;
    colourKey = key;
    const { chars, sprites } = assets, block = chars.block, flag = sprites.flag_red;
    const flagHex = colourHex(state.colours.flag), emblem = EMBLEMS.find((e) => e.id === state.colours.emblem);
    const [soldiers, banner] = await Promise.all([
      tintReds(chars.image, (24 % chars.cols) * block, Math.floor(24 / chars.cols) * block, block, block, colourHex(state.colours.uniform)),
      tintReds(flag.image, 0, 0, flag.w, flag.h, flagHex, emblem ? (g) => stampEmblem(g, emblem.map, 14, 9, inkFor(flagHex)) : undefined),
    ]);
    if (key !== colourKey) return; // a newer choice is already being applied
    chars.player = soldiers; sprites.flag_player.image = banner;
  };
  await applyColours();

  const stage = (city: CityLayout, extra: Placement[] = []): Stage => {
    const grid = new IsoGrid(city.size), objects = buildScene(grid, [...city.placements, ...extra], assets);
    return { city, grid, objects, ground: buildGround(grid, city, objects) };
  };
  // ----- Home: scenery from the city layout plus buildings from the game state -----
  // The ground is painted once per size of city; buildings come and go on top of it, with their shadows drawn live.
  let scenery: { land: number; city: CityLayout; grid: IsoGrid; ground: Ground } | null = null;
  const buildHome = () => {
    if (!scenery || scenery.land !== state.land) {
      const city = createStarterCity(1, landTiles(state)), grid = new IsoGrid(city.size);
      scenery = { land: state.land, city, grid, ground: buildGround(grid, city, buildScene(grid, city.placements, assets)) };
    }
    const { city, grid, ground } = scenery, objects = buildScene(grid, [...city.placements, ...buildingPlacements(state.buildings), ...plantPlacements(state.decor)], assets);
    const made = { city, grid, ground, objects, built: objects.filter((o) => o.placement.role === 'building') }, walk = buildWalkGrid(made.city, made.objects);
    const sites = findSites(made.city, walk, made.objects.map((o) => ({ x: o.x, y: o.y, fw: o.fw, fh: o.fh, sprite: o.placement.sprite, role: o.placement.role })));
    return { ...made, walk, sites };
  };
  const buildingKey = () => state.buildings.map((b) => `${b.id}:${b.level}:${b.fresh ? 1 : 0}`).join(',') + '|' + state.decor.length;
  /** What is being placed on the map: a building, or a tree from the shop (one tile). */
  type Placeable = BuildingType | PlantKind;
  const sizeOf = (type: Placeable): readonly number[] => (isPlant(type) ? [1, 1] : BUILDINGS[type].size);
  let home = buildHome(), homeKey = buildingKey(), land = state.land;
  /** What is on screen: home, or a camp while an assault plays. */
  let shown: Stage = home;

  // Walkers and animals use their own generators: they are decoration, not game logic.
  let citizens = new Citizens(home.city.size, home.walk, home.sites, assets.chars, mulberry32(99));
  const herd = new Herd(home.city.farm.pasture, mulberry32(7));
  const renderer = new Renderer(canvas, home.grid, home.ground, home.objects);
  renderer.resize();
  renderer.lookAt(21, 21);
  window.addEventListener('resize', () => renderer.resize());

  let garrison: Actor[] = [];
  // Expeditions are shown leaving and coming home through the main gate.
  const parade = new Parade(home.city, assets), patrol = new Patrol(home.city, assets);
  let marching = state.expedition; // an expedition already out when the game opens gets no send-off
  let placing: { type: Placeable; x: number; y: number; valid: boolean } | null = null;
  let battle: { kind: 'raid' | 'assault' | 'pvp'; playback: BattlePlayback; name: string; gateMax: number; endsIn: number } | null = null;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const show = (next: Stage, tileX: number, tileY: number) => { shown = next; renderer.setStage(next.grid, next.ground, next.objects); renderer.lookAt(tileX, tileY); };

  /** Bring everything on screen in line with the game state, then save. */
  const sync = () => {
    if (state.land !== land) { // the walls moved: a new, bigger map
      land = state.land; home = buildHome(); homeKey = buildingKey();
      citizens = new Citizens(home.city.size, home.walk, home.sites, assets.chars, mulberry32(99));
      if (!battle || battle.kind === 'raid') show(home, 21, 21);
    } else if (buildingKey() !== homeKey) {
      const viewingHome = shown === home;
      home = buildHome(); homeKey = buildingKey(); citizens.setWorld(home.walk, home.sites);
      if (viewingHome) { shown = home; renderer.setStage(home.grid, home.ground, home.objects); }
    }
    parade.setCity(home.city); patrol.setCity(home.city);
    if (state.expedition && !marching) { // troops were just sent: muster, open the gate, march out
      parade.depart(state.expedition.squads, colourHex(state.colours.uniform)); sound('march'); window.setTimeout(() => sound('gate'), 2500);
      if (shown === home && !battle) { hud.closePanel(); renderer.lookAt(home.city.gate.x, home.city.gate.y - 3); }
    } else if (!state.expedition && marching?.report) { // they are home: form up outside, gate opens, march in
      const back = UNIT_IDS.filter((u) => (marching!.survivors[u] ?? 0) > 0).map((unit) => ({ unit, count: marching!.survivors[unit]! }));
      if (back.length) { parade.arrive(back, colourHex(state.colours.uniform)); hud.toast('Quân đã về tới cổng thành'); if (shown === home && !battle && !placing) renderer.lookAt(home.city.gate.x, home.city.gate.y + 3); sound('march'); window.setTimeout(() => sound('gate'), 4000); }
    }
    marching = state.expedition;
    void applyColours().then(refreshGarrison);
    citizens.sync(state.jobs, state.idle);
    herd.sync(state.farm.animals);
    refreshGarrison();
    save();
  };
  const refreshGarrison = () => {
    const colour = colourHex(state.colours.uniform);
    garrison = garrisonActors(home.city, assets, UNIT_IDS.map((unit) => ({ unit, count: state.army.units[unit] })), colour);
    // Part of the men on foot walk the rounds inside the walls.
    patrol.set(patrolSize(UNIT_IDS.reduce((n, u) => n + (['infantry', 'ranged'].includes(UNITS[u].kind) ? state.army.units[u] : 0), 0)), colour);
  };
  const view = (): HudView => ({
    placing: placing ? { name: isPlant(placing.type) ? PLANTS[placing.type].name : BUILDINGS[placing.type].name, valid: placing.valid } : null,
    battle: battle ? { name: battle.name, mine: battle.kind === 'raid' ? 'defender' : 'attacker', attackers: battle.playback.alive('attacker'), defenders: battle.playback.alive('defender'), gateHp: battle.playback.gateHp, gateMax: battle.gateMax } : null,
  });

  /** Put the building being placed with its far corner on this tile. */
  const placeAt = (cornerX: number, cornerY: number) => {
    if (!placing || (placing.x === cornerX && placing.y === cornerY)) return;
    placing.x = cornerX; placing.y = cornerY;
    placing.valid = canPlace(home.city, home.objects, sizeOf(placing.type), cornerX, cornerY);
    hud.update(now(), view());
  };
  /** Centre the building being placed on a point of the map. */
  const movePlacement = (x: number, y: number) => {
    if (!placing) return;
    const [w, h] = sizeOf(placing.type);
    placeAt(Math.round(x - w / 2), Math.round(y - h / 2));
  };
  /** The free spot nearest a point, so a new building starts somewhere it can actually stand. */
  const nearestFree = (type: Placeable, x: number, y: number): [number, number] | null => {
    const [w, h] = sizeOf(type), cx = Math.round(x - w / 2), cy = Math.round(y - h / 2);
    for (let r = 0; r <= 16; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++)
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && canPlace(home.city, home.objects, sizeOf(type), cx + dx, cy + dy)) return [cx + dx, cy + dy];
    return null;
  };
  // Dragging the building itself moves it; dragging anywhere else still pans the map.
  let grip: { dx: number; dy: number } | null = null;
  const dragPlacement = {
    grab: (cssX: number, cssY: number) => {
      if (!placing || shown !== home) return false;
      const t = renderer.screenToTile(cssX, cssY), [w, h] = sizeOf(placing.type), slack = 1.2;
      // The sprite stands taller than its footprint, so accept a press on the roof as well (up-screen is towards -x, -y).
      const lift = 2.2, hit = (px: number, py: number) => px >= placing!.x - slack && px <= placing!.x + w + slack && py >= placing!.y - slack && py <= placing!.y + h + slack;
      if (!hit(t.x, t.y) && !hit(t.x + lift, t.y + lift)) return false;
      grip = { dx: t.x - placing.x, dy: t.y - placing.y };
      return true;
    },
    move: (cssX: number, cssY: number) => { if (!grip) return; const t = renderer.screenToTile(cssX, cssY); placeAt(Math.round(t.x - grip.dx), Math.round(t.y - grip.dy)); },
    drop: () => { grip = null; },
  };
  const endBattle = () => {
    if (!battle) return;
    const kind = battle.kind;
    battle = null;
    // A fight with another player was already fought by the server; only bot battles are reported for checking.
    const input = kind === 'raid' ? state.raid.active?.input : kind === 'assault' ? state.expedition?.input : undefined;
    if (input && kind !== 'pvp') { const result = simulate(input); submit({ kind, input, winner: result.winner, ticks: result.ticks, campId: kind === 'assault' ? state.expedition?.camp.id : undefined }); }
    if (kind === 'raid') { finishRaid(state, now()); citizens.alarm(null); }
    else if (kind === 'assault') { finishAssault(state, now()); show(home, 21, 21); }
    else { adoptPvp(); show(home, 21, 21); }
    sync(); hud.update(now(), view()); hud.openPanel('report');
  };
  const play = (next: NonNullable<typeof battle>) => {
    placing = null; battle = next; hud.closePanel(); save();
    if (still) { next.playback.skip(); endBattle(); } else hud.update(now(), view());
  };
  /** The expedition has reached its camp: switch to the camp's map and fight. */
  const startAssault = () => {
    const e = state.expedition, result = battle ? null : beginAssault(state);
    if (!e || !e.input || !result) return;
    const camp = stage(createCamp(e.camp.level, e.input.seed % 997));
    show(camp, camp.city.gate.x + 2, camp.city.gate.y + 1);
    play({ kind: 'assault', name: e.camp.name, gateMax: e.camp.gateHp, endsIn: 1.8,
      playback: new BattlePlayback(result, camp.city, assets, e.camp.gateHp, { playerSide: 'attacker', colour: colourHex(state.colours.uniform), ram: e.input.ram, ladders: e.input.ladders }).bind(camp.grid) });
  };

  /** The server's result of an attack on another player, held until its replay ends. */
  let pvp: PvpAttack | null = null;
  const adoptPvp = () => {
    if (!pvp) return;
    // The server changed this city (losses, loot, trophies, shield): take its copy whole.
    for (const key of Object.keys(state)) delete (state as unknown as Record<string, unknown>)[key];
    Object.assign(state, pvp.state);
    state.lastBattle = 'pvp'; hud.ui.pvpReport = pvp.report; hud.ui.rivals = null; hud.ui.scouts = {}; hud.ui.ranking = null; hud.ui.picks = {};
    pvp = null;
  };
  const beginPlacing = (type: Placeable) => {
    placing = { type, x: NaN, y: NaN, valid: false };
    const centre = renderer.screenToTile(canvas.clientWidth / 2, canvas.clientHeight / 2), free = nearestFree(type, centre.x, centre.y);
    if (free) { placeAt(free[0], free[1]); const [w, h] = sizeOf(type); renderer.lookAt(free[0] + w / 2, free[1] + h / 2); } else movePlacement(centre.x, centre.y);
  };
  // ----- Speech bubbles: tap a soldier or a citizen and they say something -----
  interface Spot { x: number; y: number; z?: number }
  const bubbles: Array<{ el: HTMLElement; who: Spot; until: number }> = [];
  let hopUntil = 0;
  /** Where a point of the map is on screen (the reverse of the renderer's screen-to-tile). */
  const toScreen = (x: number, y: number, lift: number): { x: number; y: number } => {
    const o = renderer.screenToTile(0, 0), a = renderer.screenToTile(100, 0), b = renderer.screenToTile(0, 100);
    const m00 = (a.x - o.x) / 100, m10 = (a.y - o.y) / 100, m01 = (b.x - o.x) / 100, m11 = (b.y - o.y) / 100, det = m00 * m11 - m01 * m10, dx = x - o.x, dy = y - o.y;
    return { x: (m11 * dx - m01 * dy) / det, y: (m00 * dy - m10 * dx) / det - lift * renderer.scale };
  };
  const clearBubbles = () => { for (const b of bubbles.splice(0)) b.el.remove(); };
  const say = (who: Spot, text: string, seconds: number, loud = false) => {
    const el = document.createElement('div'); el.className = loud ? 'bubble shout' : 'bubble'; el.textContent = text; document.body.append(el);
    bubbles.push({ el, who, until: time + seconds });
  };
  const placeBubbles = () => {
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (time > b.until || shown !== home || battle) { b.el.remove(); bubbles.splice(i, 1); continue; }
      const p = toScreen(b.who.x, b.who.y, (b.who.z ?? 0) + 46); b.el.style.left = `${Math.round(p.x)}px`; b.el.style.top = `${Math.round(p.y)}px`;
    }
  };
  /** The soldier or citizen under a tap, if any. */
  const personAt = (cssX: number, cssY: number): { who: Spot; speaker: Speaker } | null => {
    let best: { who: Spot; speaker: Speaker } | null = null, bestD = 26;
    const test = (who: Spot, speaker: Speaker) => { const p = toScreen(who.x, who.y, (who.z ?? 0) + 16), d = Math.hypot(p.x - cssX, p.y - cssY); if (d < bestD) { bestD = d; best = { who, speaker }; } };
    for (const c of citizens.list) if (!c.hidden) test(c, c.job);
    for (const a of garrison) if (a.soldier) test(a, 'soldier');
    for (const a of [...parade.actors(), ...patrol.actors()]) if (a.soldier) test(a, 'soldier');
    return best;
  };
  const host: HostActions = {
    zoom: (steps) => renderer.zoomBy(steps),
    changed: sync,
    startPlacement: (type) => beginPlacing(type),
    startPlanting: (kind) => beginPlacing(kind),
    shout: () => {
      const soldiers = [...garrison, ...parade.actors(), ...patrol.actors()].filter((a) => a.soldier);
      if (!soldiers.length) { hud.toast('Chưa có binh lính nào để hô'); return; }
      unlockSound(); sound('shout'); if (!soundOn()) hud.toast('Âm thanh đang tắt: nhấn nút ♪ để nghe tiếng hô');
      renderer.lookAt(home.city.gate.x, home.city.gate.y + 2);
      // Three shouts on the drum: everyone jumps to attention, and a few voices are written out.
      for (let k = 0; k < 3; k++) window.setTimeout(() => { hopUntil = time + 0.45; clearBubbles(); soldiers.filter((_, i) => i % Math.ceil(soldiers.length / 10) === 0).forEach((a) => say(a, 'Hô!', 0.8, true)); }, 220 + k * 1150);
    },
    toggleSound: () => { unlockSound(); setSound(!soundOn()); hud.toast(soundOn() ? 'Đã bật âm thanh' : 'Đã tắt âm thanh'); },
    confirmPlacement: () => {
      if (!placing?.valid) return;
      if (isPlant(placing.type)) {
        const kind = placing.type;
        if (plant(state, kind, placing.x, placing.y)) hud.toast(`Đã trồng ${PLANTS[kind].name.toLowerCase()}`);
        placing = null; sync(); hud.update(now(), view()); return;
      }
      const built = startBuild(state, placing.type, placing.x, placing.y, now());
      if (built) hud.toast(`Bắt đầu xây ${BUILDINGS[built.type].name.toLowerCase()}`);
      placing = null; sync(); hud.update(now(), view());
    },
    cancelPlacement: () => { placing = null; hud.update(now(), view()); },
    startRaid: () => {
      if (battle) return;
      const template = raidTemplate(state), gateMax = gateMaxHp(state), result = beginRaid(state, now());
      if (!result) return;
      refreshGarrison(); sound('alarm');
      citizens.alarm(housingCapacity(state)); renderer.lookAt(home.city.gate.x + 3, home.city.gate.y - 1);
      play({ kind: 'raid', name: template.name, gateMax, endsIn: 1.8,
        playback: new BattlePlayback(result, home.city, assets, state.gateHp, { playerSide: 'defender', colour: colourHex(state.colours.uniform), ram: template.ram, ladders: template.ladders }).bind(home.grid) });
    },
    skipBattle: () => { battle?.playback.skip(); endBattle(); },
    // Save, sign out, and start over at the sign-in screen.
    logout: () => { void api.saveCity(player, state, true).then(() => api.logout(player)).finally(() => window.location.reload()); },
    // Kim ngân and the banner belong to the server: ask it, then show what it answered.
    buyPremium: (item) => api.buyPremiumItem(player, item).then((r) => {
      state.kimNgan = r.kimNgan; state.inventory[r.item] = r.owned;
      hud.toast(`Đã mua 1 ${ITEMS[r.item]?.name ?? r.item}`); sync(); hud.update(now(), view());
    }, fail),
    chooseIdentity: (pick) => api.setIdentity(player, pick).then((r) => {
      state.colours = { ...r.colours }; state.identityLocked = r.identityLocked; state.inventory[IDENTITY_TOKEN] = r.tokensLeft;
      hud.toast('Cờ và quân phục của thành đã định'); sync(); hud.update(now(), view());
      return true;
    }, (error: unknown) => { fail(error); return false; }),
    loadRivals: () => { void api.listRivals(player).then((list) => { hud.ui.rivals = list; hud.update(now(), view()); }, fail); },
    scout: (id) => { void api.scoutPlayer(player, id).then((report) => { hud.ui.scouts[id] = report; hud.update(now(), view()); }, fail); },
    loadRanking: () => { void api.ranking(player).then((ranking) => { hud.ui.ranking = ranking; hud.update(now(), view()); }, fail); },
    attackPlayer: (id, picks) => {
      if (battle || pvp) return;
      // The server fights from its own copy of this city, so that copy must be current first.
      void api.saveCity(player, state, true).then(() => api.attackPlayer(player, id, picks)).then((answer) => {
        pvp = answer;
        const result = simulate(answer.input), camp = stage(createCamp(Math.max(1, Math.min(3, answer.rivalLevel)), answer.input.seed % 997));
        show(camp, camp.city.gate.x + 2, camp.city.gate.y + 1);
        play({ kind: 'pvp', name: `thành ${answer.report.rivalName}`, gateMax: Math.max(1, answer.input.gateHp), endsIn: 1.8,
          playback: new BattlePlayback(result, camp.city, assets, answer.input.gateHp, { playerSide: 'attacker', colour: colourHex(state.colours.uniform), ram: answer.input.ram, ladders: answer.input.ladders }).bind(camp.grid) });
      }, fail);
    },
    showFarm: () => { if (shown === home) { const p = home.city.farm.pasture; renderer.lookAt((p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2); } },
    resetPlayer: () => { wiped = true; void api.resetPlayer(player).then(() => window.location.reload(), (error: unknown) => { wiped = false; fail(error); }); },
    refreshWallet: () => { void api.syncWallet(player).then((w) => { state.kimNgan = w.kimNgan; for (const gift of w.claimed) hud.toast(`Nhận ${gift.kimNgan} Kim ngân: ${gift.reason}`); hud.update(now(), view()); }, () => { /* shown figure stays */ }); },
  };
  const hud: Hud = new Hud(document.getElementById('hud')!, state, assets, host, camps, player.account);
  attachInput(canvas, renderer, (cssX, cssY) => {
    const t = renderer.screenToTile(cssX, cssY);
    if (placing) { movePlacement(t.x, t.y); return; }
    if (battle || shown !== home) return;
    const person = personAt(cssX, cssY);
    if (person) { clearBubbles(); say(person.who, saying(person.speaker), 3.6); sound('tap'); return; }
    // An egg in the pasture: one tap picks up one egg.
    const egg = eggAt(eggSpots(state.farm.animals, home.city.farm.pasture), t.x, t.y), item = egg ? collectEgg(state, egg.animalId) : null;
    if (item) { hud.toast(`+1 ${ITEMS[item]?.name ?? 'trứng'}`); save(); hud.update(now(), view()); }
  }, dragPlacement);
  sync();
  // Browsers allow sound only once the player has touched the page.
  for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, unlockSound, { passive: true });
  document.getElementById('boot')?.remove();
  if (missedRaid || missedAssault) hud.openPanel('report');
  for (const gift of wallet.claimed) hud.toast(`Nhận ${gift.kimNgan} Kim ngân: ${gift.reason}`);

  window.setInterval(() => {
    const at = now();
    tick(state, at);
    sync();
    // Bots come to the player; the player's own expedition fights when it arrives. One battle at a time.
    if (!battle && !placing) { if (raidDue(state, at)) host.startRaid(); else if (assaultDue(state, at)) startAssault(); }
    hud.update(at, view());
  }, 1000);
  platform.onPause(() => { if (!wiped) void api.saveCity(player, state, true); });
  // Played on another device since this one loaded: this copy is stale, so start again from the server's.
  api.onCityConflict(() => { hud.toast('Thành đã được chơi ở thiết bị khác. Đang tải lại…'); window.setTimeout(() => window.location.reload(), 1800); });
  platform.onResume(() => {
    const at = now();
    if (!battle) { const raid = settleMissedRaid(state, at), assault = settleMissedAssault(state, at); tick(state, at); sync(); if (raid || assault) hud.openPanel('report'); }
    hud.update(at, view());
  });
  platform.onBack(() => { if (placing) { placing = null; hud.update(now(), view()); return true; } return hud.closePanel(); });

  let last = performance.now(), time = 0;
  const frame = (stamp: number) => {
    const dt = Math.max(0, Math.min(0.05, (stamp - last) / 1000)); last = stamp; // the first frame's timestamp can predate `last`
    const atHome = shown === home;
    if (!still) { time += dt; if (atHome) { citizens.update(dt); herd.update(dt); } }
    if (battle) {
      battle.playback.update(dt);
      if (battle.playback.done && (battle.endsIn -= dt) <= 0) endBattle();
    }
    const actors: Actor[] = [];
    if (atHome) {
      for (const c of citizens.list) if (!c.hidden) actors.push({ x: c.x, y: c.y, draw: (g, px, py) => { const look = lookOf(assets.chars, c); drawCharacter(g, assets.chars, px, py, { variant: c.variant, dir: c.dir, moving: c.moving, phase: c.phase, sheet: look.sheet }); drawHair(g, px, py, look, c.dir); drawWork(g, px, py, c); } });
      for (const a of herd.list) actors.push({ x: a.x, y: a.y, draw: (g, px, py) => drawAnimal(g, assets.farm.animals, px, py, a.kind, a.moving ? Math.floor(a.phase) & 1 : 0, a.facingLeft) });
    }
    const hop = time < hopUntil ? 4 : 0;
    if (battle) { for (const a of battle.playback.actors()) actors.push(a); if (!still && Math.random() < dt * 2.2 && !battle.playback.done) sound('clash'); }
    else for (const a of garrison) actors.push(hop && a.soldier ? { ...a, draw: (g, px, py) => a.draw(g, px, py - hop) } : a);
    if (!still) { parade.update(dt); patrol.update(dt); }
    if (atHome) for (const a of parade.actors()) actors.push(a);
    const watch = atHome && !battle ? patrol.actors() : [];
    for (const a of watch) actors.push(a);
    // The gate stands shut unless troops are passing, or attackers have broken it down.
    const door = gateDoor(shown.city, shown.grid, assets, battle ? (battle.playback.breached ? 1 : 0) : atHome ? parade.door : 0);
    if (door) actors.push(door);
    const ghost = atHome ? placing : null, drawnAt = now(), grid = shown.grid;
    if (ghost) {
      const tree = isPlant(ghost.type), s = assets.sprites[tree ? ghost.type : BUILDINGS[ghost.type as BuildingType].sprites[0]], inset = tree ? 0.3 : 0;
      actors.push({ x: ghost.x + inset + s.fw, y: ghost.y + inset + s.fh, draw: (g) => { const p = grid.project(ghost.x + inset, ghost.y + inset); g.globalAlpha = 0.65; g.drawImage(s.image, Math.round(p.x + s.ax), Math.round(p.y + s.ay)); g.globalAlpha = 1; } });
    }
    renderer.render(time, actors, (g) => {
      if (!atHome) return;
      drawShadows(g, grid, home.built);
      drawCrops(g, grid, assets.farm.crops, state.farm.plots, home.city.farm.plots, drawnAt);
      drawEggs(g, grid, eggSpots(state.farm.animals, home.city.farm.pasture), time);
      if (!ghost) return;
      const [w, h] = sizeOf(ghost.type), corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([dx, dy]) => grid.project(ghost.x + dx, ghost.y + dy));
      g.beginPath(); corners.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath();
      g.fillStyle = ghost.valid ? 'rgba(143,181,82,.55)' : 'rgba(220,90,52,.55)'; g.fill();
      g.strokeStyle = ghost.valid ? '#fff1b0' : '#1a1420'; g.lineWidth = 1; g.stroke();
    }, battle ? (g) => battle?.playback.overlay(g) : undefined);
    placeBubbles();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

start().catch((error: unknown) => {
  const boot = document.getElementById('boot');
  if (boot) boot.textContent = `Không dựng được thành. Hãy tải lại trang. (${error instanceof Error ? error.message : String(error)})`;
  console.error(error);
});
