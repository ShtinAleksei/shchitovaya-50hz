export const VIRTUAL_W = 390;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Circle {
  x: number;
  y: number;
  r: number;
}

export interface DynamicLayout {
  w: number;
  h: number;
  safeTop: number;
  safeBottom: number;

  corridor: Rect;
  muteBtn: Rect;
  inGamePauseBtn: Rect;
  ticker: Rect;

  cabinet: Rect;
  gauges: [Circle, Circle, Circle];
  fuses: [Rect, Rect, Rect];
  latr: Circle;
  consumers: [Rect, Rect, Rect, Rect];

  bottomTray: Rect;
  spareTray: Rect;
  copperCoil: Rect;
  dynamoBtn: Rect;
  dischargeBtn: Rect;

  menuPlayBtn: Rect;
  menuEndlessBtn: Rect;
  menuHowToBtn: Rect;
  menuSettingsBtn: Rect;
  menuDevBtn: Rect;

  pauseResumeBtn: Rect;
  pauseRestartBtn: Rect;
  pauseSettingsBtn: Rect;
  pauseMenuBtn: Rect;

  settingMasterSlider: Rect;
  settingHumSlider: Rect;
  settingHapticsBtn: Rect;
  settingLatrBtns: [Rect, Rect, Rect];
  settingShakeBtn: Rect;
  settingLangBtn: Rect;
  settingReplayTutBtn: Rect;

  supplyCards: [Rect, Rect, Rect];
  tutorialSkipBtn: Rect;

  howtoReplayTutBtn: Rect;
  backBtn: Rect;
  devNightCards: Rect[];
  overlayPrimaryBtn: Rect;
  overlayMenuBtn: Rect;
}

export function buildLayout(virtualH: number, safeTop: number, safeBottom: number): DynamicLayout {
  const w = VIRTUAL_W;
  const h = Math.max(660, virtualH);
  const topPad = Math.max(8, safeTop);
  const botPad = Math.max(6, safeBottom);

  // Compact bottom tray slightly on short 16:9 phones so it NEVER overlaps switches!
  const bottomTrayH = h < 770 ? 132 : 148;
  const bottomTrayY = h - botPad - bottomTrayH - 4;

  const minCorridorH = Math.max(96, topPad + 86);
  const tickerH = 24;
  const idealCabinetH = 516;
  const extraSpace = h - botPad - bottomTrayH - 12 - tickerH - minCorridorH - idealCabinetH;

  const corridorH = minCorridorH + Math.max(0, Math.round(extraSpace * 0.42));
  const tickerY = corridorH;
  const cabinetY = tickerY + tickerH + 4;
  const cabinetH = Math.max(390, bottomTrayY - cabinetY - 6);

  const gaugeY = cabinetY + (cabinetH < 450 ? 54 : 62);
  const fuseSectionY = cabinetY + (cabinetH < 450 ? 132 : 148);
  const fuseH = cabinetH < 450 ? 82 : 88;
  const latrY = fuseSectionY + Math.round(fuseH / 2) + 2;

  const consumerTop = fuseSectionY + fuseH + (cabinetH < 450 ? 34 : 46);
  const consumerH = Math.max(132, cabinetY + cabinetH - consumerTop - 10);

  const hudTop = topPad + 6;
  const safeMidY = topPad + (h - topPad - botPad) / 2;

  const menuTopBase = Math.max(topPad + 318, safeMidY - 12);
  const pauseBase = Math.max(topPad + 220, safeMidY - 100);
  const settingsTop = Math.max(topPad + 108, safeMidY - 265);
  const backY = h - botPad - 64;

  const devStartY = topPad + 86;
  const devAvail = Math.max(460, backY - devStartY - 16);
  const devStep = Math.floor(devAvail / 7);
  const devCardH = Math.max(58, devStep - 8);

  const supplyStartY = Math.max(topPad + 188, safeMidY - 168);

  return {
    w,
    h,
    safeTop: topPad,
    safeBottom: botPad,

    corridor: { x: 0, y: 0, w, h: corridorH },
    muteBtn: { x: w - 42, y: hudTop, w: 34, h: 28 },
    inGamePauseBtn: { x: w - 42, y: hudTop + 34, w: 34, h: 28 },
    ticker: { x: 6, y: tickerY, w: w - 12, h: tickerH },

    cabinet: { x: 4, y: cabinetY, w: w - 8, h: cabinetH },

    gauges: [
      { x: 70, y: gaugeY, r: 51 },
      { x: 195, y: gaugeY, r: 51 },
      { x: 320, y: gaugeY, r: 51 }
    ],

    fuses: [
      { x: 18, y: fuseSectionY, w: 68, h: fuseH },
      { x: 98, y: fuseSectionY, w: 68, h: fuseH },
      { x: 178, y: fuseSectionY, w: 68, h: fuseH }
    ],

    latr: { x: 318, y: latrY, r: 48 },

    consumers: [
      { x: 14, y: consumerTop, w: 86, h: consumerH },
      { x: 106, y: consumerTop, w: 86, h: consumerH },
      { x: 198, y: consumerTop, w: 86, h: consumerH },
      { x: 290, y: consumerTop, w: 86, h: consumerH }
    ],

    bottomTray: { x: 4, y: bottomTrayY, w: w - 8, h: bottomTrayH },
    spareTray: { x: 12, y: bottomTrayY + 10, w: 96, h: bottomTrayH - 20 },
    copperCoil: { x: 114, y: bottomTrayY + 10, w: 80, h: bottomTrayH - 20 },
    dynamoBtn: { x: 200, y: bottomTrayY + 10, w: 78, h: bottomTrayH - 20 },
    dischargeBtn: { x: 284, y: bottomTrayY + 10, w: 94, h: bottomTrayH - 20 },

    menuPlayBtn: { x: 38, y: menuTopBase, w: 314, h: 58 },
    menuEndlessBtn: { x: 38, y: menuTopBase + 68, w: 314, h: 54 },
    menuHowToBtn: { x: 38, y: menuTopBase + 132, w: 314, h: 48 },
    menuSettingsBtn: { x: 38, y: menuTopBase + 190, w: 314, h: 48 },
    menuDevBtn: { x: 38, y: menuTopBase + 248, w: 314, h: 44 },

    pauseResumeBtn: { x: 45, y: pauseBase, w: 300, h: 62 },
    pauseRestartBtn: { x: 45, y: pauseBase + 76, w: 300, h: 56 },
    pauseSettingsBtn: { x: 45, y: pauseBase + 146, w: 300, h: 56 },
    pauseMenuBtn: { x: 45, y: pauseBase + 216, w: 300, h: 56 },

    settingMasterSlider: { x: 34, y: settingsTop, w: 322, h: 40 },
    settingHumSlider: { x: 34, y: settingsTop + 88, w: 322, h: 40 },
    settingHapticsBtn: { x: 34, y: settingsTop + 162, w: 322, h: 50 },
    settingLatrBtns: [
      { x: 34, y: settingsTop + 260, w: 100, h: 46 },
      { x: 145, y: settingsTop + 260, w: 100, h: 46 },
      { x: 256, y: settingsTop + 260, w: 100, h: 46 }
    ],
    settingShakeBtn: { x: 34, y: settingsTop + 318, w: 322, h: 46 },
    settingLangBtn: { x: 34, y: settingsTop + 374, w: 322, h: 46 },
    settingReplayTutBtn: { x: 34, y: settingsTop + 430, w: 322, h: 46 },

    supplyCards: [
      { x: 26, y: supplyStartY, w: w - 52, h: 104 },
      { x: 26, y: supplyStartY + 118, w: w - 52, h: 104 },
      { x: 26, y: supplyStartY + 236, w: w - 52, h: 104 }
    ],
    // Placed cleanly in the top corridor center-left — zero overlap with gauges!
    tutorialSkipBtn: { x: 114, y: hudTop + 12, w: 114, h: 24 },

    howtoReplayTutBtn: { x: 50, y: backY - 58, w: 290, h: 46 },
    backBtn: { x: 50, y: backY, w: 290, h: 54 },

    devNightCards: Array.from({ length: 7 }, (_, i) => ({
      x: 20,
      y: devStartY + i * devStep,
      w: w - 40,
      h: devCardH
    })),

    overlayPrimaryBtn: { x: 48, y: backY - 74, w: 294, h: 58 },
    overlayMenuBtn: { x: 48, y: backY, w: 294, h: 50 }
  };
}

export let LAYOUT: DynamicLayout = buildLayout(844, 10, 10);

export function setLayout(next: DynamicLayout): void {
  LAYOUT = next;
}

export function pointInRect(px: number, py: number, r: Rect): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

export function pointInCircle(px: number, py: number, c: Circle, pad = 0): boolean {
  const dx = px - c.x;
  const dy = py - c.y;
  return dx * dx + dy * dy <= (c.r + pad) * (c.r + pad);
}

export function rectCenter(r: Rect): { x: number; y: number } {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}
