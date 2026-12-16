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

  backBtn: Rect;
  devNightCards: Rect[];
  overlayPrimaryBtn: Rect;
  overlayMenuBtn: Rect;
}

export function buildLayout(virtualH: number, safeTop: number, safeBottom: number): DynamicLayout {
  const w = VIRTUAL_W;
  const h = Math.max(760, virtualH);
  const topPad = Math.max(8, safeTop);
  const botPad = Math.max(6, safeBottom);

  // Bottom tray pinned neatly above safe bottom area
  const bottomTrayH = 148;
  const bottomTrayY = h - botPad - bottomTrayH - 4;

  // Top corridor expands naturally from y = 0 (behind camera notch!) down to ticker
  const minCorridorH = Math.max(108, topPad + 98);
  const tickerH = 24;
  // Available vertical space for center steel cabinet
  const idealCabinetH = 516;
  const extraSpace = h - botPad - bottomTrayH - 12 - tickerH - minCorridorH - idealCabinetH;

  // Distribute extra vertical space smoothly between corridor & cabinet so there are ZERO black bars!
  const corridorH = minCorridorH + Math.max(0, Math.round(extraSpace * 0.42));
  const tickerY = corridorH;
  const cabinetY = tickerY + tickerH + 4;
  const cabinetH = Math.max(460, bottomTrayY - cabinetY - 6);

  // Inside cabinet: proportionally place gauges, fuses/LATR, and consumers
  const gaugeY = cabinetY + 62;
  const fuseSectionY = cabinetY + 148;
  const fuseH = 88;
  const latrY = fuseSectionY + 46;

  const consumerTop = fuseSectionY + fuseH + 46;
  const consumerH = Math.max(166, cabinetY + cabinetH - consumerTop - 12);

  // HUD inside corridor stays strictly below camera notch (topPad)
  const hudTop = topPad + 6;

  // Menu & overlays centered vertically in the safe screen area
  const safeMidY = topPad + (h - topPad - botPad) / 2;
  const menuTopBase = Math.max(topPad + 360, safeMidY + 12);
  const pauseBase = Math.max(topPad + 240, safeMidY - 100);
  const settingsTop = Math.max(topPad + 140, safeMidY - 240);
  const backY = h - botPad - 70;

  const devStartY = topPad + 86;
  const devAvail = Math.max(460, backY - devStartY - 16);
  const devStep = Math.floor(devAvail / 7);
  const devCardH = Math.max(58, devStep - 8);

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

    menuPlayBtn: { x: 40, y: menuTopBase, w: 310, h: 64 },
    menuHowToBtn: { x: 40, y: menuTopBase + 76, w: 310, h: 52 },
    menuSettingsBtn: { x: 40, y: menuTopBase + 140, w: 310, h: 52 },
    menuDevBtn: { x: 40, y: menuTopBase + 206, w: 310, h: 48 },

    pauseResumeBtn: { x: 45, y: pauseBase, w: 300, h: 62 },
    pauseRestartBtn: { x: 45, y: pauseBase + 76, w: 300, h: 56 },
    pauseSettingsBtn: { x: 45, y: pauseBase + 146, w: 300, h: 56 },
    pauseMenuBtn: { x: 45, y: pauseBase + 216, w: 300, h: 56 },

    settingMasterSlider: { x: 34, y: settingsTop, w: 322, h: 42 },
    settingHumSlider: { x: 34, y: settingsTop + 98, w: 322, h: 42 },
    settingHapticsBtn: { x: 34, y: settingsTop + 178, w: 322, h: 56 },
    settingLatrBtns: [
      { x: 34, y: settingsTop + 286, w: 100, h: 48 },
      { x: 145, y: settingsTop + 286, w: 100, h: 48 },
      { x: 256, y: settingsTop + 286, w: 100, h: 48 }
    ],
    settingShakeBtn: { x: 34, y: settingsTop + 362, w: 322, h: 56 },

    backBtn: { x: 50, y: backY, w: 290, h: 56 },

    devNightCards: Array.from({ length: 7 }, (_, i) => ({
      x: 20,
      y: devStartY + i * devStep,
      w: w - 40,
      h: devCardH
    })),

    overlayPrimaryBtn: { x: 48, y: backY - 76, w: 294, h: 60 },
    overlayMenuBtn: { x: 48, y: backY, w: 294, h: 52 }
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
