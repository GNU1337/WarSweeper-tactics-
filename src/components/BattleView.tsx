import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudRain,
  Crosshair,
  Flag,
  Hammer,
  HelpCircle,
  Pause,
  Pickaxe,
  Play,
  RotateCcw,
  Shield,
  Sun,
  Volume2,
  VolumeX,
  Wind,
  X,
  ZoomIn,
  ZoomOut,
  Flame,
  Home,
  Layers,
} from 'lucide-react';
import {
  BATTLE_BUILDINGS,
  BATTLE_UPGRADES,
  BUILDING_ORDER,
  getNextBuildingCost,
  MAULER_BASE,
  RELIC_DEFS,
  WARRIOR_BASE,
  WEATHER_INFO,
} from '../data/catalog';
import { soundFX } from '../game/audio';
import {
  activateTraderBuff,
  buyBattleUpgrade,
  clearDigQueue,
  demolishBuilding,
  getFarmYieldMultiplier,
  moveBuilding,
  pickRelicReward,
  placeBuilding,
  placeGreatHall,
  promoteWarrior,
  queueDigTile,
  rerollRelicReward,
  toggleAutoRecruit,
  toggleFlagTile,
} from '../game/simulation';
import { CameraView, renderBattleCanvas } from '../game/sprites';
import {
  BattleDrawerTab,
  BattleState,
  BuildableType,
  InputToolMode,
  MetaState,
} from '../types/game';
import { PixelArtIcon } from './PixelArtIcon';

interface BattleViewProps {
  battleRef: React.MutableRefObject<BattleState>;
  meta: MetaState;
  renderTick: number;
  onOpenMeta: () => void;
  onRestartMission: () => void;
  onNextMission: () => void;
  onToggleMute: () => void;
  onForceRedraw: () => void;
  onTogglePause: () => void;
  onSetSpeed: (s: 1 | 2 | 3) => void;
}

function formatMMSS(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function pad4(num: number): string {
  return String(Math.max(0, Math.floor(num))).padStart(4, '0');
}

export function BattleView({
  battleRef,
  meta,
  renderTick,
  onOpenMeta,
  onRestartMission,
  onNextMission,
  onToggleMute,
  onForceRedraw,
  onTogglePause,
  onSetSpeed,
}: BattleViewProps) {
  const state = battleRef.current;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [toolMode, setToolMode] = useState<InputToolMode>('dig');
  const [drawerTab, setDrawerTab] = useState<BattleDrawerTab>('none');
  const [desktopTab, setDesktopTab] = useState<'build' | 'upgrades' | 'relics'>('build');
  const [showHelp, setShowHelp] = useState(false);
  const [showWeatherTip, setShowWeatherTip] = useState(false);
  const [flashClass, setFlashClass] = useState('');
  const lastFlashSeq = useRef(state.supplyFlashSeq);

  // Camera state kept in ref for 60fps silky pan/zoom without React churn
  const camRef = useRef<CameraView>({
    offsetX: 0,
    offsetY: 0,
    tileSize: 42,
    dpr: 1,
    width: 390,
    height: 460,
  });
  const hoverTileRef = useRef<{ x: number; y: number } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    startX: number;
    startY: number;
    moved: boolean;
    startOffsetX: number;
    startOffsetY: number;
    longPressTimer: number | null;
    longPressFired: boolean;
    pinchStartDist: number;
    pinchStartSize: number;
    isMiddle: boolean;
  }>({
    startX: 0,
    startY: 0,
    moved: false,
    startOffsetX: 0,
    startOffsetY: 0,
    longPressTimer: null,
    longPressFired: false,
    pinchStartDist: 0,
    pinchStartSize: 42,
    isMiddle: false,
  });

  // Trigger LED yellow flash on supply gain
  useEffect(() => {
    if (state.supplyFlashSeq !== lastFlashSeq.current) {
      lastFlashSeq.current = state.supplyFlashSeq;
      setFlashClass('led-flash');
      const t = window.setTimeout(() => setFlashClass(''), 560);
      return () => window.clearTimeout(t);
    }
  }, [state.supplyFlashSeq, renderTick]);

  const clampCamera = useCallback(() => {
    const cam = camRef.current;
    const s = battleRef.current;
    const mapW = s.cols * cam.tileSize;
    const mapH = s.rows * cam.tileSize;
    const margin = 48;
    if (mapW <= cam.width) {
      cam.offsetX = Math.round((cam.width - mapW) / 2);
    } else {
      cam.offsetX = Math.min(margin, Math.max(cam.width - mapW - margin, cam.offsetX));
    }
    if (mapH <= cam.height) {
      cam.offsetY = Math.round((cam.height - mapH) / 2);
    } else {
      cam.offsetY = Math.min(margin, Math.max(cam.height - mapH - margin, cam.offsetY));
    }
  }, [battleRef]);

  const centerOnHallOrMap = useCallback(() => {
    const cam = camRef.current;
    const s = battleRef.current;
    const hall = s.buildings.find((b) => b.type === 'great_hall');
    if (hall) {
      cam.offsetX = cam.width / 2 - (hall.x + 0.5) * cam.tileSize;
      cam.offsetY = cam.height / 2 - (hall.y + 0.5) * cam.tileSize;
    } else {
      cam.offsetX = (cam.width - s.cols * cam.tileSize) / 2;
      cam.offsetY = (cam.height - s.rows * cam.tileSize) / 2;
    }
    clampCamera();
  }, [battleRef, clampCamera]);

  const adjustZoom = useCallback(
    (delta: number, anchorX?: number, anchorY?: number) => {
      const cam = camRef.current;
      const oldSize = cam.tileSize;
      const newSize = Math.max(26, Math.min(76, Math.round(oldSize + delta)));
      if (newSize === oldSize) return;
      const ax = anchorX ?? cam.width / 2;
      const ay = anchorY ?? cam.height / 2;
      const worldX = (ax - cam.offsetX) / oldSize;
      const worldY = (ay - cam.offsetY) / oldSize;
      cam.tileSize = newSize;
      cam.offsetX = ax - worldX * newSize;
      cam.offsetY = ay - worldY * newSize;
      clampCamera();
    },
    [clampCamera]
  );

  // Canvas resize & crisp DPR setup
  useEffect(() => {
    const updateSize = () => {
      const el = containerRef.current;
      const canvas = canvasRef.current;
      if (!el || !canvas) return;
      const rect = el.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(200, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
      const firstInit = camRef.current.width === 390 && camRef.current.offsetX === 0;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      camRef.current.width = w;
      camRef.current.height = h;
      camRef.current.dpr = dpr;
      if (firstInit) {
        const s = battleRef.current;
        const fitTile = Math.floor(Math.min((w - 12) / s.cols, (h - 12) / s.rows));
        camRef.current.tileSize = Math.max(36, Math.min(54, fitTile));
        centerOnHallOrMap();
      } else {
        clampCamera();
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [battleRef, centerOnHallOrMap, clampCamera]);

  // Continuous 60fps canvas paint loop decoupled from React re-renders
  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const cam = camRef.current;
          ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
          renderBattleCanvas(ctx, battleRef.current, cam, hoverTileRef.current);
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [battleRef]);

  // Keyboard shortcuts for Windows PC
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (key === ' ') {
        e.preventDefault();
        onTogglePause();
      } else if (key === '1') {
        onSetSpeed(1);
      } else if (key === '2') {
        onSetSpeed(2);
      } else if (key === '3') {
        onSetSpeed(3);
      } else if (key === 'f') {
        setToolMode((m) => (m === 'flag' ? 'dig' : 'flag'));
      } else if (key === 'q') {
        setToolMode((m) => (m === 'queue' ? 'dig' : 'queue'));
      } else if (key === 'b') {
        setDrawerTab((t) => (t === 'build' ? 'none' : 'build'));
        setDesktopTab('build');
      } else if (key === 'u') {
        setDrawerTab((t) => (t === 'upgrades' ? 'none' : 'upgrades'));
        setDesktopTab('upgrades');
      } else if (key === 'r') {
        setDrawerTab((t) => (t === 'relics' ? 'none' : 'relics'));
        setDesktopTab('relics');
      } else if (key === 'escape') {
        battleRef.current.placingType = null;
        battleRef.current.movingBuildingId = null;
        battleRef.current.selectedBuildingId = null;
        setDrawerTab('none');
        onForceRedraw();
      } else if (key === 'w' || key === 'arrowup') {
        camRef.current.offsetY += 36;
        clampCamera();
      } else if (key === 's' || key === 'arrowdown') {
        camRef.current.offsetY -= 36;
        clampCamera();
      } else if (key === 'a' || key === 'arrowleft') {
        camRef.current.offsetX += 36;
        clampCamera();
      } else if (key === 'd' || key === 'arrowright') {
        camRef.current.offsetX -= 36;
        clampCamera();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [battleRef, clampCamera, onForceRedraw, onSetSpeed, onTogglePause]);

  // Wheel zoom with passive:false
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      adjustZoom(e.deltaY < 0 ? 5 : -5, e.clientX - rect.left, e.clientY - rect.top);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [adjustZoom]);

  const screenToTile = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    const cam = camRef.current;
    const tx = Math.floor((lx - cam.offsetX) / cam.tileSize);
    const ty = Math.floor((ly - cam.offsetY) / cam.tileSize);
    const s = battleRef.current;
    if (tx < 0 || ty < 0 || tx >= s.cols || ty >= s.rows) return null;
    return { x: tx, y: ty };
  };

  const handleTileAction = (tx: number, ty: number, forceFlag = false) => {
    soundFX.unlock();
    const s = battleRef.current;
    if (s.phase === 'victory' || s.phase === 'defeat' || s.rewardChoices) return;

    if (s.phase === 'place_hall') {
      if (placeGreatHall(s, meta, tx, ty)) {
        centerOnHallOrMap();
        onForceRedraw();
      }
      return;
    }

    if (s.movingBuildingId) {
      if (moveBuilding(s, s.movingBuildingId, tx, ty)) {
        onForceRedraw();
      }
      return;
    }

    if (s.placingType) {
      if (placeBuilding(s, meta, s.placingType, tx, ty)) {
        onForceRedraw();
      }
      return;
    }

    const tile = s.grid[ty]?.[tx];
    if (!tile) return;

    // Right-click or Flag mode flags unrevealed tiles
    if (forceFlag || (toolMode === 'flag' && !tile.revealed)) {
      toggleFlagTile(s, tx, ty);
      onForceRedraw();
      return;
    }

    // Selecting an existing building opens inspector
    if (tile.buildingId) {
      s.selectedBuildingId = s.selectedBuildingId === tile.buildingId ? null : tile.buildingId;
      onForceRedraw();
      return;
    }

    // Otherwise queue dig / tree chop / vein mine
    if (queueDigTile(s, meta, tx, ty)) {
      s.selectedBuildingId = null;
      onForceRedraw();
    } else if (s.selectedBuildingId) {
      s.selectedBuildingId = null;
      onForceRedraw();
    }
  };

  const clearLongPress = () => {
    if (gestureRef.current.longPressTimer !== null) {
      window.clearTimeout(gestureRef.current.longPressTimer);
      gestureRef.current.longPressTimer = null;
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundFX.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const g = gestureRef.current;
    if (pointersRef.current.size === 2) {
      clearLongPress();
      const pts = Array.from(pointersRef.current.values());
      g.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      g.pinchStartSize = camRef.current.tileSize;
      g.moved = true;
      return;
    }

    g.startX = e.clientX;
    g.startY = e.clientY;
    g.startOffsetX = camRef.current.offsetX;
    g.startOffsetY = camRef.current.offsetY;
    g.moved = false;
    g.longPressFired = false;
    g.isMiddle = e.button === 1;

    if (
      e.button === 0 &&
      toolMode === 'queue' &&
      e.pointerType !== 'touch' &&
      !battleRef.current.placingType &&
      !battleRef.current.movingBuildingId &&
      battleRef.current.phase !== 'place_hall'
    ) {
      // Desktop drag-paint starts cleanly on mouse down (unless clicking a building)
      const hit = screenToTile(e.clientX, e.clientY);
      const hitTile = hit ? battleRef.current.grid[hit.y]?.[hit.x] : undefined;
      if (hit && hitTile && !hitTile.buildingId) {
        if (queueDigTile(battleRef.current, meta, hit.x, hit.y, false)) {
          battleRef.current.selectedBuildingId = null;
          onForceRedraw();
        }
      }
    }

    if (e.button === 0 && e.pointerType === 'touch' && toolMode !== 'queue' && meta.longPressFlag) {
      clearLongPress();
      const cx = e.clientX;
      const cy = e.clientY;
      g.longPressTimer = window.setTimeout(() => {
        const hit = screenToTile(cx, cy);
        if (hit && !g.moved) {
          g.longPressFired = true;
          handleTileAction(hit.x, hit.y, true);
        }
      }, 380);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    hoverTileRef.current = screenToTile(e.clientX, e.clientY);
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const g = gestureRef.current;
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const rect = e.currentTarget.getBoundingClientRect();
      const targetSize = Math.round(g.pinchStartSize * (dist / Math.max(10, g.pinchStartDist)));
      adjustZoom(targetSize - camRef.current.tileSize, midX - rect.left, midY - rect.top);
      return;
    }

    // Drag-queue painting mode (paint tiles without panning!)
    if (toolMode === 'queue' && !g.isMiddle && !battleRef.current.placingType && !battleRef.current.movingBuildingId && battleRef.current.phase !== 'place_hall') {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (Math.hypot(dx, dy) > 8) {
        g.moved = true;
      }
      const hit = screenToTile(e.clientX, e.clientY);
      if (hit && g.moved) {
        if (queueDigTile(battleRef.current, meta, hit.x, hit.y, true)) {
          onForceRedraw();
        }
      }
      return;
    }

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (Math.hypot(dx, dy) > 10) {
      g.moved = true;
      clearLongPress();
    }
    if (g.moved || g.isMiddle) {
      camRef.current.offsetX = g.startOffsetX + dx;
      camRef.current.offsetY = g.startOffsetY + dy;
      clampCamera();
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    clearLongPress();
    const g = gestureRef.current;
    const wasPinch = pointersRef.current.size >= 2;
    pointersRef.current.delete(e.pointerId);

    if (e.button === 1 || wasPinch || g.longPressFired) return;
    if (!g.moved) {
      const hit = screenToTile(e.clientX, e.clientY);
      if (hit) {
        // Avoid double-toggling on desktop when queue mouse-down already toggled
        const s = battleRef.current;
        const hitTile = s.grid[hit.y]?.[hit.x];
        if (
          toolMode === 'queue' &&
          e.button === 0 &&
          e.pointerType !== 'touch' &&
          !s.placingType &&
          !s.movingBuildingId &&
          s.phase !== 'place_hall' &&
          hitTile &&
          !hitTile.buildingId
        ) {
          return;
        }
        if (e.button === 2) {
          handleTileAction(hit.x, hit.y, true);
        } else if (e.button === 0) {
          handleTileAction(hit.x, hit.y, false);
        }
      }
    }
  };

  const workerCount = state.allies.filter((a) => a.kind === 'worker').length;
  const warriorCount = state.allies.filter((a) => a.kind !== 'worker').length;
  const queuedCount = state.grid.reduce(
    (sum, row) => sum + row.reduce((rs, t) => rs + (t.digQueued ? 1 : 0), 0),
    0
  );
  const selectedBld = state.buildings.find((b) => b.id === state.selectedBuildingId) ?? null;

  const progressPct = useMemo(() => {
    const total = state.cryptsTotal + state.villagersTotal + (state.mission.hasDragon ? 1 : 0);
    const done =
      state.cryptsBroken + state.villagersFreed + (state.mission.hasDragon && state.dragonSlain ? 1 : 0);
    return Math.round((done / Math.max(1, total)) * 100);
  }, [state.cryptsBroken, state.cryptsTotal, state.villagersFreed, state.villagersTotal, state.dragonSlain, state.mission.hasDragon]);

  const weatherMeta = WEATHER_INFO[state.weather];

  const WeatherIcon =
    state.weather === 'sun' ? Sun : state.weather === 'rain' ? CloudRain : Wind;

  const selectBuildType = (type: BuildableType) => {
    soundFX.unlock();
    const cost = getNextBuildingCost(type, state.ownedCounts[type], state.masonCostFactor);
    if (state.supplies < cost) {
      return;
    }
    state.placingType = state.placingType === type ? null : type;
    state.movingBuildingId = null;
    state.selectedBuildingId = null;
    setDrawerTab('none');
    onForceRedraw();
  };

  const renderTabPanelContent = (activeTab: 'build' | 'upgrades' | 'relics') => {
    if (activeTab === 'build') {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
          {BUILDING_ORDER.map((type) => {
            const def = BATTLE_BUILDINGS[type];
            const owned = state.ownedCounts[type];
            const cost = getNextBuildingCost(type, owned, state.masonCostFactor);
            const affordable = state.supplies >= cost;
            const isPlacing = state.placingType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => selectBuildType(type)}
                className={`relative flex flex-col items-center p-1.5 text-left transition-transform active:scale-[0.98] border-2 ${
                  isPlacing
                    ? 'bg-[#2b426b] border-[#ffd60a]'
                    : affordable
                    ? 'bg-[#232b42] border-[#4b5a82] hover:border-[#f5b841]'
                    : 'bg-[#1a1d2c] border-[#2d3247] opacity-65'
                }`}
              >
                <div className="w-full aspect-square max-h-[68px] flex items-center justify-center bg-[#151a28] overflow-hidden mb-1">
                  <PixelArtIcon kind={type} size={56} className={affordable ? '' : 'grayscale'} />
                </div>
                <div className="w-full flex items-center justify-between gap-1">
                  <span className="font-pixel text-[10px] text-[#f4f4f8] truncate">{def.name}</span>
                  {owned > 0 && (
                    <span className="font-mono-num text-[9px] text-[#9bb1d4]">×{owned}</span>
                  )}
                </div>
                <div className="w-full flex items-center justify-between mt-0.5">
                  <span
                    className={`font-mono-num text-[11px] font-bold ${
                      affordable ? 'text-[#ffd60a]' : 'text-[#ef5c5c]'
                    }`}
                  >
                    {cost}
                  </span>
                  <span className="font-mono-num text-[9px] text-[#9aa5bf] truncate">
                    {def.statLabel.split(' · ')[0]}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      );
    }

    if (activeTab === 'upgrades') {
      return (
        <div className="flex flex-col gap-2">
          {BATTLE_UPGRADES.map((u) => {
            const lvl = state.upgradeLevels[u.id];
            const maxed = lvl >= u.maxLevel;
            const affordable = state.supplies >= u.cost && !maxed;
            return (
              <div
                key={u.id}
                className="flex items-center gap-2.5 p-2 bg-[#232b42] border-2 border-[#3c4a70]"
              >
                <div className="border border-[#111827] bg-[#151a28] p-0.5 shrink-0">
                  <PixelArtIcon kind={u.id} size={46} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-pixel text-[11px] text-[#f5b841] truncate">{u.name}</span>
                    <div className="flex gap-1">
                      {Array.from({ length: u.maxLevel }).map((_, i) => (
                        <span
                          key={i}
                          className={`w-2.5 h-2.5 border border-black ${
                            i < lvl ? 'bg-[#62d159]' : 'bg-[#121622]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-[#cbd5e1] leading-tight mt-0.5">{u.desc}</p>
                  <button
                    type="button"
                    disabled={!affordable}
                    onClick={() => {
                      buyBattleUpgrade(state, meta, u.id);
                      onForceRedraw();
                    }}
                    className={`mt-1.5 w-full min-h-[36px] px-2 font-pixel text-[10px] ${
                      maxed
                        ? 'pixel-btn-slate opacity-60 cursor-not-allowed'
                        : affordable
                        ? 'pixel-btn-orange'
                        : 'pixel-btn-slate opacity-60 cursor-not-allowed'
                    }`}
                  >
                    {maxed ? 'MAXED' : `BUY · ${u.cost}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // Relics active in this battle
    return (
      <div className="grid grid-cols-1 gap-2">
        {state.activeRelicIds.length === 0 ? (
          <p className="text-xs text-[#9aa5bf] py-4 text-center">No active relics equipped.</p>
        ) : (
          state.activeRelicIds.map((rid) => {
            const def = RELIC_DEFS[rid];
            const lv = meta.relics[rid]?.level ?? 1;
            const frameColor =
              def.rarity === 'epic'
                ? 'border-[#9b4dca]'
                : def.rarity === 'rare'
                ? 'border-[#2a8ce8]'
                : 'border-[#c8a27c]';
            return (
              <div
                key={rid}
                className={`flex items-start gap-2.5 p-2 bg-[#1c2336] border-2 ${frameColor}`}
              >
                <PixelArtIcon kind={rid} accent={def.accentColor} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-pixel text-[10px] text-[#f5b841] truncate">{def.name}</span>
                    <span className="font-mono-num text-[10px] text-[#93c5fd] shrink-0">LV {lv}</span>
                  </div>
                  <p className="text-[11px] text-[#d5deed] leading-snug mt-0.5">
                    {def.description(lv)}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    );
  };

  const renderInspectorPanel = () => {
    if (!selectedBld) return null;
    const isHall = selectedBld.type === 'great_hall';
    const bDef = isHall ? null : BATTLE_BUILDINGS[selectedBld.type as BuildableType];
    const farmMult =
      selectedBld.type === 'wheat_farm' || selectedBld.type === 'pig_farm'
        ? getFarmYieldMultiplier(state, meta, selectedBld.x, selectedBld.y)
        : 1;
    const baseIncome = selectedBld.type === 'wheat_farm' ? 30 : selectedBld.type === 'pig_farm' ? 65 : 20;
    const refund = isHall
      ? 0
      : state.lastPaidCosts[selectedBld.type as BuildableType][
          state.lastPaidCosts[selectedBld.type as BuildableType].length - 1
        ] ?? selectedBld.paidCost;
    const barracksCount = state.buildings.filter((b) => b.type === 'barracks').length;

    return (
      <div className="bg-[#181f33] border-2 border-[#f5b841] p-2.5 text-[#f4f4f8]">
        <div className="flex items-start justify-between gap-2 border-b border-[#323e61] pb-2">
          <div className="flex items-center gap-2 min-w-0">
            <PixelArtIcon kind={selectedBld.type} size={40} />
            <div className="min-w-0">
              <h3 className="font-pixel text-xs text-[#f5b841] truncate">
                {isHall ? 'GREAT HALL' : bDef?.name.toUpperCase()}
              </h3>
              <p className="font-mono-num text-[11px] text-[#cbd5e1]">
                HP {Math.ceil(selectedBld.hp)} / {selectedBld.maxHp} · ARM {selectedBld.armor}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              state.selectedBuildingId = null;
              onForceRedraw();
            }}
            className="pixel-btn-red w-8 h-8 flex items-center justify-center shrink-0"
            aria-label="Close inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Barracks inspector details matching screenshot IMG_0842 */}
        {selectedBld.type === 'barracks' && (
          <div className="mt-2 space-y-2 text-[11px]">
            <div className="flex items-center justify-between text-[#cbd5e1]">
              <span>Recruit cost</span>
              <span className="font-mono-num text-[#ffd60a]">
                {WARRIOR_BASE.recruitCost} / {WARRIOR_BASE.recruitInterval}s
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                toggleAutoRecruit(state, selectedBld.id);
                onForceRedraw();
              }}
              className={`w-full min-h-[38px] font-pixel text-[10px] ${
                selectedBld.autoRecruit ? 'pixel-btn-green' : 'pixel-btn-slate'
              }`}
            >
              Auto Recruit: {selectedBld.autoRecruit ? 'ON' : 'OFF'}
            </button>
            <div className="bg-[#111726] p-1.5 border border-[#2a3450] font-mono-num text-[10px] text-[#cbd5e1] space-y-0.5">
              <div className="flex justify-between">
                <span>Warriors</span>
                <span>
                  {warriorCount} / {state.warriorCap}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Warrior HP / DMG</span>
                <span>
                  {WARRIOR_BASE.hp} · {(WARRIOR_BASE.damage * Math.pow(1.07, barracksCount)).toFixed(2)}/{WARRIOR_BASE.attackInterval}s
                </span>
              </div>
              <div className="flex justify-between text-[#62d159]">
                <span>Barracks Bonus</span>
                <span>×1.07 warrior damage</span>
              </div>
            </div>
          </div>
        )}

        {/* House inspector details */}
        {selectedBld.type === 'house' && (() => {
          const remaining = Math.max(0, selectedBld.workerSpawnTimer ?? 20);
          const pct = Math.min(100, ((20 - remaining) / 20) * 100);
          const underCap = workerCount < state.workerCap;
          return (
            <div className="mt-2 space-y-2 text-[11px]">
              <div className="bg-[#111726] p-2 border border-[#2a3450] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[#cbd5e1]">Workers</span>
                  <span className="font-mono-num font-bold text-[#62d159]">
                    {workerCount} / {state.workerCap}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#cbd5e1]">Next worker</span>
                  <span className="font-mono-num text-[#ffd60a]">
                    {underCap ? `${remaining.toFixed(1)}s / 20s` : 'Cap full'}
                  </span>
                </div>
                <div className="w-full h-2 bg-[#090c14] border border-[#2a3450] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      underCap ? 'bg-[#62d159]' : 'bg-[#4b5675]'
                    }`}
                    style={{ width: `${underCap ? pct : 100}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-[#9aa5bf] pt-0.5">
                  <span>Passive tax</span>
                  <span className="font-mono-num text-[#ffd60a]">
                    +{Math.round(12 * (1 + (meta.campLevels.house ?? 0) * 0.1) * (state.traderBuffTimer > 0 ? 2 : 1))} / 10s
                  </span>
                </div>
              </div>
            </div>
          );
        })()}

        {/* War Forge promotion action */}
        {selectedBld.type === 'war_forge' && (
          <div className="mt-2">
            <button
              type="button"
              onClick={() => {
                promoteWarrior(state, meta, selectedBld.id);
                onForceRedraw();
              }}
              className="w-full min-h-[40px] pixel-btn-orange font-pixel text-[10px]"
            >
              Promote Mauler ({MAULER_BASE.promoteCost})
            </button>
          </div>
        )}

        {/* Farm / Hall income readout */}
        {(selectedBld.type === 'wheat_farm' ||
          selectedBld.type === 'pig_farm' ||
          selectedBld.type === 'great_hall') && (
          <div className="mt-2 flex items-center justify-between text-[11px] bg-[#111726] px-2 py-1.5 border border-[#2a3450]">
            <span className="text-[#cbd5e1]">Income rate</span>
            <span className="font-mono-num font-bold text-[#ffd60a]">
              +{Math.round(baseIncome * farmMult)} / 5s
            </span>
          </div>
        )}

        {!isHall && bDef && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                demolishBuilding(state, meta, selectedBld.id);
                onForceRedraw();
              }}
              className="min-h-[40px] pixel-btn-red font-pixel text-[9px] px-1"
            >
              Demolish +{refund}
            </button>
            <button
              type="button"
              disabled={selectedBld.holdsBorder || state.supplies < bDef.moveCost}
              onClick={() => {
                state.movingBuildingId = selectedBld.id;
                state.placingType = null;
                state.selectedBuildingId = null;
                onForceRedraw();
              }}
              className={`min-h-[40px] font-pixel text-[9px] px-1 ${
                selectedBld.holdsBorder || state.supplies < bDef.moveCost
                  ? 'pixel-btn-slate opacity-55 cursor-not-allowed'
                  : 'pixel-btn-blue'
              }`}
            >
              Move ({bDef.moveCost})
            </button>
          </div>
        )}
        {!isHall && selectedBld.holdsBorder && (
          <p className="text-[10px] text-[#9aa5bf] mt-1.5">
            Buildings that hold your border stay put.
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full w-full bg-[#c0c0c0] text-[#141414] overflow-hidden safe-top">
      {/* Classic Win95 Cobalt Blue Title Bar */}
      <header className="flex items-center justify-between gap-2 px-2 py-1.5 bg-[#0047ab] text-white shrink-0 border-b-2 border-[#002f70] safe-x">
        <div className="flex items-center gap-2 min-w-0">
          <PixelArtIcon kind="orc_avatar" size={26} className="border border-[#102542]" />
          <div className="min-w-0">
            <div className="font-pixel text-[11px] leading-none truncate">
              {state.mission.label}
            </div>
            <div className="text-[10px] text-blue-100 leading-tight truncate hidden sm:block">
              {state.mission.title}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="flex items-center gap-1 bg-[#003580] px-1.5 py-1 border border-[#4a85d6] font-mono-num text-[11px] font-bold"
            title="Shields (kept even on defeat)"
          >
            <Shield className="w-3.5 h-3.5 text-[#ff6b6b]" />
            <span>{meta.shields + state.shieldsEarned}</span>
          </div>
          <button
            type="button"
            onClick={onOpenMeta}
            className="win-outset-btn px-2 h-8 flex items-center gap-1 font-pixel text-[10px] whitespace-nowrap shrink-0"
          >
            <Home className="w-3.5 h-3.5" />
            <span>HUB</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="win-outset-btn w-8 h-8 flex items-center justify-center shrink-0"
            aria-label={meta.audioMuted ? 'Unmute audio' : 'Mute audio'}
          >
            {meta.audioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            className="win-outset-btn w-8 h-8 flex items-center justify-center shrink-0"
            aria-label="Controls and clues guide"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRestartMission}
            className="win-outset-btn w-8 h-8 flex items-center justify-center shrink-0"
            aria-label="Restart battle"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Responsive Split: Vertical Stack on Mobile, Side-Docked Panel on Desktop */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left / Main Battlefield Column */}
        <div className="flex-1 flex flex-col min-h-0 min-w-0">
          {/* Beveled LED Telemetry Panel */}
          <div className="win-outset px-2 py-1.5 shrink-0 flex flex-col gap-1.5 safe-x">
            <div className="flex items-stretch gap-2">
              {/* Supplies LED */}
              <div className="flex flex-col items-center shrink-0 w-[84px] sm:w-[98px]">
                <span className="text-[10px] font-bold leading-none mb-0.5 whitespace-nowrap">
                  Supplies
                </span>
                <div
                  className={`win-led-box w-full h-9 flex items-center justify-center text-lg sm:text-xl font-bold led-red ${flashClass}`}
                >
                  {pad4(state.supplies)}
                </div>
              </div>

              {/* Center Objective Card */}
              <div className="win-inset flex-1 min-w-0 px-2 py-1 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold leading-tight">
                  <span className="truncate">{state.mission.title}</span>
                  {state.mission.hasDragon && !state.dragonSlain && (
                    <span
                      className={`font-mono-num flex items-center gap-0.5 shrink-0 ${
                        state.dragonSpawned || state.dragonTimer <= 45
                          ? 'text-[#b91c1c] font-bold'
                          : state.dragonTimer <= 120
                          ? 'text-[#b45309]'
                          : 'text-[#1e293b]'
                      }`}
                    >
                      <Flame className="w-3 h-3 text-[#ea580c]" />
                      {state.dragonSpawned ? 'LIVE' : formatMMSS(state.dragonTimer)}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono-num leading-tight text-[#1e1e1e]">
                  <span>
                    Crypt: {state.cryptsBroken}/{state.cryptsTotal}
                  </span>
                  <span>
                    Freed: {state.villagersFreed}/{state.villagersTotal}
                  </span>
                  {state.mission.hasDragon && (
                    <span className={state.dragonSlain ? 'text-[#15803d] font-bold' : ''}>
                      Dragon: {state.dragonSlain ? 'Slain' : '0/1'}
                    </span>
                  )}
                </div>
                <div className="w-full h-2 bg-[#808080] border border-[#525252] mt-0.5 overflow-hidden">
                  <div
                    className="h-full bg-[#15803d] transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Unexplored LED */}
              <div className="flex flex-col items-center shrink-0 w-[84px] sm:w-[98px]">
                <span className="text-[10px] font-bold leading-none mb-0.5 whitespace-nowrap">
                  Unexplored
                </span>
                <div className="win-led-box w-full h-9 flex items-center justify-center text-lg sm:text-xl font-bold led-red">
                  {pad4(state.unexploredCount)}
                </div>
              </div>
            </div>

            {/* Secondary Strip: Units, Weather, Speed/Pause */}
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono-num">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-bold whitespace-nowrap">
                  W {workerCount}/{state.workerCap}
                </span>
                <span className="font-bold whitespace-nowrap">
                  ⚔ {warriorCount}/{state.warriorCap}
                </span>
                <button
                  type="button"
                  onClick={() => setShowWeatherTip((v) => !v)}
                  className="win-outset-btn px-1.5 h-7 flex items-center gap-1 text-[10px] font-bold whitespace-nowrap shrink-0"
                  title={weatherMeta.bonusText}
                >
                  <WeatherIcon className="w-3.5 h-3.5 text-[#0f172a]" />
                  <span>{weatherMeta.shortBonus}</span>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {([1, 2, 3] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => onSetSpeed(spd)}
                    className={`w-7 h-7 text-[10px] font-bold font-mono-num ${
                      state.speed === spd && state.phase === 'playing'
                        ? 'win-inset bg-[#94a3b8] text-black'
                        : 'win-outset-btn'
                    }`}
                  >
                    {spd}×
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="win-outset-btn w-8 h-7 flex items-center justify-center"
                  aria-label={state.phase === 'paused' ? 'Resume' : 'Pause'}
                >
                  {state.phase === 'paused' ? (
                    <Play className="w-3.5 h-3.5" />
                  ) : (
                    <Pause className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {showWeatherTip && (
              <div className="bg-[#181f33] text-[#f5b841] text-[10px] px-2 py-1 border border-[#4b5675]">
                {weatherMeta.bonusText} · Next shift in {Math.ceil(state.weatherTimer)}s
              </div>
            )}

            {/* Hint / Gnome Traders Banner + Zoom controls */}
            {state.traderAvailable ? (
              <div className="flex items-center justify-between gap-2 bg-[#f59e0b] border-2 border-[#78350f] px-2 py-1 text-[#1f1302]">
                <div className="min-w-0 text-[11px] leading-tight">
                  <div className="font-bold truncate">The Gnome Traders are here</div>
                  <div className="text-[10px]">×2 coins & ×2 work (30s free!)</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    activateTraderBuff(state, meta);
                    onForceRedraw();
                  }}
                  className="pixel-btn-green px-3 min-h-[34px] font-pixel text-[10px] shrink-0"
                >
                  CLAIM
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <div className="win-inset flex-1 min-w-0 px-2 h-8 flex items-center justify-between text-[11px]">
                  <span className="truncate text-[#2c2c2c] font-semibold">
                    {state.traderBuffTimer > 0
                      ? `Gnome Boost Active: ${Math.ceil(state.traderBuffTimer)}s`
                      : state.placingType
                      ? `Place ${BATTLE_BUILDINGS[state.placingType].name} on dry revealed tile`
                      : state.movingBuildingId
                      ? 'Tap destination tile to move building'
                      : toolMode === 'queue'
                      ? 'Drag across fog tiles to batch-queue'
                      : state.hintText}
                  </span>
                  {(state.placingType || state.movingBuildingId) && (
                    <button
                      type="button"
                      onClick={() => {
                        state.placingType = null;
                        state.movingBuildingId = null;
                        onForceRedraw();
                      }}
                      className="text-[#b91c1c] font-bold ml-2 text-[10px] shrink-0"
                    >
                      CANCEL
                    </button>
                  )}
                  {!state.placingType && !state.movingBuildingId && queuedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        clearDigQueue(state);
                        onForceRedraw();
                      }}
                      className="text-[#991b1b] font-bold ml-2 text-[10px] shrink-0 whitespace-nowrap"
                    >
                      Clear ({queuedCount})
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={centerOnHallOrMap}
                  className="win-outset-btn w-8 h-8 flex items-center justify-center shrink-0"
                  aria-label="Center camera on Great Hall"
                >
                  <Crosshair className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => adjustZoom(-6)}
                  className="win-outset-btn w-8 h-8 flex items-center justify-center shrink-0"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => adjustZoom(6)}
                  className="win-outset-btn w-8 h-8 flex items-center justify-center shrink-0"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Interactive Tactical Canvas */}
          <div
            ref={containerRef}
            className="relative flex-1 min-h-[200px] bg-[#8f8f8f] overflow-hidden border-y-2 border-[#595959]"
          >
            <canvas
              ref={canvasRef}
              className="battle-canvas block w-full h-full cursor-crosshair"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onPointerLeave={() => {
                hoverTileRef.current = null;
              }}
            />

            {/* Mobile floating Inspector sheet */}
            {selectedBld && (
              <div className="lg:hidden absolute bottom-2 left-2 right-2 z-20 max-h-[60%] overflow-y-auto shadow-xl">
                {renderInspectorPanel()}
              </div>
            )}

            {/* Quick Help Overlay */}
            {showHelp && (
              <div className="absolute inset-2 z-30 flex items-center justify-center bg-black/55 p-2">
                <div className="bg-[#191829] border-2 border-[#f5b841] text-[#f4f4f8] max-w-sm w-full p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-pixel text-xs text-[#f5b841]">CLUES & CONTROLS</h3>
                    <button
                      type="button"
                      onClick={() => setShowHelp(false)}
                      className="pixel-btn-red w-7 h-7 flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="text-[11px] space-y-1">
                    <p><span className="text-[#60a5fa] font-bold">Blue #</span> = Nearby graves / Ogre</p>
                    <p><span className="text-[#f87171] font-bold">Red #</span> = Nearby Crypt spawner</p>
                    <p><span className="text-[#fde047] font-bold">Yellow #</span> = Nearby Chest, Vein, Villager or Trader</p>
                    <p><span className="text-[#fb923c] font-bold">Orange #</span> = Nearby Bone Dragon lair</p>
                  </div>
                  <div className="border-t border-[#343054] pt-2 text-[10px] text-[#cbd5e1] space-y-1">
                    <p><strong>Windows PC:</strong> L-click dig/select · <strong>Q</strong> queue brush (drag to batch-queue) · R-click flag · Wheel zoom · WASD/Arrows pan · Space pause · 1/2/3 speed.</p>
                    <p><strong>Mobile:</strong> Tap dig · Cycle Dig/Queue/Flag (drag in Queue to batch-queue, tap Clear to reset) · Long-press flag · Drag pan · Pinch zoom.</p>
                    <p><strong>Mining Queue:</strong> Workers clear queued tiles in FIFO order, prioritizing revealed-border tiles first. Deep-fog tiles show a waiting pickaxe and <strong>#N</strong> badge.</p>
                    <p><strong>Cost Rule:</strong> Each building increases by <strong>×1.30</strong> per owned copy (100% refund on demolish).</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Mobile Slide-Up Drawer */}
          {drawerTab !== 'none' && (
            <div className="lg:hidden bg-[#191829] border-t-2 border-[#f5b841] max-h-[46%] overflow-y-auto p-2.5 shrink-0 z-20">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-pixel text-xs text-[#f5b841] uppercase">{drawerTab}</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onTogglePause}
                    className="pixel-btn-slate w-8 h-8 flex items-center justify-center"
                    aria-label="Pause"
                  >
                    {state.phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('none')}
                    className="pixel-btn-red w-8 h-8 flex items-center justify-center"
                    aria-label="Close drawer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              {renderTabPanelContent(drawerTab)}
            </div>
          )}

          {/* Mobile Bottom Action Bar (44px+ touch targets, safe-bottom) */}
          <nav className="lg:hidden grid grid-cols-4 bg-[#1b2234] border-t-2 border-[#0e1320] shrink-0 safe-bottom safe-x">
            <button
              type="button"
              onClick={() =>
                setToolMode((m) => (m === 'dig' ? 'queue' : m === 'queue' ? 'flag' : 'dig'))
              }
              className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-pixel border-b-4 ${
                toolMode === 'flag'
                  ? 'bg-[#2c2538] text-[#ff6b6b] border-[#ef4444]'
                  : toolMode === 'queue'
                  ? 'bg-[#332c19] text-[#ffd60a] border-[#f5b841]'
                  : 'bg-[#1b2234] text-[#e2e8f0] border-[#4caf50]'
              }`}
            >
              {toolMode === 'flag' ? (
                <Flag className="w-4 h-4" />
              ) : toolMode === 'queue' ? (
                <Layers className="w-4 h-4" />
              ) : (
                <Pickaxe className="w-4 h-4" />
              )}
              <span>{toolMode === 'flag' ? 'Flag' : toolMode === 'queue' ? 'Queue' : 'Dig'}</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab((t) => (t === 'build' ? 'none' : 'build'))}
              className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-pixel border-b-4 border-[#ff9f1c] ${
                drawerTab === 'build' ? 'bg-[#27324f] text-[#ffbe55]' : 'text-[#cbd5e1]'
              }`}
            >
              <Hammer className="w-4 h-4" />
              <span>Build</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab((t) => (t === 'upgrades' ? 'none' : 'upgrades'))}
              className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-pixel border-b-4 border-[#3fb4ff] ${
                drawerTab === 'upgrades' ? 'bg-[#27324f] text-[#7dd3fc]' : 'text-[#cbd5e1]'
              }`}
            >
              <PixelArtIcon kind="tools" size={16} />
              <span>Upgr</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab((t) => (t === 'relics' ? 'none' : 'relics'))}
              className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-pixel border-b-4 border-[#62d159] ${
                drawerTab === 'relics' ? 'bg-[#27324f] text-[#86efac]' : 'text-[#cbd5e1]'
              }`}
            >
              <PixelArtIcon kind="prospecting" size={16} />
              <span>Relics</span>
            </button>
          </nav>
        </div>

        {/* Desktop Right-Docked Sidebar (Windows PC 1024px+) */}
        <aside className="hidden lg:flex flex-col w-[330px] shrink-0 bg-[#191829] border-l-2 border-[#343054] text-[#f4f4f8] overflow-hidden">
          <div className="p-2 border-b border-[#343054] grid grid-cols-3 gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setToolMode('dig')}
              className={`min-h-[38px] font-pixel text-[10px] flex items-center justify-center gap-1 ${
                toolMode === 'dig' ? 'pixel-btn-green' : 'pixel-btn-slate'
              }`}
            >
              <Pickaxe className="w-3.5 h-3.5" />
              DIG
            </button>
            <button
              type="button"
              onClick={() => setToolMode('queue')}
              title="Queue brush (Q) — drag across fog tiles to batch-queue"
              className={`min-h-[38px] font-pixel text-[10px] flex items-center justify-center gap-1 ${
                toolMode === 'queue' ? 'pixel-btn-orange' : 'pixel-btn-slate'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              QUEUE
            </button>
            <button
              type="button"
              onClick={() => setToolMode('flag')}
              title="Flag mode (F)"
              className={`min-h-[38px] font-pixel text-[10px] flex items-center justify-center gap-1 ${
                toolMode === 'flag' ? 'pixel-btn-red' : 'pixel-btn-slate'
              }`}
            >
              <Flag className="w-3.5 h-3.5 shrink-0" />
              FLAG
            </button>
          </div>

          <div className="grid grid-cols-3 border-b border-[#343054] shrink-0">
            {(['build', 'upgrades', 'relics'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setDesktopTab(tab)}
                className={`min-h-[42px] font-pixel text-[10px] uppercase border-b-4 transition-colors ${
                  tab === 'build'
                    ? 'border-[#ff9f1c]'
                    : tab === 'upgrades'
                    ? 'border-[#3fb4ff]'
                    : 'border-[#62d159]'
                } ${desktopTab === tab ? 'bg-[#252b44] text-[#f5b841]' : 'text-[#9aa5bf] hover:text-white'}`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto pixel-scroll p-2.5 space-y-2.5">
            {selectedBld && renderInspectorPanel()}
            {renderTabPanelContent(desktopTab)}
          </div>

          <div className="p-2 border-t border-[#343054] text-[10px] text-[#9aa5bf] bg-[#131222] shrink-0 flex items-center justify-between">
            <span>Cost scaling ×{state.masonCostFactor.toFixed(2)}/build</span>
            <span>Space: Pause · 1-3: Speed</span>
          </div>
        </aside>
      </div>

      {/* Relic Reward Draft Modal (CHOOSE A REWARD) */}
      {state.rewardChoices && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3">
          <div className="meta-diamond-bg border-2 border-[#f5b841] max-w-2xl w-full p-4 max-h-[90dvh] overflow-y-auto">
            <h2 className="font-pixel-display text-center text-sm sm:text-base text-[#f5b841] mb-3">
              CHOOSE A REWARD
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {state.rewardChoices.map((rid) => {
                const def = RELIC_DEFS[rid];
                const lv = meta.relics[rid]?.level ?? 1;
                const borderCol =
                  def.rarity === 'epic'
                    ? 'border-[#9b4dca] bg-[#2a1936]'
                    : def.rarity === 'rare'
                    ? 'border-[#2a8ce8] bg-[#152840]'
                    : 'border-[#c8a27c] bg-[#2e251c]';
                return (
                  <div
                    key={rid}
                    className={`flex flex-col border-2 p-2.5 ${borderCol}`}
                  >
                    <div className="flex items-center justify-center bg-[#141624] p-2 mb-2 border border-black/40">
                      <PixelArtIcon kind={rid} accent={def.accentColor} size={58} />
                    </div>
                    <div className="font-pixel text-[11px] text-center text-white mb-1">
                      {def.name}
                    </div>
                    <div className="text-[10px] text-center uppercase tracking-wider text-[#cbd5e1] mb-1">
                      {def.rarity}
                    </div>
                    <p className="text-[11px] text-[#e2e8f0] text-center flex-1 mb-3 leading-snug">
                      {def.description(lv)}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        pickRelicReward(state, meta, rid);
                        onForceRedraw();
                      }}
                      className="w-full min-h-[42px] pixel-btn-orange font-pixel text-xs"
                    >
                      TAKE
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                disabled={state.rewardRerollCooldown > 0}
                onClick={() => {
                  rerollRelicReward(state);
                  onForceRedraw();
                }}
                className={`min-h-[42px] px-6 font-pixel text-xs ${
                  state.rewardRerollCooldown > 0
                    ? 'pixel-btn-slate opacity-60 cursor-not-allowed'
                    : 'pixel-btn-blue'
                }`}
              >
                {state.rewardRerollCooldown > 0
                  ? `RE-ROLL (${Math.ceil(state.rewardRerollCooldown)}s)`
                  : 'RE-ROLL (FREE)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Modal */}
      {(state.phase === 'victory' || state.phase === 'defeat') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3">
          <div className="meta-diamond-bg border-2 border-[#f5b841] max-w-md w-full p-5 text-center space-y-3">
            <h2
              className={`font-pixel-display text-lg ${
                state.phase === 'victory' ? 'text-[#62d159]' : 'text-[#ef5c5c]'
              }`}
            >
              {state.phase === 'victory' ? 'VICTORY!' : 'DEFEAT'}
            </h2>
            <p className="text-xs text-[#cbd5e1]">
              {state.phase === 'victory'
                ? `${state.mission.title} cleared in ${formatMMSS(state.elapsed)}`
                : 'Your Great Hall fell. All shields earned are kept!'}
            </p>
            <div className="grid grid-cols-2 gap-2 bg-[#141322] p-3 border border-[#343054] text-xs font-mono-num">
              <div className="text-[#9aa5bf]">Shields Kept</div>
              <div className="text-[#ff6b6b] font-bold">+{state.shieldsEarned}</div>
              <div className="text-[#9aa5bf]">Tiles Cleared</div>
              <div className="text-white font-bold">{state.newCellsCleared}</div>
              <div className="text-[#9aa5bf]">Enemies Slain</div>
              <div className="text-white font-bold">{state.enemyKilledCount}</div>
              {state.pendingRewards && (
                <>
                  <div className="text-[#9aa5bf]">Elixir / BP / Gems</div>
                  <div className="text-[#ffd60a] font-bold">
                    +{state.pendingRewards.elixir} / +{state.pendingRewards.blueprints} / +{state.pendingRewards.gems}
                  </div>
                </>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={onRestartMission}
                className="flex-1 min-h-[44px] pixel-btn-slate font-pixel text-[11px]"
              >
                PLAY AGAIN
              </button>
              {state.phase === 'victory' && !state.mission.dungeonKind && (
                <button
                  type="button"
                  onClick={onNextMission}
                  className="flex-1 min-h-[44px] pixel-btn-green font-pixel text-[11px]"
                >
                  NEXT MISSION
                </button>
              )}
              <button
                type="button"
                onClick={onOpenMeta}
                className="flex-1 min-h-[44px] pixel-btn-orange font-pixel text-[11px]"
              >
                META HUB
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
