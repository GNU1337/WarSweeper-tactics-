import {
  createInitialMetaState,
  getTodayKey,
  RELIC_IDS,
} from '../data/catalog';
import { BattleState, MetaState } from '../types/game';

const META_STORAGE_KEY = 'warsweeper_tactics_meta_v1';
const BATTLE_STORAGE_KEY = 'warsweeper_tactics_battle_v1';

export function loadMetaState(): MetaState {
  const fallback = createInitialMetaState();
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<MetaState>;
    const mergedRelics = { ...fallback.relics, ...(parsed.relics ?? {}) };
    RELIC_IDS.forEach((id) => {
      if (!mergedRelics[id]) {
        mergedRelics[id] = { id, level: 1, copies: 0, isNew: false };
      }
    });
    const state: MetaState = {
      ...fallback,
      ...parsed,
      relics: mergedRelics,
      campLevels: { ...fallback.campLevels, ...(parsed.campLevels ?? {}) },
      activeResearch: Array.isArray(parsed.activeResearch) ? parsed.activeResearch : [],
      equippedRelicIds: Array.isArray(parsed.equippedRelicIds) && parsed.equippedRelicIds.length > 0
        ? parsed.equippedRelicIds
        : ['prospecting'],
      completedMissionIds: Array.isArray(parsed.completedMissionIds)
        ? parsed.completedMissionIds
        : fallback.completedMissionIds,
      arenaLog: Array.isArray(parsed.arenaLog) ? parsed.arenaLog : [],
    };

    const today = getTodayKey();
    if (state.lastKeyRefillDay !== today) {
      state.veinsKeys = 2;
      state.vaultsKeys = 2;
      state.arenaTickets = Math.max(state.arenaTickets, 3);
      state.bankClaimedToday = false;
      state.lastKeyRefillDay = today;
    }

    return state;
  } catch {
    return fallback;
  }
}

export function saveMetaState(meta: MetaState): void {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadBattleState(): BattleState | null {
  try {
    const raw = localStorage.getItem(BATTLE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BattleState;
    if (!parsed || !Array.isArray(parsed.grid) || !parsed.mission) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveBattleState(battle: BattleState | null): void {
  try {
    if (!battle) {
      localStorage.removeItem(BATTLE_STORAGE_KEY);
      return;
    }
    localStorage.setItem(BATTLE_STORAGE_KEY, JSON.stringify(battle));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearAllSaves(): void {
  try {
    localStorage.removeItem(META_STORAGE_KEY);
    localStorage.removeItem(BATTLE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
