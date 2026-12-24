/**
 * Typed access to the game's data. The numbers live in src/data/*.json, which stand in for what the
 * backend will serve; game code imports from here and never reads the JSON directly.
 * All values are first-pass placeholders, to be tuned once the loop is playable.
 */
import animalsJson from '../data/animals.json';
import buildingsJson from '../data/buildings.json';
import constantsJson from '../data/constants.json';
import cropsJson from '../data/crops.json';
import itemsJson from '../data/items.json';
import coloursJson from '../data/colours.json';
import emblemsJson from '../data/emblems.json';
import premiumShopJson from '../data/premium_shop.json';
import jobsJson from '../data/jobs.json';
import landsJson from '../data/lands.json';
import playerJson from '../data/player.json';
import pvpJson from '../data/pvp.json';
import questsJson from '../data/quests.json';
import raidsJson from '../data/raids.json';
import resourcesJson from '../data/resources.json';
import tutorialJson from '../data/tutorial.json';
import unitsJson from '../data/units.json';
import wallsJson from '../data/walls.json';

export type ResourceId = 'food' | 'wood' | 'stone';
export type JobId = 'fisher' | 'farmer' | 'hunter' | 'lumberjack' | 'mason';
export type AnimalKind = 'chicken' | 'duck' | 'goose' | 'pig' | 'goat' | 'cow' | 'buffalo';
export type CropKind = 'rice' | 'corn' | 'cabbage' | 'sweet_potato';
export type BuildingType = 'leader_hall' | 'house' | 'barracks' | 'storehouse' | 'stable' | 'workshop';
export type UnitId = 'militia' | 'spearman' | 'archer' | 'shield' | 'cavalry' | 'siege_tower' | 'cannon';
/** How a unit fights: on foot, with a bow, mounted, or as a siege engine. */
export type UnitKind = 'infantry' | 'ranged' | 'cavalry' | 'tower' | 'cannon';
/** Gold plus any resources. */
export type Cost = Partial<Record<'gold' | ResourceId, number>>;

export const RESOURCES = resourcesJson as Record<ResourceId, { name: string; icon: string; cap: number }>;
export const RESOURCE_IDS = Object.keys(RESOURCES) as ResourceId[];

/** What one citizen in a job yields per minute. */
export const JOBS = jobsJson as Record<JobId, { name: string; place: string; taxPerMin: number; yield: Partial<Record<ResourceId, number>> }>;
export const JOB_IDS = Object.keys(JOBS) as JobId[];

export interface ItemDef { name: string; icon: string; description: string }
export const ITEMS = itemsJson as Record<string, ItemDef>;

export type Reward =
  | { kind: 'gold'; amount: number }
  | { kind: 'resource'; id: ResourceId; amount: number }
  | { kind: 'item'; id: string; amount: number };

export interface QuestDef {
  id: string;
  title: string;
  target: number;
  /** Counter in the daily record, or a live value read from the state. */
  source: { counter: string } | { value: 'treasury' };
  reward: Reward;
}
export const DAILY_QUESTS = questsJson as QuestDef[];

export interface AnimalDef {
  name: string;
  type: 'poultry' | 'livestock';
  price: number;
  /** Food eaten per hour. Without food an animal neither grows nor lays. */
  feedPerHour: number;
  egg?: { item: string; everyMin: number };
  weight?: { startKg: number; maxKg: number; kgPerHour: number; goldPerKg: number };
}
export const ANIMALS = animalsJson as Record<AnimalKind, AnimalDef>;
export const CROPS = cropsJson as Record<CropKind, { name: string; seedPrice: number; growMin: number; food: number }>;

export interface BuildingLevel { cost: Cost; buildSec: number; capacity?: number; queue?: number; capMultiplier?: number; /** What this level gives, when it is not a number. */ note?: string }
export interface BuildingDef {
  name: string;
  description: string;
  /** One sprite per level. */
  sprites: string[];
  /** Optional alternative looks per level, so buildings of one type do not all look alike. */
  variants?: string[][];
  /** Tiles reserved on the grid, wide enough for every level's sprite. */
  size: [number, number];
  max: number;
  levels: BuildingLevel[];
}
export const BUILDINGS = buildingsJson as Record<BuildingType, BuildingDef>;
export const BUILDING_TYPES = Object.keys(BUILDINGS) as BuildingType[];

export interface WallLevel { material: string; cost: Cost; buildSec: number; gateHp: number; /** Share of enemy arrows that still hit a defender behind this wall. */ cover: number }
export const WALLS = wallsJson as WallLevel[];

export interface UnitDef { name: string; kind: UnitKind; gear: string[]; cost: Cost; trainSec: number; hp: number; attack: number; /** Building and level that unlock it. */ building: BuildingType; level: number; /** How many one order trains. Each takes one idle citizen. */ batch: number }
export const UNITS = unitsJson as Record<UnitId, UnitDef>;
export const UNIT_IDS = Object.keys(UNITS) as UnitId[];

export interface RaidLevel { name: string; army: Partial<Record<UnitId, number>>; ram: boolean; ladders: number; loot: { gold: [number, number]; items: Record<string, number> } }
export const RAIDS = raidsJson as unknown as { firstAfterMin: number; postponeOnCampWinMin: number; intervalMin: [number, number]; warnSec: number; lose: { goldShare: number; foodShare: number }; levels: RaidLevel[] };

/** The profile a brand-new player starts from. */
export const NEW_PLAYER = playerJson as {
  cityName: string; shieldHours: number; treasury: number; resources: Record<ResourceId, number>; jobs: Record<JobId, number>; idle: number;
  buildings: Array<{ type: BuildingType; level: number; x: number; y: number }>; army: Partial<Record<UnitId, number>>; inventory: Record<string, number>; colours: Identity;
};

/** The player's banner and uniform. An empty id means not chosen yet. */
export interface Identity { flag: string; uniform: string; emblem: string }

/** A 9×9 picture for the flag: rows separated by |, # is a painted pixel. */
export interface EmblemDef { id: string; name: string; map: string }
export const EMBLEMS = emblemsJson as EmblemDef[];

/** Things sold for Kim ngân, the currency that only comes from top-ups, events and gifts. */
export const PREMIUM_SHOP = premiumShopJson as Array<{ item: string; price: number }>;
export const IDENTITY_TOKEN = 'identity_token';

/** Each step pushes the walls out to this many extra tiles, once the city meets the conditions. */
export interface LandStep { tiles: number; cost: Cost; /** Gold the treasury must hold (the cost is paid out of it). */ treasury: number; hall: number; barracks: number }
export const LANDS = landsJson as LandStep[];

export interface ColourDef { id: string; name: string; hex: string }
export const COLOURS = coloursJson as ColourDef[];
export const colourHex = (id: string): string => (COLOURS.find((c) => c.id === id) ?? COLOURS[0]).hex;

export const CONSTANTS = constantsJson;
/** Rules for attacking other players. The server applies the same numbers. */
export const PVP = pvpJson;
export const TAX_STORE_CAP = CONSTANTS.taxStoreCap;
export const NEWBIE_SHIELD_MS = NEW_PLAYER.shieldHours * 60 * 60 * 1000;
/** Offline progress stops counting after this long. */
export const OFFLINE_CAP_MS = CONSTANTS.offlineCapHours * 60 * 60 * 1000;
export const FARM_LIMITS = CONSTANTS.farm;
export const POULTRY_RESALE = CONSTANTS.farm.poultryResale;
/** Gold paid by the shop for one of each farm product. */
export const SELL_PRICES = CONSTANTS.sellPrices as Record<string, number>;

/** What a tutorial step asks for: a lifetime counter, a number of buildings of a type, or a building's level. */
export type TutorialGoal = { stat: string; target: number } | { count: BuildingType; target: number } | { building: BuildingType; target: number };
export interface TutorialStep { id: string; title: string; hint: string; goal: TutorialGoal; rewards: Reward[]; /** Panel where the step is done. */ panel: string }
export const TUTORIAL = tutorialJson as TutorialStep[];

export function costLabel(cost: Cost): string {
  const parts: string[] = [];
  if (cost.gold) parts.push(`${cost.gold} vàng`);
  for (const id of RESOURCE_IDS) if (cost[id]) parts.push(`${cost[id]} ${RESOURCES[id].name.toLowerCase()}`);
  return parts.join(' · ') || 'Miễn phí';
}

export function rewardLabel(reward: Reward): string {
  if (reward.kind === 'gold') return `${reward.amount} vàng`;
  if (reward.kind === 'resource') return `${reward.amount} ${RESOURCES[reward.id].name.toLowerCase()}`;
  return `${reward.amount} × ${ITEMS[reward.id].name}`;
}
