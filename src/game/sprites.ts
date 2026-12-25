import {
  AllyUnit,
  BattleState,
  BuildingEntity,
  EnemyUnit,
  GridTile,
} from '../types/game';
import { isAdjacentToRevealed } from './gridEngine';

export interface CameraView {
  offsetX: number;
  offsetY: number;
  tileSize: number;
  dpr: number;
  width: number;
  height: number;
}

function drawRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawBeveledFogTile(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  s: number,
  tile: GridTile,
  time: number,
  reachable: boolean,
  queueRank?: number
) {
  const b = Math.max(2, Math.floor(s * 0.08));

  if (tile.digQueued) {
    const isActive = reachable || tile.digProgress > 0;
    // Active frontier tile vs waiting deep-fog tile
    drawRect(ctx, px, py, s, s, isActive ? '#e5dca0' : '#dbd4b8');
    ctx.strokeStyle = isActive ? '#9a8f50' : '#857d63';
    ctx.lineWidth = 1;
    if (!isActive) ctx.setLineDash([3, 2]);
    ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
    ctx.setLineDash([]);

    if (isActive) {
      const remaining = Math.max(0, tile.digDuration - tile.digProgress);
      const ratio = Math.min(1, tile.digProgress / Math.max(0.1, tile.digDuration));
      drawRect(ctx, px + 2, py + s - 5, (s - 4) * ratio, 3, '#4caf50');

      const cx = px + s * 0.5;
      const cy = py + s * 0.7;
      const arm = Math.max(4, s * 0.15);
      ctx.strokeStyle = '#5c4b29';
      ctx.lineWidth = Math.max(1.5, s * 0.05);
      ctx.beginPath();
      ctx.moveTo(cx - arm, cy + arm * 0.45);
      ctx.lineTo(cx + arm, cy - arm * 0.45);
      ctx.moveTo(cx + arm, cy + arm * 0.45);
      ctx.lineTo(cx - arm, cy - arm * 0.45);
      ctx.stroke();

      ctx.fillStyle = '#19160a';
      ctx.font = `700 ${Math.max(9, Math.floor(s * 0.24))}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(remaining.toFixed(1), px + s / 2, py + s * 0.36);
    } else {
      // Muted waiting pickaxe glyph in center
      const cx = px + s * 0.5;
      const cy = py + s * 0.58;
      const arm = Math.max(4, s * 0.16);
      ctx.strokeStyle = '#6f6750';
      ctx.lineWidth = Math.max(1.5, s * 0.05);
      ctx.beginPath();
      ctx.moveTo(cx - arm * 0.8, cy + arm * 0.8);
      ctx.lineTo(cx + arm * 0.7, cy - arm * 0.7);
      ctx.moveTo(cx + arm * 0.25, cy - arm * 0.9);
      ctx.lineTo(cx + arm * 0.9, cy - arm * 0.25);
      ctx.stroke();
    }

    // Queue order number badge in top-left corner
    if (queueRank !== undefined) {
      const label = String(queueRank);
      const bw = Math.max(13, label.length * 7 + 5);
      const bh = 13;
      drawRect(ctx, px + 2, py + 2, bw, bh, isActive ? '#1e293b' : '#4a4332');
      ctx.fillStyle = isActive ? '#ffe066' : '#f1ede4';
      ctx.font = `700 ${Math.max(8, Math.floor(Math.min(10, s * 0.21)))}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px + 2 + bw / 2, py + 2 + bh / 2 + 0.5);
    }
    return;
  }

  // Classic raised 3D grey bevel
  drawRect(ctx, px, py, s, s, '#c8c8c8');
  // Top & left highlight
  drawRect(ctx, px, py, s - 1, b, '#ffffff');
  drawRect(ctx, px, py, b, s - 1, '#ffffff');
  // Bottom & right shadow
  drawRect(ctx, px, py + s - b, s, b, '#7d7d7d');
  drawRect(ctx, px + s - b, py, b, s, '#7d7d7d');
  // Hairline inner frame
  drawRect(ctx, px + s - 1, py, 1, s, '#525252');
  drawRect(ctx, px, py + s - 1, s, 1, '#525252');

  // Subtle Prospecting vein shimmer under fog!
  if (tile.veinRevealedByRelic && tile.terrain === 'vein') {
    const pulse = 0.55 + Math.sin(time * 4 + tile.x) * 0.35;
    ctx.save();
    ctx.globalAlpha = pulse;
    drawRect(ctx, px + s * 0.25, py + s * 0.25, s * 0.5, s * 0.5, '#ffb703');
    drawRect(ctx, px + s * 0.35, py + s * 0.35, s * 0.3, s * 0.3, '#fff3b0');
    ctx.restore();
  }

  // Flagged marker
  if (tile.flagged) {
    const cx = px + s * 0.5;
    const poleX = cx - s * 0.06;
    drawRect(ctx, poleX, py + s * 0.2, Math.max(2, s * 0.08), s * 0.56, '#1c1c1c');
    // Red triangular flag
    ctx.fillStyle = '#e52525';
    ctx.beginPath();
    ctx.moveTo(poleX + 2, py + s * 0.2);
    ctx.lineTo(px + s * 0.78, py + s * 0.35);
    ctx.lineTo(poleX + 2, py + s * 0.5);
    ctx.closePath();
    ctx.fill();
    // Base
    drawRect(ctx, px + s * 0.26, py + s * 0.72, s * 0.48, Math.max(3, s * 0.1), '#1c1c1c');
  }
}

function drawRevealedTerrain(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  s: number,
  tile: GridTile,
  time: number
) {
  if (tile.terrain === 'water') {
    drawRect(ctx, px, py, s, s, '#1f7ec4');
    // Animated wave crests & shoreline foam
    const wave = Math.sin(time * 2.5 + tile.y * 0.9) * (s * 0.06);
    drawRect(ctx, px, py, Math.max(3, s * 0.12), s, '#d8f3ff');
    drawRect(ctx, px + s * 0.26 + wave, py + s * 0.22, s * 0.35, Math.max(2, s * 0.08), '#7dd3fc');
    drawRect(ctx, px + s * 0.4 - wave, py + s * 0.64, s * 0.38, Math.max(2, s * 0.08), '#bae6fd');
    return;
  }

  // Base grass / camp dirt
  if (tile.territory || tile.terrain === 'dirt') {
    drawRect(ctx, px, py, s, s, '#c99363');
    // Crisp rocky camp speckles
    const seed = (tile.x * 31 + tile.y * 17) % 11;
    drawRect(ctx, px + s * 0.16, py + s * 0.24, s * 0.16, s * 0.1, '#a97246');
    drawRect(ctx, px + s * (0.4 + seed * 0.03), py + s * 0.62, s * 0.18, s * 0.12, '#dca97b');
    drawRect(ctx, px + s * 0.72, py + s * 0.18, s * 0.12, s * 0.1, '#9d683f');
  } else {
    drawRect(ctx, px, py, s, s, '#438f48');
    const seed = (tile.x * 23 + tile.y * 13) % 7;
    drawRect(ctx, px + s * 0.15, py + s * 0.28, s * 0.1, s * 0.14, '#59ae5e');
    drawRect(ctx, px + s * (0.5 + seed * 0.04), py + s * 0.62, s * 0.12, s * 0.1, '#2f6d34');
    if (seed === 2 || seed === 5) {
      drawRect(ctx, px + s * 0.7, py + s * 0.3, Math.max(2, s * 0.08), Math.max(2, s * 0.08), '#ffe066');
    }
  }

  // Subtle tile hairline
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);

  // Pine tree
  if (tile.terrain === 'forest') {
    const cx = px + s * 0.5;
    drawRect(ctx, cx - s * 0.08, py + s * 0.65, s * 0.16, s * 0.22, '#694022');
    // Layered triangles
    ctx.fillStyle = '#1f5425';
    ctx.beginPath();
    ctx.moveTo(cx, py + s * 0.12);
    ctx.lineTo(px + s * 0.82, py + s * 0.72);
    ctx.lineTo(px + s * 0.18, py + s * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2e7d32';
    ctx.beginPath();
    ctx.moveTo(cx, py + s * 0.18);
    ctx.lineTo(px + s * 0.76, py + s * 0.56);
    ctx.lineTo(px + s * 0.24, py + s * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#52b768';
    ctx.beginPath();
    ctx.moveTo(cx, py + s * 0.2);
    ctx.lineTo(px + s * 0.6, py + s * 0.38);
    ctx.lineTo(px + s * 0.4, py + s * 0.38);
    ctx.closePath();
    ctx.fill();
  }

  // Gold / crystal vein
  if (tile.terrain === 'vein') {
    const glow = 0.8 + Math.sin(time * 4 + tile.x) * 0.2;
    drawRect(ctx, px + s * 0.18, py + s * 0.46, s * 0.64, s * 0.38, '#5e5652');
    ctx.save();
    ctx.globalAlpha = glow;
    drawRect(ctx, px + s * 0.28, py + s * 0.26, s * 0.2, s * 0.42, '#f72585');
    drawRect(ctx, px + s * 0.5, py + s * 0.34, s * 0.22, s * 0.36, '#ffd166');
    drawRect(ctx, px + s * 0.34, py + s * 0.32, s * 0.08, s * 0.12, '#ffffff');
    ctx.restore();
  }

  // Revealed tile harvest overlay if queued (forest / vein)
  if (tile.digQueued && (tile.terrain === 'forest' || tile.terrain === 'vein')) {
    const remaining = Math.max(0, tile.digDuration - tile.digProgress);
    drawRect(ctx, px + 2, py + 2, s - 4, Math.max(12, s * 0.3), 'rgba(0,0,0,0.72)');
    ctx.fillStyle = '#fff3b0';
    ctx.font = `700 ${Math.max(8, Math.floor(s * 0.22))}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(remaining.toFixed(1), px + s / 2, py + Math.max(8, s * 0.17));
  }
}

function drawTerritoryBorders(
  ctx: CanvasRenderingContext2D,
  state: BattleState,
  cam: CameraView,
  ox: number,
  oy: number
) {
  const s = cam.tileSize;
  ctx.save();
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      const t = state.grid[y][x];
      if (!t.territory) continue;
      const px = ox + x * s;
      const py = oy + y * s;
      ctx.strokeStyle = '#0e58a8';
      ctx.lineWidth = Math.max(2, s * 0.06);
      ctx.setLineDash([Math.max(4, s * 0.16), Math.max(3, s * 0.1)]);
      if (y === 0 || !state.grid[y - 1][x].territory) {
        ctx.beginPath();
        ctx.moveTo(px, py + 1);
        ctx.lineTo(px + s, py + 1);
        ctx.stroke();
      }
      if (y === state.rows - 1 || !state.grid[y + 1][x].territory) {
        ctx.beginPath();
        ctx.moveTo(px, py + s - 1);
        ctx.lineTo(px + s, py + s - 1);
        ctx.stroke();
      }
      if (x === 0 || !state.grid[y][x - 1].territory) {
        ctx.beginPath();
        ctx.moveTo(px + 1, py);
        ctx.lineTo(px + 1, py + s);
        ctx.stroke();
      }
      if (x === state.cols - 1 || !state.grid[y][x + 1].territory) {
        ctx.beginPath();
        ctx.moveTo(px + s - 1, py);
        ctx.lineTo(px + s - 1, py + s);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

function drawPoi(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  s: number,
  tile: GridTile,
  time: number
) {
  if (tile.poi === 'none') return;

  if (tile.poi === 'crypt' && !tile.poiCleared) {
    // Dark stone portal crypt
    drawRect(ctx, px + s * 0.14, py + s * 0.16, s * 0.72, s * 0.74, '#3d3c47');
    drawRect(ctx, px + s * 0.24, py + s * 0.28, s * 0.52, s * 0.62, '#14111c');
    // Glowing purple-red portal
    const pulse = 0.65 + Math.sin(time * 5) * 0.25;
    ctx.save();
    ctx.globalAlpha = pulse;
    drawRect(ctx, px + s * 0.34, py + s * 0.4, s * 0.32, s * 0.42, '#c1121f');
    ctx.restore();
    // Skull keystone
    drawRect(ctx, px + s * 0.4, py + s * 0.14, s * 0.2, s * 0.16, '#e5e7eb');
    // Crypt HP bar
    const hpRatio = Math.max(0, (tile.cryptHp ?? 240) / (tile.cryptMaxHp ?? 240));
    drawRect(ctx, px + s * 0.12, py + 2, s * 0.76, 5, '#111111');
    drawRect(ctx, px + s * 0.14, py + 3, (s * 0.72) * hpRatio, 3, '#ef4444');
  } else if (tile.poi === 'trader') {
    // Red-and-white striped Gnome Traders wagon matching screenshot
    drawRect(ctx, px + s * 0.14, py + s * 0.36, s * 0.72, s * 0.38, '#a0522d');
    for (let i = 0; i < 4; i++) {
      drawRect(ctx, px + s * (0.14 + i * 0.18), py + s * 0.22, s * 0.18, s * 0.2, i % 2 === 0 ? '#d62828' : '#fefae0');
    }
    drawRect(ctx, px + s * 0.2, py + s * 0.72, s * 0.16, s * 0.16, '#3b2414');
    drawRect(ctx, px + s * 0.64, py + s * 0.72, s * 0.16, s * 0.16, '#3b2414');
    if (!tile.poiCleared) {
      // Glowing notification bubble
      drawRect(ctx, px + s * 0.56, py + s * 0.04, s * 0.26, s * 0.24, '#ffffff');
      drawRect(ctx, px + s * 0.62, py + s * 0.1, s * 0.14, s * 0.12, '#ff9f1c');
    }
  } else if (tile.poi === 'chest' && !tile.poiCleared) {
    drawRect(ctx, px + s * 0.18, py + s * 0.34, s * 0.64, s * 0.48, '#8d5524');
    drawRect(ctx, px + s * 0.18, py + s * 0.42, s * 0.64, s * 0.1, '#f5b841');
    drawRect(ctx, px + s * 0.44, py + s * 0.46, s * 0.12, s * 0.14, '#ffe066');
  } else if (tile.poi === 'villager' && !tile.poiCleared) {
    drawRect(ctx, px + s * 0.22, py + s * 0.24, s * 0.56, s * 0.6, '#5c4b3b');
    drawRect(ctx, px + s * 0.36, py + s * 0.36, s * 0.28, s * 0.34, '#4caf50');
    drawRect(ctx, px + s * 0.22, py + s * 0.24, s * 0.08, s * 0.6, '#9ca3af');
    drawRect(ctx, px + s * 0.7, py + s * 0.24, s * 0.08, s * 0.6, '#9ca3af');
  } else if (tile.poi === 'grave' && tile.poiCleared) {
    drawRect(ctx, px + s * 0.36, py + s * 0.42, s * 0.28, s * 0.32, '#8e8e98');
  }
}

function drawClueNumbers(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  s: number,
  tile: GridTile
) {
  if (!tile.revealed || tile.buildingId) return;
  const items: { val: number; color: string }[] = [];
  if (tile.clues.blue > 0) items.push({ val: tile.clues.blue, color: '#1d4ed8' });
  if (tile.clues.yellow > 0) items.push({ val: tile.clues.yellow, color: '#ffe01b' });
  if (tile.clues.red > 0) items.push({ val: tile.clues.red, color: '#ef233c' });
  if (tile.clues.burning > 0) items.push({ val: tile.clues.burning, color: '#ff6d00' });
  if (items.length === 0) return;

  const fontSize = Math.max(11, Math.floor(s * (items.length === 1 ? 0.56 : items.length === 2 ? 0.42 : 0.32)));
  ctx.font = `900 ${fontSize}px "Silkscreen", "IBM Plex Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const spacing = s / (items.length + 1);
  items.forEach((item, idx) => {
    const cx = px + spacing * (idx + 1);
    const cy = py + s * 0.52;
    ctx.lineWidth = Math.max(3, fontSize * 0.24);
    ctx.strokeStyle = item.color === '#1d4ed8' ? '#ffffff' : '#111111';
    ctx.strokeText(String(item.val), cx, cy);
    ctx.fillStyle = item.color;
    ctx.fillText(String(item.val), cx, cy);
  });
}

function drawBuilding(
  ctx: CanvasRenderingContext2D,
  b: BuildingEntity,
  px: number,
  py: number,
  s: number,
  time: number,
  selected: boolean
) {
  const pad = s * 0.08;
  const w = s - pad * 2;
  const h = s - pad * 2;

  ctx.save();
  if (b.flashTimer > 0) {
    ctx.filter = 'brightness(1.75)';
  }

  if (b.type === 'great_hall') {
    // Iconic wooden orc lodge with skull crest & chimney smoke
    drawRect(ctx, px + s * 0.1, py + s * 0.36, s * 0.8, s * 0.56, '#7f4f24');
    // Roof
    ctx.fillStyle = '#a45a2a';
    ctx.beginPath();
    ctx.moveTo(px + s * 0.04, py + s * 0.42);
    ctx.lineTo(px + s * 0.5, py + s * 0.06);
    ctx.lineTo(px + s * 0.96, py + s * 0.42);
    ctx.closePath();
    ctx.fill();
    // Door
    drawRect(ctx, px + s * 0.36, py + s * 0.58, s * 0.28, s * 0.34, '#1b140d');
    // Skull emblem
    drawRect(ctx, px + s * 0.42, py + s * 0.24, s * 0.16, s * 0.15, '#f1ede4');
    // Blue banner flag
    drawRect(ctx, px + s * 0.68, py + s * 0.48, s * 0.12, s * 0.22, '#2176ff');
    // Chimney smoke puff
    const drift = (time * 12) % (s * 0.35);
    drawRect(ctx, px + s * 0.78, py + s * 0.16 - drift, s * 0.12, s * 0.1, 'rgba(240,245,255,0.85)');
  } else if (b.type === 'barracks') {
    drawRect(ctx, px + pad, py + s * 0.3, w, h * 0.72, '#694022');
    drawRect(ctx, px + pad - 1, py + s * 0.22, w + 2, s * 0.18, '#4a2b14');
    // Blue shields & banners
    drawRect(ctx, px + s * 0.22, py + s * 0.5, s * 0.14, s * 0.22, '#2176ff');
    drawRect(ctx, px + s * 0.66, py + s * 0.52, s * 0.16, s * 0.16, '#3fb4ff');
    drawRect(ctx, px + s * 0.43, py + s * 0.56, s * 0.18, s * 0.34, '#1b140d');
    // Training bar
    if (b.isTraining) {
      drawRect(ctx, px + s * 0.12, py + s * 0.86, s * 0.76, 4, '#111111');
      drawRect(ctx, px + s * 0.14, py + s * 0.87, s * 0.72 * Math.min(1, b.trainingProgress / 2), 2, '#ffd60a');
    }
  } else if (b.type === 'watch_tower') {
    drawRect(ctx, px + s * 0.32, py + s * 0.34, s * 0.36, s * 0.56, '#7a5230');
    drawRect(ctx, px + s * 0.22, py + s * 0.2, s * 0.56, s * 0.2, '#9c6c42');
    drawRect(ctx, px + s * 0.2, py + s * 0.14, s * 0.6, s * 0.1, '#54351b');
    drawRect(ctx, px + s * 0.66, py + s * 0.38, s * 0.14, s * 0.2, '#2176ff');
  } else if (b.type === 'palisade') {
    for (let i = 0; i < 4; i++) {
      const lx = px + s * (0.1 + i * 0.21);
      drawRect(ctx, lx, py + s * 0.2, s * 0.16, s * 0.68, i % 2 === 0 ? '#8c582b' : '#73461f');
      drawRect(ctx, lx + s * 0.03, py + s * 0.14, s * 0.1, s * 0.08, '#a6703d');
    }
    drawRect(ctx, px + s * 0.08, py + s * 0.44, s * 0.84, s * 0.09, '#4f2f15');
  } else if (b.type === 'wheat_farm') {
    drawRect(ctx, px + pad, py + pad, w, h, '#8a5d2e');
    for (let r = 0; r < 3; r++) {
      drawRect(ctx, px + s * 0.14, py + s * (0.2 + r * 0.24), s * 0.72, s * 0.14, '#f4c430');
      drawRect(ctx, px + s * 0.18, py + s * (0.24 + r * 0.24), s * 0.64, s * 0.05, '#ffe66d');
    }
  } else if (b.type === 'pig_farm') {
    drawRect(ctx, px + pad, py + pad, w, h, '#6e4c2e');
    drawRect(ctx, px + s * 0.18, py + s * 0.32, s * 0.28, s * 0.22, '#f7a8b8');
    drawRect(ctx, px + s * 0.54, py + s * 0.5, s * 0.28, s * 0.22, '#f48fb1');
    drawRect(ctx, px + s * 0.12, py + s * 0.14, s * 0.76, s * 0.1, '#a47548');
  } else if (b.type === 'windmill') {
    drawRect(ctx, px + s * 0.28, py + s * 0.36, s * 0.44, s * 0.54, '#8b6f4e');
    drawRect(ctx, px + s * 0.24, py + s * 0.2, s * 0.52, s * 0.2, '#5c4028');
    // Spinning wooden sails
    ctx.save();
    ctx.translate(px + s * 0.5, py + s * 0.36);
    ctx.rotate(time * 1.4);
    drawRect(ctx, -s * 0.38, -2, s * 0.76, 4, '#f3e5ab');
    drawRect(ctx, -2, -s * 0.38, 4, s * 0.76, '#f3e5ab');
    ctx.restore();
  } else if (b.type === 'war_forge') {
    drawRect(ctx, px + pad, py + s * 0.24, w, s * 0.66, '#4b4e57');
    drawRect(ctx, px + s * 0.28, py + s * 0.44, s * 0.44, s * 0.36, '#ff6d00');
    drawRect(ctx, px + s * 0.38, py + s * 0.54, s * 0.24, s * 0.24, '#ffd60a');
    drawRect(ctx, px + s * 0.16, py + s * 0.14, s * 0.22, s * 0.24, '#2d2f36');
  } else if (b.type === 'house') {
    drawRect(ctx, px + s * 0.2, py + s * 0.48, s * 0.6, s * 0.42, '#9e6b3f');
    ctx.fillStyle = '#e5a93b';
    ctx.beginPath();
    ctx.moveTo(px + s * 0.12, py + s * 0.52);
    ctx.lineTo(px + s * 0.5, py + s * 0.16);
    ctx.lineTo(px + s * 0.88, py + s * 0.52);
    ctx.closePath();
    ctx.fill();
    drawRect(ctx, px + s * 0.42, py + s * 0.66, s * 0.16, s * 0.24, '#24170c');
  }

  ctx.restore();

  if (selected) {
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(px + 1.5, py + 1.5, s - 3, s - 3);
  }

  // Building HP bar when damaged
  if (b.hp < b.maxHp) {
    const r = Math.max(0, b.hp / b.maxHp);
    drawRect(ctx, px + s * 0.12, py + 2, s * 0.76, 5, '#111111');
    drawRect(ctx, px + s * 0.14, py + 3, s * 0.72 * r, 3, r > 0.4 ? '#4caf50' : '#ef4444');
  }
}

function drawAlly(
  ctx: CanvasRenderingContext2D,
  u: AllyUnit,
  px: number,
  py: number,
  s: number
) {
  const bob = Math.sin(u.animPhase) * (s * 0.04);
  ctx.save();
  if (u.hitFlash > 0) ctx.filter = 'brightness(2)';

  const size = u.kind === 'mauler' ? s * 0.48 : s * 0.36;
  // Shadow
  drawRect(ctx, px - size * 0.45, py + size * 0.32, size * 0.9, Math.max(3, s * 0.08), 'rgba(0,0,0,0.3)');
  // Body tunic
  const bodyCol = u.kind === 'worker' ? '#8c5d32' : u.kind === 'mauler' ? '#3d4f6b' : '#2a6f97';
  drawRect(ctx, px - size * 0.4, py - size * 0.2 + bob, size * 0.8, size * 0.62, bodyCol);
  // Green orc head
  drawRect(ctx, px - size * 0.32, py - size * 0.7 + bob, size * 0.64, size * 0.52, '#4cc44b');
  // Helmet/horns on fighters
  if (u.kind !== 'worker') {
    drawRect(ctx, px - size * 0.36, py - size * 0.8 + bob, size * 0.72, size * 0.2, u.kind === 'mauler' ? '#ff9f1c' : '#94a3b8');
  }
  // Weapon/tool
  const toolX = u.facing > 0 ? px + size * 0.35 : px - size * 0.58;
  drawRect(ctx, toolX, py - size * 0.55 + bob, size * 0.22, size * 0.65, u.kind === 'worker' ? '#cbd5e1' : '#e2e8f0');

  ctx.restore();

  if (u.hp < u.maxHp) {
    const r = Math.max(0, u.hp / u.maxHp);
    drawRect(ctx, px - s * 0.22, py - s * 0.46, s * 0.44, 4, '#111');
    drawRect(ctx, px - s * 0.2, py - s * 0.45, s * 0.4 * r, 2, '#62d159');
  }
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  e: EnemyUnit,
  px: number,
  py: number,
  s: number,
  time: number
) {
  const bob = Math.sin(e.animPhase) * (s * 0.045);
  ctx.save();
  if (e.hitFlash > 0) ctx.filter = 'brightness(2)';

  if (e.kind === 'dragon') {
    const wing = Math.sin(time * 8) * s * 0.16;
    // Huge Bone Dragon wings
    ctx.fillStyle = '#d4d0c5';
    ctx.beginPath();
    ctx.moveTo(px, py - s * 0.1);
    ctx.lineTo(px - s * 0.85, py - s * 0.45 + wing);
    ctx.lineTo(px - s * 0.45, py + s * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px, py - s * 0.1);
    ctx.lineTo(px + s * 0.85, py - s * 0.45 + wing);
    ctx.lineTo(px + s * 0.45, py + s * 0.2);
    ctx.closePath();
    ctx.fill();
    // Ribcage body & skull
    drawRect(ctx, px - s * 0.34, py - s * 0.32 + bob, s * 0.68, s * 0.6, '#e7e5de');
    drawRect(ctx, px - s * 0.22, py - s * 0.18 + bob, s * 0.44, s * 0.34, '#ff5400');
    drawRect(ctx, px - s * 0.26, py - s * 0.66 + bob, s * 0.52, s * 0.36, '#f8fafc');
    drawRect(ctx, px - s * 0.16, py - s * 0.54 + bob, s * 0.12, s * 0.1, '#ff1e00');
    drawRect(ctx, px + s * 0.06, py - s * 0.54 + bob, s * 0.12, s * 0.1, '#ff1e00');
  } else if (e.kind === 'ogre') {
    drawRect(ctx, px - s * 0.28, py - s * 0.16 + bob, s * 0.56, s * 0.48, '#7c5c3e');
    drawRect(ctx, px - s * 0.22, py - s * 0.48 + bob, s * 0.44, s * 0.34, '#b58d6c');
    drawRect(ctx, px + (e.facing > 0 ? s * 0.2 : -s * 0.38), py - s * 0.4 + bob, s * 0.2, s * 0.52, '#5c3c1e');
  } else {
    // Skeleton / Archer
    drawRect(ctx, px - s * 0.14, py - s * 0.1 + bob, s * 0.28, s * 0.32, '#d1d5db');
    drawRect(ctx, px - s * 0.14, py - s * 0.34 + bob, s * 0.28, s * 0.26, '#f8fafc');
    drawRect(ctx, px - s * 0.08, py - s * 0.26 + bob, s * 0.06, s * 0.06, '#ef4444');
    drawRect(ctx, px + s * 0.02, py - s * 0.26 + bob, s * 0.06, s * 0.06, '#ef4444');
    if (e.kind === 'archer') {
      drawRect(ctx, px + s * 0.14 * e.facing, py - s * 0.26 + bob, s * 0.1, s * 0.42, '#a16207');
    } else {
      drawRect(ctx, px + s * 0.14 * e.facing, py - s * 0.28 + bob, s * 0.08, s * 0.38, '#cbd5e1');
    }
  }
  ctx.restore();

  // Enemy HP bar
  const barW = e.kind === 'dragon' ? s * 1.1 : s * 0.5;
  const r = Math.max(0, e.hp / e.maxHp);
  drawRect(ctx, px - barW / 2, py - (e.kind === 'dragon' ? s * 0.85 : s * 0.46), barW, 5, '#111111');
  drawRect(ctx, px - barW / 2 + 1, py - (e.kind === 'dragon' ? s * 0.84 : s * 0.45), (barW - 2) * r, 3, '#ef4444');
}

export function renderBattleCanvas(
  ctx: CanvasRenderingContext2D,
  state: BattleState,
  cam: CameraView,
  hoverTile: { x: number; y: number } | null
): void {
  const { width, height, tileSize: s } = cam;
  const time = state.elapsed;
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Background tray
  drawRect(ctx, 0, 0, width, height, '#8f8f8f');

  const ox = Math.round(cam.offsetX);
  const oy = Math.round(cam.offsetY);

  // Precompute visible queue order ranks (#1, #2, #3...)
  const queuedList: GridTile[] = [];
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      if (state.grid[y][x].digQueued) queuedList.push(state.grid[y][x]);
    }
  }
  queuedList.sort((a, b) => (a.digOrder ?? Number.MAX_SAFE_INTEGER) - (b.digOrder ?? Number.MAX_SAFE_INTEGER));
  const queueRankMap = new Map<string, number>();
  queuedList.forEach((qt, idx) => queueRankMap.set(`${qt.x},${qt.y}`, idx + 1));

  // Grid tiles
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      const t = state.grid[y][x];
      const px = ox + x * s;
      const py = oy + y * s;
      if (px + s < 0 || py + s < 0 || px > width || py > height) continue;

      if (!t.revealed) {
        const rank = t.digQueued ? queueRankMap.get(`${x},${y}`) : undefined;
        const reachable = t.digQueued ? isAdjacentToRevealed(state, x, y) : false;
        drawBeveledFogTile(ctx, px, py, s, t, time, reachable, rank);
      } else {
        drawRevealedTerrain(ctx, px, py, s, t, time);
        drawPoi(ctx, px, py, s, t, time);
        if (t.digQueued) {
          const rank = queueRankMap.get(`${x},${y}`);
          if (rank !== undefined) {
            const label = String(rank);
            const bw = Math.max(13, label.length * 7 + 5);
            drawRect(ctx, px + 2, py + s - 15, bw, 13, '#1e293b');
            ctx.fillStyle = '#ffe066';
            ctx.font = `700 9px "IBM Plex Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, px + 2 + bw / 2, py + s - 8);
          }
        }
      }
    }
  }

  // Blue territory dashed border
  drawTerritoryBorders(ctx, state, cam, ox, oy);

  // Windmill aura preview when hovering or placing Windmill
  const selectedBld = state.buildings.find((b) => b.id === state.selectedBuildingId);
  if (state.placingType === 'windmill' && hoverTile) {
    const rad = state.weather === 'wind' ? 3 : 2;
    ctx.fillStyle = 'rgba(255, 224, 102, 0.2)';
    ctx.strokeStyle = 'rgba(255, 214, 10, 0.75)';
    ctx.lineWidth = 2;
    const ax = ox + (hoverTile.x - rad) * s;
    const ay = oy + (hoverTile.y - rad) * s;
    const aw = (rad * 2 + 1) * s;
    ctx.fillRect(ax, ay, aw, aw);
    ctx.strokeRect(ax, ay, aw, aw);
  } else if (selectedBld?.type === 'windmill') {
    const rad = state.weather === 'wind' ? 3 : 2;
    ctx.fillStyle = 'rgba(255, 224, 102, 0.14)';
    ctx.fillRect(ox + (selectedBld.x - rad) * s, oy + (selectedBld.y - rad) * s, (rad * 2 + 1) * s, (rad * 2 + 1) * s);
  }

  // Buildings
  for (const b of state.buildings) {
    const px = ox + b.x * s;
    const py = oy + b.y * s;
    drawBuilding(ctx, b, px, py, s, time, b.id === state.selectedBuildingId);
  }

  // Reveal deduction clue numbers crisp on top of terrain/POIs
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      const t = state.grid[y][x];
      if (t.revealed) {
        drawClueNumbers(ctx, ox + x * s, oy + y * s, s, t);
      }
    }
  }

  // Hover / Placement highlight
  if (hoverTile && hoverTile.x >= 0 && hoverTile.y >= 0 && hoverTile.x < state.cols && hoverTile.y < state.rows) {
    const ht = state.grid[hoverTile.y][hoverTile.x];
    const hx = ox + hoverTile.x * s;
    const hy = oy + hoverTile.y * s;
    if (state.phase === 'place_hall') {
      const ok = ht.terrain !== 'water';
      ctx.fillStyle = ok ? 'rgba(76,175,80,0.38)' : 'rgba(239,68,68,0.45)';
      ctx.fillRect(hx, hy, s, s);
      ctx.strokeStyle = ok ? '#4caf50' : '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(hx + 1, hy + 1, s - 2, s - 2);
    } else if (state.placingType || state.movingBuildingId) {
      const ok =
        ht.revealed &&
        !ht.buildingId &&
        ht.terrain !== 'water' &&
        ht.terrain !== 'forest' &&
        ht.terrain !== 'vein';
      ctx.fillStyle = ok ? 'rgba(76,175,80,0.38)' : 'rgba(239,68,68,0.42)';
      ctx.fillRect(hx, hy, s, s);
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2;
      ctx.strokeRect(hx + 1, hy + 1, s - 2, s - 2);
    }
  }

  // Units
  for (const a of state.allies) {
    drawAlly(ctx, a, ox + (a.x + 0.5) * s, oy + (a.y + 0.5) * s, s);
  }
  for (const e of state.enemies) {
    drawEnemy(ctx, e, ox + (e.x + 0.5) * s, oy + (e.y + 0.5) * s, s, time);
  }

  // Projectiles
  for (const p of state.projectiles) {
    const px = ox + (p.x + 0.5) * s;
    const py = oy + (p.y + 0.5) * s;
    if (p.isLightning) {
      ctx.strokeStyle = '#48bfe3';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ox + (p.fromX + 0.5) * s, oy + (p.fromY + 0.5) * s);
      ctx.lineTo(px, py);
      ctx.stroke();
    } else {
      drawRect(ctx, px - 3, py - 3, 6, 6, p.color);
    }
  }

  // Weather atmospheric effects
  if (state.weather === 'rain') {
    ctx.strokeStyle = 'rgba(130, 210, 255, 0.45)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 28; i++) {
      const rx = ((i * 97 + time * 140) % (width + 60)) - 30;
      const ry = ((i * 61 + time * 320) % (height + 60)) - 30;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 18);
      ctx.stroke();
    }
  } else if (state.weather === 'wind') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const wx = ((i * 151 + time * 210) % (width + 100)) - 50;
      const wy = ((i * 89) % height);
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + 34, wy + Math.sin(time * 3 + i) * 4);
      ctx.stroke();
    }
  } else {
    // Warm subtle sunlight glow
    const grad = ctx.createRadialGradient(width * 0.85, height * 0.1, 10, width * 0.85, height * 0.1, width * 0.65);
    grad.addColorStop(0, 'rgba(255, 238, 150, 0.14)');
    grad.addColorStop(1, 'rgba(255, 238, 150, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Floating combat / income texts
  ctx.font = `900 ${Math.max(11, Math.floor(s * 0.28))}px "Silkscreen", "IBM Plex Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const ft of state.floatingTexts) {
    const fx = ox + (ft.x + 0.5) * s;
    const fy = oy + (ft.y + 0.5) * s;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#111111';
    ctx.strokeText(ft.text, fx, fy);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, fx, fy);
    ctx.restore();
  }

  // Center banner cue on place_hall phase
  if (state.phase === 'place_hall') {
    const bw = Math.min(width - 28, 320);
    const bh = 46;
    const bx = (width - bw) / 2;
    const by = 14;
    drawRect(ctx, bx, by, bw, bh, 'rgba(25,24,41,0.88)');
    ctx.strokeStyle = '#f5b841';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = '#ffe66d';
    ctx.font = '700 11px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TAP TO RAISE GREAT HALL', width / 2, by + bh / 2);
  }

  ctx.restore();
}
