import {
  ENABLE_DEV_LEVEL_SELECT,
  getLocalizedNightSubtitle,
  getLocalizedNightTitle,
  getLocalizedRadio,
  getNightConfig,
  NIGHTS
} from './config';
import { computeShiftRank, formatShiftClock, getActiveShiftConfig, getPlanProgress } from './gameState';
import { consumerLabel, fuseLabel, getLanguage, tr } from './i18n';
import { LAYOUT, rectCenter, VIRTUAL_W, type Circle, type Rect } from './layout';
import { drawBevelBox, drawSlottedScrew, getTextures } from './textures';
import type {
  ConsumerLine,
  FuseSocket,
  GameState,
  LatrSensitivityLevel,
  UserSettings
} from './types';
import { getUpgradeDef } from './upgrades';

export type DragTool = 'none' | 'fuse' | 'jumper';

export interface RenderUIState {
  dragTool: DragTool;
  dragX: number;
  dragY: number;
  selectedTool: DragTool;
  muted: boolean;
  unlockedNight: number;
  endlessBest: number;
  settings: UserSettings;
  settingsReturnMode: 'menu' | 'paused';
}

const PHASE_COLORS = ['#d4943a', '#5ea86b', '#5694c4'];

// Offscreen static layer cache — rebuilt ONLY on resize/layout change!
let staticCanvas: HTMLCanvasElement | null = null;
let staticCacheKey = '';

function ensureStaticLayer(dpr: number): HTMLCanvasElement {
  const lang = getLanguage();
  const key = `${LAYOUT.w}x${LAYOUT.h}@${LAYOUT.safeTop}:${LAYOUT.safeBottom}@${dpr}@${lang}`;
  if (staticCanvas && staticCacheKey === key) return staticCanvas;

  staticCanvas = document.createElement('canvas');
  staticCanvas.width = Math.round(VIRTUAL_W * dpr);
  staticCanvas.height = Math.round(LAYOUT.h * dpr);
  const sctx = staticCanvas.getContext('2d')!;
  sctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const tex = getTextures(sctx);
  const H = LAYOUT.h;

  // 1. Base chassis backdrop
  sctx.fillStyle = '#0a0c0c';
  sctx.fillRect(0, 0, VIRTUAL_W, H);

  // 2. Static corridor tunnel concrete, perspective walls, steel ribs & conduit
  const r = LAYOUT.corridor;
  const cx = r.w / 2;
  sctx.save();
  sctx.beginPath();
  sctx.rect(r.x, r.y, r.w, r.h);
  sctx.clip();

  sctx.fillStyle = tex.concrete ?? '#0b0d0d';
  sctx.fillRect(r.x, r.y, r.w, r.h);

  const tunnelDepth = sctx.createRadialGradient(cx, r.h * 0.72, 18, cx, r.h * 0.72, 240);
  tunnelDepth.addColorStop(0, 'rgba(2, 3, 4, 0.94)');
  tunnelDepth.addColorStop(0.55, 'rgba(8, 10, 10, 0.76)');
  tunnelDepth.addColorStop(1, 'rgba(18, 22, 20, 0.48)');
  sctx.fillStyle = tunnelDepth;
  sctx.fillRect(r.x, r.y, r.w, r.h);

  // Angled tunnel walls
  sctx.fillStyle = 'rgba(36, 40, 36, 0.34)';
  sctx.beginPath();
  sctx.moveTo(0, 0);
  sctx.lineTo(118, r.h * 0.36);
  sctx.lineTo(118, r.h);
  sctx.lineTo(0, r.h);
  sctx.closePath();
  sctx.fill();

  sctx.beginPath();
  sctx.moveTo(r.w, 0);
  sctx.lineTo(r.w - 118, r.h * 0.36);
  sctx.lineTo(r.w - 118, r.h);
  sctx.lineTo(r.w, r.h);
  sctx.closePath();
  sctx.fill();

  // Heavy steel tunnel arch ribs
  for (let i = 0; i < 3; i++) {
    const t = i * 0.32;
    const xL = 18 + t * 92;
    const xR = r.w - xL;
    const topY = LAYOUT.safeTop * 0.45 + t * (r.h * 0.38);
    sctx.strokeStyle = 'rgba(11, 14, 13, 0.92)';
    sctx.lineWidth = 7 - i * 1.5;
    sctx.beginPath();
    sctx.moveTo(xL, r.h);
    sctx.lineTo(xL, topY + 12);
    sctx.lineTo(xL + 16, topY);
    sctx.lineTo(xR - 16, topY);
    sctx.lineTo(xR, topY + 12);
    sctx.lineTo(xR, r.h);
    sctx.stroke();

    sctx.strokeStyle = `rgba(170, 155, 120, ${0.14 * (1 - i * 0.25)})`;
    sctx.lineWidth = 1.2;
    sctx.stroke();
  }

  // Hanging armored cables
  sctx.strokeStyle = '#090b0b';
  sctx.lineWidth = 4;
  sctx.beginPath();
  sctx.moveTo(0, LAYOUT.safeTop + 14);
  sctx.quadraticCurveTo(cx - 50, LAYOUT.safeTop + 34, cx - 18, r.h);
  sctx.moveTo(r.w, LAYOUT.safeTop + 18);
  sctx.quadraticCurveTo(cx + 58, LAYOUT.safeTop + 38, cx + 16, r.h);
  sctx.stroke();

  // Borehole cable conduit entering cabinet
  const conduitGrad = sctx.createLinearGradient(cx - 26, 0, cx + 26, 0);
  conduitGrad.addColorStop(0, '#0f1213');
  conduitGrad.addColorStop(0.35, '#2b3332');
  conduitGrad.addColorStop(0.65, '#1b2020');
  conduitGrad.addColorStop(1, '#0b0d0e');
  sctx.fillStyle = conduitGrad;
  sctx.fillRect(cx - 26, r.h - 22, 52, 24);
  sctx.strokeStyle = '#3d4745';
  sctx.lineWidth = 1;
  sctx.strokeRect(cx - 26, r.h - 22, 52, 24);

  const lipGrad = sctx.createLinearGradient(0, r.h - 10, 0, r.h);
  lipGrad.addColorStop(0, 'rgba(0,0,0,0)');
  lipGrad.addColorStop(1, 'rgba(0,0,0,0.85)');
  sctx.fillStyle = lipGrad;
  sctx.fillRect(0, r.h - 10, r.w, 10);
  sctx.restore();

  // 3. Static Soviet hammertone steel cabinet body
  const c = LAYOUT.cabinet;
  sctx.save();
  roundRect(sctx, c.x, c.y, c.w, c.h, 7);
  sctx.fillStyle = tex.enamel ?? '#242d2a';
  sctx.fill();

  const shade = sctx.createLinearGradient(0, c.y, 0, c.y + c.h);
  shade.addColorStop(0, 'rgba(255, 220, 150, 0.05)');
  shade.addColorStop(0.3, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
  sctx.fillStyle = shade;
  sctx.fill();
  sctx.restore();

  drawBevelBox(sctx, c.x, c.y, c.w, c.h, 7, false);
  drawBevelBox(sctx, c.x + 5, c.y + 5, c.w - 10, c.h - 10, 4, true);

  drawSlottedScrew(sctx, c.x + 13, c.y + 13, 4.2, 0.5);
  drawSlottedScrew(sctx, c.x + c.w - 13, c.y + 13, 4.2, 1.3);
  drawSlottedScrew(sctx, c.x + 13, c.y + c.h - 13, 4.2, 2.2);
  drawSlottedScrew(sctx, c.x + c.w - 13, c.y + c.h - 13, 4.2, 0.9);

  const dividerY = LAYOUT.consumers[0].y - 20;
  sctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  sctx.fillRect(c.x + 10, dividerY, c.w - 20, 2);
  sctx.fillStyle = 'rgba(200, 215, 206, 0.12)';
  sctx.fillRect(c.x + 10, dividerY + 2, c.w - 20, 1);

  sctx.fillStyle = 'rgba(180, 195, 185, 0.24)';
  sctx.font = 'bold 8px monospace';
  sctx.fillText('ЩС-7 · 220/380В · ГОСТ 84', 246, dividerY + 15);

  // 4. Pre-render static gauge bezels, dials, zones, ticks & titles!
  drawStaticGaugeFace(sctx, LAYOUT.gauges[0], tr('ВОЛЬТ', 'VOLT'), tr('В', 'V'), [
    { from: 0, to: 0.25, color: '#9c752d' },
    { from: 0.25, to: 0.63, color: '#42874b' },
    { from: 0.63, to: 1, color: '#b53429' }
  ]);
  drawStaticGaugeFace(sctx, LAYOUT.gauges[1], tr('ЧАСТОТА', 'FREQ'), tr('50 Гц', '50 Hz'), [
    { from: 0, to: 0.38, color: '#a84426' },
    { from: 0.38, to: 0.62, color: '#459e52' },
    { from: 0.62, to: 1, color: '#a84426' }
  ]);
  drawStaticGaugeFace(sctx, LAYOUT.gauges[2], tr('ШУМ / ЭМ', 'NOISE / EM'), tr('УГРОЗА', 'THREAT'), [
    { from: 0, to: 0.45, color: '#397864' },
    { from: 0.45, to: 0.78, color: '#c48d29' },
    { from: 0.78, to: 1, color: '#c42d2d' }
  ]);

  // 5. Static bottom steel shelf & hazard stripes
  const b = LAYOUT.bottomTray;
  sctx.fillStyle = tex.enamel ?? '#1c2322';
  roundRect(sctx, b.x, b.y, b.w, b.h, 7);
  sctx.fill();
  sctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  roundRect(sctx, b.x, b.y, b.w, b.h, 7);
  sctx.fill();
  drawBevelBox(sctx, b.x, b.y, b.w, b.h, 7, false);

  // Static recessed backgrounds for 4 bottom bays
  const bays = [LAYOUT.spareTray, LAYOUT.copperCoil, LAYOUT.dynamoBtn, LAYOUT.dischargeBtn];
  for (const bay of bays) {
    sctx.fillStyle = tex.darkIron ?? '#131819';
    roundRect(sctx, bay.x, bay.y, bay.w, bay.h, 5);
    sctx.fill();
    drawBevelBox(sctx, bay.x, bay.y, bay.w, bay.h, 5, true);
  }

  // Static hazard stripe on Ground Discharge bay
  const gb = LAYOUT.dischargeBtn;
  sctx.fillStyle = tex.hazard ?? '#c4982b';
  sctx.fillRect(gb.x + 5, gb.y + 5, gb.w - 10, 9);
  sctx.strokeStyle = '#0b0c0c';
  sctx.lineWidth = 1;
  sctx.strokeRect(gb.x + 5, gb.y + 5, gb.w - 10, 9);

  // Static collar around E-stop button
  const gcx = gb.x + gb.w / 2;
  const gcy = gb.y + 58;
  sctx.beginPath();
  sctx.arc(gcx + 1, gcy + 3, 32, 0, Math.PI * 2);
  sctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  sctx.fill();
  const collarGrad = sctx.createLinearGradient(gcx - 30, gcy - 30, gcx + 30, gcy + 30);
  collarGrad.addColorStop(0, '#59483b');
  collarGrad.addColorStop(0.5, '#2b211e');
  collarGrad.addColorStop(1, '#120e0d');
  sctx.beginPath();
  sctx.arc(gcx, gcy, 31, 0, Math.PI * 2);
  sctx.fillStyle = collarGrad;
  sctx.fill();

  staticCacheKey = key;
  return staticCanvas;
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  ui: RenderUIState,
  dpr = 2
): void {
  const H = LAYOUT.h;
  ctx.save();

  if (state.screenShake > 0.01 && ui.settings.screenShakeEnabled) {
    const mag = state.screenShake * 7;
    ctx.translate((Math.random() - 0.5) * 2 * mag, (Math.random() - 0.5) * 2 * mag);
  }

  // 1. Blit pre-rendered static Soviet steel & concrete layer in ONE fast GPU drawImage!
  const bg = ensureStaticLayer(dpr);
  ctx.drawImage(bg, 0, 0, VIRTUAL_W, H);

  // 2. Dynamic corridor lighting, entity silhouette, lamp & flashlight cone
  drawCorridorDynamic(ctx, state);

  // 3. Live mnemonic wires & animated current dots, with nameplates cleanly ON TOP
  drawMnemonicWires(ctx, state);
  drawCabinetNameplates(ctx);

  // 5. Dynamic gauge needles, readouts & glass reflection
  drawGaugeNeedleAndValue(
    ctx,
    LAYOUT.gauges[0],
    `${Math.round(state.voltage)}`,
    (state.voltage - 140) / 160,
    state.anomaly > 55 ? (Math.random() - 0.5) * 0.04 : 0
  );
  drawGaugeNeedleAndValue(
    ctx,
    LAYOUT.gauges[1],
    state.frequency.toFixed(1),
    (state.frequency - 45) / 10,
    state.anomaly > 55 ? (Math.random() - 0.5) * 0.03 : 0
  );
  const anomNorm = state.anomaly / 100;
  drawGaugeNeedleAndValue(
    ctx,
    LAYOUT.gauges[2],
    `${Math.round(state.anomaly)}%`,
    anomNorm,
    (Math.random() - 0.5) * (0.015 + anomNorm * 0.06)
  );
  if (state.reflectionAlpha > 0.04) {
    drawAnomalyReflection(ctx, LAYOUT.gauges[2], state.reflectionAlpha);
  }
  // Horror detail: cracked gauge glass after anomaly strikes!
  if (state.glassCracks >= 1) {
    drawGlassCracks(ctx, LAYOUT.gauges[2], 1);
  }
  if (state.glassCracks >= 2) {
    drawGlassCracks(ctx, LAYOUT.gauges[0], 2);
  }

  // Stage 2: Condensation fog on gauge glass when VENT is off
  if (state.fogLevel > 0.12) {
    drawGaugeFog(ctx, state.fogLevel);
  }

  // 6. 3 Fuse Sockets (Гнезда пробок)
  for (let i = 0; i < state.fuses.length; i++) {
    const isArcTarget =
      state.activeEvent?.kind === 'arc_fault' && state.activeEvent.targetPhase === i;
    drawFuseSocket(
      ctx,
      LAYOUT.fuses[i],
      state.fuses[i],
      ui.dragTool !== 'none' || ui.selectedTool !== 'none',
      isArcTarget,
      state.elapsed,
      state.spareFuses
    );
  }

  // 7. Rotary Autotransformer (ЛАТР)
  drawLatr(ctx, LAYOUT.latr, state);

  // 8. 4 Consumer Channels
  for (let i = 0; i < state.consumers.length; i++) {
    drawConsumerChannel(ctx, LAYOUT.consumers[i], state.consumers[i], state.elapsed);
  }

  // 9. Bottom Tool Tray dynamic elements
  drawBottomZoneDynamic(ctx, state, ui);

  // 10. Particles
  drawParticles(ctx, state);

  // 11. Drag guides & item preview
  if (ui.dragTool !== 'none') {
    drawDragGuides(ctx, state, ui.dragX, ui.dragY);
    drawDraggedItem(ctx, ui.dragTool, ui.dragX, ui.dragY);
  }

  // 12. Real underground darkness & flashlight cone
  if (state.mode === 'playing') {
    drawLightingOverlay(ctx, state);
    if (state.silenceActive) {
      drawSilenceVignette(ctx, state);
    }
  }

  // 12b. Backlit top HUD, active-threat icon strip & status ticker ALWAYS crisp above darkness veil!
  drawTopHud(ctx, state, ui.muted);
  if (state.mode === 'playing') {
    drawThreatStrip(ctx, state);
  }
  drawTicker(ctx, state);

  // 12c. Interactive Night 1 tutorial highlight arrows
  if (state.mode === 'playing' && state.tutorialStep !== 'none' && state.tutorialStep !== 'done') {
    drawTutorialHint(ctx, state);
  }

  // 13. Electric arc flash
  if (state.arcFlashAlpha > 0.01) {
    ctx.fillStyle = `rgba(195, 240, 255, ${state.arcFlashAlpha * 0.85})`;
    ctx.fillRect(0, 0, VIRTUAL_W, H);
  }

  // 14. Overlays (Menu / Guide / Settings / Pause / Supply Box / Dev Select / End)
  if (state.mode === 'menu') {
    drawMainMenu(ctx, ui);
  } else if (state.mode === 'howto') {
    drawHowToScreen(ctx);
  } else if (state.mode === 'settings') {
    drawSettingsScreen(ctx, ui);
  } else if (state.mode === 'paused') {
    drawPauseOverlay(ctx, state);
  } else if (state.mode === 'supply_box') {
    drawSupplyBoxScreen(ctx, state, ui);
  } else if (state.mode === 'dev_select') {
    drawDevSelectScreen(ctx, ui);
  } else if (state.mode === 'victory' || state.mode === 'gameover') {
    drawEndOverlay(ctx, state);
  }

  ctx.restore();
}

function drawCorridorDynamic(ctx: CanvasRenderingContext2D, state: GameState): void {
  const r = LAYOUT.corridor;
  const cx = r.w / 2;
  const lampY = Math.max(LAYOUT.safeTop + 14, r.h * 0.28);

  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();

  const light = Math.min(1, state.corridorLight + state.dynamoCharge * 0.65);
  const anom = state.anomaly / 100;
  const rCol = Math.round(245 - anom * 25);
  const gCol = Math.round(176 * (1 - anom * 0.8));
  const bCol = Math.round(82 * (1 - anom * 0.9));

  // Overhead warm volumetric light cone
  if (light > 0.05) {
    const coneGrad = ctx.createRadialGradient(cx, lampY + 4, 4, cx, lampY + 34, 190);
    coneGrad.addColorStop(
      0,
      `rgba(${rCol}, ${Math.max(65, gCol)}, ${Math.max(25, bCol)}, ${0.52 * light})`
    );
    coneGrad.addColorStop(
      0.42,
      `rgba(${Math.round(rCol * 0.65)}, ${Math.round(gCol * 0.5)}, ${Math.round(bCol * 0.3)}, ${0.22 * light})`
    );
    coneGrad.addColorStop(1, 'rgba(5, 6, 7, 0)');
    ctx.fillStyle = coneGrad;
    ctx.fillRect(r.x, r.y, r.w, r.h);
  }

  // Entity silhouette creeping in the corridor
  const isLurker = state.activeEvent?.kind === 'lurker';
  if ((state.anomaly > 38 || isLurker) && (light > 0.05 || isLurker)) {
    const closeness = isLurker
      ? Math.max(0.84, 1 - (state.activeEvent?.progress ?? 0) * 0.45)
      : (state.anomaly - 38) / 62;
    const sway = Math.sin(state.elapsed * (isLurker ? 5.2 : 2.7)) * (isLurker ? 3 : 5);
    const figH = 38 + closeness * 62;
    const figW = 16 + closeness * 28;
    const figX = cx + (isLurker ? 0 : 46 * (1 - closeness)) + sway;
    const figY = r.h - figH + 6;

    ctx.fillStyle = `rgba(2, 3, 5, ${0.78 + closeness * 0.22})`;
    ctx.beginPath();
    ctx.ellipse(figX, figY + 13, figW * 0.42, figW * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(figX - figW * 0.62, r.h);
    ctx.lineTo(figX - figW * 0.5, figY + 22);
    ctx.quadraticCurveTo(figX, figY + 14, figX + figW * 0.5, figY + 22);
    ctx.lineTo(figX + figW * 0.62, r.h);
    ctx.closePath();
    ctx.fill();

    if ((closeness > 0.5 && Math.sin(state.elapsed * 19) > -0.3) || isLurker) {
      // Cheap halo + crisp eye dots (zero shadowBlur!)
      ctx.fillStyle = 'rgba(155, 232, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(figX - 4, figY + 12, 6, 0, Math.PI * 2);
      ctx.arc(figX + 5, figY + 12, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isLurker
        ? 'rgba(225, 248, 255, 0.95)'
        : `rgba(190, 235, 255, ${(closeness - 0.45) * 0.95})`;
      ctx.fillRect(figX - 6, figY + 11, 4, 2.5);
      ctx.fillRect(figX + 3, figY + 11, 4, 2.5);
    }
  }

  // Dynamo flashlight volumetric beam sweeping upward into the corridor
  if (state.dynamoCharge > 0.1) {
    const beamAlpha = Math.min(0.72, state.dynamoCharge * 0.72);
    const beamGrad = ctx.createRadialGradient(cx, r.h, 10, cx, lampY, 155);
    beamGrad.addColorStop(0, `rgba(255, 246, 204, ${beamAlpha})`);
    beamGrad.addColorStop(0.55, `rgba(255, 232, 160, ${beamAlpha * 0.42})`);
    beamGrad.addColorStop(1, 'rgba(255, 232, 160, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 46, r.h);
    ctx.lineTo(cx - 135, 0);
    ctx.lineTo(cx + 135, 0);
    ctx.lineTo(cx + 46, r.h);
    ctx.closePath();
    ctx.fill();
  }

  // Caged bulkhead lamp fixture
  ctx.fillStyle = '#1b2021';
  ctx.fillRect(cx - 22, lampY - 12, 44, 11);
  ctx.strokeStyle = '#3b4445';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - 22, lampY - 12, 44, 11);

  if (state.blackoutTimer <= 0 && light > 0.15) {
    ctx.fillStyle = `rgba(${rCol}, ${Math.max(55, gCol)}, ${Math.max(20, bCol)}, ${0.24 * light})`;
    ctx.beginPath();
    ctx.arc(cx, lampY + 2, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(cx, lampY - 1, 12, 0, Math.PI);
  ctx.fillStyle =
    state.blackoutTimer > 0
      ? '#21110f'
      : `rgba(${rCol}, ${Math.max(48, gCol)}, ${Math.max(22, bCol)}, ${0.4 + light * 0.6})`;
  ctx.fill();

  // Creeping dark fingers gripping the top door lip when anomaly is very close
  if (state.anomaly > 74 || isLurker) {
    const handX = cx - 64 + Math.sin(state.elapsed * 2.1) * 4;
    const handY = r.h - 2;
    ctx.fillStyle = '#050608';
    for (let f = 0; f < 4; f++) {
      ctx.beginPath();
      ctx.ellipse(handX + f * 6.5, handY - 5 - (f % 2) * 3, 2.6, 8, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.strokeStyle = '#292f30';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, lampY - 1, 13, 0, Math.PI);
  ctx.moveTo(cx - 6, lampY - 1);
  ctx.lineTo(cx - 4, lampY + 11);
  ctx.moveTo(cx + 6, lampY - 1);
  ctx.lineTo(cx + 4, lampY + 11);
  ctx.stroke();

  ctx.restore();
}

function drawTopHud(ctx: CanvasRenderingContext2D, state: GameState, muted: boolean): void {
  const r = LAYOUT.corridor;
  const hudY = LAYOUT.safeTop + 6;
  ctx.save();

  // Left HUD: Night + Clock
  const clockBox: Rect = { x: 8, y: hudY, w: 98, h: 48 };
  ctx.fillStyle = 'rgba(11, 15, 14, 0.92)';
  roundRect(ctx, clockBox.x, clockBox.y, clockBox.w, clockBox.h, 4);
  ctx.fill();
  drawBevelBox(ctx, clockBox.x, clockBox.y, clockBox.w, clockBox.h, 4, true);

  ctx.fillStyle = '#8da195';
  ctx.font = 'bold 9px monospace';
  const shiftBadge =
    state.runMode === 'endless'
      ? tr(`ВАХТА #${state.night}`, `SHIFT #${state.night}`)
      : tr(`НОЧЬ ${state.night}/7`, `NIGHT ${state.night}/7`);
  ctx.fillText(shiftBadge, clockBox.x + 8, clockBox.y + 14);
  if (state.holdPhase) {
    ctx.fillStyle = '#68d47b';
    ctx.fillText('×1.8', clockBox.x + 66, clockBox.y + 14);
  }
  ctx.fillStyle = state.silenceActive ? '#9be7ff' : '#d8efad';
  ctx.font = 'bold 21px monospace';
  ctx.fillText(formatShiftClock(state.elapsed, state.shiftDuration), clockBox.x + 8, clockBox.y + 39);

  // Right HUD: Plan % & 3 Integrity LEDs («ЗАЩИТА»)
  const planBox: Rect = { x: r.w - 144, y: hudY, w: 96, h: 48 };
  ctx.fillStyle = 'rgba(11, 15, 14, 0.92)';
  roundRect(ctx, planBox.x, planBox.y, planBox.w, planBox.h, 4);
  ctx.fill();
  drawBevelBox(ctx, planBox.x, planBox.y, planBox.w, planBox.h, 4, true);

  const planPct = Math.round(getPlanProgress(state) * 100);
  ctx.fillStyle = planPct >= 85 ? '#7ce88c' : '#e0d29c';
  ctx.font = 'bold 10.5px monospace';
  ctx.fillText(`${tr('ПЛАН', 'PLAN')} ${planPct}%`, planBox.x + 8, planBox.y + 17);

  ctx.fillStyle = '#8da195';
  ctx.font = 'bold 8.5px monospace';
  ctx.fillText(tr('ЗАЩИТА', 'SHIELD'), planBox.x + 8, planBox.y + 38);
  for (let i = 0; i < 3; i++) {
    const alive = i < state.integrity;
    drawJewelLamp(ctx, planBox.x + 56 + i * 14, planBox.y + 35, 4.4, alive ? 'green' : 'off');
  }

  // Mute button
  const mb = LAYOUT.muteBtn;
  ctx.fillStyle = 'rgba(18, 24, 24, 0.94)';
  roundRect(ctx, mb.x, mb.y, mb.w, mb.h, 4);
  ctx.fill();
  drawBevelBox(ctx, mb.x, mb.y, mb.w, mb.h, 4, false);
  ctx.fillStyle = muted ? '#d66054' : '#b7ccb3';
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(muted ? tr('ЗВК✕', 'SFX✕') : tr('ЗВК', 'SFX'), mb.x + mb.w / 2, mb.y + 18);

  // Pause button
  const gp = LAYOUT.inGamePauseBtn;
  ctx.fillStyle = 'rgba(18, 24, 24, 0.94)';
  roundRect(ctx, gp.x, gp.y, gp.w, gp.h, 4);
  ctx.fill();
  drawBevelBox(ctx, gp.x, gp.y, gp.w, gp.h, 4, false);
  ctx.fillStyle = '#d8e3dc';
  ctx.fillRect(gp.x + 11, gp.y + 7, 4, 14);
  ctx.fillRect(gp.x + 19, gp.y + 7, 4, 14);

  ctx.restore();
}

function drawCabinetNameplates(ctx: CanvasRenderingContext2D): void {
  const dividerY = LAYOUT.consumers[0].y - 20;
  const fuseLabelY = LAYOUT.fuses[0].y - 10;
  drawNameplate(
    ctx,
    18,
    fuseLabelY - 11,
    228,
    15,
    tr('ГНЕЗДА ПРОБОК · ФАЗЫ A / B / C', 'FUSE SOCKETS · PHASES A / B / C')
  );
  drawNameplate(ctx, 266, fuseLabelY - 11, 104, 15, tr('ЛАТР · 50 Гц', 'LATR · 50 Hz'));
  drawNameplate(ctx, 14, dividerY + 5, 174, 14, tr('ПОТРЕБИТЕЛИ СТАНЦИИ', 'STATION CIRCUITS'));
}

function drawThreatStrip(ctx: CanvasRenderingContext2D, state: GameState): void {
  const pills: Array<{ text: string; bg: string; fg: string; border: string }> = [];

  if (state.surgeWarningTimer > 0) {
    pills.push({
      text: tr('⚡ СКАЧОК', '⚡ SURGE'),
      bg: 'rgba(65, 24, 16, 0.92)',
      fg: '#ff9466',
      border: '#e85a35'
    });
  }
  if (state.fuses.some((f) => f.lockTimer > 0)) {
    pills.push({
      text: tr('КЗ ФАЗЫ', 'LOCKOUT'),
      bg: 'rgba(68, 18, 16, 0.92)',
      fg: '#ff7061',
      border: '#d93d2b'
    });
  }
  if (state.waterLevel > 0.38) {
    pills.push({
      text: tr('ВОДА', 'WATER'),
      bg: 'rgba(14, 38, 52, 0.92)',
      fg: '#7fd4ff',
      border: '#3f9ec9'
    });
  }
  if (state.fogLevel > 0.38) {
    pills.push({
      text: tr('ПАР', 'FOG'),
      bg: 'rgba(26, 40, 42, 0.92)',
      fg: '#bfe0e6',
      border: '#6d949c'
    });
  }
  if (state.fuses.some((f) => f.status === 'jumper' && f.heat > 0.3)) {
    pills.push({
      text: tr('ЖУЧ +40%', 'WIRE +40%'),
      bg: 'rgba(62, 34, 14, 0.92)',
      fg: '#ffb259',
      border: '#d97e29'
    });
  }
  if (state.consumers.some((c) => !c.disabled && c.id === 'airlock' && c.powered)) {
    pills.push({
      text: tr('ШЛЮЗ ✓', 'SEAL ✓'),
      bg: 'rgba(18, 40, 24, 0.88)',
      fg: '#78db89',
      border: '#3e8c4c'
    });
  }

  if (pills.length === 0) return;

  ctx.save();
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  const y = LAYOUT.corridor.h - 18;
  const h = 14;
  const gap = 5;
  const widths = pills.map((p) => Math.max(44, Math.ceil(ctx.measureText(p.text).width) + 12));
  const totalW = widths.reduce((a, b) => a + b, 0) + gap * (pills.length - 1);
  let x = Math.round((VIRTUAL_W - totalW) / 2);

  for (let i = 0; i < pills.length; i++) {
    const p = pills[i];
    const w = widths[i];
    ctx.fillStyle = p.bg;
    roundRect(ctx, x, y, w, h, 3);
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = p.fg;
    ctx.fillText(p.text, x + w / 2, y + 10);
    x += w + gap;
  }
  ctx.restore();
}

function drawGaugeFog(ctx: CanvasRenderingContext2D, fogLevel: number): void {
  const alpha = Math.min(0.74, (fogLevel - 0.1) * 0.82);
  ctx.save();
  for (const g of LAYOUT.gauges) {
    const r = g.r - 6;
    const grad = ctx.createRadialGradient(g.x - 8, g.y - 8, 6, g.x, g.y, r);
    grad.addColorStop(0, `rgba(182, 206, 204, ${alpha * 0.55})`);
    grad.addColorStop(0.6, `rgba(145, 174, 174, ${alpha * 0.88})`);
    grad.addColorStop(1, `rgba(105, 132, 134, ${alpha})`);
    ctx.beginPath();
    ctx.arc(g.x, g.y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
  }
  ctx.restore();
}

function drawTicker(ctx: CanvasRenderingContext2D, state: GameState): void {
  const t = LAYOUT.ticker;
  const ev = state.activeEvent;
  // Diegetic horror: explicit cyan Silence banner ONLY on Night 1 Campaign!
  const showSilenceHint =
    state.silenceActive && state.runMode === 'campaign' && state.night === 1;
  const diegeticSilence = state.silenceActive && !showSilenceHint;

  const isCalmWindow = ev?.kind === 'calm_window';
  ctx.fillStyle = showSilenceHint
    ? '#0d1c24'
    : diegeticSilence
      ? '#090c0e'
      : isCalmWindow
        ? '#102419'
        : ev
          ? '#1f180e'
          : '#0f1314';
  roundRect(ctx, t.x, t.y, t.w, t.h, 3);
  ctx.fill();

  if (showSilenceHint) {
    const rem = Math.max(0, state.silenceTimer / state.silenceDuration);
    ctx.fillStyle = 'rgba(95, 205, 255, 0.36)';
    ctx.fillRect(t.x + 1, t.y + 1, (t.w - 2) * rem, t.h - 2);
  } else if (ev && !diegeticSilence) {
    if (ev.progress > 0) {
      ctx.fillStyle = isCalmWindow ? 'rgba(82, 214, 118, 0.32)' : 'rgba(72, 175, 92, 0.34)';
      ctx.fillRect(t.x + 1, t.y + 1, (t.w - 2) * Math.min(1, ev.progress), t.h - 4);
    }
    const timePct = Math.max(0, ev.timeLeft / ev.duration);
    ctx.fillStyle = isCalmWindow ? '#68e388' : timePct < 0.3 ? '#e04f35' : '#e0aa42';
    ctx.fillRect(t.x + 1, t.y + t.h - 3, (t.w - 2) * timePct, 2);
  }

  drawBevelBox(ctx, t.x, t.y, t.w, t.h, 3, true);
  if (showSilenceHint || (ev && !diegeticSilence)) {
    ctx.strokeStyle = showSilenceHint ? '#5bb7d9' : isCalmWindow ? '#5de07d' : '#d9a441';
    ctx.lineWidth = 1.2;
    roundRect(ctx, t.x, t.y, t.w, t.h, 3);
    ctx.stroke();
  }

  const ideal50 = state.syncStreak >= 4.0;
  const isWhisper = !state.silenceActive && !ev && state.whisperTimer > 0;
  const text = showSilenceHint
    ? tr(
        `ТИШИНА! ОБЕСТОЧЬ ЩИТ ИЛИ СБРОС (${state.silenceTimer.toFixed(1)}с)`,
        `SILENCE! CUT POWER OR GROUND DROP (${state.silenceTimer.toFixed(1)}s)`
      )
    : diegeticSilence
      ? tr('... 0.0 Гц · НЕТ СИГНАЛА ...', '... 0.0 Hz · NO CARRIER ...')
      : ev
        ? `${ev.title}: ${ev.hint}`
        : isWhisper
          ? `/// ${state.whisperText} ///`
          : state.statusMessageTimer > 0
            ? state.statusMessage
            : state.holdPhase
              ? tr('ПЛАН 100% · УДЕРЖАНИЕ ДО 06:00 (ЧАСЫ ×1.8)', '100% PLAN · HOLD UNTIL 06:00 (CLOCK ×1.8)')
              : ideal50
                ? tr('★ ИДЕАЛ 50.0 Гц (×1.35 ПЛАН · ОХЛАЖДЕНИЕ ПРОБОК)', '★ IDEAL 50.0 Hz (×1.35 PLAN · FUSES COOLING)')
                : state.dynamoCharge >= 0.55
                  ? tr('ЛУЧ ФОНАРЯ СДЕРЖИВАЕТ ТЕНЬ И ТЕМНОТУ', 'FLASHLIGHT BEAM HOLDS BACK SHADOW')
                  : state.inSync50Hz
                    ? tr('50 Гц СИНХР. (+15% ПЛАН) · ДЕРЖИ ДО 06:00', '50 Hz SYNC (+15% PLAN) · HOLD TO 06:00')
                    : tr('ПОДСТРОЙ ЛАТР НА 50 Гц · БЕРЕГИ ПРОБКИ', 'DIAL LATR TO 50 Hz · WATCH FUSES');

  ctx.save();
  ctx.fillStyle = showSilenceHint
    ? '#b5f0ff'
    : diegeticSilence
      ? '#4d5d63'
      : isCalmWindow
        ? '#9cffb3'
        : ev
          ? '#f7d582'
          : isWhisper
            ? '#e87878'
            : state.statusMessageTimer > 0
              ? '#ebd086'
              : ideal50
                ? '#7dff9a'
                : state.dynamoCharge >= 0.55
                  ? '#f5dc78'
                  : state.inSync50Hz
                    ? '#82d48f'
                    : '#8c9992';
  const fitFont = text.length > 54 ? 'bold 8.5px monospace' : 'bold 9.5px monospace';
  ctx.font = fitFont;
  ctx.textAlign = 'center';
  ctx.fillText(text.slice(0, 68), t.x + t.w / 2, t.y + 15);
  ctx.restore();
}

function drawNameplate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  text: string
): void {
  ctx.save();
  ctx.fillStyle = '#141918';
  roundRect(ctx, x, y, w, h, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(165, 182, 172, 0.22)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.fillStyle = '#c5cfc5';
  ctx.font = 'bold 8.5px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text, x + w / 2, y + h - 4);
  ctx.restore();
}

function drawMnemonicWires(ctx: CanvasRenderingContext2D, state: GameState): void {
  const gaugeBottomY = LAYOUT.gauges[0].y + LAYOUT.gauges[0].r + 4;
  const midBaseY = LAYOUT.fuses[0].y + LAYOUT.fuses[0].h + 10;

  for (let i = 0; i < state.fuses.length; i++) {
    const f = state.fuses[i];
    const fRect = LAYOUT.fuses[i];
    const fx = fRect.x + fRect.w / 2;
    const live = f.status === 'ok' || f.status === 'jumper';

    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(fx, gaugeBottomY);
    ctx.lineTo(fx, fRect.y);
    ctx.stroke();

    ctx.strokeStyle = PHASE_COLORS[i];
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    const consumersOnPhase = state.consumers
      .map((c, idx) => ({ c, idx }))
      .filter(({ c }) => !c.disabled && c.phaseIndex === i);

    for (const { c, idx } of consumersOnPhase) {
      const cRect = LAYOUT.consumers[idx];
      const cx = cRect.x + cRect.w / 2;
      const midY = midBaseY + i * 7;

      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(fx, fRect.y + fRect.h);
      ctx.lineTo(fx, midY);
      ctx.lineTo(cx, midY);
      ctx.lineTo(cx, cRect.y);
      ctx.stroke();

      ctx.strokeStyle = live ? (c.powered ? PHASE_COLORS[i] : '#45504d') : '#291e1e';
      ctx.globalAlpha = c.powered ? 0.96 : 0.55;
      ctx.lineWidth = c.powered ? 3.5 : 2.2;
      ctx.stroke();

      if (c.powered) {
        const t = (state.elapsed * 2.2 + idx * 0.25) % 1;
        const px = fx + (cx - fx) * t;
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#fff5cc';
        ctx.beginPath();
        ctx.arc(px, midY, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawStaticGaugeFace(
  ctx: CanvasRenderingContext2D,
  g: Circle,
  title: string,
  unit: string,
  zones: Array<{ from: number; to: number; color: string }>
): void {
  ctx.save();

  ctx.beginPath();
  ctx.arc(g.x + 2, g.y + 4, g.r + 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fill();

  const bezelGrad = ctx.createLinearGradient(g.x - g.r, g.y - g.r, g.x + g.r, g.y + g.r);
  bezelGrad.addColorStop(0, '#626d6a');
  bezelGrad.addColorStop(0.35, '#2b3231');
  bezelGrad.addColorStop(0.7, '#141818');
  bezelGrad.addColorStop(1, '#3e4745');
  ctx.beginPath();
  ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
  ctx.fillStyle = bezelGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(g.x, g.y, g.r - 4.5, 0, Math.PI * 2);
  ctx.strokeStyle = '#0a0d0d';
  ctx.lineWidth = 2;
  ctx.stroke();

  const dialR = g.r - 6;
  const dialGrad = ctx.createRadialGradient(g.x, g.y - 6, 4, g.x, g.y, dialR);
  dialGrad.addColorStop(0, '#2c3124');
  dialGrad.addColorStop(0.7, '#181d17');
  dialGrad.addColorStop(1, '#0c100d');
  ctx.beginPath();
  ctx.arc(g.x, g.y, dialR, 0, Math.PI * 2);
  ctx.fillStyle = dialGrad;
  ctx.fill();

  const lampGlow = ctx.createRadialGradient(g.x, g.y - dialR + 4, 2, g.x, g.y - 4, dialR * 1.1);
  lampGlow.addColorStop(0, 'rgba(255, 206, 115, 0.2)');
  lampGlow.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = lampGlow;
  ctx.beginPath();
  ctx.arc(g.x, g.y, dialR, 0, Math.PI * 2);
  ctx.fill();

  const startA = Math.PI * 0.78;
  const endA = Math.PI * 2.22;
  const sweep = endA - startA;

  for (const z of zones) {
    ctx.beginPath();
    ctx.arc(g.x, g.y, g.r - 14, startA + sweep * z.from, startA + sweep * z.to);
    ctx.strokeStyle = z.color;
    ctx.lineWidth = 5.5;
    ctx.stroke();
  }

  for (let i = 0; i <= 16; i++) {
    const a = startA + (sweep * i) / 16;
    const major = i % 4 === 0;
    const inner = major ? g.r - 22 : g.r - 17;
    const outer = g.r - 9;
    ctx.strokeStyle = major ? '#d7dbc8' : '#7c8779';
    ctx.lineWidth = major ? 1.6 : 0.9;
    ctx.beginPath();
    ctx.moveTo(g.x + Math.cos(a) * inner, g.y + Math.sin(a) * inner);
    ctx.lineTo(g.x + Math.cos(a) * outer, g.y + Math.sin(a) * outer);
    ctx.stroke();
  }

  ctx.fillStyle = '#c9d1be';
  ctx.font = 'bold 8.5px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(title, g.x, g.y - 11);

  ctx.fillStyle = '#7e8c7f';
  ctx.font = '7.5px monospace';
  ctx.fillText(unit, g.x, g.y + 36);

  // Curved glass reflection baked once!
  const glassGrad = ctx.createLinearGradient(g.x - dialR, g.y - dialR, g.x, g.y + 10);
  glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  glassGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.03)');
  glassGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.beginPath();
  ctx.arc(g.x, g.y, dialR - 1, Math.PI * 0.95, Math.PI * 1.92);
  ctx.closePath();
  ctx.fillStyle = glassGrad;
  ctx.fill();

  ctx.restore();
}

function drawGaugeNeedleAndValue(
  ctx: CanvasRenderingContext2D,
  g: Circle,
  valueText: string,
  normValue: number,
  jitter: number
): void {
  ctx.save();
  // Numeric window
  ctx.fillStyle = '#090c0a';
  roundRect(ctx, g.x - 20, g.y + 13, 40, 15, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 195, 175, 0.2)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.fillStyle = '#efe2b6';
  ctx.font = 'bold 10.5px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(valueText, g.x, g.y + 24);

  const startA = Math.PI * 0.78;
  const sweep = Math.PI * 1.44;
  const clamped = Math.max(0, Math.min(1, normValue + jitter));
  const needleA = startA + sweep * clamped;
  const cos = Math.cos(needleA);
  const sin = Math.sin(needleA);
  const tipX = g.x + cos * (g.r - 12);
  const tipY = g.y + sin * (g.r - 12);
  const tailX = g.x - cos * 10;
  const tailY = g.y - sin * 10;

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tailX + 2, tailY + 3);
  ctx.lineTo(tipX + 2, tipY + 3);
  ctx.stroke();

  ctx.strokeStyle = '#eb4e31';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(tailX, tailY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(g.x, g.y, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#9e8855';
  ctx.fill();
  ctx.strokeStyle = '#292318';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.restore();
}

function drawAnomalyReflection(ctx: CanvasRenderingContext2D, g: Circle, alpha: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(g.x, g.y, g.r - 6, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = `rgba(175, 225, 235, ${alpha * 0.34})`;
  ctx.beginPath();
  ctx.ellipse(g.x + 2, g.y - 2, 16, 22, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(10, 12, 14, ${alpha * 0.88})`;
  ctx.beginPath();
  ctx.ellipse(g.x - 4, g.y - 5, 3.5, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(g.x + 8, g.y - 4, 3.5, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGlassCracks(ctx: CanvasRenderingContext2D, g: Circle, seed: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(g.x, g.y, g.r - 6, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(225, 240, 245, 0.42)';
  ctx.lineWidth = 1.1;
  const ox = g.x + (seed === 1 ? 14 : -12);
  const oy = g.y + (seed === 1 ? -14 : 10);
  const branches = [
    [-28, 22],
    [-16, -24],
    [24, 18],
    [12, -26],
    [-8, 32]
  ];
  for (const [dx, dy] of branches) {
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + dx * 0.48 + (seed === 1 ? 3 : -3), oy + dy * 0.52);
    ctx.lineTo(ox + dx, oy + dy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTutorialHint(ctx: CanvasRenderingContext2D, state: GameState): void {
  const pulse = 0.55 + Math.sin(state.elapsed * 9) * 0.45;
  ctx.save();

  // Radio instructor dialogue badge + Skip button cleanly at top of cabinet
  const skip = LAYOUT.tutorialSkipBtn;
  ctx.fillStyle = 'rgba(14, 20, 20, 0.94)';
  roundRect(ctx, skip.x, skip.y, skip.w, skip.h, 4);
  ctx.fill();
  ctx.strokeStyle = '#6c7d76';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#c8d6ce';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(tr('ПРОПУСТИТЬ ✕', 'SKIP ✕'), skip.x + skip.w / 2, skip.y + 15);

  ctx.strokeStyle = `rgba(255, 220, 95, ${pulse})`;
  ctx.lineWidth = 3;

  let targetRect: Rect | null = null;
  let label = '';
  let badgeBelow = false;
  if (state.tutorialStep === 'flip_switch') {
    targetRect = LAYOUT.consumers[0];
    label = tr('1/5: ВКЛЮЧИ НАСОС ↓', '1/5: FLIP PUMP ON ↓');
  } else if (state.tutorialStep === 'tune_latr') {
    const l = LAYOUT.latr;
    targetRect = { x: l.x - l.r - 4, y: l.y - l.r - 4, w: (l.r + 4) * 2, h: (l.r + 4) * 2 };
    label = tr('2/5: КРУТИ ДО 50 Гц ↻', '2/5: DIAL TO 50 Hz ↻');
    badgeBelow = true;
  } else if (state.tutorialStep === 'pull_fuse') {
    targetRect = LAYOUT.fuses[0];
    label = tr('3/5: ТАП ВЫДЕРНУТЬ', '3/5: TAP TO PULL');
    badgeBelow = true;
  } else if (state.tutorialStep === 'insert_fuse') {
    targetRect = LAYOUT.spareTray;
    label = tr('3/5: ТЯНИ В Ф1 ↑', '3/5: DRAG TO F1 ↑');
    const from = rectCenter(LAYOUT.spareTray);
    const to = rectCenter(LAYOUT.fuses[0]);
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y - 30);
    ctx.lineTo(to.x, to.y + 34);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (state.tutorialStep === 'pump_dynamo') {
    targetRect = LAYOUT.dynamoBtn;
    label = tr('4/5: ЖМИ ФОНАРЬ!', '4/5: PUMP LIGHT!');
  } else if (state.tutorialStep === 'silence_drop' && state.silenceActive) {
    targetRect = LAYOUT.dischargeBtn;
    label = tr('5/5: ЖМИ СБРОС!', '5/5: HIT DROP!');
  }

  if (targetRect) {
    roundRect(ctx, targetRect.x - 3, targetRect.y - 3, targetRect.w + 6, targetRect.h + 6, 8);
    ctx.stroke();

    const bx = Math.max(78, Math.min(VIRTUAL_W - 78, targetRect.x + targetRect.w / 2));
    const by = badgeBelow ? targetRect.y + targetRect.h + 20 : targetRect.y - 8;
    ctx.fillStyle = 'rgba(10, 14, 13, 0.94)';
    roundRect(ctx, bx - 74, by - 14, 148, 18, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 220, 95, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffe078';
    ctx.font = 'bold 9.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, bx, by - 2);
  }
  ctx.restore();
}

function drawFuseSocket(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  fuse: FuseSocket,
  highlightDrop: boolean,
  isArcTarget: boolean,
  elapsed: number,
  spareFuses: number
): void {
  const pulse = Math.sin(elapsed * 10) > 0;
  const isEmpty = fuse.status === 'empty';
  const isBlown = fuse.status === 'blown';
  const cx = r.x + r.w / 2;

  ctx.save();
  ctx.fillStyle =
    isArcTarget && pulse
      ? '#162730'
      : isEmpty && (highlightDrop || pulse)
        ? '#242114'
        : isBlown && pulse
          ? '#291514'
          : '#121617';
  roundRect(ctx, r.x, r.y, r.w, r.h, 5);
  ctx.fill();
  drawBevelBox(ctx, r.x, r.y, r.w, r.h, 5, true);

  const isTarget = highlightDrop && isEmpty;
  if (isArcTarget || isTarget || isBlown || isEmpty) {
    ctx.strokeStyle = isArcTarget
      ? '#7de0ff'
      : isTarget || isEmpty
        ? '#f5cf6b'
        : '#eb5343';
    ctx.lineWidth = 2.2;
    roundRect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 5);
    ctx.stroke();
  } else {
    ctx.fillStyle = PHASE_COLORS[fuse.id];
    ctx.fillRect(r.x + 10, r.y + 2, r.w - 20, 3);
  }

  ctx.fillStyle = '#b4c0b9';
  ctx.font = 'bold 9.5px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(fuseLabel(fuse.id), cx, r.y + 15);

  drawBrassClip(ctx, cx - 13, r.y + 20, 26, 9);
  drawBrassClip(ctx, cx - 13, r.y + 59, 26, 9);

  if (fuse.status === 'ok') {
    drawCeramicFuseBody(ctx, cx, r.y + 24, 20, 41, fuse.stress, false);
    if (fuse.stress > 0.15) {
      ctx.fillStyle = '#1e1110';
      ctx.fillRect(r.x + 8, r.y + 71, r.w - 16, 4);
      ctx.fillStyle = fuse.stress > 0.65 ? '#ff4a2b' : '#f0a63b';
      ctx.fillRect(r.x + 8, r.y + 71, (r.w - 16) * fuse.stress, 4);
    }
    ctx.fillStyle = fuse.stress > 0.6 ? '#ff7c47' : '#63c977';
    ctx.font = 'bold 8.5px monospace';
    ctx.fillText(fuse.stress > 0.6 ? tr('ГРЕЕТСЯ!', 'HOT!') : tr('НОРМ', 'OK'), cx, r.y + 84);
  } else if (fuse.status === 'blown') {
    drawCeramicFuseBody(ctx, cx, r.y + 24, 20, 41, 0, true);
    ctx.fillStyle = '#ff6b57';
    ctx.font = 'bold 8px monospace';
    ctx.fillText(tr('ТАП: ВЫНУТЬ', 'TAP: PULL'), cx, r.y + 83);
  } else if (fuse.status === 'empty') {
    if (fuse.lockTimer > 0) {
      ctx.fillStyle = '#291210';
      ctx.fillRect(cx - 12, r.y + 28, 24, 32);
      ctx.strokeStyle = '#ff5233';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(cx - 12, r.y + 28, 24, 32);
      ctx.fillStyle = '#ff6d52';
      ctx.font = 'bold 8.5px monospace';
      ctx.fillText(tr(`КЗ ${Math.ceil(fuse.lockTimer)}с`, `LOCK ${Math.ceil(fuse.lockTimer)}s`), cx, r.y + 83);
    } else {
      ctx.fillStyle = '#090b0c';
      ctx.fillRect(cx - 10, r.y + 29, 20, 30);
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = '#ffd670';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(cx - 10, r.y + 29, 20, 30);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd670';
      ctx.font = 'bold 7.5px monospace';
      ctx.fillText(
        spareFuses > 0 ? tr('СЮДА ПРОБКУ', 'DROP FUSE') : tr('СЮДА ЖУЧОК', 'DROP WIRE'),
        cx,
        r.y + 83
      );
    }
  } else if (fuse.status === 'jumper') {
    const h = fuse.heat;
    const cr = Math.round(215 + h * 40);
    const cg = Math.round(130 - h * 85);
    const cb = Math.round(64 - h * 48);

    if (h > 0.25) {
      ctx.strokeStyle = `rgba(255, 68, 17, ${h * 0.35})`;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(cx, r.y + 23);
      ctx.lineTo(cx - 5, r.y + 34);
      ctx.lineTo(cx + 5, r.y + 46);
      ctx.lineTo(cx - 4, r.y + 55);
      ctx.lineTo(cx, r.y + 63);
      ctx.stroke();
    }

    ctx.strokeStyle = `rgb(${cr}, ${cg}, ${cb})`;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(cx, r.y + 23);
    ctx.lineTo(cx - 5, r.y + 34);
    ctx.lineTo(cx + 5, r.y + 46);
    ctx.lineTo(cx - 4, r.y + 55);
    ctx.lineTo(cx, r.y + 63);
    ctx.stroke();

    ctx.fillStyle = h > 0.65 ? '#ff5533' : '#eb9e52';
    ctx.font = 'bold 7.2px monospace';
    ctx.fillText(
      h > 0.3
        ? `${Math.round(h * 100)}% +40%`
        : `${tr('ЖУЧОК', 'WIRE')} ${Math.round(h * 100)}%`,
      cx,
      r.y + 83
    );
  }
  ctx.restore();
}

function drawBrassClip(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const g = ctx.createLinearGradient(x, y, x + w, y);
  g.addColorStop(0, '#594725');
  g.addColorStop(0.35, '#bfa15a');
  g.addColorStop(0.7, '#826937');
  g.addColorStop(1, '#47381c');
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, 2);
  ctx.fill();
}

function drawCeramicFuseBody(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  w: number,
  h: number,
  stress: number,
  blown: boolean
): void {
  const x = cx - w / 2;

  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x + 2, y + 2, w, h, 3);
  ctx.fill();

  const bodyGrad = ctx.createLinearGradient(x, y, x + w, y);
  if (blown) {
    bodyGrad.addColorStop(0, '#141212');
    bodyGrad.addColorStop(0.4, '#362e2b');
    bodyGrad.addColorStop(0.75, '#1d1918');
    bodyGrad.addColorStop(1, '#0d0c0c');
  } else {
    bodyGrad.addColorStop(0, '#78756a');
    bodyGrad.addColorStop(0.32, '#e3ded0');
    bodyGrad.addColorStop(0.68, '#b5afa0');
    bodyGrad.addColorStop(1, '#636056');
  }
  ctx.fillStyle = bodyGrad;
  roundRect(ctx, x + 1, y + 6, w - 2, h - 12, 2);
  ctx.fill();

  if (!blown && stress > 0.2) {
    ctx.fillStyle = `rgba(255, 90, 25, ${stress * 0.35})`;
    ctx.fillRect(cx - 5, y + 7, 10, h - 14);
    ctx.fillStyle = `rgba(255, 115, 35, ${Math.min(0.95, stress * 0.95)})`;
    ctx.fillRect(cx - 2.5, y + 8, 5, h - 16);
  }

  if (blown) {
    ctx.strokeStyle = '#6e5046';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 5, y + 14);
    ctx.lineTo(cx + 2, y + 21);
    ctx.lineTo(cx - 3, y + 29);
    ctx.stroke();
  }

  const capGrad = ctx.createLinearGradient(x - 1, y, x + w + 1, y);
  capGrad.addColorStop(0, '#464d4f');
  capGrad.addColorStop(0.35, '#c2ccce');
  capGrad.addColorStop(0.75, '#768285');
  capGrad.addColorStop(1, '#343a3c');
  ctx.fillStyle = capGrad;
  roundRect(ctx, x - 1, y, w + 2, 8, 1.5);
  ctx.fill();
  roundRect(ctx, x - 1, y + h - 8, w + 2, 8, 1.5);
  ctx.fill();
}

function drawDragGuides(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  dragX: number,
  dragY: number
): void {
  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = 'rgba(255, 214, 112, 0.85)';
  ctx.lineWidth = 2;
  for (let i = 0; i < state.fuses.length; i++) {
    if (state.fuses[i].status !== 'empty') continue;
    const center = rectCenter(LAYOUT.fuses[i]);
    ctx.beginPath();
    ctx.moveTo(dragX, dragY);
    ctx.lineTo(center.x, center.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLatr(ctx: CanvasRenderingContext2D, c: Circle, state: GameState): void {
  const isResonance = state.activeEvent?.kind === 'resonance';
  ctx.save();

  ctx.beginPath();
  ctx.arc(c.x + 2, c.y + 4, c.r + 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
  ctx.fillStyle = '#191f1e';
  ctx.fill();
  ctx.strokeStyle = isResonance ? '#f2ba49' : state.inSync50Hz ? '#4ea65d' : '#73453a';
  ctx.lineWidth = isResonance ? 2.6 : 1.8;
  ctx.stroke();

  for (let i = -5; i <= 5; i++) {
    const a = -Math.PI / 2 + i * 0.36;
    ctx.strokeStyle = i === 0 ? '#69db7c' : '#8a9690';
    ctx.lineWidth = i === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(c.x + Math.cos(a) * (c.r - 9), c.y + Math.sin(a) * (c.r - 9));
    ctx.lineTo(c.x + Math.cos(a) * (c.r - 2), c.y + Math.sin(a) * (c.r - 2));
    ctx.stroke();
  }

  const knobR = c.r - 11;
  const angle = -Math.PI / 2 + (state.latrValue / 4.5) * 1.85;

  ctx.beginPath();
  ctx.arc(c.x + 2, c.y + 4, knobR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
  ctx.fill();

  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(angle);

  const knobGrad = ctx.createRadialGradient(-8, -8, 4, 0, 0, knobR);
  knobGrad.addColorStop(0, '#443d39');
  knobGrad.addColorStop(0.55, '#221e1c');
  knobGrad.addColorStop(1, '#0e0c0b');
  ctx.beginPath();
  ctx.arc(0, 0, knobR, 0, Math.PI * 2);
  ctx.fillStyle = knobGrad;
  ctx.fill();
  ctx.strokeStyle = '#574f49';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const na = (i * Math.PI * 2) / 12;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(na) * (knobR - 7), Math.sin(na) * (knobR - 7));
    ctx.lineTo(Math.cos(na) * (knobR - 1), Math.sin(na) * (knobR - 1));
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fillStyle = '#525b58';
  ctx.fill();
  ctx.strokeStyle = '#252a29';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.strokeStyle = '#f0ead6';
  ctx.lineWidth = 3.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(knobR - 4, 0);
  ctx.stroke();
  ctx.restore();

  drawJewelLamp(ctx, c.x - 32, c.y + c.r + 10, 4.2, state.inSync50Hz ? 'green' : 'red');
  ctx.fillStyle = state.inSync50Hz ? '#6de081' : '#e3815b';
  ctx.font = 'bold 9.5px monospace';
  ctx.textAlign = 'center';
  const hzUnit = tr('Гц', 'Hz');
  ctx.fillText(
    state.inSync50Hz ? `${state.frequency.toFixed(1)} ${hzUnit} ✓` : `${state.frequency.toFixed(1)} ${hzUnit} ↻`,
    c.x + 6,
    c.y + c.r + 13
  );
  ctx.restore();
}

function drawJewelLamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: 'green' | 'amber' | 'red' | 'off'
): void {
  // Fast zero-shadowBlur halo!
  if (color !== 'off') {
    ctx.fillStyle =
      color === 'green'
        ? 'rgba(70, 224, 99, 0.25)'
        : color === 'amber'
          ? 'rgba(247, 178, 59, 0.28)'
          : 'rgba(232, 67, 53, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r + 6.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(x, y, r + 2, 0, Math.PI * 2);
  ctx.fillStyle = '#5a6562';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle =
    color === 'green'
      ? '#53e86f'
      : color === 'amber'
        ? '#f7b23b'
        : color === 'red'
          ? '#e84335'
          : '#202625';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = color === 'off' ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.72)';
  ctx.fill();
}

function drawConsumerChannel(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  c: ConsumerLine,
  elapsed: number
): void {
  const cx = r.x + r.w / 2;
  ctx.save();

  if (c.disabled) {
    ctx.fillStyle = '#181e1e';
    roundRect(ctx, r.x, r.y, r.w, r.h, 5);
    ctx.fill();
    drawBevelBox(ctx, r.x, r.y, r.w, r.h, 5, false);
    drawSlottedScrew(ctx, r.x + 10, r.y + 10, 3.2, 0.3);
    drawSlottedScrew(ctx, r.x + r.w - 10, r.y + 10, 3.2, 1.4);
    drawSlottedScrew(ctx, r.x + 10, r.y + r.h - 10, 3.2, 2.0);
    drawSlottedScrew(ctx, r.x + r.w - 10, r.y + r.h - 10, 3.2, 0.8);

    ctx.fillStyle = '#5c6966';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(tr('РЕЗЕРВ', 'LOCKED'), cx, r.y + r.h * 0.44);
    ctx.font = '8.5px monospace';
    ctx.fillText(tr('ОТКРОЕТСЯ', 'UNLOCKS'), cx, r.y + r.h * 0.56);
    ctx.fillText(tr('В НОЧИ 2', 'NIGHT 2'), cx, r.y + r.h * 0.64);
    ctx.restore();
    return;
  }

  ctx.fillStyle = '#14191a';
  roundRect(ctx, r.x, r.y, r.w, r.h, 5);
  ctx.fill();
  drawBevelBox(ctx, r.x, r.y, r.w, r.h, 5, true);

  if (c.priorityTimer > 0 && Math.sin(elapsed * 12) > 0) {
    ctx.strokeStyle = '#f2b141';
    ctx.lineWidth = 2;
    roundRect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 5);
    ctx.stroke();
  }

  ctx.fillStyle = PHASE_COLORS[c.phaseIndex];
  ctx.fillRect(r.x + 10, r.y + 4, r.w - 20, 4);

  ctx.fillStyle = '#dde5dc';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(consumerLabel(c.id, c.shortLabel), cx, r.y + 23);

  const lampY = r.y + 40;
  const lampColor = c.powered
    ? 'green'
    : c.priorityTimer > 0 && Math.sin(elapsed * 10) > 0
      ? 'amber'
      : c.switchOn && !c.powered
        ? 'red'
        : 'off';
  drawJewelLamp(ctx, cx, lampY, 7.2, lampColor);

  const barX = r.x + 10;
  const barY = r.y + 56;
  const barW = r.w - 20;
  const barH = 12;
  const pct = c.quotaTarget > 0 ? Math.min(1, c.quotaDone / c.quotaTarget) : 1;

  ctx.fillStyle = '#090c0d';
  ctx.fillRect(barX, barY, barW, barH);
  drawBevelBox(ctx, barX, barY, barW, barH, 1, true);
  ctx.fillStyle = pct >= 1 ? '#54cf6a' : c.powered ? '#d9ad48' : '#4a5753';
  ctx.fillRect(barX + 1.5, barY + 1.5, (barW - 3) * pct, barH - 3);

  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let s = 1; s < 8; s++) {
    ctx.fillRect(barX + (barW * s) / 8, barY + 1, 1, barH - 2);
  }

  ctx.fillStyle = pct >= 1 ? '#6ee081' : '#b8c4bd';
  ctx.font = 'bold 9px monospace';
  ctx.fillText(pct >= 1 ? tr('ГОТОВО', 'DONE') : `${Math.round(pct * 100)}%`, cx, barY + 23);

  // 3D Heavy Metal Toggle Switch (centered vertically in available well space for 16:9 & 21:9!)
  const wellTopMin = barY + 32;
  const wellBotMax = r.y + r.h - 20;
  const availH = Math.max(46, wellBotMax - wellTopMin);
  const wellH = Math.min(82, availH - 4);
  const swY = Math.round(wellTopMin + availH / 2);
  const wellTop = Math.round(swY - wellH / 2);

  ctx.fillStyle = '#0b0e0f';
  roundRect(ctx, cx - 22, wellTop, 44, wellH, 6);
  ctx.fill();
  drawBevelBox(ctx, cx - 22, wellTop, 44, wellH, 6, true);

  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const nx = cx + Math.cos(a) * 13;
    const ny = swY + Math.sin(a) * 13;
    if (i === 0) ctx.moveTo(nx, ny);
    else ctx.lineTo(nx, ny);
  }
  ctx.closePath();
  ctx.fillStyle = '#5c6664';
  ctx.fill();
  ctx.strokeStyle = '#181e1e';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, swY, 7.2, 0, Math.PI * 2);
  ctx.fillStyle = '#181d1d';
  ctx.fill();

  const leverLen = Math.min(29, wellH * 0.37);
  const tipY = c.switchOn ? swY - leverLen : swY + leverLen;

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + 2, swY + 2);
  ctx.lineTo(cx + 3, tipY + (c.switchOn ? 3 : 5));
  ctx.stroke();

  const shaftGrad = ctx.createLinearGradient(cx - 5, swY, cx + 5, swY);
  shaftGrad.addColorStop(0, '#555e5f');
  shaftGrad.addColorStop(0.35, '#e8f0ed');
  shaftGrad.addColorStop(0.7, '#909e9d');
  shaftGrad.addColorStop(1, '#3b4243');
  ctx.strokeStyle = shaftGrad;
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  ctx.moveTo(cx, swY);
  ctx.lineTo(cx, tipY);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, tipY, 7, 0, Math.PI * 2);
  ctx.fillStyle = c.switchOn ? '#dce8df' : '#96a4a3';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx - 2, tipY - 2, 2.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fill();

  ctx.fillStyle = c.switchOn ? '#6ce080' : '#6f7b78';
  ctx.font = 'bold 9px monospace';
  ctx.fillText(c.switchOn ? tr('ВКЛ', 'ON') : tr('ВЫКЛ', 'OFF'), cx, r.y + r.h - 7);
  ctx.restore();
}

function drawBottomZoneDynamic(ctx: CanvasRenderingContext2D, state: GameState, ui: RenderUIState): void {
  const hasEmptySocket = state.fuses.some((f) => f.status === 'empty');
  ctx.save();
  ctx.textAlign = 'center';

  // 1. Spare Fuses Tray
  const st = LAYOUT.spareTray;
  const pulseFuse = hasEmptySocket && state.spareFuses > 0 && Math.sin(state.elapsed * 9) > 0;
  if (ui.selectedTool === 'fuse' || pulseFuse) {
    ctx.strokeStyle = '#f2c96d';
    ctx.lineWidth = 2;
    roundRect(ctx, st.x + 1, st.y + 1, st.w - 2, st.h - 2, 5);
    ctx.stroke();
  }
  ctx.fillStyle = '#c2cdc7';
  ctx.font = 'bold 10px monospace';
  ctx.fillText(tr('ПРОБКИ', 'FUSES'), st.x + st.w / 2, st.y + 16);

  for (let i = 0; i < Math.min(5, state.spareFuses); i++) {
    const fx = st.x + 16 + i * 16;
    drawCeramicFuseBody(ctx, fx, st.y + 28, 10, 44, 0, false);
  }
  if (state.spareFuses === 0) {
    ctx.fillStyle = '#c45145';
    ctx.font = 'bold 10.5px monospace';
    ctx.fillText(tr('КОНЧИЛИСЬ', 'EMPTY'), st.x + st.w / 2, st.y + 56);
  }
  ctx.fillStyle = '#e5d8aa';
  ctx.font = 'bold 12px monospace';
  ctx.fillText(`×${state.spareFuses}`, st.x + st.w / 2, st.y + st.h - 32);
  ctx.fillStyle = state.spareFuses > 0 ? '#8b9992' : '#9c5c54';
  ctx.font = '8px monospace';
  ctx.fillText(
    state.spareFuses > 0 ? tr('ТЯНИ В ГНЕЗДО ↑', 'DRAG TO SOCKET ↑') : tr('ИСПОЛЬЗУЙ ЖУЧОК →', 'USE JUMPER WIRE →'),
    st.x + st.w / 2,
    st.y + st.h - 14
  );

  // 2. Copper Wire Coil («ЖУЧОК»)
  const cc = LAYOUT.copperCoil;
  const pulseJumper = hasEmptySocket && state.spareFuses === 0 && Math.sin(state.elapsed * 9) > 0;
  if (ui.selectedTool === 'jumper' || pulseJumper) {
    ctx.strokeStyle = '#f2a452';
    ctx.lineWidth = 2;
    roundRect(ctx, cc.x + 1, cc.y + 1, cc.w - 2, cc.h - 2, 5);
    ctx.stroke();
  }
  const ccx = cc.x + cc.w / 2;
  ctx.fillStyle = '#e8aa6d';
  ctx.font = 'bold 9.5px monospace';
  ctx.fillText(tr('ЖУЧОК', 'JUMPER'), ccx, cc.y + 16);

  for (let i = 0; i < 3; i++) {
    const cy = cc.y + 44 + i * 9;
    ctx.strokeStyle = '#c8773c';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.ellipse(ccx, cy, 20, 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#cca076';
  ctx.font = '7.5px monospace';
  ctx.fillText(tr('ВМЕСТО ПРОБКИ', 'BYPASS WIRE'), ccx, cc.y + 98);
  ctx.fillStyle = '#a67252';
  ctx.fillText(tr('МЕДЬ · ГРЕЕТСЯ', 'COPPER · HEATS'), ccx, cc.y + 114);

  // 3. Soviet Ribbed Dynamo Flashlight
  const db = LAYOUT.dynamoBtn;
  const dcx = db.x + db.w / 2;
  const beamActive = state.dynamoCharge >= 0.55;
  const dynamoUrgent =
    state.activeEvent?.kind === 'lurker' ||
    state.activeEvent?.kind === 'lamp_fail' ||
    state.blackoutTimer > 0 ||
    state.corridorLight < 0.32;

  if (dynamoUrgent || beamActive) {
    ctx.strokeStyle = beamActive ? '#7be38d' : '#f2cf65';
    ctx.lineWidth = 2;
    roundRect(ctx, db.x + 1, db.y + 1, db.w - 2, db.h - 2, 5);
    ctx.stroke();
  }

  ctx.fillStyle = '#c2d1db';
  ctx.font = 'bold 10px monospace';
  ctx.fillText(tr('ФОНАРЬ', 'LIGHT'), dcx, db.y + 16);

  // Ribbed dynamo flashlight body
  ctx.fillStyle = '#536066';
  roundRect(ctx, dcx - 13, db.y + 34, 26, 38, 4);
  ctx.fill();
  ctx.fillStyle = '#333b3f';
  ctx.fillRect(dcx - 10, db.y + 42, 20, 4);
  ctx.fillRect(dcx - 10, db.y + 52, 20, 4);
  ctx.fillRect(dcx - 10, db.y + 62, 20, 4);
  // Side trigger
  ctx.fillStyle = '#8b969c';
  roundRect(ctx, dcx + 12, db.y + 42, 6, 22, 2);
  ctx.fill();
  // Lens halo + glass
  if (state.dynamoCharge > 0.25) {
    ctx.fillStyle = `rgba(255, 232, 145, ${state.dynamoCharge * 0.28})`;
    ctx.beginPath();
    ctx.arc(dcx, db.y + 30, 18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = `rgba(255, 244, 185, ${0.18 + state.dynamoCharge * 0.82})`;
  roundRect(ctx, dcx - 12, db.y + 27, 24, 8, 2);
  ctx.fill();

  // Charge bar
  ctx.fillStyle = '#090c0d';
  ctx.fillRect(db.x + 9, db.y + 82, db.w - 18, 10);
  ctx.fillStyle = beamActive ? '#f7dc74' : '#9c8340';
  ctx.fillRect(db.x + 10, db.y + 83, (db.w - 20) * state.dynamoCharge, 8);
  drawBevelBox(ctx, db.x + 9, db.y + 82, db.w - 18, 10, 1, true);

  ctx.fillStyle = beamActive ? '#7be38d' : dynamoUrgent ? '#f5d469' : '#8e9c96';
  ctx.font = 'bold 7.5px monospace';
  ctx.fillText(beamActive ? tr('ЛУЧ АКТИВЕН', 'BEAM ACTIVE') : tr('ЖМИ ДИНАМО', 'PUMP DYNAMO'), dcx, db.y + 112);

  // 4. Red E-Stop Mushroom Button
  const gb = LAYOUT.dischargeBtn;
  const gcx = gb.x + gb.w / 2;
  const gcy = gb.y + 58;
  const ready = state.dischargeCooldown <= 0;

  if (state.silenceActive && state.runMode === 'campaign' && state.night === 1) {
    ctx.strokeStyle = '#ff5233';
    ctx.lineWidth = 2.4;
    roundRect(ctx, gb.x + 1, gb.y + 1, gb.w - 2, gb.h - 2, 5);
    ctx.stroke();
    if (ready) {
      ctx.fillStyle = 'rgba(255, 65, 43, 0.28)';
      ctx.beginPath();
      ctx.arc(gcx, gcy, 33, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const domeGrad = ctx.createRadialGradient(gcx - 8, gcy - 9, 3, gcx, gcy, 27);
  if (ready) {
    domeGrad.addColorStop(0, '#ff6854');
    domeGrad.addColorStop(0.45, '#d42a22');
    domeGrad.addColorStop(1, '#5e0f0c');
  } else {
    domeGrad.addColorStop(0, '#85423d');
    domeGrad.addColorStop(0.55, '#54211e');
    domeGrad.addColorStop(1, '#2b0f0e');
  }
  ctx.beginPath();
  ctx.arc(gcx, gcy, 26, 0, Math.PI * 2);
  ctx.fillStyle = domeGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(gcx - 7, gcy - 10, 9, 5, -0.45, 0, Math.PI * 2);
  ctx.fillStyle = ready ? 'rgba(255, 232, 224, 0.36)' : 'rgba(255, 220, 210, 0.14)';
  ctx.fill();

  if (!ready) {
    const pct = 1 - state.dischargeCooldown / state.dischargeMaxCooldown;
    ctx.beginPath();
    ctx.arc(gcx, gcy, 29, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
    ctx.strokeStyle = '#f0be54';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.fillStyle = ready ? '#ffd8cf' : '#947672';
  ctx.font = 'bold 9px monospace';
  ctx.fillText(tr('СБРОС', 'GROUND'), gcx, gb.y + 102);
  ctx.fillText(
    ready
      ? tr('НА ЗЕМЛЮ', 'DROP')
      : tr(`ЗАРЯД ${Math.ceil(state.dischargeCooldown)}с`, `WAIT ${Math.ceil(state.dischargeCooldown)}s`),
    gcx,
    gb.y + 115
  );

  // Stage 2: Rising groundwater puddle in bottom tray when PUMP is off
  if (state.waterLevel > 0.14) {
    const bt = LAYOUT.bottomTray;
    const wh = Math.round(state.waterLevel * (bt.h * 0.42));
    const wy = bt.y + bt.h - wh;
    const wGrad = ctx.createLinearGradient(0, wy, 0, bt.y + bt.h);
    wGrad.addColorStop(0, `rgba(42, 118, 148, ${0.18 + state.waterLevel * 0.25})`);
    wGrad.addColorStop(1, `rgba(12, 48, 66, ${0.35 + state.waterLevel * 0.35})`);
    ctx.fillStyle = wGrad;
    ctx.fillRect(bt.x + 3, wy, bt.w - 6, wh - 2);
    // Subtle shimmering surface line
    ctx.strokeStyle = `rgba(138, 214, 240, ${0.28 + Math.sin(state.elapsed * 4) * 0.12})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bt.x + 6, wy + 1);
    ctx.lineTo(bt.x + bt.w - 6, wy + 1);
    ctx.stroke();
  }

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (const sm of state.smoke) {
    const alpha = Math.max(0, (sm.life / sm.maxLife) * 0.42);
    ctx.fillStyle = `rgba(145, 150, 148, ${alpha})`;
    ctx.beginPath();
    ctx.arc(sm.x, sm.y, sm.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of state.sparks) {
    const alpha = Math.max(0, s.life / s.maxLife);
    ctx.fillStyle = s.color;
    ctx.globalAlpha = alpha;
    ctx.fillRect(s.x, s.y, s.size, s.size);
  }
  ctx.globalAlpha = 1;
}

function drawDraggedItem(
  ctx: CanvasRenderingContext2D,
  tool: DragTool,
  x: number,
  y: number
): void {
  ctx.save();
  ctx.translate(x, y);
  if (tool === 'fuse') {
    drawCeramicFuseBody(ctx, 0, -24, 22, 48, 0, false);
  } else if (tool === 'jumper') {
    ctx.strokeStyle = '#eb9346';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(-7, -8);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 22);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLightingOverlay(ctx: CanvasRenderingContext2D, state: GameState): void {
  const H = LAYOUT.h;
  // Real darkness when bunker lamp dims/dies: dynamo punches a clear warm cone over the cabinet!
  const ambientDarkness = Math.max(0, 0.94 - state.corridorLight * 1.12);
  if (ambientDarkness <= 0.03) return;

  const cx = VIRTUAL_W / 2;
  const cy = H * 0.43;
  const beamRadius = 24 + state.dynamoCharge * 270;
  const centerDarkness = Math.max(0, ambientDarkness * (1 - state.dynamoCharge * 1.3));
  const edgeDarkness = Math.min(0.95, ambientDarkness * (1 - state.dynamoCharge * 0.35) + 0.04);

  const grad = ctx.createRadialGradient(
    cx,
    cy,
    beamRadius * 0.35,
    cx,
    cy,
    Math.max(115, beamRadius * 1.65)
  );
  grad.addColorStop(0, `rgba(3, 5, 7, ${centerDarkness})`);
  grad.addColorStop(1, `rgba(2, 3, 5, ${edgeDarkness})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIRTUAL_W, H);

  // Stage 2: Hot Copper Jumper emits warm orange emergency light that pierces blackout!
  for (let i = 0; i < state.fuses.length; i++) {
    const f = state.fuses[i];
    if (f.status === 'jumper' && f.heat > 0.25) {
      const fc = rectCenter(LAYOUT.fuses[i]);
      const jGrad = ctx.createRadialGradient(fc.x, fc.y, 4, fc.x, fc.y, 75 + f.heat * 65);
      jGrad.addColorStop(0, `rgba(255, 132, 46, ${0.35 + f.heat * 0.35})`);
      jGrad.addColorStop(0.55, `rgba(255, 78, 24, ${0.14 + f.heat * 0.16})`);
      jGrad.addColorStop(1, 'rgba(255, 60, 15, 0)');
      ctx.fillStyle = jGrad;
      ctx.fillRect(fc.x - 140, fc.y - 140, 280, 280);
    }
  }

  if (ambientDarkness > 0.35) {
    // Crisp phosphor highlight on Dynamo Flashlight so it's always crystal-clear in total blackout
    const db = LAYOUT.dynamoBtn;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 224, 112, ${0.65 + Math.sin(state.elapsed * 8) * 0.25})`;
    ctx.lineWidth = 2.4;
    roundRect(ctx, db.x, db.y, db.w, db.h, 5);
    ctx.stroke();
    ctx.fillStyle = '#ffe891';
    ctx.font = 'bold 9.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(tr('ФОНАРЬ', 'LIGHT'), db.x + db.w / 2, db.y + 16);
    ctx.font = 'bold 8px monospace';
    ctx.fillText(tr('ЖМИ ДИНАМО', 'PUMP DYNAMO'), db.x + db.w / 2, db.y + db.h - 14);

    // Keep Ground Discharge cooldown legible in blackout
    const gb = LAYOUT.dischargeBtn;
    ctx.fillStyle = 'rgba(255, 185, 165, 0.78)';
    ctx.font = 'bold 8.5px monospace';
    ctx.fillText(
      state.dischargeCooldown > 0
        ? tr(`ЗАРЯД ${Math.ceil(state.dischargeCooldown)}с`, `WAIT ${Math.ceil(state.dischargeCooldown)}s`)
        : tr('СБРОС', 'GROUND'),
      gb.x + gb.w / 2,
      gb.y + gb.h - 14
    );
    ctx.restore();
  }
}

function drawSilenceVignette(ctx: CanvasRenderingContext2D, state: GameState): void {
  const urgency = 1 - state.silenceTimer / state.silenceDuration;
  if (state.runMode === 'campaign' && state.night === 1) {
    // Night 1 onboarding: clear cyan frame
    const pulse = 0.24 + urgency * 0.4;
    ctx.strokeStyle = `rgba(120, 220, 255, ${pulse})`;
    ctx.lineWidth = 10 + urgency * 12;
    ctx.strokeRect(0, 0, VIRTUAL_W, LAYOUT.h);
  } else {
    // Night 2+ & Endless: diegetic cold darkness creeping from the corners (no arcade frame!)
    const H = LAYOUT.h;
    const g = ctx.createRadialGradient(
      VIRTUAL_W / 2,
      H * 0.46,
      110 - urgency * 45,
      VIRTUAL_W / 2,
      H * 0.46,
      H * 0.65
    );
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, `rgba(4, 14, 22, ${0.42 + urgency * 0.44})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIRTUAL_W, H);
  }
}

// ---------- MENU, GUIDE, PAUSE, SETTINGS, DEV SELECT & END SCREENS ----------

function drawMainMenu(ctx: CanvasRenderingContext2D, ui: RenderUIState): void {
  const H = LAYOUT.h;
  ctx.save();
  // Solid crisp dark backdrop (eliminates frosted-glass haze from background bleed)
  ctx.fillStyle = 'rgba(7, 9, 10, 0.985)';
  ctx.fillRect(0, 0, VIRTUAL_W, H);

  const cx = Math.round(VIRTUAL_W / 2);
  const curCfg = getNightConfig(ui.unlockedNight);
  const topY = Math.round(Math.max(LAYOUT.safeTop + 26, LAYOUT.menuPlayBtn.y - 290));

  const emblem: Circle = { x: cx, y: topY + 78, r: 50 };
  drawStaticGaugeFace(ctx, emblem, tr('УЗЕЛ-7', 'NODE-7'), tr('Гц', 'Hz'), [
    { from: 0, to: 0.38, color: '#a84426' },
    { from: 0.38, to: 0.62, color: '#459e52' },
    { from: 0.62, to: 1, color: '#a84426' }
  ]);
  drawGaugeNeedleAndValue(ctx, emblem, '50.0', 0.51, 0);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#7e8f87';
  ctx.font = 'bold 10px monospace';
  ctx.fillText(tr('СОВЕТСКИЙ ГЕОФИЗИЧЕСКИЙ КОМПЛЕКС · 1998', 'SOVIET GEOPHYSICAL COMPLEX · 1998'), cx, topY);

  ctx.fillStyle = '#ebe3ca';
  ctx.font = 'bold 31px monospace';
  ctx.fillText(tr('ЩИТОВАЯ 50 Гц', 'SWITCHBOARD 50 Hz'), cx, topY + 170);

  ctx.fillStyle = '#cf923c';
  ctx.font = 'bold 11.5px monospace';
  ctx.fillText(tr('КАМПАНИЯ (7 НОЧЕЙ) + БЕСКОНЕЧНАЯ ВАХТА', '7-NIGHT CAMPAIGN + ENDLESS ROGUELITE'), cx, topY + 196);

  ctx.fillStyle = '#131919';
  roundRect(ctx, 36, topY + 214, 318, 56, 6);
  ctx.fill();
  drawBevelBox(ctx, 36, topY + 214, 318, 56, 6, true);
  ctx.fillStyle = '#e0d5b0';
  ctx.font = 'bold 12px monospace';
  ctx.fillText(
    `${tr('НОЧЬ', 'NIGHT')} ${curCfg.night}: ${getLocalizedNightTitle(curCfg)}`,
    cx,
    topY + 237
  );
  ctx.fillStyle = '#8b9992';
  ctx.font = '10px monospace';
  ctx.fillText(getLocalizedNightSubtitle(curCfg), cx, topY + 257);

  drawButton(
    ctx,
    LAYOUT.menuPlayBtn,
    ui.unlockedNight > 1
      ? tr(`КАМПАНИЯ · НОЧЬ ${ui.unlockedNight}`, `CAMPAIGN · NIGHT ${ui.unlockedNight}`)
      : tr('НАЧАТЬ КАМПАНИЮ · НОЧЬ 1', 'START CAMPAIGN · NIGHT 1'),
    '#397342',
    '#cde6cf',
    15
  );
  drawButton(
    ctx,
    LAYOUT.menuEndlessBtn,
    ui.endlessBest > 0
      ? tr(`БЕСКОНЕЧНАЯ ВАХТА · РЕКОРД: ${ui.endlessBest}`, `ENDLESS SHIFT · BEST: ${ui.endlessBest}`)
      : tr('БЕСКОНЕЧНАЯ ВАХТА (РОГАЛИК)', 'ENDLESS SHIFT (ROGUELITE)'),
    '#3d2d18',
    '#f2c96d',
    13.5
  );
  drawButton(
    ctx,
    LAYOUT.menuHowToBtn,
    tr('КАК ИГРАТЬ / СХЕМА ЩИТА', 'HOW TO PLAY / SCHEMATIC'),
    '#1e2729',
    '#b8c7c1',
    13
  );
  drawButton(ctx, LAYOUT.menuSettingsBtn, tr('НАСТРОЙКИ', 'SETTINGS'), '#1d2428', '#b8c7c1', 13.5);

  if (ENABLE_DEV_LEVEL_SELECT) {
    drawButton(ctx, LAYOUT.menuDevBtn, tr('[DEV] ВЫБОР НОЧИ (1–7)', '[DEV] NIGHT SELECT (1–7)'), '#2e2217', '#d9a441', 12.5);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#5e6b66';
  ctx.font = '10px monospace';
  ctx.fillText(tr('v0.3-beta · ИГРАЙ СО ЗВУКОМ', 'v0.3-beta · PLAY WITH AUDIO'), cx, H - LAYOUT.safeBottom - 14);
  ctx.restore();
}

function drawSupplyBoxScreen(ctx: CanvasRenderingContext2D, state: GameState, ui: RenderUIState): void {
  const H = LAYOUT.h;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 8, 9, 0.94)';
  ctx.fillRect(0, 0, VIRTUAL_W, H);

  const cx = VIRTUAL_W / 2;
  const topY = LAYOUT.safeTop + 44;
  ctx.textAlign = 'center';

  ctx.fillStyle = '#68d47b';
  ctx.font = 'bold 24px monospace';
  ctx.fillText(
    tr(`ВАХТА #${state.night} ПРОЙДЕНА!`, `SHIFT #${state.night} CLEARED!`),
    cx,
    topY
  );

  ctx.fillStyle = '#f2c96d';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(tr('ЯЩИК СНАБЖЕНИЯ · ВЫБЕРИ 1 ИЗ 3', 'SUPPLY BOX · PICK 1 OF 3'), cx, topY + 34);

  ctx.fillStyle = '#8e9c96';
  ctx.font = '11px monospace';
  ctx.fillText(
    tr(
      `Пробок: ${state.spareFuses} · Защита: ${state.integrity}/3 · Рекорд: ${ui.endlessBest}`,
      `Fuses: ${state.spareFuses} · Shield: ${state.integrity}/3 · Best: ${ui.endlessBest}`
    ),
    cx,
    topY + 62
  );

  for (let i = 0; i < state.supplyChoices.length; i++) {
    const id = state.supplyChoices[i];
    const def = getUpgradeDef(id);
    const r = LAYOUT.supplyCards[i];
    if (!r) continue;

    ctx.fillStyle = '#151b1c';
    roundRect(ctx, r.x, r.y, r.w, r.h, 7);
    ctx.fill();
    drawBevelBox(ctx, r.x, r.y, r.w, r.h, 7, false);
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 1.8;
    roundRect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6);
    ctx.stroke();

    ctx.fillStyle = def.color;
    ctx.fillRect(r.x + 10, r.y + 12, 5, r.h - 24);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2ede0';
    ctx.font = 'bold 13.5px monospace';
    ctx.fillText(def.title(), r.x + 24, r.y + 28);

    ctx.fillStyle = def.tradeoff ? '#9de6a8' : '#b4c2bb';
    ctx.font = '10.5px monospace';
    wrapLeftText(ctx, def.desc(), r.x + 24, r.y + 49, r.w - 36, 15);

    if (def.tradeoff) {
      ctx.fillStyle = '#e89072';
      ctx.font = '10px monospace';
      wrapLeftText(ctx, def.tradeoff(), r.x + 24, r.y + 84, r.w - 36, 14);
    }
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#7e8f87';
  ctx.font = '10px monospace';
  ctx.fillText(
    tr(`Нажми на модуль, чтобы начать Вахту #${state.night + 1}`, `Tap a module to begin Shift #${state.night + 1}`),
    cx,
    H - LAYOUT.safeBottom - 26
  );
  ctx.restore();
}

function wrapLeftText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): void {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = w;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}

function drawHowToScreen(ctx: CanvasRenderingContext2D): void {
  const H = LAYOUT.h;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 8, 9, 0.96)';
  ctx.fillRect(0, 0, VIRTUAL_W, H);

  const cx = VIRTUAL_W / 2;
  const startY = LAYOUT.safeTop + 28;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8e0c8';
  ctx.font = 'bold 19px monospace';
  ctx.fillText(tr('СХЕМА ЩИТА И ИНСТРУКЦИЯ', 'PANEL SCHEMATIC & MANUAL'), cx, startY);

  // Visual Phase Bus Schematic Card
  const schY = startY + 14;
  const schH = 92;
  ctx.fillStyle = '#111617';
  roundRect(ctx, 18, schY, VIRTUAL_W - 36, schH, 6);
  ctx.fill();
  drawBevelBox(ctx, 18, schY, VIRTUAL_W - 36, schH, 6, true);

  const cols = [
    { x: 76, phase: tr('Ф1 · A', 'F1 · A'), color: PHASE_COLORS[0], load: tr('НАСОС', 'PUMP'), role: tr('осушает щит', 'drains water') },
    { x: 195, phase: tr('Ф2 · B', 'F2 · B'), color: PHASE_COLORS[1], load: tr('ШЛЮЗ + ВЕНТ', 'AIRLOCK + VENT'), role: tr('дверь + пар', 'seal + fog') },
    { x: 314, phase: tr('Ф3 · C', 'F3 · C'), color: PHASE_COLORS[2], load: tr('СЕРВЕР', 'SERVER'), role: tr('прогноз +2.5с', 'warn +2.5s') }
  ];
  for (const col of cols) {
    // Fuse box
    ctx.fillStyle = '#192021';
    roundRect(ctx, col.x - 32, schY + 10, 64, 20, 3);
    ctx.fill();
    ctx.strokeStyle = col.color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = col.color;
    ctx.font = 'bold 9.5px monospace';
    ctx.fillText(col.phase, col.x, schY + 23);

    // Bus wire down
    ctx.strokeStyle = col.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(col.x, schY + 30);
    ctx.lineTo(col.x, schY + 48);
    ctx.stroke();

    // Consumer box
    ctx.fillStyle = '#161c1d';
    roundRect(ctx, col.x - 46, schY + 48, 92, 34, 3);
    ctx.fill();
    ctx.strokeStyle = '#394542';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#e5ece6';
    ctx.font = 'bold 8.5px monospace';
    ctx.fillText(col.load, col.x, schY + 62);
    ctx.fillStyle = '#8fa39b';
    ctx.font = '7.5px monospace';
    ctx.fillText(col.role, col.x, schY + 75);
  }

  const cards: Array<{ title: string; color: string; lines: string[] }> =
    getLanguage() === 'en'
      ? [
          {
            title: '1. SHIFT GOAL & CIRCUITS',
            color: '#68d47b',
            lines: [
              'Reach 06:00 with 85%+ plan (100% = clock x1.8).',
              'Each circuit matters: PUMP drains water, VENT clears',
              'gauge fog, AIRLOCK halves sabotage, SERVER warns early.'
            ]
          },
          {
            title: '2. FUSES & COPPER JUMPER (+40% PLAN)',
            color: '#f2c96d',
            lines: [
              'TAP blown fuse to pull → DRAG spare fuse or COPPER WIRE.',
              'Hot Jumper boosts plan +40% & lights the dark, but at',
              '100% heat blows out (-1 Shield & 10s phase lockout).'
            ]
          },
          {
            title: '3. LATR (50 Hz) & DYNAMO FLASHLIGHT',
            color: '#7cc7e8',
            lines: [
              '• Hold 50 Hz on LATR for +15%..+35% plan & cooler fuses.',
              '• Pump FLASHLIGHT in darkness to repel the Shadow.'
            ]
          },
          {
            title: '4. SILENCE COLLAPSE (LISTEN CLOSELY!)',
            color: '#ff6b57',
            lines: [
              'When the 50 Hz hum cuts dead, cut ALL switches OR hit',
              'RED GROUND DROP! From Night 2+ there is NO text alert.'
            ]
          }
        ]
      : [
          {
            title: '1. ЦЕЛЬ СМЕНЫ И РОЛИ КОНТУРОВ',
            color: '#68d47b',
            lines: [
              'Доживи до 06:00 с 85%+ плана (при 100% часы ×1.8).',
              'НАСОС откачивает воду, ВЕНТ снимает пар с приборов,',
              'ШЛЮЗ режет саботаж вдвое, СЕРВЕР дает ранний прогноз.'
            ]
          },
          {
            title: '2. ПРОБКИ И МЕДНЫЙ «ЖУЧОК» (+40% ПЛАН)',
            color: '#f2c96d',
            lines: [
              'ТАП по сгоревшей пробке → ТЯНИ новую или ЖУЧОК.',
              'Горячий жучок ускоряет план (+40%) и светит в темноте,',
              'но на 100% дает пробой (-1 защита и КЗ фазы на 10с).'
            ]
          },
          {
            title: '3. ЛАТР (50 Гц) И ДИНАМО-ФОНАРЬ',
            color: '#7cc7e8',
            lines: [
              '• Держи 50 Гц (+15%..+35% к плану и остывание пробок).',
              '• Качай ФОНАРЬ в темноте – он гонит Тень и саботаж.'
            ]
          },
          {
            title: '4. РЕЗКАЯ ТИШИНА (СЛУШАЙ ГУЛ!)',
            color: '#ff6b57',
            lines: [
              'Пропал гул 50 Гц – мигом руби ВСЕ тумблеры или жми',
              'СБРОС НА ЗЕМЛЮ! Со 2-й ночи текстовых подсказок нет.'
            ]
          }
        ];

  let y = schY + schH + 10;
  ctx.textAlign = 'left';
  for (const card of cards) {
    const h = 26 + card.lines.length * 15.5;
    ctx.fillStyle = '#121718';
    roundRect(ctx, 18, y, VIRTUAL_W - 36, h, 6);
    ctx.fill();
    drawBevelBox(ctx, 18, y, VIRTUAL_W - 36, h, 6, true);

    ctx.fillStyle = card.color;
    ctx.font = 'bold 10.5px monospace';
    ctx.fillText(card.title, 28, y + 17);

    ctx.fillStyle = '#c2ccc6';
    ctx.font = '10px monospace';
    card.lines.forEach((line, i) => {
      ctx.fillText(line, 28, y + 33 + i * 15.5);
    });
    y += h + 8;
  }

  drawButton(
    ctx,
    LAYOUT.howtoReplayTutBtn,
    tr('ПРОЙТИ ОБУЧЕНИЕ (НОЧЬ 1)', 'PLAY TUTORIAL (NIGHT 1)'),
    '#2a2417',
    '#ebd07a',
    13.5
  );
  drawButton(ctx, LAYOUT.backBtn, tr('НАЗАД В МЕНЮ', 'BACK TO MENU'), '#243033', '#d4e0db', 15);
  ctx.restore();
}

function drawPauseOverlay(ctx: CanvasRenderingContext2D, state: GameState): void {
  const H = LAYOUT.h;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 8, 9, 0.88)';
  ctx.fillRect(0, 0, VIRTUAL_W, H);

  const cx = VIRTUAL_W / 2;
  const cfg = getActiveShiftConfig(state);
  const topY = LAYOUT.pauseResumeBtn.y - 138;
  ctx.textAlign = 'center';

  ctx.fillStyle = '#e8e0c8';
  ctx.font = 'bold 30px monospace';
  ctx.fillText(tr('ПАУЗА', 'PAUSED'), cx, topY);

  ctx.fillStyle = '#c48a3b';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(
    `${state.runMode === 'endless' ? tr('ВАХТА #', 'SHIFT #') : tr('НОЧЬ ', 'NIGHT ')}${state.night}: ${getLocalizedNightTitle(cfg)}`,
    cx,
    topY + 34
  );

  ctx.fillStyle = '#9aa8a1';
  ctx.font = '12px monospace';
  ctx.fillText(
    `${tr('Время', 'Time')}: ${formatShiftClock(state.elapsed, state.shiftDuration)} · ${tr('План', 'Plan')}: ${Math.round(getPlanProgress(state) * 100)}%`,
    cx,
    topY + 66
  );

  if (state.runMode === 'endless' && state.appliedUpgrades.length > 0) {
    ctx.fillStyle = '#f2c96d';
    ctx.font = '10px monospace';
    ctx.fillText(
      `${tr('Модулей установлено', 'Modules installed')}: ${state.appliedUpgrades.length}`,
      cx,
      topY + 90
    );
  }

  drawButton(ctx, LAYOUT.pauseResumeBtn, tr('ПРОДОЛЖИТЬ', 'RESUME'), '#397342', '#d7f0da', 16);
  drawButton(
    ctx,
    LAYOUT.pauseRestartBtn,
    state.runMode === 'endless'
      ? tr('СБРОСИТЬ ВАХТУ (#1)', 'RESTART RUN (#1)')
      : tr('НАЧАТЬ СНАЧАЛА', 'RESTART SHIFT'),
    '#3b2b1c',
    '#ebc073',
    14
  );
  drawButton(ctx, LAYOUT.pauseSettingsBtn, tr('НАСТРОЙКИ', 'SETTINGS'), '#1f282b', '#bfd0ca', 14);
  drawButton(ctx, LAYOUT.pauseMenuBtn, tr('ВЫЙТИ В МЕНЮ', 'MAIN MENU'), '#381e1d', '#e89d95', 14);

  ctx.restore();
}

function drawSettingsScreen(ctx: CanvasRenderingContext2D, ui: RenderUIState): void {
  const H = LAYOUT.h;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 8, 9, 0.96)';
  ctx.fillRect(0, 0, VIRTUAL_W, H);

  const cx = VIRTUAL_W / 2;
  const s = ui.settings;
  const titleY = LAYOUT.settingMasterSlider.y - 82;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8e0c8';
  ctx.font = 'bold 24px monospace';
  ctx.fillText(tr('НАСТРОЙКИ', 'SETTINGS'), cx, titleY);

  ctx.fillStyle = '#7e8f87';
  ctx.font = '10px monospace';
  ctx.fillText(tr('СОХРАНЯЮТСЯ АВТОМАТИЧЕСКИ', 'SAVED AUTOMATICALLY'), cx, titleY + 22);

  drawSliderControl(ctx, LAYOUT.settingMasterSlider, tr('ОБЩАЯ ГРОМКОСТЬ', 'MASTER VOLUME'), s.masterVolume, '#57c96b');
  drawSliderControl(ctx, LAYOUT.settingHumSlider, tr('ГРОМКОСТЬ ГУЛА 50 Гц', '50 Hz HUM VOLUME'), s.humVolume, '#d9a441');

  drawButton(
    ctx,
    LAYOUT.settingHapticsBtn,
    `${tr('ВИБРООТДАЧА', 'HAPTICS')}: ${s.hapticsEnabled ? tr('ВКЛ', 'ON') : tr('ВЫКЛ', 'OFF')}`,
    s.hapticsEnabled ? '#203324' : '#261d1d',
    s.hapticsEnabled ? '#65d478' : '#b86a63',
    13.5
  );

  ctx.textAlign = 'left';
  ctx.fillStyle = '#b4bfb9';
  ctx.font = 'bold 11px monospace';
  ctx.fillText(tr('ЧУВСТВИТЕЛЬНОСТЬ ЛАТР', 'LATR SENSITIVITY'), 34, LAYOUT.settingLatrBtns[0].y - 12);

  const latrOpts: Array<{ id: LatrSensitivityLevel; label: string }> = [
    { id: 'low', label: tr('НИЗКАЯ', 'LOW') },
    { id: 'normal', label: tr('НОРМА', 'NORMAL') },
    { id: 'high', label: tr('ВЫСОКАЯ', 'HIGH') }
  ];
  latrOpts.forEach((opt, i) => {
    const active = s.latrSensitivity === opt.id;
    drawButton(
      ctx,
      LAYOUT.settingLatrBtns[i],
      opt.label,
      active ? '#2c3d2d' : '#161d1f',
      active ? '#7de08b' : '#404c4e',
      12
    );
  });

  drawButton(
    ctx,
    LAYOUT.settingShakeBtn,
    `${tr('ТРЯСКА ЭКРАНА', 'SCREEN SHAKE')}: ${s.screenShakeEnabled ? tr('ВКЛ', 'ON') : tr('ВЫКЛ', 'OFF')}`,
    s.screenShakeEnabled ? '#203324' : '#261d1d',
    s.screenShakeEnabled ? '#65d478' : '#b86a63',
    13.5
  );

  drawButton(
    ctx,
    LAYOUT.settingLangBtn,
    s.language === 'ru' ? 'ЯЗЫК: РУССКИЙ (RU)' : 'LANGUAGE: ENGLISH (EN)',
    '#1b262b',
    '#8ac4de',
    13.5
  );

  drawButton(
    ctx,
    LAYOUT.settingReplayTutBtn,
    tr('ПОВТОРИТЬ ОБУЧЕНИЕ (НОЧЬ 1)', 'REPLAY TUTORIAL (NIGHT 1)'),
    '#242219',
    '#e0c26e',
    12.5
  );

  const backLabel =
    ui.settingsReturnMode === 'paused'
      ? tr('НАЗАД К ПАУЗЕ', 'BACK TO PAUSE')
      : tr('НАЗАД В МЕНЮ', 'BACK TO MENU');
  drawButton(ctx, LAYOUT.backBtn, backLabel, '#243033', '#d4e0db', 15);
  ctx.restore();
}

function drawSliderControl(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  label: string,
  value: number,
  fillColor: string
): void {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#b4bfb9';
  ctx.font = 'bold 11px monospace';
  ctx.fillText(label, r.x, r.y - 10);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#e8e0c8';
  ctx.font = 'bold 12px monospace';
  ctx.fillText(`${Math.round(value * 100)}%`, r.x + r.w, r.y - 10);

  const trackY = r.y + r.h / 2 - 7;
  ctx.fillStyle = '#141a1c';
  roundRect(ctx, r.x, trackY, r.w, 14, 7);
  ctx.fill();
  drawBevelBox(ctx, r.x, trackY, r.w, 14, 7, true);

  const fillW = Math.max(8, r.w * value);
  ctx.fillStyle = fillColor;
  roundRect(ctx, r.x, trackY, fillW, 14, 7);
  ctx.fill();

  // Subtle − / + markers on enlarged tap zone edges
  ctx.fillStyle = '#8b9992';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('−', r.x - 14, r.y + r.h / 2 + 5);
  ctx.fillText('+', r.x + r.w + 14, r.y + r.h / 2 + 5);

  const knobX = r.x + r.w * value;
  const knobY = r.y + r.h / 2;
  ctx.beginPath();
  ctx.arc(knobX, knobY, 15, 0, Math.PI * 2);
  ctx.fillStyle = '#f0ead6';
  ctx.fill();
  ctx.strokeStyle = '#1b2224';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.restore();
}

function drawDevSelectScreen(ctx: CanvasRenderingContext2D, ui: RenderUIState): void {
  const H = LAYOUT.h;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 8, 9, 0.96)';
  ctx.fillRect(0, 0, VIRTUAL_W, H);

  const cx = VIRTUAL_W / 2;
  const titleY = LAYOUT.safeTop + 34;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f0c36d';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(tr('[DEV] ВЫБОР НОЧИ (1–7)', '[DEV] NIGHT SELECT (1–7)'), cx, titleY);
  ctx.fillStyle = '#8b9992';
  ctx.font = '10px monospace';
  ctx.fillText(tr('Debug-сборка (VITE_DEV_LEVEL_SELECT)', 'Debug build (VITE_DEV_LEVEL_SELECT)'), cx, titleY + 22);

  ctx.textAlign = 'left';
  for (let i = 0; i < NIGHTS.length; i++) {
    const n = NIGHTS[i];
    const r = LAYOUT.devNightCards[i];
    const isCurrent = n.night === ui.unlockedNight;

    ctx.fillStyle = isCurrent ? '#1b261d' : '#131819';
    roundRect(ctx, r.x, r.y, r.w, r.h, 6);
    ctx.fill();
    drawBevelBox(ctx, r.x, r.y, r.w, r.h, 6, false);
    if (isCurrent) {
      ctx.strokeStyle = '#57c96b';
      ctx.lineWidth = 1.8;
      roundRect(ctx, r.x, r.y, r.w, r.h, 6);
      ctx.stroke();
    }

    ctx.fillStyle = '#e8e0c8';
    ctx.font = 'bold 12.5px monospace';
    ctx.fillText(`${tr('НОЧЬ', 'NIGHT')} ${n.night} · ${getLocalizedNightTitle(n)}`, r.x + 12, r.y + 20);

    ctx.fillStyle = '#9aa8a1';
    ctx.font = '9.5px monospace';
    ctx.fillText(getLocalizedNightSubtitle(n), r.x + 12, r.y + 37);

    ctx.fillStyle = '#c48a3b';
    ctx.font = '9px monospace';
    ctx.fillText(
      `${tr('Пробки', 'Fuses')}: ${n.spareFuses} · ${tr('Тишина', 'Silence')}: ${n.silenceWindow.toFixed(2)}${tr('с', 's')} · ${tr('Саботаж', 'Sabotage')}: ${n.sabotageEnabled ? tr('ДА', 'YES') : tr('НЕТ', 'NO')}`,
      r.x + 12,
      r.y + 53
    );
  }

  drawButton(ctx, LAYOUT.backBtn, tr('НАЗАД В МЕНЮ', 'BACK TO MENU'), '#243033', '#d4e0db', 15);
  ctx.restore();
}

function drawEndOverlay(ctx: CanvasRenderingContext2D, state: GameState): void {
  const H = LAYOUT.h;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 8, 9, 0.90)';
  ctx.fillRect(0, 0, VIRTUAL_W, H);

  const cx = VIRTUAL_W / 2;
  const cfg = getActiveShiftConfig(state);
  const topY = LAYOUT.safeTop + 92;
  ctx.textAlign = 'center';

  if (state.mode === 'victory') {
    ctx.fillStyle = '#5be376';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(tr(`НОЧЬ ${state.night} ПРОЙДЕНА`, `NIGHT ${state.night} CLEARED`), cx, topY);

    ctx.fillStyle = '#d9cfa8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(tr('06:00 · СЕТЬ УДЕРЖАНА ДО ПЕРЕСМЕНКИ', '06:00 · GRID HELD UNTIL RELIEF'), cx, topY + 32);

    const planPct = Math.round(getPlanProgress(state) * 100);
    const rank = computeShiftRank(state);
    const rankColor =
      rank === 'S' ? '#ffd85e' : rank === 'A' ? '#68e388' : rank === 'B' ? '#7cc7e8' : '#c9b89c';

    // Crisp Soviet Rank Stamp on right side of Victory header
    ctx.save();
    ctx.translate(VIRTUAL_W - 58, topY + 72);
    ctx.rotate(-0.14);
    ctx.strokeStyle = rankColor;
    ctx.lineWidth = 2.4;
    roundRect(ctx, -28, -24, 56, 48, 5);
    ctx.stroke();
    ctx.fillStyle = rankColor;
    ctx.font = 'bold 8px monospace';
    ctx.fillText(tr('РАНГ', 'RANK'), 0, -9);
    ctx.font = 'bold 26px monospace';
    ctx.fillText(rank, 0, 17);
    ctx.restore();

    ctx.fillStyle = '#b9c4bc';
    ctx.font = '12.5px monospace';
    ctx.fillText(
      `${tr('План питания', 'Power Plan')}: ${planPct}% · ${tr('Событий', 'Events')}: ${state.eventsCompleted}`,
      cx - 18,
      topY + 76
    );
    ctx.fillText(
      `${tr('Осталось пробок', 'Fuses left')}: ${state.spareFuses} · ${tr('Защита', 'Shield')}: ${state.integrity}/3`,
      cx - 18,
      topY + 100
    );

    ctx.fillStyle = '#111716';
    roundRect(ctx, 22, topY + 132, VIRTUAL_W - 44, 196, 6);
    ctx.fill();
    drawBevelBox(ctx, 22, topY + 132, VIRTUAL_W - 44, 196, 6, true);

    const radio = getLocalizedRadio(cfg);
    ctx.fillStyle = '#7ea38e';
    ctx.font = 'bold 10.5px monospace';
    ctx.fillText(radio.title, cx, topY + 162);

    ctx.fillStyle = '#d1dad2';
    ctx.font = '12px monospace';
    radio.lines.forEach((line, i) => {
      ctx.fillText(line, cx, topY + 198 + i * 24);
    });

    const hasNext = state.night < NIGHTS.length;
    drawButton(
      ctx,
      LAYOUT.overlayPrimaryBtn,
      hasNext
        ? tr(`СЛЕДУЮЩАЯ: НОЧЬ ${state.night + 1}`, `NEXT: NIGHT ${state.night + 1}`)
        : tr('ПОВТОРИТЬ НОЧЬ 7', 'REPLAY NIGHT 7'),
      '#397342',
      '#e3f5e5',
      15
    );
    drawButton(ctx, LAYOUT.overlayMenuBtn, tr('В ГЛАВНОЕ МЕНЮ', 'MAIN MENU'), '#20292b', '#c2d0ca', 14);
  } else {
    ctx.fillStyle = '#e04f35';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(state.failTitle || tr('БЛЭКАУТ', 'BLACKOUT'), cx, topY + 50);

    ctx.fillStyle = '#c48a3b';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(
      `${state.runMode === 'endless' ? tr('ВАХТА #', 'SHIFT #') : tr('НОЧЬ ', 'NIGHT ')}${state.night}: ${getLocalizedNightTitle(cfg)}`,
      cx,
      topY + 84
    );

    ctx.fillStyle = '#121617';
    roundRect(ctx, 24, topY + 112, VIRTUAL_W - 48, 174, 6);
    ctx.fill();
    drawBevelBox(ctx, 24, topY + 112, VIRTUAL_W - 48, 174, 6, true);

    ctx.fillStyle = '#ded7ca';
    ctx.font = '13px monospace';
    wrapCenterText(ctx, state.failReason, cx, topY + 148, VIRTUAL_W - 76, 24);

    ctx.fillStyle = '#9aa8a1';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(
      `${tr('Время', 'Time')}: ${formatShiftClock(state.elapsed, state.shiftDuration)} · ${tr('План', 'Plan')}: ${Math.round(getPlanProgress(state) * 100)}%`,
      cx,
      topY + 258
    );

    drawButton(
      ctx,
      LAYOUT.overlayPrimaryBtn,
      state.runMode === 'endless'
        ? tr('НОВАЯ БЕСКОНЕЧНАЯ ВАХТА', 'NEW ENDLESS RUN')
        : tr(`ПОВТОРИТЬ НОЧЬ ${state.night}`, `RETRY NIGHT ${state.night}`),
      '#a8342a',
      '#ffe5e0',
      14.5
    );
    drawButton(ctx, LAYOUT.overlayMenuBtn, tr('В ГЛАВНОЕ МЕНЮ', 'MAIN MENU'), '#20292b', '#c2d0ca', 14);
  }

  ctx.restore();
}

function drawButton(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  label: string,
  bg: string,
  border: string,
  fontSize: number
): void {
  ctx.save();
  ctx.fillStyle = bg;
  roundRect(ctx, r.x, r.y, r.w, r.h, 7);
  ctx.fill();
  drawBevelBox(ctx, r.x, r.y, r.w, r.h, 7, false);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.4;
  roundRect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6);
  ctx.stroke();

  ctx.fillStyle = '#f2f6f0';
  ctx.font = `bold ${fontSize}px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(label, Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2 + fontSize * 0.35));
  ctx.restore();
}

function wrapCenterText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): void {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, cx, cy);
      line = w;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, cx, cy);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function getFuseCenters(): Array<{ x: number; y: number }> {
  return LAYOUT.fuses.map(rectCenter);
}
