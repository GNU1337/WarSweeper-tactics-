import {
  ArenaEntry,
  BattleBuildingDef,
  BattleUpgradeId,
  BuildableType,
  CampBuildingDef,
  MetaState,
  MissionDef,
  OwnedRelic,
  RelicDef,
  RelicId,
  TourneyRival,
  WeatherType,
} from '../types/game';

export const COST_MULTIPLIER_BASE = 1.3;

export const BUILDING_ORDER: BuildableType[] = [
  'house',
  'wheat_farm',
  'windmill',
  'palisade',
  'barracks',
  'watch_tower',
  'war_forge',
  'pig_farm',
];

export const BATTLE_BUILDINGS: Record<BuildableType, BattleBuildingDef> = {
  palisade: {
    type: 'palisade',
    name: 'Palisade',
    baseCost: 20,
    hp: 95,
    armor: 1,
    moveCost: 5,
    shortDesc: 'Wooden wall blocking enemy melee.',
    statLabel: '95 HP · Wall',
  },
  house: {
    type: 'house',
    name: 'House',
    baseCost: 390,
    hp: 90,
    armor: 0,
    moveCost: 95,
    shortDesc: '+1 Worker & +1 Warrior cap; spawns worker/20s.',
    statLabel: '+1 Wkr · 20s',
  },
  wheat_farm: {
    type: 'wheat_farm',
    name: 'Wheat Farm',
    baseCost: 490,
    hp: 85,
    armor: 0,
    moveCost: 120,
    shortDesc: '+30 Supplies/5s (+50% in Rain).',
    statLabel: '+30/5s · Rain+',
  },
  watch_tower: {
    type: 'watch_tower',
    name: 'Watch Tower',
    baseCost: 790,
    hp: 135,
    armor: 1,
    moveCost: 195,
    shortDesc: 'Arrows: 11 DMG/1.1s, 3.2 range.',
    statLabel: '11 DMG · Ranged',
  },
  pig_farm: {
    type: 'pig_farm',
    name: 'Pig Farm',
    baseCost: 890,
    hp: 110,
    armor: 0,
    moveCost: 220,
    shortDesc: '+65 Supplies/5s (+50% in Rain).',
    statLabel: '+65/5s · Rain+',
  },
  barracks: {
    type: 'barracks',
    name: 'Barracks',
    baseCost: 970,
    hp: 107,
    armor: 0,
    moveCost: 240,
    shortDesc: '+1 Warrior cap, x1.07 DMG, auto-recruit.',
    statLabel: '100/8s · x1.07',
  },
  windmill: {
    type: 'windmill',
    name: 'Windmill',
    baseCost: 990,
    hp: 115,
    armor: 0,
    moveCost: 245,
    shortDesc: '+35% Farm yield in 2-tile aura.',
    statLabel: 'Aura +35% · Wind+',
  },
  war_forge: {
    type: 'war_forge',
    name: 'War Forge',
    baseCost: 1380,
    hp: 140,
    armor: 2,
    moveCost: 345,
    shortDesc: 'Promotes Warriors to heavy Maulers.',
    statLabel: 'Maulers · +8% Def',
  },
};

export function getNextBuildingCost(
  type: BuildableType,
  ownedCount: number,
  multiplier = COST_MULTIPLIER_BASE
): number {
  const base = BATTLE_BUILDINGS[type].baseCost;
  const raw = base * Math.pow(multiplier, ownedCount);
  if (type === 'palisade') {
    return Math.round(raw);
  }
  return Math.round(raw / 10) * 10;
}

export interface BattleUpgradeDef {
  id: BattleUpgradeId;
  name: string;
  cost: number;
  maxLevel: number;
  desc: string;
  color: string;
}

export const BATTLE_UPGRADES: BattleUpgradeDef[] = [
  {
    id: 'tools',
    name: 'Tools',
    cost: 800,
    maxLevel: 3,
    desc: '+35% digging speed per level.',
    color: '#ff9f1c',
  },
  {
    id: 'garrison',
    name: 'Garrison',
    cost: 1200,
    maxLevel: 3,
    desc: 'Warrior capacity +2 per level.',
    color: '#3fb4ff',
  },
  {
    id: 'fortifications',
    name: 'Fortifications',
    cost: 1200,
    maxLevel: 3,
    desc: 'Great Hall +60 HP and +1 defence per level.',
    color: '#62d159',
  },
];

export const WEATHER_INFO: Record<
  WeatherType,
  { label: string; bonusText: string; shortBonus: string; color: string }
> = {
  sun: {
    label: 'Sun',
    bonusText: 'Sun +50%: Dig, chop & repair speed',
    shortBonus: '+50%',
    color: '#ffd60a',
  },
  rain: {
    label: 'Rain',
    bonusText: 'Rain +50%: Farm & Hall Supply income',
    shortBonus: '+50%',
    color: '#5ecbff',
  },
  wind: {
    label: 'Wind',
    bonusText: 'Wind +50%: Windmill aura & tower fire',
    shortBonus: '+50%',
    color: '#c9f0ff',
  },
};

export const WARRIOR_BASE = {
  hp: 49,
  damage: 8.56,
  attackInterval: 0.79,
  armor: 0,
  speed: 1.8,
  recruitCost: 100,
  recruitInterval: 8.0,
  trainDuration: 2.0,
};

export const MAULER_BASE = {
  hp: 105,
  damage: 16.5,
  attackInterval: 1.05,
  armor: 2,
  speed: 1.5,
  promoteCost: 60,
  promoteDuration: 4.0,
};

export const WORKER_BASE = {
  hp: 30,
  speed: 1.9,
};

export const ENEMY_STATS = {
  skeleton: {
    name: 'Skeleton',
    hp: 38,
    damage: 6.0,
    attackInterval: 1.1,
    armor: 0,
    speed: 1.25,
    range: 0.85,
    bounty: 25,
    shields: 0,
  },
  archer: {
    name: 'Skeleton Archer',
    hp: 32,
    damage: 7.5,
    attackInterval: 1.5,
    armor: 0,
    speed: 1.1,
    range: 2.8,
    bounty: 40,
    shields: 0,
  },
  ogre: {
    name: 'Ogre Brute',
    hp: 220,
    damage: 18.0,
    attackInterval: 1.5,
    armor: 1,
    speed: 1.0,
    range: 0.95,
    bounty: 120,
    shields: 7,
  },
  dragon: {
    name: 'Bone Dragon',
    hp: 780,
    damage: 28.0,
    attackInterval: 1.8,
    armor: 2,
    speed: 1.3,
    range: 1.55,
    breathInterval: 5.0,
    breathDamage: 18,
    bounty: 400,
    shields: 10,
  },
};

export const CRYPT_STATS = {
  hp: 240,
  armor: 1,
  skeletonInterval: 16,
  archerInterval: 22,
  maxActivePerCrypt: 4,
  bounty: 150,
  shields: 7,
};

export const RELIC_DEFS: Record<RelicId, RelicDef> = {
  prospecting: {
    id: 'prospecting',
    name: 'Prospecting',
    rarity: 'rare',
    category: 'economy',
    verified: true,
    baseValue: 20,
    perLevel: 15,
    unit: '%',
    accentColor: '#ffb703',
    description: (lv) =>
      `Shows gold veins in open areas from start. Vein payout +${20 + (lv - 1) * 15}%.`,
  },
  philosophers_stone: {
    id: 'philosophers_stone',
    name: "Philosopher's Stone",
    rarity: 'rare',
    category: 'economy',
    verified: true,
    baseValue: 5,
    perLevel: 5,
    unit: '%',
    accentColor: '#40e070',
    description: (lv) => `Felled trees give +${5 + (lv - 1) * 5}% supplies.`,
  },
  iron_shields: {
    id: 'iron_shields',
    name: 'Iron Shields',
    rarity: 'rare',
    category: 'combat',
    verified: true,
    baseValue: 1,
    perLevel: 0.5,
    unit: '',
    accentColor: '#69b4ff',
    description: (lv) =>
      `Warrior and Mauler armor +${1 + Math.floor((lv - 1) / 2)}.`,
  },
  ferryman: {
    id: 'ferryman',
    name: 'Ferryman',
    rarity: 'epic',
    category: 'utility',
    verified: true,
    baseValue: 10,
    perLevel: 10,
    unit: '%',
    accentColor: '#c06bff',
    description: (lv) =>
      `Workers and warriors cross water; enemies can't. (+${10 * (lv - 1)}% swim speed)`,
  },
  highland_clans: {
    id: 'highland_clans',
    name: 'Highland Clans',
    rarity: 'rare',
    category: 'combat',
    baseValue: 8,
    perLevel: 8,
    unit: '%',
    accentColor: '#4ea8de',
    description: (lv) =>
      `Start battle with +1 free Warrior. Warrior HP +${8 + (lv - 1) * 8}%.`,
  },
  heavy_purse: {
    id: 'heavy_purse',
    name: 'Heavy Purse',
    rarity: 'common',
    category: 'economy',
    baseValue: 120,
    perLevel: 60,
    unit: '',
    accentColor: '#e9b44c',
    description: (lv) => `Start each battle with +${120 + (lv - 1) * 60} supplies.`,
  },
  war_path: {
    id: 'war_path',
    name: 'War Path',
    rarity: 'common',
    category: 'combat',
    baseValue: 7,
    perLevel: 4,
    unit: '%',
    accentColor: '#e65c4f',
    description: (lv) => `Warrior & Mauler damage +${7 + (lv - 1) * 4}%.`,
  },
  worker_tools: {
    id: 'worker_tools',
    name: 'Worker Tools',
    rarity: 'common',
    category: 'economy',
    baseValue: 12,
    perLevel: 6,
    unit: '%',
    accentColor: '#f4a261',
    description: (lv) => `Worker dig & build speed +${12 + (lv - 1) * 6}%.`,
  },
  orchard_stone: {
    id: 'orchard_stone',
    name: 'The Orchard Stone',
    rarity: 'common',
    category: 'economy',
    baseValue: 10,
    perLevel: 5,
    unit: '%',
    accentColor: '#76c893',
    description: (lv) => `Wheat & Pig Farm income +${10 + (lv - 1) * 5}%.`,
  },
  dwarven_hearth: {
    id: 'dwarven_hearth',
    name: 'Dwarven Hearth',
    rarity: 'common',
    category: 'economy',
    baseValue: 12,
    perLevel: 6,
    unit: '%',
    accentColor: '#ff7b3a',
    description: (lv) => `All camp building HP +${12 + (lv - 1) * 6}%.`,
  },
  smuggler_purse: {
    id: 'smuggler_purse',
    name: 'Smuggler Purse',
    rarity: 'common',
    category: 'economy',
    baseValue: 15,
    perLevel: 8,
    unit: '%',
    accentColor: '#f9c74f',
    description: (lv) => `Supply bounty from slain foes +${15 + (lv - 1) * 8}%.`,
  },
  healing_spring: {
    id: 'healing_spring',
    name: 'Healing Spring',
    rarity: 'common',
    category: 'combat',
    baseValue: 1.5,
    perLevel: 0.7,
    unit: 'HP/s',
    accentColor: '#4cc9f0',
    description: (lv) =>
      `Great Hall heals nearby allies +${(1.5 + (lv - 1) * 0.7).toFixed(1)} HP/s.`,
  },
  bloodstone: {
    id: 'bloodstone',
    name: 'Bloodstone',
    rarity: 'common',
    category: 'combat',
    baseValue: 8,
    perLevel: 3,
    unit: '%',
    accentColor: '#ef233c',
    description: (lv) => `Warriors heal ${8 + (lv - 1) * 3}% of melee damage dealt.`,
  },
  crown_of_thorns: {
    id: 'crown_of_thorns',
    name: 'Crown of Thorns',
    rarity: 'common',
    category: 'defense',
    baseValue: 20,
    perLevel: 8,
    unit: '%',
    accentColor: '#52b788',
    description: (lv) => `Palisades & Hall reflect ${20 + (lv - 1) * 8}% melee damage.`,
  },
  shaman_staff: {
    id: 'shaman_staff',
    name: 'Shaman Staff',
    rarity: 'common',
    category: 'combat',
    baseValue: 15,
    perLevel: 5,
    unit: '%',
    accentColor: '#48bfe3',
    description: (lv) =>
      `Watch Towers have ${15 + (lv - 1) * 5}% chance to zap for +8 DMG.`,
  },
  storm_fetish: {
    id: 'storm_fetish',
    name: 'Storm Fetish',
    rarity: 'common',
    category: 'utility',
    baseValue: 10,
    perLevel: 5,
    unit: '%',
    accentColor: '#a2d2ff',
    description: (lv) => `All weather bonuses amplified by +${10 + (lv - 1) * 5}%.`,
  },
  pilgrim_bell: {
    id: 'pilgrim_bell',
    name: 'Pilgrim Bell',
    rarity: 'common',
    category: 'economy',
    baseValue: 20,
    perLevel: 10,
    unit: '%',
    accentColor: '#9ef01a',
    description: (lv) => `Passive Great Hall income +${20 + (lv - 1) * 10}%.`,
  },
  mountain_crown: {
    id: 'mountain_crown',
    name: 'Mountain Crown',
    rarity: 'common',
    category: 'defense',
    baseValue: 8,
    perLevel: 4,
    unit: '%',
    accentColor: '#f8d25a',
    description: (lv) =>
      `Watch Tower range +0.4 tiles & arrow DMG +${8 + (lv - 1) * 4}%.`,
  },
  mason_glove: {
    id: 'mason_glove',
    name: 'Mason Glove',
    rarity: 'common',
    category: 'economy',
    baseValue: 2,
    perLevel: 1,
    unit: '',
    accentColor: '#d4a373',
    description: (lv) =>
      `Cost scaling eased (-${(0.02 + (lv - 1) * 0.01).toFixed(2)} per build, floor 1.15).`,
  },
  floating_logs: {
    id: 'floating_logs',
    name: 'Floating Logs',
    rarity: 'common',
    category: 'utility',
    baseValue: 15,
    perLevel: 5,
    unit: '%',
    accentColor: '#219ebc',
    description: (lv) =>
      `Shoreline tiles dig faster & slow nearby foes by ${15 + (lv - 1) * 5}%.`,
  },
};

export const RELIC_IDS: RelicId[] = Object.keys(RELIC_DEFS) as RelicId[];

export function getRelicUpgradeCost(level: number): { copies: number; elixir: number } {
  const table = [
    { copies: 2, elixir: 20 },
    { copies: 3, elixir: 35 },
    { copies: 4, elixir: 60 },
    { copies: 6, elixir: 95 },
    { copies: 8, elixir: 140 },
    { copies: 10, elixir: 200 },
  ];
  return table[Math.min(level - 1, table.length - 1)];
}

export const CAMP_BUILDINGS: CampBuildingDef[] = [
  {
    id: 'great_hall',
    name: 'Great Hall',
    upgradesMax: 3,
    unlockMissionIndex: 0,
    domainDesc: '+6% Hall HP & passive income per level',
    color: '#c97a40',
  },
  {
    id: 'barracks',
    name: 'Barracks',
    upgradesMax: 5,
    unlockMissionIndex: 0,
    domainDesc: '+5% Warrior HP & DMG per level',
    color: '#4e7eb5',
  },
  {
    id: 'war_forge',
    name: 'War Forge',
    upgradesMax: 5,
    unlockMissionIndex: 0,
    domainDesc: '+6% Mauler DMG & armor per level',
    color: '#d45d2a',
  },
  {
    id: 'watch_tower',
    name: 'Watch Tower',
    upgradesMax: 5,
    unlockMissionIndex: 0,
    domainDesc: '+6% Arrow DMG & range per level',
    color: '#9b7653',
  },
  {
    id: 'palisade',
    name: 'Palisade',
    upgradesMax: 1,
    unlockMissionIndex: 0,
    domainDesc: '+20% Wall HP & thorn reflect',
    color: '#8f6132',
  },
  {
    id: 'wheat_farm',
    name: 'Wheat Farm',
    upgradesMax: 2,
    unlockMissionIndex: 0,
    domainDesc: '+8% Wheat Farm Supply yield per level',
    color: '#eab308',
  },
  {
    id: 'windmill',
    name: 'Windmill',
    upgradesMax: 2,
    unlockMissionIndex: 0,
    domainDesc: '+8% Aura potency per level',
    color: '#e5a44b',
  },
  {
    id: 'pig_farm',
    name: 'Pig Farm',
    upgradesMax: 3,
    unlockMissionIndex: 0,
    domainDesc: '+7% Pig Farm Supply yield per level',
    color: '#f29cb8',
  },
  {
    id: 'house',
    name: 'House',
    upgradesMax: 3,
    unlockMissionIndex: 0,
    domainDesc: '+10% House tax & HP per level',
    color: '#c9a66b',
  },
  {
    id: 'bridge',
    name: 'Bridge',
    upgradesMax: 1,
    unlockMissionIndex: 0,
    domainDesc: 'Allows crossing shoreline water faster',
    color: '#3e88c7',
  },
  {
    id: 'hunting_lodge',
    name: 'Hunting Lodge',
    upgradesMax: 3,
    unlockMissionIndex: 7,
    unlockLabel: 'Opens after mission 7',
    domainDesc: '+10% enemy Supply bounty',
    color: '#6b7280',
  },
  {
    id: 'clan_standard',
    name: 'Clan Standard',
    upgradesMax: 3,
    unlockMissionIndex: 8,
    unlockLabel: 'Opens after mission 8',
    domainDesc: '+5% aura attack speed',
    color: '#6b7280',
  },
  {
    id: 'trading_post',
    name: 'Trading Post',
    upgradesMax: 3,
    unlockMissionIndex: 10,
    unlockLabel: 'Opens after mission 10',
    domainDesc: 'Longer Gnome Trader buffs',
    color: '#6b7280',
  },
  {
    id: 'spirit_totem',
    name: 'Spirit Totem',
    upgradesMax: 3,
    unlockMissionIndex: 11,
    unlockLabel: 'Opens after mission 11',
    domainDesc: 'Passive camp regen aura',
    color: '#6b7280',
  },
  {
    id: 'gold_smelter',
    name: 'Gold Smelter',
    upgradesMax: 3,
    unlockMissionIndex: 13,
    unlockLabel: 'Opens after mission 13',
    domainDesc: '+15% gold vein yield',
    color: '#6b7280',
  },
];

export function getCampResearchCost(currentLevel: number): { blueprints: number; durationMs: number } {
  return {
    blueprints: Math.round(40 * Math.pow(1.65, currentLevel)),
    durationMs: Math.round(25000 * Math.pow(1.5, currentLevel)),
  };
}

export const CAMPAIGN_MISSIONS: MissionDef[] = [
  {
    id: 'c1-m1',
    chapter: 1,
    mission: 1,
    label: 'CHAPTER 1 - MISSION 1',
    title: 'First Camp',
    cols: 11,
    rows: 13,
    startingSupplies: 850,
    graves: 5,
    crypts: 1,
    villagers: 2,
    chests: 2,
    ogres: 0,
    trees: 14,
    veins: 3,
    hasWaterEdge: false,
    hasDragon: false,
    dragonTimerSeconds: 0,
    rewardElixir: 80,
    rewardBlueprints: 50,
    rewardGems: 8,
  },
  {
    id: 'c1-m2',
    chapter: 1,
    mission: 2,
    label: 'CHAPTER 1 - MISSION 2',
    title: 'Timber Line',
    cols: 11,
    rows: 14,
    startingSupplies: 800,
    graves: 6,
    crypts: 1,
    villagers: 2,
    chests: 2,
    ogres: 1,
    trees: 18,
    veins: 4,
    hasWaterEdge: true,
    hasDragon: false,
    dragonTimerSeconds: 0,
    rewardElixir: 100,
    rewardBlueprints: 65,
    rewardGems: 10,
  },
  {
    id: 'c1-m3',
    chapter: 1,
    mission: 3,
    label: 'CHAPTER 1 - MISSION 3',
    title: 'Ogre Crossing',
    cols: 11,
    rows: 15,
    startingSupplies: 820,
    graves: 7,
    crypts: 1,
    villagers: 3,
    chests: 2,
    ogres: 1,
    trees: 18,
    veins: 4,
    hasWaterEdge: true,
    hasDragon: false,
    dragonTimerSeconds: 0,
    rewardElixir: 120,
    rewardBlueprints: 80,
    rewardGems: 12,
  },
  {
    id: 'c2-m1',
    chapter: 2,
    mission: 1,
    label: 'CHAPTER 2 - MISSION 1',
    title: 'Ashen Woods',
    cols: 11,
    rows: 15,
    startingSupplies: 800,
    graves: 7,
    crypts: 1,
    villagers: 3,
    chests: 3,
    ogres: 1,
    trees: 20,
    veins: 4,
    hasWaterEdge: true,
    hasDragon: false,
    dragonTimerSeconds: 0,
    rewardElixir: 140,
    rewardBlueprints: 90,
    rewardGems: 14,
  },
  {
    id: 'c2-m2',
    chapter: 2,
    mission: 2,
    label: 'CHAPTER 2 - MISSION 2',
    title: 'Folk in Peril',
    cols: 11,
    rows: 15,
    startingSupplies: 800,
    graves: 8,
    crypts: 1,
    villagers: 3,
    chests: 3,
    ogres: 1,
    trees: 18,
    veins: 5,
    hasWaterEdge: true,
    hasDragon: true,
    dragonTimerSeconds: 480, // 8:00 quest timer
    rewardElixir: 175,
    rewardBlueprints: 115,
    rewardGems: 18,
  },
  {
    id: 'c2-m3',
    chapter: 2,
    mission: 3,
    label: 'CHAPTER 2 - MISSION 3',
    title: 'Crypt Hollow',
    cols: 12,
    rows: 15,
    startingSupplies: 900,
    graves: 9,
    crypts: 2,
    villagers: 3,
    chests: 3,
    ogres: 1,
    trees: 18,
    veins: 5,
    hasWaterEdge: true,
    hasDragon: true,
    dragonTimerSeconds: 480,
    rewardElixir: 210,
    rewardBlueprints: 140,
    rewardGems: 20,
  },
  {
    id: 'c3-m1',
    chapter: 3,
    mission: 1,
    label: 'CHAPTER 3 - MISSION 1',
    title: 'Red March',
    cols: 12,
    rows: 16,
    startingSupplies: 950,
    graves: 10,
    crypts: 2,
    villagers: 3,
    chests: 3,
    ogres: 2,
    trees: 20,
    veins: 6,
    hasWaterEdge: true,
    hasDragon: true,
    dragonTimerSeconds: 480,
    rewardElixir: 240,
    rewardBlueprints: 160,
    rewardGems: 24,
  },
  {
    id: 'c3-m2',
    chapter: 3,
    mission: 2,
    label: 'CHAPTER 3 - MISSION 2',
    title: 'Frostfen Keep',
    cols: 12,
    rows: 16,
    startingSupplies: 1000,
    graves: 11,
    crypts: 2,
    villagers: 4,
    chests: 4,
    ogres: 2,
    trees: 22,
    veins: 6,
    hasWaterEdge: true,
    hasDragon: true,
    dragonTimerSeconds: 480,
    rewardElixir: 300,
    rewardBlueprints: 200,
    rewardGems: 28,
  },
  {
    id: 'c3-m3',
    chapter: 3,
    mission: 3,
    label: 'CHAPTER 3 - MISSION 3',
    title: 'Bone Dragon Ridge',
    cols: 13,
    rows: 16,
    startingSupplies: 1100,
    graves: 12,
    crypts: 3,
    villagers: 4,
    chests: 4,
    ogres: 2,
    trees: 22,
    veins: 7,
    hasWaterEdge: true,
    hasDragon: true,
    dragonTimerSeconds: 480,
    rewardElixir: 360,
    rewardBlueprints: 240,
    rewardGems: 35,
  },
];

export function buildDeepforgeMission(kind: 'veins' | 'vaults', floor: number): MissionDef {
  const isVeins = kind === 'veins';
  return {
    id: `deep-${kind}-${floor}`,
    chapter: 9,
    mission: floor,
    label: isVeins ? `GNOME VEINS - FLOOR ${floor}` : `GNOME VAULTS - FLOOR ${floor}`,
    title: isVeins ? 'Crystal Excavation' : 'Ancient Treasury',
    cols: 11,
    rows: 14,
    startingSupplies: 900 + floor * 60,
    graves: 6 + floor,
    crypts: 1 + (floor >= 3 ? 1 : 0),
    villagers: 2,
    chests: isVeins ? 2 : 4,
    ogres: floor >= 2 ? 1 : 0,
    trees: 10,
    veins: isVeins ? 7 + floor : 4,
    hasWaterEdge: false,
    hasDragon: floor >= 3,
    dragonTimerSeconds: 480,
    rewardElixir: isVeins ? 90 + floor * 35 : 50 + floor * 15,
    rewardBlueprints: 45 + floor * 20,
    rewardGems: 10 + floor * 2,
    dungeonKind: kind,
    dungeonFloor: floor,
  };
}

export const INITIAL_TOURNEY_RIVALS: TourneyRival[] = [
  { name: 'Orc2EE51F', shields: 9349 },
  { name: 'Zugzag_89', shields: 7360 },
  { name: 'Orc4A01BC', shields: 6234 },
  { name: 'Grimjaw_12', shields: 5180 },
  { name: 'Korgath', shields: 4720 },
  { name: 'Thrag_77', shields: 4310 },
  { name: 'Vorgul', shields: 3985 },
  { name: 'Drokka_42', shields: 3740 },
  { name: 'Murzul_30', shields: 3558 },
  { name: 'OrcB5D01E', shields: 2911 },
  { name: 'Drozag_89', shields: 2707 },
  { name: 'Vulzag_63', shields: 2255 },
];

export const INITIAL_ARENA_OPPONENTS: ArenaEntry[] = [
  { id: 'ar-1', name: 'Ike_0815', power: 543, trophies: 1080 },
  { id: 'ar-2', name: 'Gerdosos', power: 156, trophies: 1040 },
  { id: 'ar-3', name: 'Throkka_94', power: 190, trophies: 1020 },
  { id: 'ar-4', name: 'Xitruga', power: 167, trophies: 1015 },
  { id: 'ar-5', name: 'Jinsei', power: 142, trophies: 1005 },
  { id: 'ar-6', name: 'DERIER', power: 193, trophies: 995 },
  { id: 'ar-7', name: 'OrcC580EB', power: 225, trophies: 985 },
  { id: 'ar-8', name: 'OrcB1385A', power: 129, trophies: 970 },
];

export function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getWeekKey(): string {
  const now = new Date();
  const oneJan = new Date(now.getFullYear(), 0, 1);
  const week = Math.ceil(((now.getTime() - oneJan.getTime()) / 86400000 + oneJan.getDay() + 1) / 7);
  return `${now.getFullYear()}-W${week}`;
}

export function createInitialMetaState(): MetaState {
  const relics = {} as Record<RelicId, OwnedRelic>;
  RELIC_IDS.forEach((id) => {
    relics[id] = { id, level: 1, copies: 0, isNew: false };
  });

  // Match initial collection feel from screenshots
  relics.prospecting = { id: 'prospecting', level: 3, copies: 0, isNew: false };
  relics.highland_clans = { id: 'highland_clans', level: 1, copies: 2, isNew: false };
  relics.heavy_purse = { id: 'heavy_purse', level: 2, copies: 1, isNew: false };
  relics.war_path = { id: 'war_path', level: 2, copies: 1, isNew: false };
  relics.worker_tools = { id: 'worker_tools', level: 2, copies: 1, isNew: false };
  relics.mountain_crown = { id: 'mountain_crown', level: 1, copies: 1, isNew: false };
  relics.orchard_stone.isNew = true;
  relics.smuggler_purse.isNew = true;
  relics.storm_fetish.isNew = true;
  relics.mason_glove.isNew = true;

  const campLevels: Record<string, number> = {};
  CAMP_BUILDINGS.forEach((b) => {
    campLevels[b.id] = 0;
  });

  return {
    elixir: 294,
    blueprints: 247,
    gems: 44,
    shields: 2851,
    completedMissionIds: ['c1-m1', 'c1-m2', 'c1-m3', 'c2-m1'],
    relics,
    equippedRelicIds: ['prospecting'],
    unlockedRelicSlots: 1,
    campLevels,
    activeResearch: [],
    campSlotsUnlocked: 1,
    veinsFloor: 3,
    vaultsFloor: 2,
    veinsKeys: 2,
    vaultsKeys: 2,
    lastKeyRefillDay: getTodayKey(),
    bankClaimedToday: false,
    arenaTickets: 3,
    arenaTrophies: 1000,
    arenaLog: [],
    tourneyClaimedWeek: '',
    audioMuted: false,
    longPressFlag: true,
    autoPauseHidden: true,
  };
}

export function computePlayerArenaPower(meta: MetaState): number {
  const totalRelicLevels = RELIC_IDS.reduce((sum, id) => sum + meta.relics[id].level, 0);
  const totalCampLevels = Object.values(meta.campLevels).reduce((sum, lv) => sum + lv, 0);
  return 115 + totalRelicLevels * 4 + totalCampLevels * 12;
}
