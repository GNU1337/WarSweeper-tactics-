export type BuildingType =
  | 'great_hall'
  | 'palisade'
  | 'house'
  | 'wheat_farm'
  | 'watch_tower'
  | 'pig_farm'
  | 'barracks'
  | 'windmill'
  | 'war_forge';

export type BuildableType = Exclude<BuildingType, 'great_hall'>;

export type TerrainType = 'dirt' | 'grass' | 'forest' | 'water' | 'vein';

export type PoiType =
  | 'none'
  | 'grave'
  | 'crypt'
  | 'villager'
  | 'chest'
  | 'trader'
  | 'ogre'
  | 'dragon_lair';

export type WeatherType = 'sun' | 'rain' | 'wind';

export type RelicRarity = 'common' | 'rare' | 'epic';

export type RelicCategory = 'economy' | 'combat' | 'defense' | 'utility';

export type RelicId =
  | 'prospecting'
  | 'philosophers_stone'
  | 'iron_shields'
  | 'ferryman'
  | 'highland_clans'
  | 'heavy_purse'
  | 'war_path'
  | 'worker_tools'
  | 'orchard_stone'
  | 'dwarven_hearth'
  | 'smuggler_purse'
  | 'healing_spring'
  | 'bloodstone'
  | 'crown_of_thorns'
  | 'shaman_staff'
  | 'storm_fetish'
  | 'pilgrim_bell'
  | 'mountain_crown'
  | 'mason_glove'
  | 'floating_logs';

export type BattleUpgradeId = 'tools' | 'garrison' | 'fortifications';

export type EnemyKind = 'skeleton' | 'archer' | 'ogre' | 'dragon';

export type AllyKind = 'worker' | 'warrior' | 'mauler';

export type ScreenMode = 'battle' | 'meta';

export type MetaTab = 'bank' | 'relics' | 'battle' | 'camp' | 'deep';

export type MetaSubView = 'none' | 'tourney' | 'arena';

export type InputToolMode = 'dig' | 'flag' | 'queue';

export type BattleDrawerTab = 'none' | 'build' | 'upgrades' | 'relics';

export type BattlePhase = 'place_hall' | 'playing' | 'paused' | 'victory' | 'defeat';

export interface ClueCounts {
  blue: number;    // Adjacent graves / ogres
  red: number;     // Adjacent crypts
  yellow: number;  // Adjacent chests / veins / villagers / traders
  burning: number; // Adjacent Bone Dragon lair
}

export interface GridTile {
  x: number;
  y: number;
  revealed: boolean;
  flagged: boolean;
  terrain: TerrainType;
  poi: PoiType;
  poiCleared: boolean;
  clues: ClueCounts;
  territory: boolean;
  digQueued: boolean;
  digOrder?: number;
  digProgress: number;
  digDuration: number;
  buildingId: string | null;
  veinRevealedByRelic: boolean;
  cryptHp?: number;
  cryptMaxHp?: number;
  cryptSpawnTimer?: number;
  cryptArcherTimer?: number;
}

export interface BuildingEntity {
  id: string;
  type: BuildingType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  armor: number;
  paidCost: number;
  autoRecruit: boolean;
  recruitTimer: number;
  trainingProgress: number;
  isTraining: boolean;
  promoteProgress: number;
  isPromoting: boolean;
  incomeTimer: number;
  workerSpawnTimer?: number;
  attackTimer: number;
  flashTimer: number;
  holdsBorder: boolean;
}

export interface AllyUnit {
  id: string;
  kind: AllyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  damage: number;
  armor: number;
  attackInterval: number;
  attackTimer: number;
  speed: number;
  taskTile: { x: number; y: number } | null;
  targetEnemyId: string | null;
  facing: 1 | -1;
  animPhase: number;
  hitFlash: number;
}

export interface EnemyUnit {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  damage: number;
  armor: number;
  attackInterval: number;
  attackTimer: number;
  speed: number;
  range: number;
  breathTimer?: number;
  sourceCryptKey?: string;
  facing: 1 | -1;
  animPhase: number;
  hitFlash: number;
}

export interface Projectile {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  x: number;
  y: number;
  speed: number;
  damage: number;
  color: string;
  isEnemy: boolean;
  isLightning?: boolean;
  targetId: string;
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface MissionDef {
  id: string;
  chapter: number;
  mission: number;
  label: string;
  title: string;
  cols: number;
  rows: number;
  startingSupplies: number;
  graves: number;
  crypts: number;
  villagers: number;
  chests: number;
  ogres: number;
  trees: number;
  veins: number;
  hasWaterEdge: boolean;
  hasDragon: boolean;
  dragonTimerSeconds: number;
  rewardElixir: number;
  rewardBlueprints: number;
  rewardGems: number;
  dungeonKind?: 'veins' | 'vaults';
  dungeonFloor?: number;
}

export interface BattleBuildingDef {
  type: BuildableType;
  name: string;
  baseCost: number;
  hp: number;
  armor: number;
  moveCost: number;
  shortDesc: string;
  statLabel: string;
}

export interface RelicDef {
  id: RelicId;
  name: string;
  rarity: RelicRarity;
  category: RelicCategory;
  verified?: boolean;
  baseValue: number;
  perLevel: number;
  unit: string;
  description: (level: number) => string;
  accentColor: string;
}

export interface CampBuildingDef {
  id: string;
  name: string;
  upgradesMax: number;
  unlockMissionIndex: number; // 0 = unlocked initially
  unlockLabel?: string;
  domainDesc: string;
  color: string;
}

export interface OwnedRelic {
  id: RelicId;
  level: number;
  copies: number;
  isNew: boolean;
}

export interface ActiveCampResearch {
  slot: number;
  buildingId: string;
  targetLevel: number;
  startedAt: number;
  durationMs: number;
}

export interface TourneyRival {
  name: string;
  shields: number;
  isPlayer?: boolean;
}

export interface ArenaEntry {
  id: string;
  name: string;
  power: number;
  trophies: number;
  isPlayer?: boolean;
}

export interface ArenaLogItem {
  id: string;
  opponent: string;
  won: boolean;
  trophyDelta: number;
  timestamp: number;
}

export interface MetaState {
  elixir: number;
  blueprints: number;
  gems: number;
  shields: number;
  completedMissionIds: string[];
  relics: Record<RelicId, OwnedRelic>;
  equippedRelicIds: RelicId[];
  unlockedRelicSlots: number;
  campLevels: Record<string, number>;
  activeResearch: ActiveCampResearch[];
  campSlotsUnlocked: number;
  veinsFloor: number;
  vaultsFloor: number;
  veinsKeys: number;
  vaultsKeys: number;
  lastKeyRefillDay: string;
  bankClaimedToday: boolean;
  arenaTickets: number;
  arenaTrophies: number;
  arenaLog: ArenaLogItem[];
  tourneyClaimedWeek: string;
  audioMuted: boolean;
  longPressFlag: boolean;
  autoPauseHidden: boolean;
}

export interface BattleState {
  mission: MissionDef;
  phase: BattlePhase;
  speed: 1 | 2 | 3;
  elapsed: number;
  cols: number;
  rows: number;
  grid: GridTile[][];
  buildings: BuildingEntity[];
  allies: AllyUnit[];
  enemies: EnemyUnit[];
  projectiles: Projectile[];
  floatingTexts: FloatingText[];
  supplies: number;
  supplyFlashSeq: number;
  unexploredCount: number;
  workerCap: number;
  warriorCap: number;
  ownedCounts: Record<BuildableType, number>;
  lastPaidCosts: Record<BuildableType, number[]>;
  upgradeLevels: Record<BattleUpgradeId, number>;
  activeRelicIds: RelicId[];
  weather: WeatherType;
  weatherTimer: number;
  traderAvailable: boolean;
  traderCooldown: number;
  traderBuffTimer: number;
  traderTile: { x: number; y: number } | null;
  dragonTimer: number;
  dragonSpawned: boolean;
  dragonSlain: boolean;
  cryptsBroken: number;
  cryptsTotal: number;
  villagersFreed: number;
  villagersTotal: number;
  ogresSlain: number;
  shieldsEarned: number;
  newCellsCleared: number;
  rewardChoices: RelicId[] | null;
  rewardRerollCooldown: number;
  hintText: string;
  selectedBuildingId: string | null;
  placingType: BuildableType | null;
  movingBuildingId: string | null;
  pendingRewards: { elixir: number; blueprints: number; gems: number; relicDrops: RelicId[] } | null;
  enemyKilledCount: number;
  freeRelicDrafts: number;
  hallPlaced: boolean;
  masonCostFactor: number;
  nextEntitySeq: number;
  nextDigOrder: number;
}
