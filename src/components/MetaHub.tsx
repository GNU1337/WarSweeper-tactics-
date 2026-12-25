import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  FlaskConical,
  Gem,
  Lock,
  Pickaxe,
  ScrollText,
  Shield,
  ShoppingBag,
  Sword,
  Tent,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CAMP_BUILDINGS,
  CAMPAIGN_MISSIONS,
  computePlayerArenaPower,
  getCampResearchCost,
  getRelicUpgradeCost,
  getWeekKey,
  INITIAL_ARENA_OPPONENTS,
  INITIAL_TOURNEY_RIVALS,
  RELIC_DEFS,
  RELIC_IDS,
} from '../data/catalog';
import { soundFX } from '../game/audio';
import {
  MetaState,
  MetaSubView,
  MetaTab,
  MissionDef,
  RelicId,
} from '../types/game';
import { PixelArtIcon } from './PixelArtIcon';

interface MetaHubProps {
  meta: MetaState;
  hasActiveBattle: boolean;
  activeBattleLabel: string;
  onUpdateMeta: (updater: (prev: MetaState) => MetaState) => void;
  onStartMission: (mission: MissionDef) => void;
  onResumeBattle: () => void;
  onStartDeepforge: (kind: 'veins' | 'vaults') => void;
  onResetAll: () => void;
}

function formatDuration(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}m ${String(rem).padStart(2, '0')}s` : `${rem}s`;
}

export function MetaHub({
  meta,
  hasActiveBattle,
  activeBattleLabel,
  onUpdateMeta,
  onStartMission,
  onResumeBattle,
  onStartDeepforge,
  onResetAll,
}: MetaHubProps) {
  const [tab, setTab] = useState<MetaTab>('battle');
  const [subView, setSubView] = useState<MetaSubView>('none');
  const [campTab, setCampTab] = useState<'buildings' | 'active'>('buildings');
  const [selectedRelicId, setSelectedRelicId] = useState<RelicId | null>(null);
  const [packResult, setPackResult] = useState<RelicId[] | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showTourneyRules, setShowTourneyRules] = useState(false);
  const [showArenaLog, setShowArenaLog] = useState(false);

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const completedCount = meta.completedMissionIds.length;
  const playerPower = computePlayerArenaPower(meta);

  const tourneyRanking = useMemo(() => {
    const list = [
      ...INITIAL_TOURNEY_RIVALS,
      { name: 'You (Chief)', shields: meta.shields, isPlayer: true },
    ];
    list.sort((a, b) => b.shields - a.shields);
    return list;
  }, [meta.shields]);

  const playerRank = tourneyRanking.findIndex((r) => r.isPlayer) + 1;

  const canUpgradeAnyRelic = RELIC_IDS.some((id) => {
    const owned = meta.relics[id];
    const cost = getRelicUpgradeCost(owned.level);
    return owned.copies >= cost.copies && meta.elixir >= cost.elixir;
  });

  const buyRelicPack = (count: 1 | 10) => {
    soundFX.unlock();
    const gemCost = count === 1 ? 20 : 180;
    if (meta.gems < gemCost) {
      showNotice(`Need ${gemCost} Gems`);
      return;
    }
    const pulls: RelicId[] = [];
    for (let i = 0; i < count; i++) {
      const r = Math.random();
      const pool = RELIC_IDS.filter((id) => {
        if (r < 0.08) return RELIC_DEFS[id].rarity === 'epic';
        if (r < 0.34) return RELIC_DEFS[id].rarity === 'rare';
        return RELIC_DEFS[id].rarity === 'common';
      });
      const source = pool.length > 0 ? pool : RELIC_IDS;
      pulls.push(source[Math.floor(Math.random() * source.length)]);
    }
    onUpdateMeta((prev) => {
      const relics = { ...prev.relics };
      for (const id of pulls) {
        relics[id] = {
          ...relics[id],
          copies: relics[id].copies + 1,
          isNew: false,
        };
      }
      return { ...prev, gems: prev.gems - gemCost, relics };
    });
    setPackResult(pulls);
    soundFX.playUpgrade();
  };

  const upgradeRelic = (id: RelicId) => {
    soundFX.unlock();
    const owned = meta.relics[id];
    const cost = getRelicUpgradeCost(owned.level);
    if (owned.copies < cost.copies || meta.elixir < cost.elixir) {
      showNotice('Need more copies or Elixir');
      return;
    }
    onUpdateMeta((prev) => ({
      ...prev,
      elixir: prev.elixir - cost.elixir,
      relics: {
        ...prev.relics,
        [id]: {
          ...prev.relics[id],
          level: prev.relics[id].level + 1,
          copies: prev.relics[id].copies - cost.copies,
          isNew: false,
        },
      },
    }));
    soundFX.playUpgrade();
    showNotice(`${RELIC_DEFS[id].name} upgraded!`);
  };

  const toggleEquipRelic = (id: RelicId) => {
    soundFX.unlock();
    onUpdateMeta((prev) => {
      const isEq = prev.equippedRelicIds.includes(id);
      if (isEq) {
        return {
          ...prev,
          equippedRelicIds: prev.equippedRelicIds.filter((r) => r !== id),
        };
      }
      if (prev.equippedRelicIds.length < prev.unlockedRelicSlots) {
        return {
          ...prev,
          equippedRelicIds: [...prev.equippedRelicIds, id],
        };
      }
      // Replace first slot smoothly when full
      return {
        ...prev,
        equippedRelicIds: [...prev.equippedRelicIds.slice(1), id],
      };
    });
    soundFX.playFlag();
  };

  const startCampResearch = (buildingId: string) => {
    soundFX.unlock();
    const curLv = meta.campLevels[buildingId] ?? 0;
    const def = CAMP_BUILDINGS.find((b) => b.id === buildingId);
    if (!def || curLv >= def.upgradesMax) return;
    if (meta.activeResearch.some((r) => r.buildingId === buildingId)) return;
    if (meta.activeResearch.length >= meta.campSlotsUnlocked) {
      showNotice('All research slots busy');
      setCampTab('active');
      return;
    }
    const { blueprints, durationMs } = getCampResearchCost(curLv);
    if (meta.blueprints < blueprints) {
      showNotice(`Need ${blueprints} Blueprints`);
      return;
    }
    onUpdateMeta((prev) => ({
      ...prev,
      blueprints: prev.blueprints - blueprints,
      activeResearch: [
        ...prev.activeResearch,
        {
          slot: prev.activeResearch.length,
          buildingId,
          targetLevel: curLv + 1,
          startedAt: Date.now(),
          durationMs,
        },
      ],
    }));
    soundFX.playBuild();
    showNotice(`Researching ${def.name}...`);
  };

  const fightArena = (opponentName: string, opponentPower: number) => {
    soundFX.unlock();
    if (meta.arenaTickets <= 0) {
      showNotice('No arena tickets left today');
      return;
    }
    const ratio = playerPower / Math.max(1, opponentPower);
    const winProb = Math.min(0.95, Math.max(0.18, 0.5 + (ratio - 1) * 0.45));
    const won = Math.random() < winProb;
    const delta = won ? 22 : -10;
    onUpdateMeta((prev) => ({
      ...prev,
      arenaTickets: prev.arenaTickets - 1,
      arenaTrophies: Math.max(0, prev.arenaTrophies + delta),
      gems: won ? prev.gems + 6 : prev.gems,
      elixir: won ? prev.elixir + 25 : prev.elixir + 8,
      arenaLog: [
        {
          id: `log-${Date.now()}`,
          opponent: opponentName,
          won,
          trophyDelta: delta,
          timestamp: Date.now(),
        },
        ...prev.arenaLog.slice(0, 14),
      ],
    }));
    if (won) {
      soundFX.playVictory();
      showNotice(`Victory vs ${opponentName}! +${delta} trophies · +6 Gems`);
    } else {
      soundFX.playDefeat();
      showNotice(`Defeat vs ${opponentName}. ${delta} trophies`);
    }
  };

  const claimWeeklyTourney = () => {
    const weekKey = getWeekKey();
    if (meta.tourneyClaimedWeek === weekKey) {
      showNotice('Already claimed this week');
      return;
    }
    const gemPrize =
      playerRank === 1 ? 100 : playerRank === 2 ? 60 : playerRank === 3 ? 40 : playerRank <= 10 ? 20 : 10;
    onUpdateMeta((prev) => ({
      ...prev,
      gems: prev.gems + gemPrize,
      tourneyClaimedWeek: weekKey,
    }));
    soundFX.playVictory();
    showNotice(`Claimed Rank #${playerRank} reward: +${gemPrize} Gems!`);
  };

  // --- Sub-view: Weekly Tourney ---
  if (subView === 'tourney') {
    const weekKey = getWeekKey();
    const claimed = meta.tourneyClaimedWeek === weekKey;
    return (
      <div className="flex flex-col h-full meta-diamond-bg text-white safe-top safe-bottom">
        <header className="flex items-center justify-between px-3 py-2 bg-[#184140] border-b-2 border-[#0e2928] shrink-0">
          <div className="flex items-center gap-2">
            <PixelArtIcon kind="orc_avatar" size={30} className="border border-black" />
            <span className="font-pixel text-xs text-[#f5b841]">WEEKLY TOURNEY</span>
          </div>
          <button
            type="button"
            onClick={() => setShowTourneyRules((v) => !v)}
            className="pixel-btn-slate px-3 min-h-[36px] font-pixel text-[10px]"
          >
            RULES
          </button>
        </header>

        <div className="flex-1 overflow-y-auto pixel-scroll p-3 max-w-3xl w-full mx-auto space-y-3">
          <div className="bg-[#23213a] border-2 border-[#3e3a60] p-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] text-[#9aa5bf]">YOUR PLACE</div>
              <div className="font-pixel-display text-2xl text-white">#{playerRank}</div>
            </div>
            <div className="text-right">
              <div className="flex items-center justify-end gap-1 text-[#f5b841] font-mono-num text-lg font-bold">
                <Shield className="w-5 h-5 text-[#ff595e]" />
                {meta.shields} shields
              </div>
              <button
                type="button"
                disabled={claimed}
                onClick={claimWeeklyTourney}
                className={`mt-1 px-3 min-h-[34px] font-pixel text-[10px] ${
                  claimed ? 'pixel-btn-slate opacity-60' : 'pixel-btn-orange'
                }`}
              >
                {claimed ? 'CLAIMED' : 'CLAIM PRIZE'}
              </button>
            </div>
          </div>

          <div className="bg-[#1c1b30] border-2 border-[#343054] divide-y divide-[#2e2a4a]">
            {tourneyRanking.map((r, idx) => {
              const rank = idx + 1;
              const prize = rank === 1 ? 100 : rank === 2 ? 60 : rank === 3 ? 40 : rank <= 10 ? 20 : 0;
              return (
                <div
                  key={r.name}
                  className={`flex items-center justify-between px-3 py-2 text-xs font-mono-num ${
                    r.isPlayer ? 'bg-[#362c1c] border-y border-[#f5b841]' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 text-right font-bold text-[#9aa5bf]">{rank}</span>
                    <PixelArtIcon kind="orc_avatar" size={26} />
                    <span className={`truncate ${r.isPlayer ? 'text-[#f5b841] font-bold' : ''}`}>
                      {r.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[#f5b841] font-bold">{r.shields}</span>
                    {prize > 0 && (
                      <span className="text-[#4cc9f0] flex items-center gap-0.5 w-11 justify-end">
                        <Gem className="w-3.5 h-3.5" />
                        {prize}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {showTourneyRules && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3">
            <div className="meta-diamond-bg border-2 border-[#f5b841] max-w-sm w-full p-4 space-y-2">
              <h3 className="font-pixel text-sm text-[#f5b841]">COLLECT SHIELDS</h3>
              <p className="text-xs text-[#cbd5e1]">
                Shields come from campaign battles and the Deepforge — kept even after defeat!
              </p>
              <div className="bg-[#141322] p-2.5 border border-[#343054] text-xs font-mono-num space-y-1">
                <div className="flex justify-between"><span>New cell</span><span className="text-[#ff6b6b]">+5</span></div>
                <div className="flex justify-between"><span>Ogre or Crypt</span><span className="text-[#ff6b6b]">+7</span></div>
                <div className="flex justify-between"><span>Bone Dragon</span><span className="text-[#ff6b6b]">+10</span></div>
              </div>
              <button
                type="button"
                onClick={() => setShowTourneyRules(false)}
                className="w-full min-h-[42px] pixel-btn-orange font-pixel text-xs"
              >
                CLOSE
              </button>
            </div>
          </div>
        )}

        <footer className="p-2.5 bg-[#184140] border-t-2 border-[#0e2928] shrink-0">
          <button
            type="button"
            onClick={() => setSubView('none')}
            className="pixel-btn-blue px-4 min-h-[44px] font-pixel text-xs flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            BACK
          </button>
        </footer>
      </div>
    );
  }

  // --- Sub-view: Arena ---
  if (subView === 'arena') {
    const rivals = [
      ...INITIAL_ARENA_OPPONENTS,
      { id: 'player', name: 'You (Chief)', power: playerPower, trophies: meta.arenaTrophies, isPlayer: true },
    ].sort((a, b) => b.trophies - a.trophies);

    return (
      <div className="flex flex-col h-full meta-diamond-bg text-white safe-top safe-bottom">
        <header className="flex items-center justify-between px-3 py-2 bg-[#184140] border-b-2 border-[#0e2928] shrink-0">
          <span className="font-pixel text-xs text-[#f5b841]">ARENA · ELITE</span>
          <span className="font-mono-num text-xs text-[#ffd60a]">
            Tickets: {meta.arenaTickets} · PWR {playerPower}
          </span>
        </header>

        <div className="flex-1 overflow-y-auto pixel-scroll p-3 max-w-3xl w-full mx-auto space-y-2">
          {rivals.map((opp) => (
            <div
              key={opp.id}
              className={`flex items-center justify-between gap-2 px-3 py-2 border-2 ${
                opp.isPlayer
                  ? 'bg-[#362c1c] border-[#f5b841]'
                  : 'bg-[#23213a] border-[#343054]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <PixelArtIcon kind="orc_avatar" size={34} />
                <div className="min-w-0">
                  <div className="font-pixel text-[11px] truncate">{opp.name}</div>
                  <div className="text-[11px] text-[#62d159] font-mono-num">
                    PWR {opp.power}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono-num text-sm text-[#f5b841] flex items-center gap-1">
                  <Trophy className="w-4 h-4" />
                  {opp.trophies}
                </span>
                {!opp.isPlayer && (
                  <button
                    type="button"
                    disabled={meta.arenaTickets <= 0}
                    onClick={() => fightArena(opp.name, opp.power)}
                    className={`px-3 min-h-[38px] font-pixel text-[10px] ${
                      meta.arenaTickets > 0 ? 'pixel-btn-orange' : 'pixel-btn-slate opacity-50'
                    }`}
                  >
                    FIGHT
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {showArenaLog && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3">
            <div className="meta-diamond-bg border-2 border-[#f5b841] max-w-sm w-full p-4 space-y-2 max-h-[70dvh] overflow-y-auto">
              <h3 className="font-pixel text-sm text-[#f5b841]">BATTLE LOG</h3>
              {meta.arenaLog.length === 0 ? (
                <p className="text-xs text-[#9aa5bf]">No arena bouts yet.</p>
              ) : (
                meta.arenaLog.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between text-xs bg-[#141322] px-2.5 py-2 border border-[#343054]"
                  >
                    <span className={entry.won ? 'text-[#62d159]' : 'text-[#ef5c5c]'}>
                      {entry.won ? 'WIN' : 'LOSS'} vs {entry.opponent}
                    </span>
                    <span className="font-mono-num text-[#ffd60a]">
                      {entry.trophyDelta > 0 ? `+${entry.trophyDelta}` : entry.trophyDelta}
                    </span>
                  </div>
                ))
              )}
              <button
                type="button"
                onClick={() => setShowArenaLog(false)}
                className="w-full min-h-[40px] pixel-btn-slate font-pixel text-xs"
              >
                CLOSE
              </button>
            </div>
          </div>
        )}

        <footer className="flex items-center justify-between gap-2 p-2.5 bg-[#184140] border-t-2 border-[#0e2928] shrink-0">
          <button
            type="button"
            onClick={() => setSubView('none')}
            className="pixel-btn-blue px-4 min-h-[44px] font-pixel text-xs flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            BACK
          </button>
          <button
            type="button"
            onClick={() => setShowArenaLog(true)}
            className="pixel-btn-slate px-4 min-h-[44px] font-pixel text-xs"
          >
            BATTLE LOG
          </button>
        </footer>
      </div>
    );
  }

  // --- Main 5-Tab Meta Hub ---
  return (
    <div className="flex flex-col h-full meta-diamond-bg text-white overflow-hidden safe-top">
      {/* Dark-Teal Currency Bar */}
      <header className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#184140] border-b-2 border-[#0d2423] shrink-0 safe-x">
        <div className="flex items-center gap-2 shrink-0">
          <PixelArtIcon kind="orc_avatar" size={34} className="border-2 border-[#0d2423]" />
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2.5 flex-wrap justify-end">
          <div className="flex items-center gap-1 bg-[#102e2d] border border-[#2f6e6c] px-2 py-1 font-mono-num text-xs font-bold">
            <FlaskConical className="w-3.5 h-3.5 text-[#f472b6]" />
            <span>{meta.elixir}</span>
          </div>
          <div className="flex items-center gap-1 bg-[#102e2d] border border-[#2f6e6c] px-2 py-1 font-mono-num text-xs font-bold">
            <ScrollText className="w-3.5 h-3.5 text-[#93c5fd]" />
            <span>{meta.blueprints}</span>
          </div>
          <div className="flex items-center gap-1 bg-[#102e2d] border border-[#2f6e6c] px-2 py-1 font-mono-num text-xs font-bold">
            <Gem className="w-3.5 h-3.5 text-[#38bdf8]" />
            <span>{meta.gems}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !meta.audioMuted;
              soundFX.setMuted(next);
              onUpdateMeta((p) => ({ ...p, audioMuted: next }));
            }}
            className="pixel-btn-slate w-9 h-9 flex items-center justify-center shrink-0"
            aria-label="Toggle sound"
          >
            {meta.audioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Scrollable Tab Body */}
      <main className="flex-1 overflow-y-auto pixel-scroll p-3 max-w-5xl w-full mx-auto">
        {tab === 'bank' && (
          <div className="space-y-3">
            <h1 className="font-pixel-display text-base text-[#f5b841]">WAR CHEST & BANK</h1>
            <div className="bg-[#23213a] border-2 border-[#3e3a60] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-pixel text-sm text-white">Daily Supply Drop</h2>
                <p className="text-xs text-[#cbd5e1] mt-1">
                  Free standalone stash: +120 Elixir, +80 Blueprints, +30 Gems.
                </p>
              </div>
              <button
                type="button"
                disabled={meta.bankClaimedToday}
                onClick={() => {
                  onUpdateMeta((prev) => ({
                    ...prev,
                    elixir: prev.elixir + 120,
                    blueprints: prev.blueprints + 80,
                    gems: prev.gems + 30,
                    bankClaimedToday: true,
                  }));
                  soundFX.playCoin();
                  showNotice('Claimed daily stash!');
                }}
                className={`min-h-[44px] px-5 font-pixel text-xs shrink-0 ${
                  meta.bankClaimedToday ? 'pixel-btn-slate opacity-60' : 'pixel-btn-green'
                }`}
              >
                {meta.bankClaimedToday ? 'CLAIMED TODAY' : 'CLAIM FREE'}
              </button>
            </div>

            <div className="bg-[#23213a] border-2 border-[#3e3a60] p-4 space-y-2">
              <h2 className="font-pixel text-xs text-[#f5b841]">SETTINGS & LOCAL SAVE</h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMeta((p) => ({ ...p, longPressFlag: !p.longPressFlag }))
                  }
                  className="pixel-btn-slate px-3 min-h-[40px] font-pixel text-[10px]"
                >
                  Long-Press Flag: {meta.longPressFlag ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={onResetAll}
                  className="pixel-btn-red px-3 min-h-[40px] font-pixel text-[10px]"
                >
                  Reset Local Save
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'relics' && (
          <div className="space-y-4">
            {/* Pack shop */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => buyRelicPack(1)}
                className="pixel-btn-orange min-h-[54px] flex flex-col items-center justify-center p-2"
              >
                <span className="font-pixel text-[11px]">BUY X1</span>
                <span className="font-mono-num text-xs font-bold flex items-center gap-1">
                  <Gem className="w-3.5 h-3.5 text-[#0284c7]" /> 20
                </span>
              </button>
              <button
                type="button"
                onClick={() => buyRelicPack(10)}
                className="pixel-btn-orange min-h-[54px] flex flex-col items-center justify-center p-2"
              >
                <span className="font-pixel text-[11px]">BUY X10</span>
                <span className="font-mono-num text-xs font-bold flex items-center gap-1">
                  <Gem className="w-3.5 h-3.5 text-[#0284c7]" /> 180
                </span>
              </button>
            </div>

            {/* Equipped slots */}
            <div className="bg-[#23213a] border-2 border-[#3e3a60] p-3">
              <h2 className="font-pixel text-xs text-center text-[#f5b841] mb-2.5">
                IN BATTLE {meta.equippedRelicIds.length}/{meta.unlockedRelicSlots}
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: 3 }).map((_, idx) => {
                  const unlocked = idx < meta.unlockedRelicSlots;
                  const rid = meta.equippedRelicIds[idx];
                  if (unlocked && rid) {
                    const def = RELIC_DEFS[rid];
                    const owned = meta.relics[rid];
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedRelicId(rid)}
                        className="flex flex-col items-center p-2 bg-[#142a45] border-2 border-[#2a8ce8]"
                      >
                        <PixelArtIcon kind={rid} accent={def.accentColor} size={46} />
                        <span className="font-pixel text-[9px] text-white mt-1 truncate w-full text-center">
                          {def.name}
                        </span>
                        <span className="font-mono-num text-[9px] text-[#93c5fd]">
                          LV {owned.level}
                        </span>
                      </button>
                    );
                  }
                  if (unlocked) {
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-center p-3 bg-[#1a192b] border-2 border-dashed border-[#4c4875] text-[10px] text-[#9aa5bf]"
                      >
                        Empty Slot
                      </div>
                    );
                  }
                  const unlockCost = idx === 1 ? 120 : 400;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (meta.gems >= unlockCost) {
                          onUpdateMeta((p) => ({
                            ...p,
                            gems: p.gems - unlockCost,
                            unlockedRelicSlots: p.unlockedRelicSlots + 1,
                          }));
                          soundFX.playUpgrade();
                          showNotice('Unlocked extra relic slot!');
                        } else {
                          showNotice(`Need ${unlockCost} Gems`);
                        }
                      }}
                      className="flex flex-col items-center justify-center p-2 bg-[#1a192b] border-2 border-[#343054] hover:border-[#f5b841]"
                    >
                      <Lock className="w-5 h-5 text-[#f5b841] mb-1" />
                      <span className="font-pixel text-[8px] text-[#cbd5e1]">EXTRA SLOT</span>
                      <span className="font-mono-num text-[10px] text-[#38bdf8] flex items-center gap-0.5 mt-0.5">
                        <Gem className="w-3 h-3" /> {unlockCost}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* All 20 Relics Collection */}
            <div>
              <h2 className="font-pixel text-xs text-center text-[#f5b841] mb-2.5">
                COLLECTION ({RELIC_IDS.length} CARDS)
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                {RELIC_IDS.map((id) => {
                  const def = RELIC_DEFS[id];
                  const owned = meta.relics[id];
                  const upg = getRelicUpgradeCost(owned.level);
                  const canUpg = owned.copies >= upg.copies && meta.elixir >= upg.elixir;
                  const equipped = meta.equippedRelicIds.includes(id);
                  const frame =
                    def.rarity === 'epic'
                      ? 'border-[#9b4dca] bg-[#2a1936]'
                      : def.rarity === 'rare'
                      ? 'border-[#2a8ce8] bg-[#172b45]'
                      : 'border-[#c8a27c] bg-[#30261c]';
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedRelicId(id)}
                      className={`relative flex flex-col items-center p-2 border-2 text-center transition-transform active:scale-[0.98] ${frame}`}
                    >
                      {canUpg && (
                        <span className="absolute top-1 right-1 bg-[#4caf50] text-white text-[9px] font-bold px-1 border border-black">
                          UP
                        </span>
                      )}
                      <PixelArtIcon kind={id} accent={def.accentColor} size={46} />
                      <span className="font-pixel text-[9px] text-white mt-1 line-clamp-1">
                        {def.name}
                      </span>
                      <span className="text-[9px] font-mono-num text-[#e2e8f0]">
                        LV {owned.level} · {owned.copies}/{upg.copies}
                      </span>
                      <span className="text-[8px] uppercase text-[#cbd5e1] mt-0.5">
                        {equipped ? 'IN BATTLE' : def.rarity}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'battle' && (
          <div className="space-y-3">
            {hasActiveBattle && (
              <div className="bg-[#184140] border-2 border-[#62d159] p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-pixel text-xs text-[#62d159]">ACTIVE BATTLE</div>
                  <div className="text-xs text-white">{activeBattleLabel}</div>
                </div>
                <button
                  type="button"
                  onClick={onResumeBattle}
                  className="pixel-btn-green px-4 min-h-[44px] font-pixel text-xs shrink-0"
                >
                  RESUME
                </button>
              </div>
            )}

            {/* Quick Mode Buttons: Tourney & Arena */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSubView('tourney')}
                className="bg-[#23213a] border-2 border-[#f5b841] p-3 flex items-center justify-between hover:bg-[#2d294a]"
              >
                <div className="text-left">
                  <div className="font-pixel text-[11px] text-[#f5b841]">TOURNEY</div>
                  <div className="font-mono-num text-xs text-[#cbd5e1]">#{playerRank} · {meta.shields}</div>
                </div>
                <Shield className="w-6 h-6 text-[#ff595e]" />
              </button>
              <button
                type="button"
                onClick={() => setSubView('arena')}
                className="bg-[#23213a] border-2 border-[#3fb4ff] p-3 flex items-center justify-between hover:bg-[#2d294a]"
              >
                <div className="text-left">
                  <div className="font-pixel text-[11px] text-[#3fb4ff]">ARENA</div>
                  <div className="font-mono-num text-xs text-[#cbd5e1]">{meta.arenaTrophies} · {meta.arenaTickets} tix</div>
                </div>
                <Trophy className="w-6 h-6 text-[#ffd60a]" />
              </button>
            </div>

            {/* Campaign Mission List */}
            <h1 className="font-pixel-display text-sm text-[#f5b841] pt-1">CAMPAIGN MISSIONS</h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {CAMPAIGN_MISSIONS.map((m) => {
                const cleared = meta.completedMissionIds.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col p-3 border-2 ${
                      cleared
                        ? 'bg-[#1c2b26] border-[#4caf50]'
                        : 'bg-[#23213a] border-[#3e3a60]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-pixel text-[9px] text-[#9aa5bf]">{m.label}</div>
                        <div className="font-pixel text-xs text-white mt-0.5">{m.title}</div>
                      </div>
                      {m.hasDragon && (
                        <span className="flex items-center gap-0.5 text-[10px] font-mono-num text-[#fb923c] shrink-0">
                          <Flame className="w-3.5 h-3.5" /> 8:00
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#cbd5e1] font-mono-num mt-2">
                      Grid {m.cols}×{m.rows} · {m.crypts} Crypt · {m.villagers} Captives
                    </div>
                    <div className="text-[10px] text-[#ffd60a] font-mono-num mt-1 mb-3">
                      +{m.rewardElixir} Elixir · +{m.rewardBlueprints} BP · +{m.rewardGems} Gems
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartMission(m)}
                      className={`mt-auto w-full min-h-[42px] font-pixel text-xs ${
                        cleared ? 'pixel-btn-slate' : 'pixel-btn-orange'
                      }`}
                    >
                      {cleared ? 'REPLAY' : 'PLAY'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'camp' && (
          <div className="space-y-3">
            <div>
              <h1 className="font-pixel-display text-sm text-[#f5b841]">CAMP UPGRADES</h1>
              <p className="text-xs text-[#cbd5e1] mt-1">
                Research upgrades for blueprints. Research continues in real time during battle.
              </p>
            </div>
            <div className="grid grid-cols-2 border-b-2 border-[#343054]">
              <button
                type="button"
                onClick={() => setCampTab('buildings')}
                className={`min-h-[42px] font-pixel text-xs ${
                  campTab === 'buildings'
                    ? 'border-b-4 border-[#f5b841] text-[#f5b841] bg-[#23213a]'
                    : 'text-[#9aa5bf]'
                }`}
              >
                BUILDINGS
              </button>
              <button
                type="button"
                onClick={() => setCampTab('active')}
                className={`min-h-[42px] font-pixel text-xs ${
                  campTab === 'active'
                    ? 'border-b-4 border-[#f5b841] text-[#f5b841] bg-[#23213a]'
                    : 'text-[#9aa5bf]'
                }`}
              >
                ACTIVE {meta.activeResearch.length}/{meta.campSlotsUnlocked}
              </button>
            </div>

            {campTab === 'buildings' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {CAMP_BUILDINGS.map((b) => {
                  const locked = completedCount < b.unlockMissionIndex;
                  const curLv = meta.campLevels[b.id] ?? 0;
                  const { blueprints, durationMs } = getCampResearchCost(curLv);
                  const maxed = curLv >= b.upgradesMax;
                  const busy = meta.activeResearch.some((r) => r.buildingId === b.id);
                  return (
                    <div
                      key={b.id}
                      className={`flex flex-col p-2 border-2 text-center ${
                        locked
                          ? 'bg-[#1a1a28] border-[#303048] opacity-65'
                          : 'bg-[#17304d] border-[#2a8ce8]'
                      }`}
                    >
                      <div className="flex justify-center mb-1.5 relative">
                        <PixelArtIcon
                          kind={b.id}
                          accent={b.color}
                          size={50}
                          className={locked ? 'grayscale' : ''}
                        />
                        {locked && <Lock className="w-5 h-5 text-[#f5b841] absolute top-0 right-0" />}
                      </div>
                      <div className="font-pixel text-[10px] text-[#f5b841]">{b.name}</div>
                      {locked ? (
                        <div className="text-[10px] text-[#9aa5bf] mt-1">{b.unlockLabel}</div>
                      ) : (
                        <>
                          <div className="text-[10px] text-[#e2e8f0] mt-0.5">
                            Lv {curLv}/{b.upgradesMax}
                          </div>
                          <p className="text-[9px] text-[#93c5fd] mt-0.5 flex-1">{b.domainDesc}</p>
                          <button
                            type="button"
                            disabled={maxed || busy || meta.blueprints < blueprints}
                            onClick={() => startCampResearch(b.id)}
                            className={`mt-2 w-full min-h-[36px] font-pixel text-[9px] ${
                              maxed || busy
                                ? 'pixel-btn-slate opacity-60'
                                : meta.blueprints >= blueprints
                                ? 'pixel-btn-orange'
                                : 'pixel-btn-slate opacity-60'
                            }`}
                          >
                            {maxed
                              ? 'MAX'
                              : busy
                              ? 'RUNNING'
                              : `${blueprints} BP · ${formatDuration(durationMs)}`}
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2.5">
                {meta.activeResearch.length === 0 ? (
                  <div className="bg-[#23213a] border-2 border-[#f5b841] p-4 flex items-center justify-between">
                    <span className="text-xs text-[#e2e8f0]">Slot 1 is free</span>
                    <button
                      type="button"
                      onClick={() => setCampTab('buildings')}
                      className="pixel-btn-orange px-4 min-h-[38px] font-pixel text-[10px]"
                    >
                      CHOOSE
                    </button>
                  </div>
                ) : (
                  meta.activeResearch.map((r) => {
                    const def = CAMP_BUILDINGS.find((b) => b.id === r.buildingId);
                    const remaining = Math.max(0, r.startedAt + r.durationMs - Date.now());
                    const pct = Math.min(100, ((r.durationMs - remaining) / r.durationMs) * 100);
                    return (
                      <div key={r.buildingId} className="bg-[#23213a] border-2 border-[#2a8ce8] p-3">
                        <div className="flex justify-between text-xs font-pixel text-[#f5b841]">
                          <span>{def?.name} → Lv {r.targetLevel}</span>
                          <span className="font-mono-num">{formatDuration(remaining)}</span>
                        </div>
                        <div className="w-full h-3 bg-[#10101e] border border-[#3e3a60] mt-2 overflow-hidden">
                          <div className="h-full bg-[#62d159]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}

                {meta.campSlotsUnlocked < 2 && (
                  <div className="bg-[#1b1a2e] border-2 border-[#343054] p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Lock className="w-5 h-5 text-[#f5b841]" />
                      <div>
                        <div className="font-pixel text-[11px]">Slot 2</div>
                        <div className="text-[10px] text-[#9aa5bf]">One more research at a time</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (meta.gems >= 150) {
                          onUpdateMeta((p) => ({
                            ...p,
                            gems: p.gems - 150,
                            campSlotsUnlocked: 2,
                          }));
                          soundFX.playUpgrade();
                          showNotice('Slot 2 unlocked!');
                        } else {
                          showNotice('Need 150 Gems');
                        }
                      }}
                      className="pixel-btn-slate px-3 min-h-[38px] font-mono-num text-xs flex items-center gap-1"
                    >
                      <Gem className="w-3.5 h-3.5 text-[#38bdf8]" /> 150
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'deep' && (
          <div className="space-y-3">
            <div className="bg-[#b91c1c] border-2 border-[#f5b841] py-1.5 text-center font-pixel-display text-sm text-[#ffe66d]">
              THE DEEPFORGE
            </div>
            <div className="bg-[#d6a972] text-[#261708] border-2 border-[#6e461d] p-2.5 text-xs flex items-center gap-3">
              <div className="bg-[#1c2333] p-1 border-2 border-[#4f3215] shrink-0">
                <PixelArtIcon kind="war_forge" size={44} />
              </div>
              <div>
                <div className="font-bold text-[#782c0e]">Borin</div>
                <p>Thane Durgin wants it cleared by spring. I said: then pay the orcs.</p>
              </div>
            </div>

            <div className="bg-[#23213a] border-2 border-[#2a8ce8] p-4 flex items-center justify-between gap-3">
              <div>
                <div className="font-pixel text-sm text-[#f472b6]">GNOME VEINS</div>
                <div className="text-xs text-[#cbd5e1]">
                  Floor {meta.veinsFloor} · Elixir excavation dungeon
                </div>
              </div>
              <button
                type="button"
                disabled={meta.veinsKeys <= 0}
                onClick={() => onStartDeepforge('veins')}
                className={`px-5 min-h-[48px] font-pixel text-xs shrink-0 ${
                  meta.veinsKeys > 0 ? 'pixel-btn-green' : 'pixel-btn-slate opacity-60'
                }`}
              >
                ENTER ({meta.veinsKeys}/2)
              </button>
            </div>

            <div className="bg-[#23213a] border-2 border-[#ff9f1c] p-4 flex items-center justify-between gap-3">
              <div>
                <div className="font-pixel text-sm text-[#f5b841]">GNOME VAULTS</div>
                <div className="text-xs text-[#cbd5e1]">
                  Floor {meta.vaultsFloor} · Relic card treasury
                </div>
              </div>
              <button
                type="button"
                disabled={meta.vaultsKeys <= 0}
                onClick={() => onStartDeepforge('vaults')}
                className={`px-5 min-h-[48px] font-pixel text-xs shrink-0 ${
                  meta.vaultsKeys > 0 ? 'pixel-btn-green' : 'pixel-btn-slate opacity-60'
                }`}
              >
                ENTER ({meta.vaultsKeys}/2)
              </button>
            </div>

            <div className="bg-[#1b1a2a] border-2 border-[#302e47] p-5 text-center text-[#9aa5bf] font-pixel text-xs flex items-center justify-center gap-2">
              <Lock className="w-4 h-4 text-[#f5b841]" />
              <span>COMING SOON</span>
            </div>
          </div>
        )}
      </main>

      {/* Relic Detail / Upgrade Modal */}
      {selectedRelicId && (() => {
        const def = RELIC_DEFS[selectedRelicId];
        const owned = meta.relics[selectedRelicId];
        const upg = getRelicUpgradeCost(owned.level);
        const canUpg = owned.copies >= upg.copies && meta.elixir >= upg.elixir;
        const equipped = meta.equippedRelicIds.includes(selectedRelicId);
        return (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3">
            <div className="meta-diamond-bg border-2 border-[#f5b841] max-w-sm w-full p-4 space-y-3 text-center">
              <div className="flex justify-center">
                <PixelArtIcon kind={selectedRelicId} accent={def.accentColor} size={68} />
              </div>
              <div>
                <h3 className="font-pixel text-sm text-[#f5b841]">{def.name}</h3>
                <div className="text-[11px] uppercase text-[#93c5fd] mt-0.5">
                  {def.rarity} · {def.category} · LV {owned.level}
                </div>
              </div>
              <p className="text-xs text-[#e2e8f0] leading-relaxed">{def.description(owned.level)}</p>
              <div className="bg-[#141322] border border-[#343054] p-2 text-xs font-mono-num">
                Copies: {owned.copies}/{upg.copies} · Elixir cost: {upg.elixir}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => toggleEquipRelic(selectedRelicId)}
                  className={`min-h-[42px] font-pixel text-[10px] ${
                    equipped ? 'pixel-btn-slate' : 'pixel-btn-blue'
                  }`}
                >
                  {equipped ? 'UNEQUIP' : 'EQUIP'}
                </button>
                <button
                  type="button"
                  disabled={!canUpg}
                  onClick={() => upgradeRelic(selectedRelicId)}
                  className={`min-h-[42px] font-pixel text-[10px] ${
                    canUpg ? 'pixel-btn-green' : 'pixel-btn-slate opacity-60'
                  }`}
                >
                  UPGRADE
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRelicId(null)}
                className="w-full min-h-[38px] pixel-btn-slate font-pixel text-[10px]"
              >
                CLOSE
              </button>
            </div>
          </div>
        );
      })()}

      {/* Pack Opening Results */}
      {packResult && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
          <div className="meta-diamond-bg border-2 border-[#f5b841] max-w-md w-full p-4 space-y-3">
            <h3 className="font-pixel text-center text-sm text-[#f5b841]">RELICS FOUND!</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[55dvh] overflow-y-auto">
              {packResult.map((id, i) => (
                <div key={`${id}-${i}`} className="bg-[#1b2238] border border-[#2a8ce8] p-2 flex flex-col items-center text-center">
                  <PixelArtIcon kind={id} accent={RELIC_DEFS[id].accentColor} size={36} />
                  <span className="font-pixel text-[8px] mt-1">{RELIC_DEFS[id].name}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPackResult(null)}
              className="w-full min-h-[42px] pixel-btn-orange font-pixel text-xs"
            >
              COLLECT
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-[#141322] border-2 border-[#f5b841] px-4 py-2 font-pixel text-[10px] text-[#ffe66d] shadow-lg">
          {toast}
        </div>
      )}

      {/* Bottom 5-Tab Bar matching Meta Screenshots */}
      <nav className="grid grid-cols-5 bg-[#184140] border-t-2 border-[#0e2928] shrink-0 safe-bottom safe-x">
        {(
          [
            { id: 'bank', label: 'BANK', icon: ShoppingBag, badge: !meta.bankClaimedToday },
            { id: 'relics', label: 'RELICS', icon: Gem, badge: canUpgradeAnyRelic },
            { id: 'battle', label: 'BATTLE', icon: Sword, badge: hasActiveBattle },
            { id: 'camp', label: 'CAMP', icon: Tent, badge: meta.activeResearch.length === 0 && meta.blueprints >= 40 },
            { id: 'deep', label: 'DEEP', icon: Pickaxe, badge: meta.veinsKeys > 0 || meta.vaultsKeys > 0 },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[9px] font-pixel border-t-2 transition-colors ${
                active
                  ? 'bg-[#1f5675] border-[#f5b841] text-[#ffe66d]'
                  : 'border-transparent text-[#cbd5e1] hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
              {item.badge && (
                <span className="absolute top-1.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#ef4444] border border-black" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
