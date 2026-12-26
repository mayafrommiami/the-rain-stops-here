import { CROPS, RECIPES, WATER_CAN_MAX, WATER_GROWTH_BOOST } from '../content/world.js';
import { weatherAt } from './clock.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export const WATERED_TODAY_REASON = 'This square was watered today. It will drink again tomorrow.';

// The can is sized to the starter bed: one pour per square, four pours, then it
// is dry until it is topped up at the gutter or the rain tank. Everything that
// draws the can (field book water row, tool wheel card, HUD chip) reads this
// one state so the count, the refill hint and the empty state never disagree.
export const CAN_EMPTY_REASON = 'The watering can is empty. Refill it at the gutter or rain tank.';
export const CAN_REFILL_HINT = 'Refill at the gutter or rain tank.';

export function waterCanState(state) {
  const raw = Number(state?.player?.water);
  const water = Number.isFinite(raw) ? Math.max(0, Math.min(WATER_CAN_MAX, Math.trunc(raw))) : 0;
  const empty = water <= 0;
  const full = water >= WATER_CAN_MAX;
  const tone = empty ? 'empty' : water === 1 ? 'low' : full ? 'full' : 'mid';
  const pours = Array.from({ length: WATER_CAN_MAX }, (_, i) => i < water);
  const squares = (n) => `${n} square${n === 1 ? '' : 's'}`;
  return {
    water,
    max: WATER_CAN_MAX,
    squaresLeft: water,
    pours,
    empty,
    full,
    tone,
    count: `${water} of ${WATER_CAN_MAX}`,
    label: empty ? 'Empty' : `${water} of ${WATER_CAN_MAX} pours`,
    short: empty ? 'Empty can' : `${water}/${WATER_CAN_MAX}`,
    // One short line for under the gauge: what the can still covers, or how
    // to fill it again.
    cue: empty
      ? `Empty. ${CAN_REFILL_HINT}`
      : full
        ? `Enough for ${squares(WATER_CAN_MAX)}. One pour a square.`
        : `Enough for ${squares(water)}. Refill at the gutter or tank any time.`,
    title: empty
      ? `Watering can: empty. ${CAN_REFILL_HINT}`
      : `Watering can: ${water} of ${WATER_CAN_MAX} pours, ${squares(water)} left`,
  };
}

export function wateredToday(state, plot) {
  return Boolean(plot && plot.lastWateredDay === state.calendar.day);
}

// One drink per square per day: checks eligibility before spending water.
export function canWaterPlot(state, plot) {
  if (!plot || !plot.unlocked) return { ok: false, reason: 'That square is not part of the bed yet.' };
  if (wateredToday(state, plot)) return { ok: false, reason: WATERED_TODAY_REASON };
  if ((state.player.water || 0) <= 0) return { ok: false, reason: CAN_EMPTY_REASON };
  return { ok: true };
}

// Watering a growing plant gives it a small immediate growth nudge so a drink
// visibly moves it on. If that nudge finishes the crop, announce it ripe the
// same way the minute tick does.
function boostGrowthFromWater(state, plot, events) {
  const plant = plot.plant;
  if (!plant || plant.growth >= 1) return { before: plant?.growth ?? null, after: plant?.growth ?? null };
  const before = plant.growth;
  plant.growth = clamp01(plant.growth + WATER_GROWTH_BOOST);
  if (plant.growth >= 1 && !plant.ripeAnnounced) {
    plant.ripeAnnounced = true;
    plot.state = 'ripe';
    events.push({ type: 'crop_ripe', plotId: plot.id, cropId: plant.cropId });
  }
  return { before, after: plant.growth };
}

function plotById(state, plotId) {
  return state.plots.find((plot) => plot.id === plotId);
}

function addItem(state, id, count = 1) {
  state.inventory.items[id] = Math.max(0, (state.inventory.items[id] || 0) + count);
}

function addIngredient(state, id, count = 1) {
  state.inventory.ingredients[id] = Math.max(0, (state.inventory.ingredients[id] || 0) + count);
  if (state.inventory.ingredients[id] > 0) {
    state.inventory.dryStorage[id] = Math.max(0, (state.inventory.dryStorage[id] || 0) + count);
  }
}

function seedCount(state, cropId) {
  return state.inventory.seeds[cropId] || 0;
}

export function plantSeed(state, plotId, cropId = null) {
  const plot = plotById(state, plotId);
  if (!plot) return { ok: false, reason: 'Unknown garden square.' };
  if (!plot.unlocked) return { ok: false, reason: 'This square has not been opened.' };
  if (plot.plant) return { ok: false, reason: 'Something is already growing here.' };
  const selected = cropId || state.inventory.selectedSeed || Object.keys(state.inventory.seeds).find((id) => seedCount(state, id) > 0);
  if (!selected || !CROPS[selected]) return { ok: false, reason: 'Choose a seed from the dry drawer.' };
  if (seedCount(state, selected) <= 0) return { ok: false, reason: `No ${CROPS[selected].name} seeds remain.` };
  state.inventory.seeds[selected]--;
  let gifted = false;
  if (state.inventory.giftedSeedIds.length > 0 && selected === 'pocket_bean') {
    state.inventory.giftedSeedIds.shift();
    gifted = true;
  }
  plot.plant = {
    cropId: selected,
    plantedAbsoluteMinute: (state.calendar.day - 1) * 1440 + state.calendar.minute,
    plantedActiveSeconds: state.calendar.activeSeconds || 0,
    growth: 0,
    stress: 0,
    cycle: 0,
    cyclesRemaining: CROPS[selected].regrow || 0,
    comfortableHours: 0,
    stressedHours: 0,
    gift: gifted,
    ancestry: null,
    pollinated: false,
    subjectKey: `${selected}:${plot.id}`,
  };
  plot.state = 'growing';
  plot.everSupported = true;
  state.farm.starterPlanted += 1;
  return {
    ok: true,
    plot,
    planted: selected,
    events: [
      { type: 'planted', cropId: selected, plotId, gifted },
      ...(state.plots.filter((p) => p.everSupported).length >= 2 ? [{ type: 'two_fertile_plots' }] : []),
    ],
  };
}

export function waterPlot(state, plotId) {
  const plot = plotById(state, plotId);
  if (!plot) return { ok: false, reason: 'Unknown garden square.' };
  const allowed = canWaterPlot(state, plot);
  if (!allowed.ok) return allowed;
  const before = plot.moisture;
  plot.moisture = clamp01(plot.moisture + 0.34);
  plot.salt = clamp01(plot.salt + 0.01 * (state.plots.indexOf(plot) % 2));
  state.player.water--;
  plot.lastWateredDay = state.calendar.day;
  plot.lastWateredMinute = state.calendar.minute;
  state.commandCounters.pours = (state.commandCounters.pours || 0) + 1;
  const events = [{ type: 'watered', plotId, amount: plot.moisture - before, source: 'can' }];
  const growth = boostGrowthFromWater(state, plot, events);
  plot.care.push({
    type: 'hand_water', day: state.calendar.day, minute: state.calendar.minute,
    before, after: plot.moisture,
    growthBefore: growth.before, growthAfter: growth.after,
  });
  state.farm.rowsWatered += 1;
  if (!state.station.cupTaken) events.push({ type: 'cup_left_at_plant' });
  return { ok: true, remaining: state.player.water, wet: [plotId], plot, events };
}

// Pure row transaction shared by the game and the public production contract.
// The same commandId is idempotent. Backtracking never double-waters a cell.
export function waterRow(input = {}) {
  const water = Number.isFinite(Number(input.water)) ? Math.max(0, Math.trunc(Number(input.water))) : 0;
  const cells = Array.isArray(input.cells) ? input.cells : [];
  if (input.cancelled || water <= 0 || cells.length === 0) {
    return { remaining: water, wet: [] };
  }
  const wet = [];
  const seen = new Set();
  for (const cell of cells) {
    if (seen.has(cell)) continue;
    seen.add(cell);
    if (wet.length >= water) break;
    wet.push(cell);
  }
  return { remaining: water - wet.length, wet };
}

export function applyWaterRow(state, plotIds, commandId = null, cancelled = false) {
  if (commandId && state.receipts[commandId]) return state.receipts[commandId];
  const unique = [];
  const skipped = [];
  const seen = new Set();
  for (const id of plotIds || []) {
    if (seen.has(id)) continue;
    seen.add(id);
    const plot = plotById(state, id);
    if (!plot?.unlocked) continue;
    // Already watered today: skip the square rather than spending a pour on it.
    if (wateredToday(state, plot)) { skipped.push(id); continue; }
    unique.push(id);
  }
  if (cancelled) {
    const result = { remaining: state.player.water, wet: [], cancelled: true };
    if (commandId) state.receipts[commandId] = result;
    return result;
  }
  const wet = [];
  for (const id of unique) {
    if ((state.player.water || 0) <= 0) break;
    const r = waterPlot(state, id);
    if (r.ok) wet.push(id);
  }
  const result = { remaining: state.player.water, wet, skipped };
  if (commandId) state.receipts[commandId] = result;
  return result;
}

export function coolDownWaterRow(state, cells, commandId, cancelled = false, waterOverride = null) {
  if (commandId && state.receipts[commandId]) return state.receipts[commandId];
  const water = waterOverride ?? state.player.water;
  const eligible = [];
  const seen = new Set();
  for (const id of cells || []) {
    if (seen.has(id)) continue;
    seen.add(id);
    const plot = plotById(state, id);
    if (!plot?.unlocked) continue;
    if (wateredToday(state, plot)) continue;
    eligible.push(id);
  }
  const plan = waterRow({ cells: eligible, water, cancelled });
  state.player.water = plan.remaining;
  for (const id of plan.wet) {
    const plot = plotById(state, id);
    if (!plot) continue;
    plot.moisture = clamp01(plot.moisture + 0.34);
    plot.lastWateredDay = state.calendar.day;
    plot.lastWateredMinute = state.calendar.minute;
    boostGrowthFromWater(state, plot, []);
    plot.care.push({ type: 'row_water', day: state.calendar.day, minute: state.calendar.minute });
    state.commandCounters.pours = (state.commandCounters.pours || 0) + 1;
  }
  state.farm.rowsWatered += plan.wet.length;
  if (commandId) state.receipts[commandId] = plan;
  return plan;
}

export function refillCan(state, source = 'gutter') {
  if ((state.player.water || 0) >= WATER_CAN_MAX) return { ok: false, reason: 'The can is already full.' };
  if (source === 'tank' && state.inventory.tank.charge <= 0) return { ok: false, reason: 'The rain tank is empty.' };
  if (source === 'gutter' && !state.station.gutterCleared && !state.station.kettlePiped) {
    return { ok: false, reason: 'The gutter is still choked with leaves.' };
  }
  if (source === 'tank') state.inventory.tank.charge -= 1;
  state.player.water = WATER_CAN_MAX;
  return { ok: true, source, remaining: state.player.water, events: [{ type: 'can_refilled', source }] };
}

export function moistureFit(crop, moisture) {
  const [lo, hi] = crop.water;
  if (moisture >= lo && moisture <= hi) return 1;
  if (moisture < lo) return clamp01(1 - (lo - moisture) / 0.35);
  return clamp01(1 - (moisture - hi) / 0.35);
}

export function lightFactor(preferred, actual) {
  if (preferred === actual) return 1;
  const order = ['shade', 'partial', 'sun'];
  return Math.abs(order.indexOf(preferred) - order.indexOf(actual)) === 1 ? 0.74 : 0.5;
}

export function nightlyNodePercent(state) {
  return 0;
}

export function plotPreview(state, plotId) {
  const plot = plotById(state, plotId);
  if (!plot) return null;
  const crop = plot.plant ? CROPS[plot.plant.cropId] : null;
  const weather = weatherAt(state);
  const rainNextHour = weather.rain || 0;
  const nextMoisture = clamp01(plot.moisture + rainNextHour - 0.019 - (plot.plant ? 0.007 : 0));
  return {
    id: plotId,
    state: plot.plant ? (plot.plant.growth >= 1 ? 'ripe' : 'growing') : 'fallow',
    cropId: plot.plant?.cropId || null,
    cropName: crop?.name || 'Open soil',
    stage: plot.plant ? cropStage(plot.plant) : 'fallow',
    moisture: plot.moisture,
    nextMoisture,
    inBand: crop ? moistureFit(crop, plot.moisture) === 1 : null,
    fit: crop ? moistureFit(crop, plot.moisture) : null,
    growth: plot.plant?.growth || 0,
    stress: plot.plant?.stress || 0,
    nutrients: plot.nutrients,
    salt: plot.salt,
    disease: plot.disease,
    heat: plot.heat,
    wateredToday: wateredToday(state, plot),
    canWater: plot.unlocked && !wateredToday(state, plot) && (state.player.water || 0) > 0,
    care: plot.care.slice(-3),
  };
}

export function cropStage(plant) {
  if (!plant) return 'fallow';
  if (plant.growth >= 1) return 'ripe';
  if (plant.growth >= 0.72) return 'fruiting';
  if (plant.growth >= 0.42) return 'leafed';
  if (plant.growth >= 0.12) return 'sprout';
  return 'seed';
}

function neighborPlots(state, plot) {
  const i = plot.index;
  const result = [];
  if (i % 4 > 0) result.push(state.plots[i - 1]);
  if (i % 4 < 3) result.push(state.plots[i + 1]);
  if (i >= 4) result.push(state.plots[i - 4]);
  if (i < 4) result.push(state.plots[i + 4]);
  return result.filter((p) => p && p.unlocked);
}

export function tickAgronomyMinute(state) {
  const events = [];
  const weather = weatherAt(state);
  const rainPerMinute = (weather.rain || 0) / 60;
  for (const plot of state.plots) {
    if (!plot.unlocked) continue;
    const plant = plot.plant;
    const crop = plant ? CROPS[plant.cropId] : null;
    let m = plot.moisture + rainPerMinute - 0.019 / 60 - (plant ? 0.007 / 60 : 0);
    let nutrientUse = 0;
    let growthDelta = 0;
    if (plant && crop) {
      const isGift = plant.gift && plant.cropId === 'pocket_bean';
      const targetHours = isGift ? 2 : crop.targetHours;
      const fitM = moistureFit(crop, plot.moisture);
      const fitL = lightFactor(crop.light, plot.light);
      const fitN = 0.55 + 0.45 * plot.nutrients;
      const saltFit = plot.salt <= crop.salt ? 1 : Math.max(0.45, 1 - (plot.salt - crop.salt) / Math.max(0.05, 1 - crop.salt) * 0.55);
      const fitS = 1 - 0.4 * plant.stress;
      const productive = Math.max(0.22, fitM * fitL * fitN * saltFit * fitS);
      const comfortable = fitM > 0.88 && plot.nutrients > 0.18;
      if (fitM === 0 && (plot.moisture < crop.water[0] - 0.35 || plot.moisture > crop.water[1] + 0.35)) {
        plant.stress = clamp01(plant.stress + 0.05 / 60);
        plant.stressedHours += 1 / 60;
        if (plant.stressedHours > 4 && !plant.dormantWarned) {
          plant.dormantWarned = true;
          events.push({ type: 'plant_dormant', plotId: plot.id, crop: crop.name });
        }
      } else {
        plant.stress = Math.max(0, plant.stress - 0.08 / 60);
      }
      if (comfortable) plant.comfortableHours += 1 / 60;
      if (plant.growth < 1) {
        growthDelta = productive / targetHours / 60;
        plant.growth = clamp01(plant.growth + growthDelta);
        nutrientUse = growthDelta * (crop.family === 'fungus' || crop.family === 'fungus-bed' ? 0.075 : 0.15);
      }
      if (isGift && !plant.giftRipened) {
        const activeElapsed = (state.calendar.activeSeconds || 0) - (plant.plantedActiveSeconds || 0);
        if (activeElapsed >= 240 && plant.growth < 1) {
          plant.growth = 1;
          plant.giftRipened = true;
          events.push({ type: 'gift_bean_ripen', plotId: plot.id });
        }
      }
      if (plant.growth >= 1 && !plant.ripeAnnounced) {
        plant.ripeAnnounced = true;
        plot.state = 'ripe';
        events.push({ type: 'crop_ripe', plotId: plot.id, cropId: plant.cropId });
        if (plot.moisture > 0.65 && state.farm.rowsWatered > 0) state.farm.fullTankFromRain = state.farm.fullTankFromRain;
      }
    }
    plot.moisture = clamp01(m);
    plot.nutrients = clamp01(plot.nutrients - nutrientUse);
  }
  // Conservative open-boundary diffusion after the growth snapshot.
  const changes = new Array(state.plots.length).fill(0);
  for (const plot of state.plots) {
    if (!plot.unlocked) continue;
    for (const other of neighborPlots(state, plot)) {
      const flow = (plot.moisture - other.moisture) * 0.04 / 60;
      if (flow > 0) {
        changes[plot.index] -= flow;
        changes[other.index] += flow;
      }
    }
  }
  for (const plot of state.plots) {
    if (plot.unlocked) plot.moisture = clamp01(plot.moisture + changes[plot.index]);
  }
  // The tank catches a little real rain when the gutter is cleared. This is a
  // visible catchment, not a free ambient refill; QA can disable it.
  if (state.station.gutterCleared && !state.qa.noAmbientRefill && (weather.rain || 0) > 0.04) {
    const tank = state.inventory.tank;
    tank.charge = Math.min(tank.capacity, tank.charge + (weather.rain / 60) * 1.7);
    tank.fromRain += (weather.rain / 60) * 1.7;
    if (tank.charge >= tank.capacity - 1e-6 && !state.farm.fullTankFromRain) {
      state.farm.fullTankFromRain = true;
      events.push({ type: 'tank_full_from_rain' });
    }
  }
  return events;
}

export function harvestPlot(state, plotId) {
  const plot = plotById(state, plotId);
  if (!plot?.plant) return { ok: false, reason: 'Nothing is growing here yet.' };
  if (plot.plant.growth < 1) return { ok: false, reason: `${CROPS[plot.plant.cropId].name} is not ripe yet.` };
  const cropId = plot.plant.cropId;
  const crop = CROPS[cropId];
  const plant = plot.plant;
  const base = crop.yield;
  const comfortBonus = plant.comfortableHours >= (plant.gift ? 2 : crop.targetHours) * 0.75 ? 1 : 0;
  const pollinatorBonus = plant.pollinated ? 1 : 0;
  const lacePenalty = plot.moisture > 0.5 && plot.disease > 0.65 ? 1 : 0;
  const yieldCount = Math.max(1, base + comfortBonus + pollinatorBonus - lacePenalty);
  addIngredient(state, cropId, yieldCount);
  if (crop.family === 'pulse' && crop.fixNitrogen) plot.nutrients = clamp01(plot.nutrients + crop.fixNitrogen);
  if (plant.cycle >= 2) plot.disease = clamp01(plot.disease + 0.18);
  if (crop.regrow && plant.cyclesRemaining > 0) {
    plot.plant = { ...plant, growth: 0, cycle: plant.cycle + 1, cyclesRemaining: plant.cyclesRemaining - 1, comfortableHours: 0, stressedHours: 0, ripeAnnounced: false, gift: false };
    plot.state = 'growing';
  } else {
    plot.plant = null;
    plot.lastCropId = cropId;
    plot.state = 'fallow';
  }
  if (cropId === 'pocket_bean' && state.inventory.seeds.pocket_bean === 0) state.inventory.seeds.pocket_bean += 1;
  state.farm.totalHarvested += yieldCount;
  state.farm.starterHarvested += 1;
  const dayKey = String(state.calendar.day);
  state.farm.cropsHarvestedToday[dayKey] = [...new Set([...(state.farm.cropsHarvestedToday[dayKey] || []), cropId])];
  const distinctDay = state.farm.cropsHarvestedToday[dayKey].length;
  return {
    ok: true, cropId, yield: yieldCount, comfortBonus, pollinatorBonus, lacePenalty,
    events: [
      { type: 'harvested', cropId, plotId, yield: yieldCount },
      ...(distinctDay >= 4 ? [{ type: 'four_crops_bed' }] : []),
      ...(plant.pollinated ? [{ type: 'pollinator_harvest' }] : []),
      ...(cropId === 'ink_cap' ? [{ type: 'homegrown_ink' }] : []),
      ...(plot.heat && cropId === 'bell_pepper' ? [{ type: 'warm_pepper' }] : []),
      ...(plot.wateredByGravity ? [{ type: 'gravity_watered_plot' }] : []),
    ],
  };
}

export function canCook(state, recipeId) {
  const recipe = RECIPES[recipeId];
  if (!recipe) return { ok: false, reason: 'Unknown recipe.' };
  const inv = state.inventory.ingredients;
  if (recipeId === 'shared_roast') {
    const total = Object.values(inv).reduce((a, b) => a + b, 0);
    const hasStone = (state.inventory.items.hot_stone || 0) > 0 || state.home.utilities.heat;
    if (total < 3) return { ok: false, reason: 'A shared roast needs three produce items.' };
    if (!hasStone) return { ok: false, reason: 'A shared roast needs a hot stone or a working heat station.' };
    return { ok: true, dynamic: true };
  }
  if (recipeId === 'ferry_cakes' && !inv.minnow && !inv.kelp) return { ok: false, reason: 'Needs kelp or a glass minnow.' };
  for (const [id, amount] of Object.entries(recipe.inputs)) {
    if (id === 'kelp_or_minnow' || id === 'produce' || id === 'hot_stone') continue;
    if ((inv[id] || 0) < amount) return { ok: false, reason: `Needs ${amount}× ${CROPS[id]?.name || id}.` };
  }
  return { ok: true };
}

export function cookRecipe(state, recipeId) {
  const check = canCook(state, recipeId);
  if (!check.ok) return check;
  const recipe = RECIPES[recipeId];
  const inv = state.inventory.ingredients;
  if (recipeId === 'shared_roast') {
    const ids = Object.keys(inv).filter((id) => inv[id] > 0).slice(0, 3);
    for (const id of ids) inv[id] = Math.max(0, inv[id] - 1);
  } else if (recipeId === 'ferry_cakes') {
    if (inv.kelp > 0) inv.kelp--; else inv.minnow--;
    inv.tin_potato--;
  } else {
    for (const [id, amount] of Object.entries(recipe.inputs)) inv[id] = Math.max(0, inv[id] - amount);
  }
  state.inventory.meals[recipeId] = (state.inventory.meals[recipeId] || 0) + 1;
  state.skills.cooking.points += 1;
  const learned = !state.station.recipesServed[recipeId];
  state.station.recipesServed[recipeId] = state.station.recipesServed[recipeId] || 0;
  state.skills.cooking.level = state.skills.cooking.points >= 34 ? 3 : state.skills.cooking.points >= 17 ? 2 : 1;
  return {
    ok: true, recipeId, learned,
    events: [
      { type: 'cooked', recipeId },
      ...(recipeId === 'popping_cakes' ? [{ type: 'storm_pea_cooked' }] : []),
      ...(learned ? [{ type: 'recipe_learned', recipeId }] : []),
    ],
  };
}

export function serveMeal(state, recipeId, seats = 1, guestId = null) {
  if ((state.inventory.meals[recipeId] || 0) <= 0) return { ok: false, reason: 'Cook a serving first.' };
  const recipe = RECIPES[recipeId];
  state.inventory.meals[recipeId]--;
  state.station.recipesServed[recipeId] = (state.station.recipesServed[recipeId] || 0) + 1;
  state.station.mealCount += 1;
  state.player.hunger = Math.min(100, state.player.hunger + recipe.hunger);
  if (!state.player.modifier || state.player.modifier.expiresMinute < (state.calendar.day - 1) * 1440 + state.calendar.minute) {
    state.player.modifier = { id: recipe.effect, recipeId, expiresMinute: (state.calendar.day - 1) * 1440 + state.calendar.minute + 240 };
  }
  const events = [{ type: 'meal_served', recipeId, seats, guestId }];
  const servedUnique = Object.values(state.station.recipesServed).filter((n) => n > 0).length;
  if (seats >= 2) {
    state.home.sharedMeals += 1;
    events.push({ type: 'shared_meal_two', recipeId });
  } else {
    state.home.packedMeals += 1;
  }
  if (guestId) {
    const previous = state.station.favoriteGuestMeal[guestId] || 0;
    state.station.favoriteGuestMeal[guestId] = recipeId === state.station.favoriteGuestMeal[guestId + ':last'] ? previous + 1 : 1;
    state.station.favoriteGuestMeal[guestId + ':last'] = recipeId;
    if (state.station.favoriteGuestMeal[guestId] >= 2) events.push({ type: 'same_favourite_twice', guestId, recipeId });
  }
  if (servedUnique >= 6) events.push({ type: 'six_recipes' });
  const dryCount = Object.values(state.inventory.dryStorage).filter((n) => n > 0).length;
  if (dryCount >= 10) events.push({ type: 'ten_dry_ingredients' });
  return { ok: true, recipe, events };
}

export function applyRainToPlant(state, source) {
  if (state.plant.firstCause) {
    state.plant.waterings++;
    return { ok: true, first: false, events: [] };
  }
  state.plant.moisture = 0.72;
  state.plant.open = true;
  state.plant.lampLit = true;
  state.plant.firstCause = source === 'cup' ? 'cup' : 'gutter';
  state.plant.firstSource = source;
  state.plant.day = state.calendar.day;
  state.plant.waterings = 1;
  state.farm.firstWaterSource = state.plant.firstCause;
  return {
    ok: true,
    first: true,
    events: [
      { type: source === 'cup' ? 'cup_first' : 'gutter_first', plantId: state.plant.id, source, day: state.calendar.day },
      { type: 'first_plant_opened', cause: state.plant.firstCause },
    ],
  };
}

export function consumeSeed(state, cropId, amount = 1) {
  if ((state.inventory.seeds[cropId] || 0) < amount) return false;
  state.inventory.seeds[cropId] -= amount;
  return true;
}

export function addSeed(state, cropId, amount = 1) {
  state.inventory.seeds[cropId] = (state.inventory.seeds[cropId] || 0) + amount;
  state.inventory.seedStock[cropId] = (state.inventory.seedStock[cropId] || 0) + amount;
}

export function addItemExport(state, id, count = 1) {
  addItem(state, id, count);
}

export { addIngredient };
