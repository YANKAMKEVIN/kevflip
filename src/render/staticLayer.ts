import type { Vec } from '../core/vec';
import type { TableDef, WallDef } from '../tables/types';

export type Ctx = CanvasRenderingContext2D;

/** Contour extérieur (coque) : premier mur de la table. */
export function shellPath(ctx: Ctx, def: TableDef): void {
  const pts = def.walls[0].points;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.lineTo(def.plunger.laneX1 + 10, def.height + 40);
  ctx.lineTo(pts[0].x, def.height + 40);
  ctx.closePath();
}

export function polyline(ctx: Ctx, pts: Vec[], closed = false): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
  if (closed) ctx.closePath();
}

function drawCover(ctx: Ctx, img: CanvasImageSource & { width: number; height: number }, w: number, h: number): void {
  const s = Math.max(w / img.width, h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

/** Rail métallique avec reflet et halo coloré. */
function strokeRail(ctx: Ctx, def: TableDef, w: WallDef): void {
  const t = def.theme;
  const width = w.kind === 'rail' ? 8 : w.kind === 'metal' ? 5 : 6;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  polyline(ctx, w.points, w.closed);
  ctx.shadowColor = t.railGlow;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = width + 4;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = t.rail;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = Math.max(1, width * 0.28);
  ctx.translate(-0.8, -1.2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Couche fixe du plateau (fond peint, rails, slingshots, trous, inscriptions) dessinée
 * une seule fois dans un canvas hors écran à la résolution d'affichage.
 */
export function buildStatic(def: TableDef, art: HTMLImageElement | null, scale: number, extraTop: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(def.width * scale);
  c.height = Math.ceil((def.height + extraTop) * scale);
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  const t = def.theme;
  // Caisse autour du plateau.
  const cab = ctx.createLinearGradient(0, 0, def.width, 0);
  cab.addColorStop(0, '#05040a');
  cab.addColorStop(0.5, '#0c0a16');
  cab.addColorStop(1, '#05040a');
  ctx.fillStyle = cab;
  ctx.fillRect(0, 0, def.width, def.height + extraTop);

  ctx.save();
  shellPath(ctx, def);
  ctx.clip();
  if (art) drawCover(ctx, art, def.width, def.height);
  else {
    const g = ctx.createRadialGradient(def.width * 0.5, def.height * 0.3, 40, def.width * 0.5, def.height * 0.5, def.height * 0.8);
    g.addColorStop(0, t.primary);
    g.addColorStop(0.35, '#1a1430');
    g.addColorStop(1, '#05040a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, def.width, def.height);
  }
  ctx.fillStyle = t.playfieldTint;
  ctx.fillRect(0, 0, def.width, def.height);
  // Vignette et assombrissement du bas pour la lisibilité des batteurs.
  const vg = ctx.createRadialGradient(def.width / 2, def.height * 0.45, def.height * 0.25, def.width / 2, def.height * 0.5, def.height * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, def.width, def.height);
  const bot = ctx.createLinearGradient(0, def.height * 0.72, 0, def.height);
  bot.addColorStop(0, 'rgba(0,0,0,0)');
  bot.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = bot;
  ctx.fillRect(0, 0, def.width, def.height);

  // Couloir de lancement.
  const pl = def.plunger;
  const lane = ctx.createLinearGradient(pl.laneX0, 0, pl.laneX1, 0);
  lane.addColorStop(0, 'rgba(0,0,0,0.75)');
  lane.addColorStop(0.5, 'rgba(30,26,40,0.6)');
  lane.addColorStop(1, 'rgba(0,0,0,0.75)');
  ctx.fillStyle = lane;
  ctx.fillRect(pl.laneX0, pl.laneTop, pl.laneX1 - pl.laneX0, def.height);

  // Trous (saucers).
  for (const s of def.saucers) {
    const g = ctx.createRadialGradient(s.c.x, s.c.y, 2, s.c.x, s.c.y, s.r + 6);
    g.addColorStop(0, '#000');
    g.addColorStop(0.7, 'rgba(0,0,0,0.9)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.c.x, s.c.y, s.r + 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = t.rail;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.c.x, s.c.y, s.r + 2, Math.PI * 0.15, Math.PI * 0.85, true);
    ctx.stroke();
  }

  // Embouchures et cadres des spinners.
  for (const s of def.spinners) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(s.a.x, s.a.y);
    ctx.lineTo(s.b.x, s.b.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Socles des passages.
  for (const r of def.rollovers) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(r.c.x, r.c.y, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Inserts éteints (le rendu dynamique les allume par-dessus).
  for (const i of def.inserts) {
    insertShape(ctx, i.shape, i.c, i.size ?? 10, i.angle ?? 0);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fill();
    ctx.strokeStyle = hexA(i.color, 0.45);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (i.label) {
      ctx.fillStyle = hexA(i.color, 0.7);
      ctx.font = `600 ${i.label.length > 6 ? 8 : 9}px Outfit, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(i.label, i.c.x, i.c.y + (i.size ?? 10) + 3);
    }
  }

  // Slingshots : plastique + caoutchouc.
  for (const s of def.slings) {
    polyline(ctx, s.body, true);
    const g = ctx.createLinearGradient(s.body[0].x, s.body[0].y, s.body[2].x, s.body[2].y);
    g.addColorStop(0, hexA(t.primary, 0.85));
    g.addColorStop(1, hexA(t.secondary, 0.85));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = t.rubber;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  for (const w of def.walls) if (!w.hidden) strokeRail(ctx, def, w);
  for (const o of def.oneWays) {
    ctx.strokeStyle = 'rgba(220,220,230,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(o.a.x, o.a.y);
    ctx.lineTo(o.b.x, o.b.y);
    ctx.stroke();
  }
  for (const p of def.posts) {
    ctx.fillStyle = t.rubber;
    ctx.beginPath();
    ctx.arc(p.c.x, p.c.y, p.r + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = t.rail;
    ctx.beginPath();
    ctx.arc(p.c.x, p.c.y, p.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return c;
}

/** Couche des rampes en plastique transparent, dessinée au-dessus des billes du plateau. */
export function buildRamps(def: TableDef, scale: number, extraTop: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(def.width * scale);
  c.height = Math.ceil((def.height + extraTop) * scale);
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  const t = def.theme;
  for (const r of def.ramps) {
    const w = r.width ?? 34;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    polyline(ctx, r.path);
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 6;
    ctx.strokeStyle = hexA(t.primary, 0.22);
    ctx.lineWidth = w;
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = hexA(t.primary, 0.14);
    ctx.lineWidth = w - 8;
    ctx.stroke();
    // Bords métalliques de la rampe.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      offsetPath(ctx, r.path, (side * w) / 2);
      ctx.strokeStyle = t.rail;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    // Flèches de guidage peintes sur le plastique.
    for (let i = 1; i < r.path.length - 1; i += 2) {
      const a = r.path[i];
      const b = r.path[i + 1];
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      ctx.save();
      ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
      ctx.rotate(ang);
      ctx.fillStyle = hexA(t.secondary, 0.4);
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, -6);
      ctx.lineTo(-4, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  return c;
}

function offsetPath(ctx: Ctx, pts: Vec[], d: number): void {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    const x = pts[i].x + (-dy / l) * d;
    const y = pts[i].y + (dx / l) * d;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
}

export function insertShape(ctx: Ctx, shape: string, c: Vec, size: number, angle: number): void {
  ctx.beginPath();
  if (shape === 'round') ctx.arc(c.x, c.y, size, 0, Math.PI * 2);
  else if (shape === 'rect') ctx.rect(c.x - size, c.y - size * 0.6, size * 2, size * 1.2);
  else if (shape === 'star') {
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? size * 0.45 : size;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const x = c.x + Math.cos(a) * r;
      const y = c.y + Math.sin(a) * r;
      if (k) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
  } else {
    // Flèche ou triangle orientés.
    const a = shape === 'tri' ? -Math.PI / 2 : angle;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const pts = shape === 'tri' ? [[size, 0], [-size * 0.7, -size * 0.8], [-size * 0.7, size * 0.8]] : [[size * 1.3, 0], [-size * 0.6, -size * 0.85], [-size * 0.2, 0], [-size * 0.6, size * 0.85]];
    pts.forEach(([x, y], i) => {
      const px = c.x + x * ca - y * sa;
      const py = c.y + x * sa + y * ca;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    });
    ctx.closePath();
  }
}

/** Couleur hexadécimale avec opacité. */
export function hexA(hex: string, a: number): string {
  if (!hex.startsWith('#')) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
