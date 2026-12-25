import {
  CRYPT_STATS,
  COST_MULTIPLIER_BASE,
  RELIC_DEFS,
} from '../data/catalog';
import {
  BattleState,
  BuildableType,
  GridTile,
  MetaState,
  MissionDef,
  RelicId,
} from '../types/game';

function randInt(max: number): number {
  return Math.floor(Math.random() * max);
}

export function getRelicLevelInBattle(
  state: BattleState,
  meta: MetaState,
  id: RelicId
): number {
  if (!state.activeRelicIds.includes(id)) return 0;
  return Math.max(1, meta.relics[id]?.level ?? 1);
}

export function computeMasonCostMultiplier(
  activeRelicIds: RelicId[],
  meta: MetaState
): number {
  if (!activeRelicIds.includes('mason_glove')) return COST_MULTIPLIER_BASE;
  const lv = meta.relics.mason_glove?.level ?? 1;
  const reduction = 0.02 + (lv - 1) * 0.01;
  return Math.max(1.15, COST_MULTIPLIER_BASE - reduction);
}

export function createBlankGrid(cols: number, rows: number, hasWaterEdge: boolean): GridTile[][] {
  const grid: GridTile[][] = [];
  for (let y = 0; y < rows; y++) {
    const row: GridTile[] = [];
    for (let x = 0; x < cols; x++) {
      // Right-edge shoreline matching screenshots
      const isWater =
        hasWaterEdge &&
        x === cols - 1 &&
        y >= 1 &&
        y <= rows - 2 &&
        !(y === 1 && Math.random() > 0.5);
      row.push({
        x,
        y,
        revealed: false,
        flagged: false,
        terrain: isWater ? 'water' : Math.random() < 0.68 ? 'grass' : 'dirt',
        poi: 'none',
        poiCleared: false,
        clues: { blue: 0, red: 0, yellow: 0, burning: 0 },
        territory: false,
        digQueued: false,
        digProgress: 0,
        digDuration: 2.2,
        buildingId: null,
        veinRevealedByRelic: false,
      });
    }
    grid.push(row);
  }
  return grid;
}

export function computeClues(grid: GridTile[][], cols: number, rows: number): void {
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let blue = 0;
      let red = 0;
      let yellow = 0;
      let burning = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const n = grid[ny][nx];
          if (!n.poiCleared) {
            if (n.poi === 'grave' || n.poi === 'ogre') blue++;
            if (n.poi === 'crypt') red++;
            if (
              n.poi === 'chest' ||
              n.poi === 'villager' ||
              n.poi === 'trader' ||
              n.terrain === 'vein'
            ) {
              yellow++;
            }
            if (n.poi === 'dragon_lair') burning++;
          }
        }
      }
      grid[y][x].clues = { blue, red, yellow, burning };
    }
  }
}

export function countUnexplored(grid: GridTile[][]): number {
  let count = 0;
  for (const row of grid) {
    for (const tile of row) {
      if (!tile.revealed) count++;
    }
  }
  return count;
}

export function createInitialBattleState(mission: MissionDef, meta: MetaState): BattleState {
  const activeRelicIds = [...meta.equippedRelicIds];
  const heavyPurseLv = activeRelicIds.includes('heavy_purse')
    ? meta.relics.heavy_purse?.level ?? 1
    : 0;
  const startingBonus = heavyPurseLv > 0 ? 120 + (heavyPurseLv - 1) * 60 : 0;

  const zeroCounts: Record<BuildableType, number> = {
    palisade: 0,
    house: 0,
    wheat_farm: 0,
    watch_tower: 0,
    pig_farm: 0,
    barracks: 0,
    windmill: 0,
    war_forge: 0,
  };

  const emptyPaid: Record<BuildableType, number[]> = {
    palisade: [],
    house: [],
    wheat_farm: [],
    watch_tower: [],
    pig_farm: [],
    barracks: [],
    windmill: [],
    war_forge: [],
  };

  const grid = createBlankGrid(mission.cols, mission.rows, mission.hasWaterEdge);

  return {
    mission,
    phase: 'place_hall',
    speed: 1,
    elapsed: 0,
    cols: mission.cols,
    rows: mission.rows,
    grid,
    buildings: [],
    allies: [],
    enemies: [],
    projectiles: [],
    floatingTexts: [],
    supplies: mission.startingSupplies + startingBonus,
    supplyFlashSeq: 0,
    unexploredCount: mission.cols * mission.rows,
    workerCap: 2,
    warriorCap: 5,
    ownedCounts: zeroCounts,
    lastPaidCosts: emptyPaid,
    upgradeLevels: {
      tools: 0,
      garrison: 0,
      fortifications: 0,
    },
    activeRelicIds,
    weather: 'sun',
    weatherTimer: 55,
    traderAvailable: false,
    traderCooldown: 38,
    traderBuffTimer: 0,
    traderTile: null,
    dragonTimer: mission.hasDragon ? mission.dragonTimerSeconds : 0,
    dragonSpawned: false,
    dragonSlain: false,
    cryptsBroken: 0,
    cryptsTotal: mission.crypts,
    villagersFreed: 0,
    villagersTotal: mission.villagers,
    ogresSlain: 0,
    shieldsEarned: 0,
    newCellsCleared: 0,
    rewardChoices: null,
    rewardRerollCooldown: 0,
    hintText: 'Tap any dry tile to raise the Great Hall',
    selectedBuildingId: null,
    placingType: null,
    movingBuildingId: null,
    pendingRewards: null,
    enemyKilledCount: 0,
    freeRelicDrafts: 0,
    hallPlaced: false,
    masonCostFactor: computeMasonCostMultiplier(activeRelicIds, meta),
    nextEntitySeq: 1,
    nextDigOrder: 1,
  };
}

export function populateBoardSafely(
  state: BattleState,
  hallX: number,
  hallY: number,
  meta: MetaState
): void {
  const { cols, rows, grid, mission } = state;

  // Define safe zone around the Great Hall (3x3 guaranteed dry & clean)
  const isSafeZone = (x: number, y: number) =>
    Math.abs(x - hallX) <= 1 && Math.abs(y - hallY) <= 1;

  const isNearHall = (x: number, y: number) =>
    Math.abs(x - hallX) <= 2 && Math.abs(y - hallY) <= 2;

  // Ensure safe zone tiles are dry grass/dirt
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = hallX + dx;
      const ny = hallY + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const t = grid[ny][nx];
      t.terrain = Math.abs(dx) === 0 || dy === 0 ? 'dirt' : 'grass';
      t.poi = 'none';
      t.revealed = true;
      t.territory = true;
      t.digQueued = false;
      t.digProgress = 0;
    }
  }

  // Helper to collect candidate dry tiles
  const getCandidates = (filter: (t: GridTile) => boolean): GridTile[] => {
    const out: GridTile[] = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const t = grid[y][x];
        if (t.terrain !== 'water' && !isSafeZone(x, y) && t.poi === 'none' && filter(t)) {
          out.push(t);
        }
      }
    }
    return out;
  };

  const pickRandom = (arr: GridTile[]): GridTile | null => {
    if (arr.length === 0) return null;
    return arr.splice(randInt(arr.length), 1)[0];
  };

  // Place Gnome Traders wagon right near starting border (visible clue!)
  const traderCandidates = getCandidates(
    (t) => Math.abs(t.x - hallX) <= 2 && Math.abs(t.y - hallY) <= 2 && !t.revealed
  );
  const traderTile = pickRandom(traderCandidates);
  if (traderTile) {
    traderTile.poi = 'trader';
    traderTile.terrain = 'dirt';
    state.traderTile = { x: traderTile.x, y: traderTile.y };
  }

  // Place Crypts away from immediate 3x3 start
  const cryptCandidates = getCandidates((t) => !isNearHall(t.x, t.y));
  for (let i = 0; i < mission.crypts; i++) {
    const c = pickRandom(cryptCandidates);
    if (!c) break;
    c.poi = 'crypt';
    c.terrain = 'dirt';
    c.cryptHp = CRYPT_STATS.hp;
    c.cryptMaxHp = CRYPT_STATS.hp;
    c.cryptSpawnTimer = CRYPT_STATS.skeletonInterval;
    c.cryptArcherTimer = CRYPT_STATS.archerInterval;
  }

  // Place Bone Dragon lair furthest from Great Hall
  if (mission.hasDragon) {
    const farCandidates = getCandidates(
      (t) => Math.hypot(t.x - hallX, t.y - hallY) >= Math.max(4, Math.min(cols, rows) * 0.42)
    );
    const lair = pickRandom(farCandidates) ?? pickRandom(getCandidates((t) => !isNearHall(t.x, t.y)));
    if (lair) {
      lair.poi = 'dragon_lair';
      lair.terrain = 'dirt';
    }
  }

  // Place Ogres
  const ogreCandidates = getCandidates((t) => !isNearHall(t.x, t.y));
  for (let i = 0; i < mission.ogres; i++) {
    const o = pickRandom(ogreCandidates);
    if (!o) break;
    o.poi = 'ogre';
    o.terrain = 'dirt';
  }

  // Place Villagers (spread in outer ring)
  const villagerCandidates = getCandidates((t) => !isNearHall(t.x, t.y));
  for (let i = 0; i < mission.villagers; i++) {
    const v = pickRandom(villagerCandidates);
    if (!v) break;
    v.poi = 'villager';
    v.terrain = 'grass';
  }

  // Place Treasure Chests (at least 1 fairly reachable so players experience Relic drafts!)
  const nearChestCandidates = getCandidates(
    (t) => Math.hypot(t.x - hallX, t.y - hallY) <= 3.6
  );
  if (mission.chests > 0) {
    const firstChest = pickRandom(nearChestCandidates);
    if (firstChest) {
      firstChest.poi = 'chest';
      firstChest.terrain = 'grass';
    }
  }
  const restChestCandidates = getCandidates(() => true);
  for (let i = 1; i < mission.chests; i++) {
    const ch = pickRandom(restChestCandidates);
    if (!ch) break;
    ch.poi = 'chest';
    ch.terrain = 'grass';
  }

  // Place Graves
  const graveCandidates = getCandidates(
    (t) => !(Math.abs(t.x - hallX) <= 1 && Math.abs(t.y - hallY) <= 1)
  );
  for (let i = 0; i < mission.graves; i++) {
    const g = pickRandom(graveCandidates);
    if (!g) break;
    g.poi = 'grave';
    g.terrain = 'grass';
  }

  // Place Pine Trees on empty dry tiles
  const treeCandidates = getCandidates((t) => t.poi === 'none' && t.terrain !== 'vein');
  for (let i = 0; i < mission.trees; i++) {
    const tr = pickRandom(treeCandidates);
    if (!tr) break;
    tr.terrain = 'forest';
  }

  // Place Gold/Crystal Veins
  const hasProspecting = state.activeRelicIds.includes('prospecting');
  const veinCandidates = getCandidates((t) => t.poi === 'none' && t.terrain !== 'forest');
  for (let i = 0; i < mission.veins; i++) {
    const vn = pickRandom(veinCandidates);
    if (!vn) break;
    vn.terrain = 'vein';
    if (hasProspecting) {
      vn.veinRevealedByRelic = true;
    }
  }

  // Set realistic dig durations matching screenshot timers
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const t = grid[y][x];
      if (t.terrain === 'forest') {
        t.digDuration = 10.2;
      } else if (t.terrain === 'vein') {
        t.digDuration = 6.0;
      } else if (t.terrain === 'water') {
        t.digDuration = 4.2;
      } else {
        const dist = Math.hypot(x - hallX, y - hallY);
        t.digDuration = Math.min(5.2, 1.3 + dist * 0.45 + Math.random() * 1.1);
      }
    }
  }

  // Compute all 4 color-coded clue channels
  computeClues(grid, cols, rows);
  state.unexploredCount = countUnexplored(grid);
  state.masonCostFactor = computeMasonCostMultiplier(state.activeRelicIds, meta);
  recomputeBorderOwnership(state);
}

export function isAdjacentToRevealed(state: BattleState, x: number, y: number): boolean {
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= state.cols || ny >= state.rows) continue;
    if (state.grid[ny][nx].revealed) return true;
  }
  return false;
}

export function recomputeBorderOwnership(state: BattleState): void {
  for (const b of state.buildings) {
    if (b.type === 'great_hall') {
      b.holdsBorder = true;
      continue;
    }
    let touchesOutside = false;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = b.x + dx;
        const ny = b.y + dy;
        if (nx < 0 || ny < 0 || nx >= state.cols || ny >= state.rows) continue;
        if (!state.grid[ny][nx].territory) {
          touchesOutside = true;
        }
      }
    }
    b.holdsBorder = touchesOutside;
  }
}

export function getRelicStatBonus(
  state: BattleState,
  meta: MetaState,
  id: RelicId
): number {
  if (!state.activeRelicIds.includes(id)) return 0;
  const lv = meta.relics[id]?.level ?? 1;
  const def = RELIC_DEFS[id];
  return def.baseValue + (lv - 1) * def.perLevel;
}
