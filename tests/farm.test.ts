import { describe, expect, it } from 'vitest';
import { eggAt, eggSpots } from '../src/world/herd';
import { ANIMALS, CROPS, FARM_LIMITS } from '../src/game/data';
import { buyAnimal, buyBlocker, collectEgg, collectEggs, cropProgress, eggsWaiting, harvestCrop, plantCrop, saleValue, sellAnimal, sellProduce } from '../src/game/farm';
import { createInitialState, tick } from '../src/game/state';

const T0 = new Date(2026, 11, 24, 10, 0, 0).getTime();
const MIN = 60000;
const rich = () => { const s = createInitialState(T0); s.treasury = 5000; s.resources.food = 500; return s; };

describe('farm', () => {
  it('sells animals only through the shop price and respects pen sizes', () => {
    const s = rich();
    expect(buyAnimal(s, 'chicken')).toBe(true);
    expect(s.treasury).toBe(5000 - ANIMALS.chicken.price);
    for (let i = 1; i < FARM_LIMITS.poultry; i++) buyAnimal(s, 'duck');
    expect(buyBlocker(s, 'goose')).toBe('Chuồng gia cầm đã đầy');
    s.treasury = 10;
    expect(buyBlocker(s, 'cow')).toBe('Không đủ vàng');
    expect(buyAnimal(s, 'cow')).toBe(false);
  });

  it('lets poultry lay eggs over time, up to a cap, and collects them into the inventory', () => {
    const s = rich();
    buyAnimal(s, 'chicken');
    tick(s, T0 + 60 * MIN);
    expect(eggsWaiting(s)).toBe(3); // one every 20 minutes
    tick(s, T0 + 8 * 60 * MIN);
    expect(eggsWaiting(s)).toBe(FARM_LIMITS.eggsPerBird);
    expect(collectEggs(s)).toBe(FARM_LIMITS.eggsPerBird);
    expect(s.inventory.egg_chicken).toBe(FARM_LIMITS.eggsPerBird);
    const before = s.treasury;
    expect(sellProduce(s, 'egg_chicken')).toBe(FARM_LIMITS.eggsPerBird * 3);
    expect(s.treasury).toBe(before + FARM_LIMITS.eggsPerBird * 3);
  });

  it('grows livestock and sells it by the kilogram', () => {
    const s = rich();
    buyAnimal(s, 'pig');
    const pig = s.farm.animals[0];
    expect(saleValue(pig)).toBe(20 * 3);
    tick(s, T0 + 5 * 60 * MIN);
    expect(pig.kg).toBeCloseTo(50, 5); // 20 kg + 6 kg/hour × 5
    const before = s.treasury;
    expect(sellAnimal(s, pig.id)).toBe(150);
    expect(s.treasury).toBe(before + 150);
    expect(s.farm.animals).toHaveLength(0);
  });

  it('stalls growth when the food store is empty', () => {
    const s = rich();
    s.resources.food = 0; s.jobs = { fisher: 0, farmer: 0, hunter: 0, lumberjack: 0, mason: 0 }; s.idle = 8;
    buyAnimal(s, 'pig');
    tick(s, T0 + 60 * MIN);
    expect(s.farm.animals[0].kg).toBe(20);
  });

  it('plants, grows and harvests a crop into food', () => {
    const s = rich();
    s.resources.food = 100;
    expect(plantCrop(s, 0, 'cabbage', T0)).toBe(true);
    expect(s.treasury).toBe(5000 - CROPS.cabbage.seedPrice);
    expect(plantCrop(s, 0, 'rice', T0)).toBe(false);
    expect(harvestCrop(s, 0, T0 + 5 * MIN)).toBe(0);
    expect(cropProgress(s.farm.plots[0], T0 + 15 * MIN)).toBe(1);
    expect(harvestCrop(s, 0, T0 + 15 * MIN)).toBe(CROPS.cabbage.food);
    expect(s.resources.food).toBe(100 + CROPS.cabbage.food);
    expect(s.farm.plots[0].crop).toBeNull();
  });

  it('lays eggs out in the pasture, and a tap on one picks up just that egg', () => {
    const s = createInitialState(T0); s.treasury = 1000;
    buyAnimal(s, 'chicken'); buyAnimal(s, 'duck');
    s.farm.animals[0].eggs = 2; s.farm.animals[1].eggs = 1;
    const pasture = { x0: 11, y0: 7, x1: 16, y1: 12 }, spots = eggSpots(s.farm.animals, pasture);
    expect(spots.length).toBe(3);
    expect(spots.every((e) => e.x > 11 && e.x < 16 && e.y > 7 && e.y < 12)).toBe(true);
    expect(eggSpots(s.farm.animals, pasture)).toEqual(spots); // they stay where they are
    expect(eggAt(spots, 30, 30)).toBeNull();
    const hit = eggAt(spots, spots[2].x + 0.2, spots[2].y - 0.2)!;
    expect(hit.animalId).toBe(s.farm.animals[1].id);
    expect(collectEgg(s, hit.animalId)).toBe('egg_duck');
    expect(s.inventory.egg_duck).toBe(1);
    expect(eggsWaiting(s)).toBe(2);
    expect(collectEgg(s, hit.animalId)).toBeNull(); // that bird has none left
  });
});
