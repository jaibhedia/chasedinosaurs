import { memo, useMemo } from 'react';
import { useGameStore, useMinimap, type GameObject } from '@/store/gameStore';
import { creek, creekX, contours } from '@/scene/clearing';
import { fjordCoast, iceDistance } from '@/scene/fjord';
import { keepCoast, molten, vents } from '@/scene/inferno';
import { island } from '@/scene/ruins';

/**
 * The obstacle layer, drawn once to an image. It used to be ~4,400 SVG rects re-rendered
 * with every blip update (12 times a second), which cost more than the game itself on a
 * phone. Obstacles never move, so they're painted once per arena and size.
 */
function bakeObstacles(objects: GameObject[], mapW: number, mapH: number, W: number, H: number, arena?: string): string {
  const fjord = arena === 'fjord', inferno = arena === 'inferno';
  const ruins = arena === 'ruins';
  const scale = 2; // crisp on high-DPI screens
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = ruins ? '#142c4b' : inferno ? '#271624' : fjord ? '#172e53' : '#13291e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const sx = (W * scale) / mapW;
  const sy = (H * scale) / mapH;
  ctx.beginPath();
  for (const path of ruins ? island : inferno ? keepCoast : (fjord ? fjordCoast : contours)(mapW, mapH)) {
    path.forEach(({ x, y }, i) => {
      if (i === 0) ctx.moveTo(x * sx, y * sy);
      else ctx.lineTo(x * sx, y * sy);
    });
    ctx.closePath();
  }
  ctx.fillStyle = inferno ? '#845455' : fjord ? '#abcde4' : '#416637';
  ctx.fill();
  ctx.strokeStyle = ruins ? '#eac596' : inferno ? '#dc7945' : fjord ? '#eefaff' : '#81a452';
  ctx.lineWidth = scale;
  ctx.stroke();
  ctx.clip();
  if (ruins) {
    ctx.fillStyle = '#9d796b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#527863';
    ctx.fillRect(0, 0, (mapW/2-1450)*sx, canvas.height);
  } else if (inferno) {
    ctx.fillStyle = '#ff8125';
    for (let y = 0; y < canvas.height; y++)
      for (let x = 0; x < canvas.width; x++)
        if (molten(x / sx, y / sy, 0)) ctx.fillRect(x, y, 1, 1);
    for (const p of vents) ctx.fillRect(p.x * sx - 3, p.y * sy - 3, 6, 6);
  } else if (fjord) {
    ctx.fillStyle = '#388cbd';
    for (let y = 0; y < canvas.height; y++)
      for (let x = 0; x < canvas.width; x++)
        if (iceDistance(x / sx - mapW / 2, y / sy - mapH / 2) < 0) ctx.fillRect(x, y, 1, 1);
  } else {
    ctx.beginPath();
    for (let y = 0; y <= mapH; y += 16) ctx.lineTo(creekX(mapW, mapH, y) * sx, y * sy);
    ctx.strokeStyle = '#51afbf';
    ctx.lineWidth = Math.max(2, 110 * sx);
    ctx.stroke();
    const { bridges, unit, river } = creek(mapW, mapH);
    ctx.fillStyle = '#ffd584';
    for (const row of bridges)
      ctx.fillRect((river(row) - 46) * unit * sx, (row - 14) * unit * sy, 92 * unit * sx, 31 * unit * sy);
  }
  for (const o of objects) {
    if (o.id.startsWith('forest-')) continue;
    ctx.fillStyle = inferno ? '#321c30' : fjord ? '#443377' : 'rgba(22,41,26,0.9)';
    ctx.fillRect(o.x * sx, o.y * sy, Math.max(3, o.width * sx), Math.max(3, o.height * sy));
  }
  return canvas.toDataURL('image/png');
}

/**
 * Top-down minimap of the arena. Reads the throttled `minimap` slice from the store
 * (fed ~12Hz by the scene) so it re-renders independently of the rest of the HUD.
 * DOM/SVG — always on top of the canvas, no Phaser camera-zoom math.
 */
export const Minimap = memo(function Minimap({ isMobile = false }: { isMobile?: boolean }) {
  const minimap = useMinimap();
  const gameObjects = useGameStore((s) => s.gameObjects);
  const arena = useGameStore((s) => s.selectedMap?.id);

  // Compact on touch so it tucks into the top-right and never collides with the joystick
  // (bottom-right) or the power-up button (bottom-left).
  const W = isMobile ? 96 : 196;
  const H =
    !minimap.w || !minimap.h
      ? 0
      : isMobile
        ? Math.max(54, Math.round(W * (minimap.h / minimap.w)))
        : Math.round(Math.min(150, Math.max(96, W * (minimap.h / minimap.w))));
  const backdrop = useMemo(
    () => (H > 0 ? bakeObstacles(gameObjects, minimap.w, minimap.h, W, H, arena) : ''),
    [gameObjects, minimap.w, minimap.h, W, H, arena],
  );
  if (!minimap.w || !minimap.h || minimap.dots.length === 0) return null;

  const sx = W / minimap.w;
  const sy = H / minimap.h;
  const gates = arena === 'ruins' ? minimap.dots.filter(d => d.kind === 'portal') : [];

  // Desktop: full size, bottom-right. Touch: compact, top-right just left of the menu
  // button, clear of the joystick (bottom-right) and the power button (bottom-left).
  const wrapCls = isMobile
    ? 'pointer-events-none fixed top-3 z-[54] px-panel p-1'
    : 'pointer-events-none fixed bottom-6 right-6 z-[55] px-panel p-2';
  // opacity 0.99 (looks the same): as a fully opaque layer over the WebGL canvas, the
  // panel made Chromium's software renderer skip a mirrored patch of the canvas, a black
  // or white box at the top right of the game. Not-quite-opaque layers don't hide anything.
  const wrapStyle = isMobile
    ? { right: 'calc(env(safe-area-inset-right, 0px) + 5.5rem)', opacity: 0.99 }
    : { opacity: 0.99 };

  return (
    <div className={wrapCls} style={wrapStyle}>
      {!isMobile && (
        <div className="mb-1 flex items-center gap-1.5">
          <span className="px-heading text-[8px] uppercase tracking-[0.2em] text-[#9fb0d8]">Map</span>
        </div>
      )}
      <svg width={W} height={H} className="block" style={{ imageRendering: 'pixelated', display: 'block' }}>
        {/* arena floor + obstacles, pre-rendered */}
        {backdrop && <image href={backdrop} x={0} y={0} width={W} height={H} preserveAspectRatio="none" />}

        {gates.map((gate, i) => {
          const exit = gates.findIndex(other => other !== gate && other.color === gate.color);
          if (exit <= i || gate.color === '#796449') return null;
          return <line key={i} x1={gate.x*sx} y1={gate.y*sy} x2={gates[exit].x*sx} y2={gates[exit].y*sy}
            stroke={gate.color} strokeDasharray="3 3" opacity={0.75} />;
        })}
        {minimap.dots.map((d, i) => {
          const cx = Math.max(4, Math.min(W - 4, d.x * sx));
          const cy = Math.max(4, Math.min(H - 4, d.y * sy));
          if (d.kind === 'crossing') {
            return <rect key={i} x={cx-106*sx} y={cy-90*sy} width={212*sx} height={180*sy} fill={d.color} />;
          }
          if (d.kind === 'portal') {
            return <circle key={i} cx={cx} cy={cy} r={3.5} stroke={d.color} fill="none" strokeWidth={2} />;
          }
          if (d.kind === 'pickup') {
            return <path key={i} d={`M${cx - 3} ${cy}h6m-3 -3v6`} stroke={d.color} strokeWidth={2} />;
          }
          if (d.kind === 'egg') {
            // Egg = gold diamond so it stands out from the round player blips.
            const r = 4.5;
            return (
              <rect
                key={i}
                x={cx - r}
                y={cy - r}
                width={r * 2}
                height={r * 2}
                fill="#facc15"
                stroke="#7a5b16"
                strokeWidth={1}
                transform={`rotate(45 ${cx} ${cy})`}
              />
            );
          }
          const r = d.kind === 'self' ? 4 : 3.2;
          return (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={r}
              fill={d.color}
              stroke={d.kind === 'self' ? '#ffffff' : '#0b1120'}
              strokeWidth={d.kind === 'self' ? 1.6 : 1}
            />
          );
        })}
      </svg>
    </div>
  );
});
