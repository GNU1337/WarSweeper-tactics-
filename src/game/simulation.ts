import {
  BATTLE_BUILDINGS,
  BATTLE_UPGRADES,
  CRYPT_STATS,
  ENEMY_STATS,
  getNextBuildingCost,
  MAULER_BASE,
  RELIC_IDS,
  WARRIOR_BASE,
  WORKER_BASE,
} from '../data/catalog';
import {
  AllyUnit,
  BattleState,
  BattleUpgradeId,
  BuildableType,
  BuildingEntity,
  EnemyKind,
  EnemyUnit,
  GridTile,
  MetaState,
  RelicId,
  WeatherType,
} from '../types/game';
import { soundFX } from './audio';
import {
  computeClues,
  computeMasonCostMultiplier,
  countUnexplored,
  getRelicStatBonus,
  isAdjacentToRevealed,
  populateBoardSafely,
  recomputeBorderOwnership,
} from './gridEngine';

function nextId(state: BattleState, prefix: string): string {
  const id = `${prefix}-${state.nextEntitySeq}`;
  state.nextEntitySeq += 1;
  return id;
}

function addFloat(
  state: BattleState,
  x: number,
  y: number,
  text: string,
  color: string
) {
  state.floatingTexts.push({
    id: nextId(state, 'ft'),
    x,
    y,
    text,
    color,
    life: 1.05,
    maxLife: 1.05,
  });
}

function gainSupplies(state: BattleState, amount: number, x?: number, y?: number) {
  const rounded = Math.round(amount);
  if (rounded <= 0) return;
  state.supplies += rounded;
  state.supplyFlashSeq += 1;
  if (x !== undefined && y !== undefined) {
    addFloat(state, x, y - 0.25, `+${rounded}`, '#ffd60a');
  }
}

function getCampLevel(meta: MetaState, id: string): number {
  return meta.campLevels[id] ?? 0;
}

function hasRelic(state: BattleState, id: RelicId): boolean {
  return state.activeRelicIds.includes(id);
}

function getWeatherMultiplier(state: BattleState, meta: MetaState): number {
  const base = 0.5;
  const fetish = hasRelic(state, 'storm_fetish')
    ? getRelicStatBonus(state, meta, 'storm_fetish') / 100
    : 0;
  return base * (1 + fetish);
}

function getWarriorDamageMultiplier(state: BattleState, meta: MetaState): number {
  let mult = 1;
  // Each Barracks adds x1.07 warrior damage (verified from screenshot IMG_0842)
  const barracksCount = state.buildings.filter((b) => b.type === 'barracks').length;
  mult *= Math.pow(1.07, barracksCount);
  // War Forge aura +8%
  const forgeCount = state.buildings.filter((b) => b.type === 'war_forge').length;
  if (forgeCount > 0) mult *= 1.08;
  // War Path relic
  if (hasRelic(state, 'war_path')) {
    mult *= 1 + getRelicStatBonus(state, meta, 'war_path') / 100;
  }
  // Camp Barracks research (+5%/lvl)
  mult *= 1 + getCampLevel(meta, 'barracks') * 0.05;
  return mult;
}

function getWarriorMaxHp(state: BattleState, meta: MetaState): number {
  let hp = WARRIOR_BASE.hp;
  hp *= 1 + getCampLevel(meta, 'barracks') * 0.05;
  if (hasRelic(state, 'highland_clans')) {
    hp *= 1 + getRelicStatBonus(state, meta, 'highland_clans') / 100;
  }
  return Math.round(hp);
}

function getWarriorArmor(state: BattleState, meta: MetaState): number {
  let armor = WARRIOR_BASE.armor;
  if (hasRelic(state, 'iron_shields')) {
    const lv = meta.relics.iron_shields?.level ?? 1;
    armor += 1 + Math.floor((lv - 1) / 2);
  }
  return armor;
}

function spawnAlly(
  state: BattleState,
  meta: MetaState,
  kind: 'worker' | 'warrior' | 'mauler',
  x: number,
  y: number
): AllyUnit {
  const dmgMult = getWarriorDamageMultiplier(state, meta);
  const armorBonus = getWarriorArmor(state, meta);
  if (kind === 'worker') {
    const u: AllyUnit = {
      id: nextId(state, 'wrk'),
      kind: 'worker',
      x,
      y,
      hp: WORKER_BASE.hp,
      maxHp: WORKER_BASE.hp,
      damage: 0,
      armor: 0,
      attackInterval: 1,
      attackTimer: 0,
      speed: WORKER_BASE.speed,
      taskTile: null,
      targetEnemyId: null,
      facing: 1,
      animPhase: Math.random() * 6,
      hitFlash: 0,
    };
    state.allies.push(u);
    return u;
  }
  if (kind === 'mauler') {
    const maxHp = Math.round(MAULER_BASE.hp * (1 + getCampLevel(meta, 'war_forge') * 0.06));
    const u: AllyUnit = {
      id: nextId(state, 'mlr'),
      kind: 'mauler',
      x,
      y,
      hp: maxHp,
      maxHp,
      damage: Number(
        (MAULER_BASE.damage * dmgMult * (1 + getCampLevel(meta, 'war_forge') * 0.06)).toFixed(2)
      ),
      armor: MAULER_BASE.armor + armorBonus + Math.floor(getCampLevel(meta, 'war_forge') / 2),
      attackInterval: MAULER_BASE.attackInterval,
      attackTimer: 0,
      speed: MAULER_BASE.speed,
      taskTile: null,
      targetEnemyId: null,
      facing: 1,
      animPhase: Math.random() * 6,
      hitFlash: 0,
    };
    state.allies.push(u);
    return u;
  }
  const maxHp = getWarriorMaxHp(state, meta);
  const u: AllyUnit = {
    id: nextId(state, 'war'),
    kind: 'warrior',
    x,
    y,
    hp: maxHp,
    maxHp,
    damage: Number((WARRIOR_BASE.damage * dmgMult).toFixed(2)),
    armor: armorBonus,
    attackInterval: WARRIOR_BASE.attackInterval,
    attackTimer: 0,
    speed: WARRIOR_BASE.speed,
    taskTile: null,
    targetEnemyId: null,
    facing: 1,
    animPhase: Math.random() * 6,
    hitFlash: 0,
  };
  state.allies.push(u);
  return u;
}

function spawnEnemy(
  state: BattleState,
  kind: EnemyKind,
  x: number,
  y: number,
  sourceCryptKey?: string
): EnemyUnit {
  const s = ENEMY_STATS[kind];
  const e: EnemyUnit = {
    id: nextId(state, kind),
    kind,
    x,
    y,
    hp: s.hp,
    maxHp: s.hp,
    damage: s.damage,
    armor: s.armor,
    attackInterval: s.attackInterval,
    attackTimer: 0.4,
    speed: s.speed,
    range: s.range,
    breathTimer: kind === 'dragon' ? ENEMY_STATS.dragon.breathInterval : undefined,
    sourceCryptKey,
    facing: -1,
    animPhase: Math.random() * 6,
    hitFlash: 0,
  };
  state.enemies.push(e);
  return e;
}

export function recalcCapsAndBuffs(state: BattleState, meta: MetaState): void {
  const houses = state.buildings.filter((b) => b.type === 'house').length;
  const barracks = state.buildings.filter((b) => b.type === 'barracks').length;
  state.workerCap = 2 + houses;
  state.warriorCap = 5 + houses + barracks + state.upgradeLevels.garrison * 2;
  state.masonCostFactor = computeMasonCostMultiplier(state.activeRelicIds, meta);

  // Sync live warrior stats
  const dmgMult = getWarriorDamageMultiplier(state, meta);
  const armorBonus = getWarriorArmor(state, meta);
  for (const u of state.allies) {
    if (u.kind === 'warrior') {
      u.damage = Number((WARRIOR_BASE.damage * dmgMult).toFixed(2));
      u.armor = armorBonus;
    } else if (u.kind === 'mauler') {
      u.damage = Number(
        (MAULER_BASE.damage * dmgMult * (1 + getCampLevel(meta, 'war_forge') * 0.06)).toFixed(2)
      );
      u.armor = MAULER_BASE.armor + armorBonus + Math.floor(getCampLevel(meta, 'war_forge') / 2);
    }
  }
}

export function placeGreatHall(
  state: BattleState,
  meta: MetaState,
  tx: number,
  ty: number
): boolean {
  if (state.phase !== 'place_hall') return false;
  // Keep hall at least 1 tile from edge so 3x3 fits nicely
  const cx = Math.max(1, Math.min(state.cols - 2, tx));
  const cy = Math.max(1, Math.min(state.rows - 2, ty));
  if (state.grid[cy][cx].terrain === 'water') return false;

  populateBoardSafely(state, cx, cy, meta);

  const hearthMult = hasRelic(state, 'dwarven_hearth')
    ? 1 + getRelicStatBonus(state, meta, 'dwarven_hearth') / 100
    : 1;
  const campHallMult = 1 + getCampLevel(meta, 'great_hall') * 0.06;
  const maxHp = Math.round(360 * hearthMult * campHallMult);

  const hall: BuildingEntity = {
    id: nextId(state, 'hall'),
    type: 'great_hall',
    x: cx,
    y: cy,
    hp: maxHp,
    maxHp,
    armor: 1,
    paidCost: 0,
    autoRecruit: true,
    recruitTimer: 0,
    trainingProgress: 0,
    isTraining: false,
    promoteProgress: 0,
    isPromoting: false,
    incomeTimer: 5,
    attackTimer: 0,
    flashTimer: 0,
    holdsBorder: true,
  };
  state.buildings.push(hall);
  state.grid[cy][cx].buildingId = hall.id;

  // Spawn 2 initial workers
  spawnAlly(state, meta, 'worker', cx - 0.35, cy + 0.55);
  spawnAlly(state, meta, 'worker', cx + 0.45, cy + 0.55);

  // Highland Clans relic grants +1 free starting Warrior
  if (hasRelic(state, 'highland_clans')) {
    spawnAlly(state, meta, 'warrior', cx, cy + 0.85);
  }

  state.hallPlaced = true;
  state.phase = 'playing';
  state.hintText = 'Dig adjacent tiles or build Farms & Barracks';
  recalcCapsAndBuffs(state, meta);
  soundFX.playBuild();
  return true;
}

export function toggleFlagTile(state: BattleState, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= state.cols || y >= state.rows) return false;
  const t = state.grid[y][x];
  if (t.revealed) return false;
  t.flagged = !t.flagged;
  if (t.flagged) {
    t.digQueued = false;
    t.digProgress = 0;
    t.digOrder = undefined;
  }
  soundFX.playFlag();
  return true;
}

export function clearDigQueue(state: BattleState): number {
  let cleared = 0;
  for (const row of state.grid) {
    for (const t of row) {
      if (t.digQueued) {
        t.digQueued = false;
        t.digProgress = 0;
        t.digOrder = undefined;
        cleared += 1;
      }
    }
  }
  for (const a of state.allies) {
    if (a.kind === 'worker') {
      a.taskTile = null;
    }
  }
  if (cleared > 0) {
    soundFX.playFlag();
  }
  return cleared;
}

export function queueDigTile(
  state: BattleState,
  meta: MetaState,
  x: number,
  y: number,
  forceAdd = false
): boolean {
  if (x < 0 || y < 0 || x >= state.cols || y >= state.rows) return false;
  const t = state.grid[y][x];
  if (t.flagged) return false;

  if (!state.nextDigOrder) {
    state.nextDigOrder = 1;
  }

  // Can also click revealed forest/vein to harvest!
  if (t.revealed) {
    if ((t.terrain === 'forest' || t.terrain === 'vein') && !t.poiCleared) {
      if (t.digQueued) {
        if (!forceAdd) {
          t.digQueued = false;
          t.digProgress = 0;
          t.digOrder = undefined;
          soundFX.playFlag();
          return true;
        }
        return false;
      }
      t.digQueued = true;
      t.digProgress = 0;
      t.digOrder = state.nextDigOrder++;
      soundFX.playDig();
      return true;
    }
    return false;
  }

  // Water requires Ferryman or Bridge camp upgrade
  if (t.terrain === 'water' && !hasRelic(state, 'ferryman') && getCampLevel(meta, 'bridge') <= 0) {
    if (!forceAdd) {
      addFloat(state, x, y, 'Need Bridge', '#ff9f1c');
    }
    return false;
  }

  if (t.digQueued) {
    if (forceAdd) return false;
    t.digQueued = false;
    t.digProgress = 0;
    t.digOrder = undefined;
    soundFX.playFlag();
    return true;
  }

  t.digQueued = true;
  t.digOrder = state.nextDigOrder++;
  soundFX.playDig();
  return true;
}

export function placeBuilding(
  state: BattleState,
  meta: MetaState,
  type: BuildableType,
  x: number,
  y: number
): boolean {
  if (x < 0 || y < 0 || x >= state.cols || y >= state.rows) return false;
  const t = state.grid[y][x];
  if (!t.revealed || t.buildingId || t.terrain === 'water' || t.terrain === 'forest' || t.terrain === 'vein') {
    return false;
  }
  if (t.poi === 'crypt' && !t.poiCleared) return false;
  if (t.poi === 'dragon_lair' && !t.poiCleared) return false;

  const cost = getNextBuildingCost(type, state.ownedCounts[type], state.masonCostFactor);
  if (state.supplies < cost) {
    addFloat(state, x, y, `Need ${cost}`, '#ff5555');
    return false;
  }

  const def = BATTLE_BUILDINGS[type];
  const hearthMult = hasRelic(state, 'dwarven_hearth')
    ? 1 + getRelicStatBonus(state, meta, 'dwarven_hearth') / 100
    : 1;
  const campMult =
    type === 'palisade'
      ? 1 + getCampLevel(meta, 'palisade') * 0.2
      : 1 + getCampLevel(meta, type) * 0.06;
  const maxHp = Math.round(def.hp * hearthMult * campMult);

  state.supplies -= cost;
  state.ownedCounts[type] += 1;
  state.lastPaidCosts[type].push(cost);

  const b: BuildingEntity = {
    id: nextId(state, type),
    type,
    x,
    y,
    hp: maxHp,
    maxHp,
    armor: def.armor,
    paidCost: cost,
    autoRecruit: true,
    recruitTimer: WARRIOR_BASE.recruitInterval,
    trainingProgress: 0,
    isTraining: false,
    promoteProgress: 0,
    isPromoting: false,
    incomeTimer: type === 'house' ? 10 : 5,
    workerSpawnTimer: type === 'house' ? 20 : undefined,
    attackTimer: 0.4,
    flashTimer: 0,
    holdsBorder: false,
  };
  state.buildings.push(b);
  t.buildingId = b.id;

  // Expanding territory around newly placed camp buildings (except Palisade walls)
  if (type !== 'palisade') {
    t.territory = true;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < state.cols && ny < state.rows && state.grid[ny][nx].revealed) {
          state.grid[ny][nx].territory = true;
        }
      }
    }
  }

  recalcCapsAndBuffs(state, meta);

  recomputeBorderOwnership(state);
  state.placingType = null;
  state.selectedBuildingId = b.id;
  addFloat(state, x, y - 0.3, `${def.name}!`, '#62d159');
  soundFX.playBuild();
  return true;
}

export function demolishBuilding(
  state: BattleState,
  meta: MetaState,
  buildingId: string
): boolean {
  const idx = state.buildings.findIndex((b) => b.id === buildingId);
  if (idx === -1) return false;
  const b = state.buildings[idx];
  if (b.type === 'great_hall') return false;

  const tile = state.grid[b.y][b.x];
  tile.buildingId = null;
  state.buildings.splice(idx, 1);

  const bType = b.type as BuildableType;
  state.ownedCounts[bType] = Math.max(0, state.ownedCounts[bType] - 1);
  const refund = state.lastPaidCosts[bType].pop() ?? b.paidCost;
  gainSupplies(state, refund, b.x, b.y);

  state.selectedBuildingId = null;
  recalcCapsAndBuffs(state, meta);
  recomputeBorderOwnership(state);
  soundFX.playCoin();
  return true;
}

export function moveBuilding(
  state: BattleState,
  buildingId: string,
  nx: number,
  ny: number
): boolean {
  const b = state.buildings.find((item) => item.id === buildingId);
  if (!b || b.type === 'great_hall' || b.holdsBorder) return false;
  if (nx < 0 || ny < 0 || nx >= state.cols || ny >= state.rows) return false;
  const dest = state.grid[ny][nx];
  if (!dest.revealed || dest.buildingId || dest.terrain === 'water' || dest.terrain === 'forest' || dest.terrain === 'vein') {
    return false;
  }
  const moveCost = BATTLE_BUILDINGS[b.type as BuildableType].moveCost;
  if (state.supplies < moveCost) {
    addFloat(state, nx, ny, `Need ${moveCost}`, '#ff5555');
    return false;
  }

  state.supplies -= moveCost;
  state.grid[b.y][b.x].buildingId = null;
  b.x = nx;
  b.y = ny;
  dest.buildingId = b.id;
  state.movingBuildingId = null;
  recomputeBorderOwnership(state);
  soundFX.playBuild();
  return true;
}

export function buyBattleUpgrade(
  state: BattleState,
  meta: MetaState,
  upgradeId: BattleUpgradeId
): boolean {
  const def = BATTLE_UPGRADES.find((u) => u.id === upgradeId);
  if (!def) return false;
  const cur = state.upgradeLevels[upgradeId];
  if (cur >= def.maxLevel) return false;
  if (state.supplies < def.cost) return false;

  state.supplies -= def.cost;
  state.upgradeLevels[upgradeId] = cur + 1;

  if (upgradeId === 'fortifications') {
    const hall = state.buildings.find((b) => b.type === 'great_hall');
    if (hall) {
      hall.maxHp += 60;
      hall.hp += 60;
      hall.armor += 1;
    }
  }
  recalcCapsAndBuffs(state, meta);
  soundFX.playUpgrade();
  return true;
}

export function toggleAutoRecruit(state: BattleState, buildingId: string): void {
  const b = state.buildings.find((item) => item.id === buildingId);
  if (!b || b.type !== 'barracks') return;
  b.autoRecruit = !b.autoRecruit;
  soundFX.playFlag();
}

export function promoteWarrior(
  state: BattleState,
  meta: MetaState,
  buildingId: string
): boolean {
  const b = state.buildings.find((item) => item.id === buildingId);
  if (!b || b.type !== 'war_forge') return false;
  const warrior = state.allies.find((a) => a.kind === 'warrior');
  if (!warrior) {
    addFloat(state, b.x, b.y, 'Need Warrior', '#ff9f1c');
    return false;
  }
  if (state.supplies < MAULER_BASE.promoteCost) {
    addFloat(state, b.x, b.y, `Need ${MAULER_BASE.promoteCost}`, '#ff5555');
    return false;
  }
  state.supplies -= MAULER_BASE.promoteCost;
  // Convert immediately into heavy Mauler
  state.allies = state.allies.filter((a) => a.id !== warrior.id);
  spawnAlly(state, meta, 'mauler', b.x, b.y + 0.35);
  addFloat(state, b.x, b.y - 0.35, 'Mauler!', '#ff9f1c');
  soundFX.playUpgrade();
  return true;
}

export function rollRelicDraftChoices(state: BattleState): RelicId[] {
  const pool = RELIC_IDS.filter((id) => !state.activeRelicIds.includes(id));
  const source = pool.length >= 3 ? [...pool] : [...RELIC_IDS];
  const picks: RelicId[] = [];
  while (picks.length < 3 && source.length > 0) {
    const idx = Math.floor(Math.random() * source.length);
    picks.push(source.splice(idx, 1)[0]);
  }
  return picks;
}

export function pickRelicReward(
  state: BattleState,
  meta: MetaState,
  relicId: RelicId
): void {
  if (!state.activeRelicIds.includes(relicId)) {
    state.activeRelicIds.push(relicId);
  }
  if (relicId === 'prospecting') {
    for (const row of state.grid) {
      for (const t of row) {
        if (t.terrain === 'vein') t.veinRevealedByRelic = true;
      }
    }
  }
  if (relicId === 'highland_clans') {
    const hall = state.buildings.find((b) => b.type === 'great_hall');
    if (hall) spawnAlly(state, meta, 'warrior', hall.x, hall.y + 0.8);
  }
  if (relicId === 'heavy_purse') {
    gainSupplies(state, 120 + ((meta.relics.heavy_purse?.level ?? 1) - 1) * 60);
  }
  state.rewardChoices = null;
  state.phase = 'playing';
  recalcCapsAndBuffs(state, meta);
  soundFX.playUpgrade();
}

export function rerollRelicReward(state: BattleState): void {
  if (state.rewardRerollCooldown > 0) return;
  state.rewardChoices = rollRelicDraftChoices(state);
  state.rewardRerollCooldown = 20;
  soundFX.playFlag();
}

export function activateTraderBuff(state: BattleState, meta: MetaState): void {
  if (!state.traderAvailable) return;
  const bonusDuration = getCampLevel(meta, 'trading_post') * 6;
  state.traderBuffTimer = 30 + bonusDuration;
  state.traderAvailable = false;
  state.traderCooldown = 75;
  addFloat(state, state.traderTile?.x ?? Math.floor(state.cols / 2), state.traderTile?.y ?? Math.floor(state.rows / 2), 'x2 Boost!', '#ffd60a');
  soundFX.playCoin();
}

function revealTileAndTrigger(
  state: BattleState,
  meta: MetaState,
  tile: GridTile
): void {
  const wasUnrevealed = !tile.revealed;
  tile.revealed = true;
  tile.digQueued = false;
  tile.digProgress = 0;
  tile.digOrder = undefined;

  if (wasUnrevealed) {
    state.newCellsCleared += 1;
    state.shieldsEarned += 5; // Verified: New cell = 5 shields
    gainSupplies(state, 20 + Math.floor(Math.random() * 15), tile.x, tile.y);
  }

  // Expand territory when safe revealed tile borders camp
  if (isAdjacentToRevealed(state, tile.x, tile.y) && tile.terrain !== 'water') {
    tile.territory = true;
  }

  // Handle forest felling
  if (tile.terrain === 'forest' && !wasUnrevealed) {
    let payout = 140;
    if (hasRelic(state, 'philosophers_stone')) {
      payout *= 1 + getRelicStatBonus(state, meta, 'philosophers_stone') / 100;
    }
    tile.terrain = 'grass';
    gainSupplies(state, payout, tile.x, tile.y);
    soundFX.playCoin();
  }

  // Handle gold/crystal vein mining
  if (tile.terrain === 'vein' && !wasUnrevealed) {
    let payout = 220;
    if (hasRelic(state, 'prospecting')) {
      payout *= 1 + getRelicStatBonus(state, meta, 'prospecting') / 100;
    }
    payout *= 1 + getCampLevel(meta, 'gold_smelter') * 0.15;
    tile.terrain = 'dirt';
    tile.poiCleared = true;
    gainSupplies(state, payout, tile.x, tile.y);
    soundFX.playCoin();
  }

  // Trigger POIs
  if (!tile.poiCleared) {
    if (tile.poi === 'grave') {
      tile.poiCleared = true;
      const count = 1 + (Math.random() < 0.35 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        spawnEnemy(state, 'skeleton', tile.x + (i - 0.3) * 0.25, tile.y);
      }
      addFloat(state, tile.x, tile.y - 0.4, 'Grave!', '#69b4ff');
      soundFX.playHit();
    } else if (tile.poi === 'ogre') {
      tile.poiCleared = true;
      spawnEnemy(state, 'ogre', tile.x, tile.y);
      addFloat(state, tile.x, tile.y - 0.4, 'Ogre!', '#ff7b3a');
      soundFX.playDragonWarning();
    } else if (tile.poi === 'villager') {
      tile.poiCleared = true;
      state.villagersFreed += 1;
      gainSupplies(state, 120, tile.x, tile.y);
      addFloat(state, tile.x, tile.y - 0.45, 'Freed!', '#62d159');
      soundFX.playUpgrade();
    } else if (tile.poi === 'chest') {
      tile.poiCleared = true;
      gainSupplies(state, 200, tile.x, tile.y);
      state.rewardChoices = rollRelicDraftChoices(state);
      state.phase = 'paused';
      state.freeRelicDrafts += 1;
      soundFX.playUpgrade();
    } else if (tile.poi === 'trader') {
      tile.poiCleared = true;
      state.traderAvailable = true;
      state.traderTile = { x: tile.x, y: tile.y };
      state.hintText = 'Gnome Traders arrived! Claim x2 Coins & Work';
      soundFX.playCoin();
    } else if (tile.poi === 'dragon_lair' && !state.dragonSpawned) {
      tile.poiCleared = true;
      wakeBoneDragon(state, tile.x, tile.y);
    } else if (tile.poi === 'crypt') {
      addFloat(state, tile.x, tile.y - 0.45, 'Crypt!', '#ff4d4d');
      soundFX.playDragonWarning();
    }
  }

  computeClues(state.grid, state.cols, state.rows);
  state.unexploredCount = countUnexplored(state.grid);
  recomputeBorderOwnership(state);
}

function wakeBoneDragon(state: BattleState, x: number, y: number): void {
  if (state.dragonSpawned || state.dragonSlain) return;
  state.dragonSpawned = true;
  spawnEnemy(state, 'dragon', x, y);
  state.hintText = 'BONE DRAGON AWAKENED! Defend the Great Hall!';
  addFloat(state, x, y - 0.5, 'DRAGON!', '#ff5500');
  soundFX.playDragonWarning();
}

function finalizeVictory(state: BattleState, meta: MetaState): void {
  if (state.phase === 'victory') return;
  state.phase = 'victory';
  const relicDrops: RelicId[] = [];
  const dropCount = state.mission.dungeonKind === 'vaults' ? 2 + (state.mission.dungeonFloor ?? 1) : 1;
  for (let i = 0; i < dropCount; i++) {
    relicDrops.push(RELIC_IDS[Math.floor(Math.random() * RELIC_IDS.length)]);
  }
  state.pendingRewards = {
    elixir: state.mission.rewardElixir + (meta.relics.prospecting.level > 0 ? 10 : 0),
    blueprints: state.mission.rewardBlueprints,
    gems: state.mission.rewardGems,
    relicDrops,
  };
  soundFX.playVictory();
}

function finalizeDefeat(state: BattleState): void {
  if (state.phase === 'defeat') return;
  state.phase = 'defeat';
  state.pendingRewards = null;
  soundFX.playDefeat();
}

function checkObjectives(state: BattleState, meta: MetaState): void {
  const cryptsDone = state.cryptsBroken >= state.cryptsTotal;
  const villagersDone = state.villagersFreed >= state.villagersTotal;
  const dragonDone = !state.mission.hasDragon || state.dragonSlain;

  if (cryptsDone && villagersDone && dragonDone) {
    finalizeVictory(state, meta);
  }
}

export function getFarmYieldMultiplier(
  state: BattleState,
  meta: MetaState,
  x: number,
  y: number
): number {
  let mult = 1;
  const weatherBonus = getWeatherMultiplier(state, meta);
  if (state.weather === 'rain') {
    mult *= 1 + weatherBonus;
  }
  if (state.traderBuffTimer > 0) {
    mult *= 2;
  }
  if (hasRelic(state, 'orchard_stone')) {
    mult *= 1 + getRelicStatBonus(state, meta, 'orchard_stone') / 100;
  }
  // Check Windmill 2-tile aura (+35% base, +1 radius & x1.5 in Wind!)
  const auraRadius = state.weather === 'wind' ? 3 : 2;
  const windmillCampBonus = 1 + getCampLevel(meta, 'windmill') * 0.08;
  const windmillPower = 0.35 * windmillCampBonus * (state.weather === 'wind' ? 1 + weatherBonus : 1);
  let boosted = false;
  for (const b of state.buildings) {
    if (b.type === 'windmill') {
      const dist = Math.max(Math.abs(b.x - x), Math.abs(b.y - y));
      if (dist <= auraRadius) {
        boosted = true;
        break;
      }
    }
  }
  if (boosted) mult *= 1 + windmillPower;
  return mult;
}

export function tickBattle(state: BattleState, meta: MetaState, rawDt: number): void {
  if (state.phase !== 'playing') return;
  const dt = Math.min(rawDt, 0.05) * state.speed;
  state.elapsed += dt;

  if (state.rewardRerollCooldown > 0) {
    state.rewardRerollCooldown = Math.max(0, state.rewardRerollCooldown - dt);
  }

  // Weather cycling (every 55s)
  state.weatherTimer -= dt;
  if (state.weatherTimer <= 0) {
    const order: WeatherType[] = ['sun', 'rain', 'wind'];
    const next = order[(order.indexOf(state.weather) + 1) % order.length];
    state.weather = next;
    state.weatherTimer = 55;
    soundFX.playWeather();
  }

  // Gnome Traders arrival & buff
  if (state.traderBuffTimer > 0) {
    state.traderBuffTimer = Math.max(0, state.traderBuffTimer - dt);
  } else if (!state.traderAvailable) {
    state.traderCooldown -= dt;
    if (state.traderCooldown <= 0) {
      state.traderAvailable = true;
      state.hintText = 'Gnome Traders arrived! Activate x2 Coins & Work';
    }
  }

  // 8-minute Bone Dragon Quest Timer
  if (state.mission.hasDragon && !state.dragonSpawned && !state.dragonSlain) {
    state.dragonTimer = Math.max(0, state.dragonTimer - dt);
    if (state.dragonTimer === 120 || (state.dragonTimer <= 120 && state.dragonTimer > 119.8)) {
      soundFX.playDragonWarning();
    }
    if (state.dragonTimer <= 0) {
      wakeBoneDragon(state, state.cols - 1, Math.floor(state.rows / 2));
    }
  }

  const weatherBonus = getWeatherMultiplier(state, meta);
  const workSpeedMult =
    (1 + state.upgradeLevels.tools * 0.35) *
    (state.weather === 'sun' ? 1 + weatherBonus : 1) *
    (state.traderBuffTimer > 0 ? 2 : 1) *
    (hasRelic(state, 'worker_tools')
      ? 1 + getRelicStatBonus(state, meta, 'worker_tools') / 100
      : 1);

  const hall = state.buildings.find((b) => b.type === 'great_hall');

  // --- Buildings tick ---
  for (const b of state.buildings) {
    if (b.flashTimer > 0) b.flashTimer = Math.max(0, b.flashTimer - dt);

    if (b.type === 'great_hall') {
      b.incomeTimer -= dt;
      if (b.incomeTimer <= 0) {
        b.incomeTimer = 5;
        let inc = 20 * (1 + getCampLevel(meta, 'great_hall') * 0.06);
        if (state.weather === 'rain') inc *= 1 + weatherBonus;
        if (state.traderBuffTimer > 0) inc *= 2;
        if (hasRelic(state, 'pilgrim_bell')) {
          inc *= 1 + getRelicStatBonus(state, meta, 'pilgrim_bell') / 100;
        }
        gainSupplies(state, inc, b.x, b.y);
      }
      // Healing Spring relic aura
      if (hasRelic(state, 'healing_spring') || getCampLevel(meta, 'spirit_totem') > 0) {
        const healRate =
          (hasRelic(state, 'healing_spring')
            ? getRelicStatBonus(state, meta, 'healing_spring')
            : 0) +
          getCampLevel(meta, 'spirit_totem') * 0.8;
        for (const a of state.allies) {
          if (Math.hypot(a.x - b.x, a.y - b.y) <= 2.6 && a.hp < a.maxHp) {
            a.hp = Math.min(a.maxHp, a.hp + healRate * dt);
          }
        }
      }
    } else if (b.type === 'house') {
      b.incomeTimer -= dt;
      if (b.incomeTimer <= 0) {
        b.incomeTimer = 10;
        const inc =
          12 *
          (1 + getCampLevel(meta, 'house') * 0.1) *
          (state.traderBuffTimer > 0 ? 2 : 1);
        gainSupplies(state, inc, b.x, b.y);
      }
      const currentWorkers = state.allies.filter((a) => a.kind === 'worker').length;
      if (b.workerSpawnTimer === undefined) {
        b.workerSpawnTimer = 20;
      }
      if (currentWorkers < state.workerCap) {
        b.workerSpawnTimer -= dt;
        if (b.workerSpawnTimer <= 0) {
          b.workerSpawnTimer = 20;
          spawnAlly(state, meta, 'worker', b.x, b.y + 0.3);
          addFloat(state, b.x, b.y - 0.35, '+Worker!', '#62d159');
          soundFX.playBuild();
        }
      } else {
        b.workerSpawnTimer = 20;
      }
    } else if (b.type === 'wheat_farm' || b.type === 'pig_farm') {
      b.incomeTimer -= dt;
      if (b.incomeTimer <= 0) {
        b.incomeTimer = 5;
        const base =
          b.type === 'wheat_farm'
            ? 30 * (1 + getCampLevel(meta, 'wheat_farm') * 0.08)
            : 65 * (1 + getCampLevel(meta, 'pig_farm') * 0.07);
        const mult = getFarmYieldMultiplier(state, meta, b.x, b.y);
        gainSupplies(state, base * mult, b.x, b.y);
      }
    } else if (b.type === 'barracks') {
      const currentFighters = state.allies.filter((a) => a.kind !== 'worker').length;
      if (b.isTraining) {
        b.trainingProgress += dt;
        if (b.trainingProgress >= WARRIOR_BASE.trainDuration) {
          b.isTraining = false;
          b.trainingProgress = 0;
          spawnAlly(state, meta, 'warrior', b.x, b.y + 0.35);
          soundFX.playBuild();
        }
      } else if (b.autoRecruit && currentFighters < state.warriorCap) {
        b.recruitTimer -= dt;
        if (b.recruitTimer <= 0) {
          if (state.supplies >= WARRIOR_BASE.recruitCost) {
            state.supplies -= WARRIOR_BASE.recruitCost;
            b.isTraining = true;
            b.trainingProgress = 0;
            b.recruitTimer = WARRIOR_BASE.recruitInterval;
          } else {
            b.recruitTimer = 1.5;
          }
        }
      }
    } else if (b.type === 'watch_tower') {
      b.attackTimer -= dt * (state.weather === 'wind' ? 1.3 : 1);
      if (b.attackTimer <= 0 && state.enemies.length > 0) {
        const range =
          3.2 +
          (hasRelic(state, 'mountain_crown') ? 0.4 : 0) +
          getCampLevel(meta, 'watch_tower') * 0.12;
        let closest: EnemyUnit | null = null;
        let bestDist = range;
        for (const e of state.enemies) {
          const d = Math.hypot(e.x - b.x, e.y - b.y);
          if (d <= bestDist) {
            bestDist = d;
            closest = e;
          }
        }
        if (closest) {
          b.attackTimer = 1.1;
          let arrowDmg =
            11 *
            (1 + getCampLevel(meta, 'watch_tower') * 0.06) *
            (hasRelic(state, 'mountain_crown')
              ? 1 + getRelicStatBonus(state, meta, 'mountain_crown') / 100
              : 1);
          const isZap =
            hasRelic(state, 'shaman_staff') &&
            Math.random() * 100 < getRelicStatBonus(state, meta, 'shaman_staff');
          if (isZap) arrowDmg += 8;
          state.projectiles.push({
            id: nextId(state, 'prj'),
            fromX: b.x,
            fromY: b.y - 0.3,
            toX: closest.x,
            toY: closest.y,
            x: b.x,
            y: b.y - 0.3,
            speed: isZap ? 12 : 7.5,
            damage: arrowDmg,
            color: isZap ? '#48bfe3' : '#f5e2c8',
            isEnemy: false,
            isLightning: isZap,
            targetId: closest.id,
          });
          soundFX.playArrow();
        }
      }
    }
  }

  // --- Revealed Crypt Spawners ---
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      const t = state.grid[y][x];
      if (!t.revealed || t.poi !== 'crypt' || t.poiCleared) continue;
      const key = `${x},${y}`;
      const activeFromCrypt = state.enemies.filter((e) => e.sourceCryptKey === key).length;
      if (activeFromCrypt >= CRYPT_STATS.maxActivePerCrypt) continue;

      t.cryptSpawnTimer = (t.cryptSpawnTimer ?? CRYPT_STATS.skeletonInterval) - dt;
      if (t.cryptSpawnTimer <= 0) {
        t.cryptSpawnTimer = CRYPT_STATS.skeletonInterval;
        spawnEnemy(state, 'skeleton', x + (Math.random() - 0.5) * 0.3, y + 0.3, key);
      }
      t.cryptArcherTimer = (t.cryptArcherTimer ?? CRYPT_STATS.archerInterval) - dt;
      if (t.cryptArcherTimer <= 0) {
        t.cryptArcherTimer = CRYPT_STATS.archerInterval;
        spawnEnemy(state, 'archer', x + (Math.random() - 0.5) * 0.3, y - 0.25, key);
      }
    }
  }

  // --- Gather queued tiles list for workers ---
  const queuedTiles: GridTile[] = [];
  for (const row of state.grid) {
    for (const t of row) {
      if (t.digQueued) queuedTiles.push(t);
    }
  }

  // --- Allies AI ---
  for (const u of state.allies) {
    u.animPhase += dt * 7;
    if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);

    if (u.kind === 'worker') {
      // Find reachable task tile
      const isReachable = (qt: GridTile) =>
        qt.revealed || isAdjacentToRevealed(state, qt.x, qt.y);

      let task: GridTile | null = null;
      if (u.taskTile) {
        const cand = state.grid[u.taskTile.y]?.[u.taskTile.x];
        if (cand && cand.digQueued && isReachable(cand)) task = cand;
        else u.taskTile = null;
      }
      if (!task && queuedTiles.length > 0) {
        const reachable = queuedTiles.filter(isReachable);
        if (reachable.length > 0) {
          // FIFO order prioritizing unassigned reachable border tiles first
          const assignedKeys = new Set(
            state.allies
              .filter((a) => a.kind === 'worker' && a.taskTile)
              .map((a) => `${a.taskTile!.x},${a.taskTile!.y}`)
          );
          const free = reachable.filter((qt) => !assignedKeys.has(`${qt.x},${qt.y}`));
          const pool = free.length > 0 ? free : reachable;
          pool.sort((a, b) => (a.digOrder ?? Number.MAX_SAFE_INTEGER) - (b.digOrder ?? Number.MAX_SAFE_INTEGER));
          task = pool[0];
          u.taskTile = { x: task.x, y: task.y };
        }
      }

      if (task) {
        const dx = task.x - u.x;
        const dy = task.y - u.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.45) {
          const step = Math.min(dist, u.speed * dt * (state.weather === 'wind' ? 1.15 : 1));
          u.x += (dx / dist) * step;
          u.y += (dy / dist) * step;
          u.facing = dx >= 0 ? 1 : -1;
        } else {
          task.digProgress += dt * workSpeedMult;
          if (task.digProgress >= task.digDuration) {
            revealTileAndTrigger(state, meta, task);
            u.taskTile = null;
          }
        }
      } else if (hall) {
        // Idle near Great Hall
        const dx = hall.x - u.x;
        const dy = hall.y + 0.55 - u.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.9) {
          u.x += (dx / dist) * u.speed * 0.65 * dt;
          u.y += (dy / dist) * u.speed * 0.65 * dt;
          u.facing = dx >= 0 ? 1 : -1;
        }
      }
      continue;
    }

    // Warrior / Mauler combat AI
    u.attackTimer = Math.max(0, u.attackTimer - dt);
    const moveBoost = state.weather === 'wind' ? 1.2 : 1;

    // 1. Engage closest enemy
    let targetEnemy: EnemyUnit | null = null;
    let bestEnemyDist = Infinity;
    for (const e of state.enemies) {
      const d = Math.hypot(e.x - u.x, e.y - u.y);
      if (d < bestEnemyDist) {
        bestEnemyDist = d;
        targetEnemy = e;
      }
    }

    if (targetEnemy) {
      const dx = targetEnemy.x - u.x;
      const dy = targetEnemy.y - u.y;
      u.facing = dx >= 0 ? 1 : -1;
      if (bestEnemyDist > 0.72) {
        const step = Math.min(bestEnemyDist, u.speed * moveBoost * dt);
        u.x += (dx / bestEnemyDist) * step;
        u.y += (dy / bestEnemyDist) * step;
      } else if (u.attackTimer <= 0) {
        u.attackTimer = u.attackInterval;
        const dealt = Math.max(1, u.damage - targetEnemy.armor);
        targetEnemy.hp -= dealt;
        targetEnemy.hitFlash = 0.14;
        addFloat(state, targetEnemy.x, targetEnemy.y - 0.3, `-${Math.round(dealt)}`, '#ffffff');
        // Bloodstone lifesteal
        if (hasRelic(state, 'bloodstone')) {
          const heal = (dealt * getRelicStatBonus(state, meta, 'bloodstone')) / 100;
          u.hp = Math.min(u.maxHp, u.hp + heal);
        }
        soundFX.playHit();
      }
      continue;
    }

    // 2. Otherwise attack revealed active Crypts
    let targetCrypt: GridTile | null = null;
    let bestCryptDist = Infinity;
    for (const row of state.grid) {
      for (const t of row) {
        if (t.revealed && t.poi === 'crypt' && !t.poiCleared) {
          const d = Math.hypot(t.x - u.x, t.y - u.y);
          if (d < bestCryptDist) {
            bestCryptDist = d;
            targetCrypt = t;
          }
        }
      }
    }

    if (targetCrypt) {
      const dx = targetCrypt.x - u.x;
      const dy = targetCrypt.y - u.y;
      u.facing = dx >= 0 ? 1 : -1;
      if (bestCryptDist > 0.72) {
        const step = Math.min(bestCryptDist, u.speed * moveBoost * dt);
        u.x += (dx / bestCryptDist) * step;
        u.y += (dy / bestCryptDist) * step;
      } else if (u.attackTimer <= 0) {
        u.attackTimer = u.attackInterval;
        const dealt = Math.max(1, u.damage - CRYPT_STATS.armor);
        targetCrypt.cryptHp = (targetCrypt.cryptHp ?? CRYPT_STATS.hp) - dealt;
        addFloat(state, targetCrypt.x, targetCrypt.y - 0.35, `-${Math.round(dealt)}`, '#ffd60a');
        soundFX.playHit();
        if (targetCrypt.cryptHp <= 0) {
          targetCrypt.poiCleared = true;
          state.cryptsBroken += 1;
          state.shieldsEarned += CRYPT_STATS.shields;
          gainSupplies(state, CRYPT_STATS.bounty, targetCrypt.x, targetCrypt.y);
          computeClues(state.grid, state.cols, state.rows);
          soundFX.playUpgrade();
          checkObjectives(state, meta);
        }
      }
      continue;
    }

    // Patrol near Great Hall edge
    if (hall) {
      const patrolX = hall.x + Math.sin(state.elapsed * 0.4 + u.animPhase * 0.05) * 1.1;
      const patrolY = hall.y + 0.9;
      const dx = patrolX - u.x;
      const dy = patrolY - u.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.4) {
        u.x += (dx / d) * u.speed * 0.55 * dt;
        u.y += (dy / d) * u.speed * 0.55 * dt;
        u.facing = dx >= 0 ? 1 : -1;
      }
    }
  }

  // --- Enemies AI ---
  for (const e of state.enemies) {
    e.animPhase += dt * 6;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.attackTimer = Math.max(0, e.attackTimer - dt);

    // Floating Logs slows enemies near water edge
    const gx = Math.max(0, Math.min(state.cols - 1, Math.round(e.x)));
    const gy = Math.max(0, Math.min(state.rows - 1, Math.round(e.y)));
    const nearWater =
      state.grid[gy]?.[gx]?.terrain === 'water' ||
      state.grid[gy]?.[gx + 1]?.terrain === 'water';
    const slowMult =
      hasRelic(state, 'floating_logs') && nearWater
        ? 1 - getRelicStatBonus(state, meta, 'floating_logs') / 100
        : 1;

    // Dragon fire breath AoE
    if (e.kind === 'dragon' && e.breathTimer !== undefined) {
      e.breathTimer -= dt;
      if (e.breathTimer <= 0) {
        const nearby = state.allies
          .filter((a) => Math.hypot(a.x - e.x, a.y - e.y) <= 2.6)
          .slice(0, 3);
        if (nearby.length > 0) {
          e.breathTimer = ENEMY_STATS.dragon.breathInterval;
          for (const target of nearby) {
            const dmg = Math.max(2, ENEMY_STATS.dragon.breathDamage - target.armor);
            target.hp -= dmg;
            target.hitFlash = 0.25;
            addFloat(state, target.x, target.y - 0.35, `-${Math.round(dmg)}`, '#ff5e1a');
          }
          soundFX.playDragonWarning();
        } else {
          e.breathTimer = 0.8;
        }
      }
    }

    // Target closest warrior/mauler or building
    let targetAlly: AllyUnit | null = null;
    let bestAllyDist = Infinity;
    for (const a of state.allies) {
      const weight = a.kind === 'worker' ? 1.8 : 0;
      const d = Math.hypot(a.x - e.x, a.y - e.y) + weight;
      if (d < bestAllyDist) {
        bestAllyDist = d;
        targetAlly = a;
      }
    }

    let targetBld: BuildingEntity | null = null;
    let bestBldDist = Infinity;
    for (const b of state.buildings) {
      const d = Math.hypot(b.x - e.x, b.y - e.y);
      if (d < bestBldDist) {
        bestBldDist = d;
        targetBld = b;
      }
    }

    const useAlly =
      targetAlly && Math.hypot(targetAlly.x - e.x, targetAlly.y - e.y) <= bestBldDist + 0.5;

    if (useAlly && targetAlly) {
      const actualDist = Math.hypot(targetAlly.x - e.x, targetAlly.y - e.y);
      const dx = targetAlly.x - e.x;
      const dy = targetAlly.y - e.y;
      e.facing = dx >= 0 ? 1 : -1;
      if (actualDist > e.range) {
        const step = Math.min(actualDist, e.speed * slowMult * dt);
        e.x += (dx / actualDist) * step;
        e.y += (dy / actualDist) * step;
      } else if (e.attackTimer <= 0) {
        e.attackTimer = e.attackInterval;
        if (e.kind === 'archer') {
          state.projectiles.push({
            id: nextId(state, 'eprj'),
            fromX: e.x,
            fromY: e.y - 0.2,
            toX: targetAlly.x,
            toY: targetAlly.y,
            x: e.x,
            y: e.y - 0.2,
            speed: 6.2,
            damage: e.damage,
            color: '#e5e7eb',
            isEnemy: true,
            targetId: targetAlly.id,
          });
        } else {
          const dealt = Math.max(1, e.damage - targetAlly.armor);
          targetAlly.hp -= dealt;
          targetAlly.hitFlash = 0.14;
          addFloat(state, targetAlly.x, targetAlly.y - 0.3, `-${Math.round(dealt)}`, '#ff4d4d');
        }
      }
    } else if (targetBld) {
      const dx = targetBld.x - e.x;
      const dy = targetBld.y - e.y;
      e.facing = dx >= 0 ? 1 : -1;
      if (bestBldDist > e.range) {
        const step = Math.min(bestBldDist, e.speed * slowMult * dt);
        e.x += (dx / bestBldDist) * step;
        e.y += (dy / bestBldDist) * step;
      } else if (e.attackTimer <= 0) {
        e.attackTimer = e.attackInterval;
        const dealt = Math.max(1, e.damage - targetBld.armor);
        targetBld.hp -= dealt;
        targetBld.flashTimer = 0.16;
        addFloat(state, targetBld.x, targetBld.y - 0.35, `-${Math.round(dealt)}`, '#ff4d4d');
        // Crown of Thorns reflect on Palisade / Great Hall
        if (
          (targetBld.type === 'palisade' || targetBld.type === 'great_hall') &&
          hasRelic(state, 'crown_of_thorns')
        ) {
          const reflect = (dealt * getRelicStatBonus(state, meta, 'crown_of_thorns')) / 100;
          e.hp -= reflect;
          e.hitFlash = 0.1;
        }
      }
    }
  }

  // --- Projectiles ---
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    const dx = p.toX - p.x;
    const dy = p.toY - p.y;
    const d = Math.hypot(dx, dy);
    const step = p.speed * dt;
    if (d <= step || d < 0.18) {
      if (p.isEnemy) {
        const target = state.allies.find((a) => a.id === p.targetId);
        if (target) {
          const dealt = Math.max(1, p.damage - target.armor);
          target.hp -= dealt;
          target.hitFlash = 0.14;
          addFloat(state, target.x, target.y - 0.3, `-${Math.round(dealt)}`, '#ff4d4d');
        }
      } else {
        const target = state.enemies.find((e) => e.id === p.targetId);
        if (target) {
          const dealt = Math.max(1, p.damage - target.armor);
          target.hp -= dealt;
          target.hitFlash = 0.14;
          addFloat(
            state,
            target.x,
            target.y - 0.3,
            `-${Math.round(dealt)}`,
            p.isLightning ? '#48bfe3' : '#fff3b0'
          );
        }
      }
      state.projectiles.splice(i, 1);
    } else {
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
    }
  }

  // --- Resolve deaths ---
  const smugglerMult = hasRelic(state, 'smuggler_purse')
    ? 1 + getRelicStatBonus(state, meta, 'smuggler_purse') / 100
    : 1;
  const huntingMult = 1 + getCampLevel(meta, 'hunting_lodge') * 0.1;

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.hp <= 0) {
      state.enemies.splice(i, 1);
      state.enemyKilledCount += 1;
      const stats = ENEMY_STATS[e.kind];
      gainSupplies(state, stats.bounty * smugglerMult * huntingMult, e.x, e.y);
      if (stats.shields > 0) {
        state.shieldsEarned += stats.shields;
        addFloat(state, e.x, e.y - 0.55, `+${stats.shields}🛡`, '#ff6b6b');
      }
      if (e.kind === 'ogre') state.ogresSlain += 1;
      if (e.kind === 'dragon') {
        state.dragonSlain = true;
        addFloat(state, e.x, e.y - 0.7, 'DRAGON SLAIN!', '#ffd60a');
        soundFX.playVictory();
      }
      checkObjectives(state, meta);
    }
  }

  state.allies = state.allies.filter((a) => a.hp > 0);

  for (let i = state.buildings.length - 1; i >= 0; i--) {
    const b = state.buildings[i];
    if (b.hp <= 0) {
      state.grid[b.y][b.x].buildingId = null;
      state.buildings.splice(i, 1);
      if (b.type === 'great_hall') {
        finalizeDefeat(state);
        return;
      } else {
        const bt = b.type as BuildableType;
        state.ownedCounts[bt] = Math.max(0, state.ownedCounts[bt] - 1);
        state.lastPaidCosts[bt].pop();
        recalcCapsAndBuffs(state, meta);
        recomputeBorderOwnership(state);
      }
    }
  }

  // --- Floating text fade ---
  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const ft = state.floatingTexts[i];
    ft.life -= dt;
    ft.y -= dt * 0.75;
    if (ft.life <= 0) {
      state.floatingTexts.splice(i, 1);
    }
  }
}
