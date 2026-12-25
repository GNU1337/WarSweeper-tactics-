import { useCallback, useEffect, useRef, useState } from 'react';
import { BattleView } from './components/BattleView';
import { MetaHub } from './components/MetaHub';
import {
  buildDeepforgeMission,
  CAMPAIGN_MISSIONS,
} from './data/catalog';
import { soundFX } from './game/audio';
import { createInitialBattleState } from './game/gridEngine';
import { tickBattle } from './game/simulation';
import {
  clearAllSaves,
  loadBattleState,
  loadMetaState,
  saveBattleState,
  saveMetaState,
} from './game/storage';
import { BattleState, MetaState, MissionDef, ScreenMode } from './types/game';

const DEFAULT_MISSION: MissionDef =
  CAMPAIGN_MISSIONS.find((m) => m.id === 'c2-m2') ?? CAMPAIGN_MISSIONS[0];

export default function App() {
  const [meta, setMeta] = useState<MetaState>(() => {
    const loaded = loadMetaState();
    soundFX.setMuted(loaded.audioMuted);
    return loaded;
  });
  const [screen, setScreen] = useState<ScreenMode>('battle');
  const [renderTick, setRenderTick] = useState(0);

  const metaRef = useRef<MetaState>(meta);
  metaRef.current = meta;

  const battleRef = useRef<BattleState>(
    (() => {
      const saved = loadBattleState();
      if (saved && saved.phase !== 'victory' && saved.phase !== 'defeat') {
        return saved;
      }
      return createInitialBattleState(DEFAULT_MISSION, metaRef.current);
    })()
  );

  const settledBattleIdRef = useRef<string | null>(null);

  const bumpRender = useCallback(() => {
    setRenderTick((t) => (t + 1) % 1000000);
  }, []);

  const updateMeta = useCallback((updater: (prev: MetaState) => MetaState) => {
    setMeta((prev) => {
      const next = updater(prev);
      metaRef.current = next;
      saveMetaState(next);
      return next;
    });
  }, []);

  // Persist meta whenever it changes
  useEffect(() => {
    saveMetaState(meta);
    soundFX.setMuted(meta.audioMuted);
  }, [meta]);

  // Real-time Camp research completion checker (works during battle too!)
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      const cur = metaRef.current;
      if (cur.activeResearch.length === 0) return;
      const done = cur.activeResearch.filter((r) => now >= r.startedAt + r.durationMs);
      if (done.length > 0) {
        updateMeta((prev) => {
          const levels = { ...prev.campLevels };
          for (const d of done) {
            levels[d.buildingId] = Math.max(levels[d.buildingId] ?? 0, d.targetLevel);
          }
          return {
            ...prev,
            campLevels: levels,
            activeResearch: prev.activeResearch.filter((r) => now < r.startedAt + r.durationMs),
          };
        });
        soundFX.playUpgrade();
      } else if (screen === 'meta') {
        bumpRender();
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [bumpRender, screen, updateMeta]);

  const settleBattleOutcome = useCallback(
    (b: BattleState) => {
      const settleKey = `${b.mission.id}-${b.elapsed.toFixed(1)}-${b.phase}`;
      if (settledBattleIdRef.current === settleKey) return;
      settledBattleIdRef.current = settleKey;

      updateMeta((prev) => {
        const nextShields = prev.shields + b.shieldsEarned;
        if (b.phase === 'defeat') {
          return { ...prev, shields: nextShields };
        }
        if (b.phase === 'victory') {
          const r = b.pendingRewards;
          const completed = prev.completedMissionIds.includes(b.mission.id)
            ? prev.completedMissionIds
            : [...prev.completedMissionIds, b.mission.id];
          const nextRelics = { ...prev.relics };
          if (r) {
            for (const rid of r.relicDrops) {
              nextRelics[rid] = {
                ...nextRelics[rid],
                copies: nextRelics[rid].copies + 1,
                isNew: false,
              };
            }
          }
          return {
            ...prev,
            shields: nextShields,
            elixir: prev.elixir + (r?.elixir ?? 0),
            blueprints: prev.blueprints + (r?.blueprints ?? 0),
            gems: prev.gems + (r?.gems ?? 0),
            completedMissionIds: completed,
            relics: nextRelics,
            veinsFloor:
              b.mission.dungeonKind === 'veins'
                ? Math.max(prev.veinsFloor, (b.mission.dungeonFloor ?? 1) + 1)
                : prev.veinsFloor,
            vaultsFloor:
              b.mission.dungeonKind === 'vaults'
                ? Math.max(prev.vaultsFloor, (b.mission.dungeonFloor ?? 1) + 1)
                : prev.vaultsFloor,
          };
        }
        return prev;
      });
      saveBattleState(null);
    },
    [updateMeta]
  );

  // Main RTS Simulation Loop (clamped dt <= 0.05s)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let uiAccum = 0;
    let saveAccum = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const b = battleRef.current;
      if (screen === 'battle' && b.phase === 'playing') {
        tickBattle(b, metaRef.current, dt);
        const postPhase = b.phase as BattleState['phase'];
        if (postPhase === 'victory' || postPhase === 'defeat') {
          settleBattleOutcome(b);
          bumpRender();
        }
        uiAccum += dt;
        saveAccum += dt;
        if (uiAccum >= 0.14) {
          uiAccum = 0;
          bumpRender();
        }
        if (saveAccum >= 3.0) {
          saveAccum = 0;
          saveBattleState(b);
        }
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [bumpRender, screen, settleBattleOutcome]);

  // Auto-pause on background tab switch
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && metaRef.current.autoPauseHidden) {
        const b = battleRef.current;
        if (b.phase === 'playing') {
          b.phase = 'paused';
          saveBattleState(b);
          bumpRender();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [bumpRender]);

  const startMission = useCallback(
    (mission: MissionDef) => {
      soundFX.unlock();
      settledBattleIdRef.current = null;
      const fresh = createInitialBattleState(mission, metaRef.current);
      battleRef.current = fresh;
      saveBattleState(fresh);
      setScreen('battle');
      bumpRender();
    },
    [bumpRender]
  );

  const handleOpenMeta = useCallback(() => {
    const b = battleRef.current;
    if (b.phase === 'playing') {
      b.phase = 'paused';
    }
    if (b.phase !== 'victory' && b.phase !== 'defeat') {
      saveBattleState(b);
    }
    setScreen('meta');
    bumpRender();
  }, [bumpRender]);

  const handleResumeBattle = useCallback(() => {
    const b = battleRef.current;
    if (b.phase === 'paused' && !b.rewardChoices) {
      b.phase = 'playing';
    }
    setScreen('battle');
    bumpRender();
  }, [bumpRender]);

  const handleRestartMission = useCallback(() => {
    startMission(battleRef.current.mission);
  }, [startMission]);

  const handleNextMission = useCallback(() => {
    const curIdx = CAMPAIGN_MISSIONS.findIndex((m) => m.id === battleRef.current.mission.id);
    const next = CAMPAIGN_MISSIONS[(curIdx + 1) % CAMPAIGN_MISSIONS.length];
    startMission(next);
  }, [startMission]);

  const handleStartDeepforge = useCallback(
    (kind: 'veins' | 'vaults') => {
      const m = metaRef.current;
      if (kind === 'veins' && m.veinsKeys <= 0) return;
      if (kind === 'vaults' && m.vaultsKeys <= 0) return;
      updateMeta((prev) => ({
        ...prev,
        veinsKeys: kind === 'veins' ? Math.max(0, prev.veinsKeys - 1) : prev.veinsKeys,
        vaultsKeys: kind === 'vaults' ? Math.max(0, prev.vaultsKeys - 1) : prev.vaultsKeys,
      }));
      const floor = kind === 'veins' ? m.veinsFloor : m.vaultsFloor;
      startMission(buildDeepforgeMission(kind, floor));
    },
    [startMission, updateMeta]
  );

  const handleTogglePause = useCallback(() => {
    soundFX.unlock();
    const b = battleRef.current;
    if (b.rewardChoices) return;
    if (b.phase === 'playing') {
      b.phase = 'paused';
      saveBattleState(b);
    } else if (b.phase === 'paused') {
      b.phase = 'playing';
    }
    bumpRender();
  }, [bumpRender]);

  const handleSetSpeed = useCallback(
    (spd: 1 | 2 | 3) => {
      soundFX.unlock();
      const b = battleRef.current;
      b.speed = spd;
      if (b.phase === 'paused' && !b.rewardChoices) {
        b.phase = 'playing';
      }
      bumpRender();
    },
    [bumpRender]
  );

  const handleToggleMute = useCallback(() => {
    updateMeta((prev) => {
      const nextMuted = !prev.audioMuted;
      soundFX.setMuted(nextMuted);
      return { ...prev, audioMuted: nextMuted };
    });
  }, [updateMeta]);

  const handleResetAll = useCallback(() => {
    clearAllSaves();
    const freshMeta = loadMetaState();
    metaRef.current = freshMeta;
    setMeta(freshMeta);
    battleRef.current = createInitialBattleState(DEFAULT_MISSION, freshMeta);
    settledBattleIdRef.current = null;
    setScreen('battle');
    bumpRender();
  }, [bumpRender]);

  if (screen === 'meta') {
    const active =
      battleRef.current.phase !== 'victory' && battleRef.current.phase !== 'defeat';
    return (
      <MetaHub
        meta={meta}
        hasActiveBattle={active}
        activeBattleLabel={`${battleRef.current.mission.label} · ${battleRef.current.mission.title}`}
        onUpdateMeta={updateMeta}
        onStartMission={startMission}
        onResumeBattle={handleResumeBattle}
        onStartDeepforge={handleStartDeepforge}
        onResetAll={handleResetAll}
      />
    );
  }

  return (
    <BattleView
      battleRef={battleRef}
      meta={meta}
      renderTick={renderTick}
      onOpenMeta={handleOpenMeta}
      onRestartMission={handleRestartMission}
      onNextMission={handleNextMission}
      onToggleMute={handleToggleMute}
      onForceRedraw={bumpRender}
      onTogglePause={handleTogglePause}
      onSetSpeed={handleSetSpeed}
    />
  );
}
