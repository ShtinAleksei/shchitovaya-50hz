export interface SurfaceTextures {
  enamel: CanvasPattern | null;
  darkIron: CanvasPattern | null;
  concrete: CanvasPattern | null;
  hazard: CanvasPattern | null;
}

let cached: SurfaceTextures | null = null;

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function getTextures(ctx: CanvasRenderingContext2D): SurfaceTextures {
  if (cached) return cached;

  // 1. Soviet hammertone olive-gray enamel with wear, grime & scratches
  const enamelCanvas = document.createElement('canvas');
  enamelCanvas.width = 160;
  enamelCanvas.height = 160;
  const ectx = enamelCanvas.getContext('2d')!;
  const rand = seededRand(5050);

  ectx.fillStyle = '#252e2b';
  ectx.fillRect(0, 0, 160, 160);

  // Subtle hammertone mottling
  for (let i = 0; i < 420; i++) {
    const x = rand() * 160;
    const y = rand() * 160;
    const r = 1.5 + rand() * 5.5;
    const bright = rand() > 0.5;
    ectx.fillStyle = bright ? 'rgba(130, 150, 140, 0.045)' : 'rgba(8, 12, 11, 0.09)';
    ectx.beginPath();
    ectx.arc(x, y, r, 0, Math.PI * 2);
    ectx.fill();
  }

  // Brushed horizontal grain
  for (let i = 0; i < 180; i++) {
    const y = rand() * 160;
    const x = rand() * 160;
    const len = 12 + rand() * 48;
    ectx.fillStyle = rand() > 0.5 ? 'rgba(190, 205, 195, 0.025)' : 'rgba(0, 0, 0, 0.055)';
    ectx.fillRect(x, y, len, 1);
  }

  // Faint rust/oil wear specks
  for (let i = 0; i < 28; i++) {
    const x = rand() * 160;
    const y = rand() * 160;
    const r = 3 + rand() * 11;
    const grad = ectx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(92, 54, 28, 0.11)');
    grad.addColorStop(1, 'rgba(92, 54, 28, 0)');
    ectx.fillStyle = grad;
    ectx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine metallic scratches
  ectx.strokeStyle = 'rgba(185, 195, 188, 0.09)';
  ectx.lineWidth = 0.8;
  for (let i = 0; i < 14; i++) {
    const x = rand() * 160;
    const y = rand() * 160;
    const a = rand() * Math.PI * 2;
    const l = 6 + rand() * 18;
    ectx.beginPath();
    ectx.moveTo(x, y);
    ectx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ectx.stroke();
  }

  // 2. Dark cast-iron / bakelite recessed surface
  const ironCanvas = document.createElement('canvas');
  ironCanvas.width = 96;
  ironCanvas.height = 96;
  const ictx = ironCanvas.getContext('2d')!;
  ictx.fillStyle = '#141819';
  ictx.fillRect(0, 0, 96, 96);
  for (let i = 0; i < 500; i++) {
    const x = rand() * 96;
    const y = rand() * 96;
    ictx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.16)';
    ictx.fillRect(x, y, 1.5, 1.5);
  }

  // 3. Damp underground concrete texture
  const concCanvas = document.createElement('canvas');
  concCanvas.width = 128;
  concCanvas.height = 128;
  const cctx = concCanvas.getContext('2d')!;
  cctx.fillStyle = '#121514';
  cctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 650; i++) {
    const x = rand() * 128;
    const y = rand() * 128;
    cctx.fillStyle = rand() > 0.45 ? 'rgba(155, 150, 132, 0.04)' : 'rgba(0, 0, 0, 0.16)';
    cctx.fillRect(x, y, 2, 2);
  }

  // 4. Weathered yellow-black industrial hazard stripes
  const hazCanvas = document.createElement('canvas');
  hazCanvas.width = 24;
  hazCanvas.height = 24;
  const hctx = hazCanvas.getContext('2d')!;
  hctx.fillStyle = '#151412';
  hctx.fillRect(0, 0, 24, 24);
  hctx.fillStyle = '#b98b28';
  hctx.beginPath();
  hctx.moveTo(0, 0);
  hctx.lineTo(11, 0);
  hctx.lineTo(0, 11);
  hctx.closePath();
  hctx.fill();
  hctx.beginPath();
  hctx.moveTo(24, 0);
  hctx.lineTo(24, 11);
  hctx.lineTo(11, 24);
  hctx.lineTo(0, 24);
  hctx.closePath();
  hctx.fill();
  // Grime over stripes
  hctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  hctx.fillRect(0, 14, 24, 10);

  cached = {
    enamel: ctx.createPattern(enamelCanvas, 'repeat'),
    darkIron: ctx.createPattern(ironCanvas, 'repeat'),
    concrete: ctx.createPattern(concCanvas, 'repeat'),
    hazard: ctx.createPattern(hazCanvas, 'repeat')
  };
  return cached;
}

export function drawSlottedScrew(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r = 4.2,
  angle = 0.65
): void {
  // Cast shadow
  ctx.beginPath();
  ctx.arc(x + 1, y + 1.5, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.fill();

  // Metallic head gradient
  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 0.5, x, y, r);
  grad.addColorStop(0, '#85918c');
  grad.addColorStop(0.55, '#464f4c');
  grad.addColorStop(1, '#1b201f');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Screw slot
  ctx.strokeStyle = '#111414';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(angle) * (r * 0.7), y - Math.sin(angle) * (r * 0.7));
  ctx.lineTo(x + Math.cos(angle) * (r * 0.7), y + Math.sin(angle) * (r * 0.7));
  ctx.stroke();
}

export function drawBevelBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  recessed: boolean
): void {
  // Top-left & bottom-right bevel strokes for real 3D metal depth
  ctx.save();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x + r, y + h - 0.5);
  ctx.lineTo(x + 0.5, y + h - r);
  ctx.lineTo(x + 0.5, y + r);
  ctx.quadraticCurveTo(x + 0.5, y + 0.5, x + r, y + 0.5);
  ctx.lineTo(x + w - r, y + 0.5);
  ctx.strokeStyle = recessed ? 'rgba(0, 0, 0, 0.75)' : 'rgba(205, 220, 212, 0.22)';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + w - r, y + 0.5);
  ctx.quadraticCurveTo(x + w - 0.5, y + 0.5, x + w - 0.5, y + r);
  ctx.lineTo(x + w - 0.5, y + h - r);
  ctx.quadraticCurveTo(x + w - 0.5, y + h - 0.5, x + w - r, y + h - 0.5);
  ctx.lineTo(x + r, y + h - 0.5);
  ctx.strokeStyle = recessed ? 'rgba(180, 198, 190, 0.14)' : 'rgba(0, 0, 0, 0.75)';
  ctx.stroke();
  ctx.restore();
}
