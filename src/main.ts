import { SoundEngine } from './audio';
import { ENABLE_DEV_LEVEL_SELECT, NIGHTS } from './config';
import {
  adjustLatr,
  createEmptyEvents,
  createInitialState,
  insertSpareFuse,
  installJumper,
  pullBlownFuse,
  pumpDynamo,
  resetTutorialDone,
  setConsumerSwitch,
  skipTutorial,
  stepGame,
  toggleConsumer,
  triggerGroundDischarge
} from './gameState';
import { haptic, setHapticsEnabled } from './haptics';
import { setLanguage } from './i18n';
import {
  buildLayout,
  LAYOUT,
  pointInCircle,
  pointInRect,
  rectCenter,
  setLayout,
  VIRTUAL_W
} from './layout';
import { getFuseCenters, renderGame, type DragTool, type RenderUIState } from './renderer';
import { getLatrFactors, loadSettings, saveSettings } from './settings';
import type { LatrSensitivityLevel } from './types';
import { applySupplyUpgrade } from './upgrades';

const STORAGE_KEY_NIGHT = 'shchitovaya_50hz_unlocked_night';
const STORAGE_KEY_ENDLESS_BEST = 'shchitovaya_50hz_endless_best';

function loadEndlessBest(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ENDLESS_BEST);
    const n = raw ? parseInt(raw, 10) : 0;
    return !Number.isNaN(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function saveEndlessBest(shift: number): void {
  try {
    localStorage.setItem(STORAGE_KEY_ENDLESS_BEST, String(shift));
  } catch {
    // Ignore storage errors
  }
}

function loadUnlockedNight(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_NIGHT);
    const n = raw ? parseInt(raw, 10) : 1;
    if (!Number.isNaN(n) && n >= 1 && n <= NIGHTS.length) return n;
  } catch {
    // Ignore storage errors
  }
  return 1;
}

function saveUnlockedNight(night: number): void {
  try {
    localStorage.setItem(STORAGE_KEY_NIGHT, String(Math.max(1, Math.min(NIGHTS.length, night))));
  } catch {
    // Ignore storage errors
  }
}

const appContainer = document.getElementById('app') as HTMLDivElement;
const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const sound = new SoundEngine();

const initialSettings = loadSettings();
setLanguage(initialSettings.language);
setHapticsEnabled(initialSettings.hapticsEnabled);
sound.setVolumes(initialSettings.masterVolume, initialSettings.humVolume);

const ui: RenderUIState = {
  dragTool: 'none',
  dragX: 0,
  dragY: 0,
  selectedTool: 'none',
  muted: false,
  unlockedNight: loadUnlockedNight(),
  endlessBest: loadEndlessBest(),
  settings: initialSettings,
  settingsReturnMode: 'menu'
};

let state = createInitialState('menu', ui.unlockedNight);
let fuseCenters = getFuseCenters();

let activePointerId: number | null = null;
let pointerMode: 'none' | 'latr' | 'drag' | 'switch' | 'slider_master' | 'slider_hum' = 'none';
let activeSwitchIdx = -1;
let switchStartY = 0;
let switchSwiped = false;
let lastLatrAngle = 0;
let lastLatrY = 0;
let dragStartX = 0;
let dragStartY = 0;
let dragMoved = false;

let hapticPulseTimer = 0;

function applyAndPersistSettings(): void {
  setLanguage(ui.settings.language);
  setHapticsEnabled(ui.settings.hapticsEnabled);
  sound.setVolumes(ui.settings.masterVolume, ui.settings.humVolume);
  saveSettings(ui.settings);
}

function pointInRectPadded(px: number, py: number, r: { x: number; y: number; w: number; h: number }, padX: number, padY: number): boolean {
  return px >= r.x - padX && px <= r.x + r.w + padX && py >= r.y - padY && py <= r.y + r.h + padY;
}

function updateSliderValue(kind: 'master' | 'hum', vx: number): void {
  const rect = kind === 'master' ? LAYOUT.settingMasterSlider : LAYOUT.settingHumSlider;
  const val = Math.max(0, Math.min(1, (vx - rect.x) / rect.w));
  if (kind === 'master') {
    ui.settings.masterVolume = val;
    if (val > 0 && ui.muted) {
      ui.muted = false;
      sound.setMuted(false);
    }
  } else {
    ui.settings.humVolume = val;
  }
  applyAndPersistSettings();
}

function startNight(nightNum: number): void {
  state = createInitialState('playing', nightNum, 'campaign');
  ui.dragTool = 'none';
  ui.selectedTool = 'none';
  activePointerId = null;
  pointerMode = 'none';
  haptic.switchClick();
}

function startEndlessRun(): void {
  state = createInitialState('playing', 1, 'endless');
  ui.dragTool = 'none';
  ui.selectedTool = 'none';
  activePointerId = null;
  pointerMode = 'none';
  haptic.switchClick();
}

function advanceEndlessShift(): void {
  const nextShift = state.night + 1;
  state = createInitialState('playing', nextShift, 'endless', {
    integrity: state.integrity,
    spareFuses: state.spareFuses,
    endlessMods: state.endlessMods,
    appliedUpgrades: state.appliedUpgrades
  });
  ui.dragTool = 'none';
  ui.selectedTool = 'none';
  activePointerId = null;
  pointerMode = 'none';
  haptic.switchClick();
}

function goToMenu(): void {
  state = createInitialState('menu', ui.unlockedNight);
  ui.dragTool = 'none';
  ui.selectedTool = 'none';
  activePointerId = null;
  pointerMode = 'none';
  haptic.latrTick();
}

function readSafeInsets(): { top: number; bottom: number } {
  const win = window as unknown as { __ANDROID_SAFE_INSETS?: { top: number; bottom: number } };
  if (win.__ANDROID_SAFE_INSETS) {
    return {
      top: Math.max(0, win.__ANDROID_SAFE_INSETS.top || 0),
      bottom: Math.max(0, win.__ANDROID_SAFE_INSETS.bottom || 0)
    };
  }
  const cs = window.getComputedStyle(document.documentElement);
  const top = parseFloat(cs.getPropertyValue('--sat')) || 0;
  const bottom = parseFloat(cs.getPropertyValue('--sab')) || 0;
  return { top, bottom };
}

let currentDpr = 2;

function resizeCanvas(): void {
  const vw = Math.max(240, appContainer.clientWidth || window.innerWidth);
  const vh = Math.max(480, appContainer.clientHeight || window.innerHeight);

  // Portrait mobile fills 100% edge-to-edge; wide desktop centers a crisp phone column
  const isPortrait = vh >= vw * 1.15;
  const cssW = isPortrait ? vw : Math.min(vw, vh * (390 / 844));
  const cssH = vh;

  const scaleToVirtual = VIRTUAL_W / cssW;
  const virtualH = Math.max(660, Math.round(cssH * scaleToVirtual));
  const safe = readSafeInsets();
  const safeTopVirtual = Math.round(safe.top * scaleToVirtual);
  const safeBottomVirtual = Math.round(safe.bottom * scaleToVirtual);

  setLayout(buildLayout(virtualH, safeTopVirtual, safeBottomVirtual));
  fuseCenters = getFuseCenters();

  currentDpr = Math.min(window.devicePixelRatio || 1, 3.0);
  // Keep canvas CSS height synced to LAYOUT.h aspect so circles NEVER squish on ultra-short viewports
  const fittedCssH = Math.min(cssH, Math.round((LAYOUT.h / VIRTUAL_W) * cssW));
  canvas.style.width = `${Math.round(cssW)}px`;
  canvas.style.height = `${fittedCssH}px`;
  canvas.width = Math.round(VIRTUAL_W * currentDpr);
  canvas.height = Math.round(LAYOUT.h * currentDpr);
  ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
}

function toVirtual(e: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * VIRTUAL_W,
    y: ((e.clientY - rect.top) / rect.height) * LAYOUT.h
  };
}

function onPointerDown(e: PointerEvent): void {
  sound.unlock();
  sound.setVolumes(ui.settings.masterVolume, ui.settings.humVolume);
  if (activePointerId !== null) return;

  const p = toVirtual(e);

  // Playing top-right Mute, Pause & Tutorial Skip buttons
  if (state.mode === 'playing') {
    if (pointInRect(p.x, p.y, LAYOUT.muteBtn)) {
      ui.muted = !ui.muted;
      sound.setMuted(ui.muted);
      if (!ui.muted) sound.playUiClick();
      return;
    }
    if (pointInRect(p.x, p.y, LAYOUT.inGamePauseBtn)) {
      state.mode = 'paused';
      ui.dragTool = 'none';
      sound.playUiClick();
      haptic.latrTick();
      return;
    }
    if (
      state.tutorialStep !== 'none' &&
      state.tutorialStep !== 'done' &&
      pointInRect(p.x, p.y, LAYOUT.tutorialSkipBtn)
    ) {
      skipTutorial(state);
      sound.playUiClick();
      haptic.latrTick();
      return;
    }
  }

  // Main Menu navigation
  if (state.mode === 'menu') {
    if (pointInRect(p.x, p.y, LAYOUT.menuPlayBtn)) {
      sound.playUiClick(true);
      startNight(ui.unlockedNight);
    } else if (pointInRect(p.x, p.y, LAYOUT.menuEndlessBtn)) {
      sound.playUiClick(true);
      startEndlessRun();
    } else if (pointInRect(p.x, p.y, LAYOUT.menuHowToBtn)) {
      state.mode = 'howto';
      sound.playUiClick();
      haptic.latrTick();
    } else if (pointInRect(p.x, p.y, LAYOUT.menuSettingsBtn)) {
      ui.settingsReturnMode = 'menu';
      state.mode = 'settings';
      sound.playUiClick();
      haptic.latrTick();
    } else if (ENABLE_DEV_LEVEL_SELECT && pointInRect(p.x, p.y, LAYOUT.menuDevBtn)) {
      state.mode = 'dev_select';
      sound.playUiClick();
      haptic.latrTick();
    }
    return;
  }

  // Supply Box upgrade selection (Endless mode)
  if (state.mode === 'supply_box') {
    for (let i = 0; i < state.supplyChoices.length; i++) {
      const card = LAYOUT.supplyCards[i];
      if (card && pointInRect(p.x, p.y, card)) {
        sound.playUiClick(true);
        applySupplyUpgrade(state, state.supplyChoices[i]);
        advanceEndlessShift();
        return;
      }
    }
    return;
  }

  // Pause overlay navigation
  if (state.mode === 'paused') {
    if (pointInRect(p.x, p.y, LAYOUT.pauseResumeBtn)) {
      state.mode = 'playing';
      sound.playUiClick(true);
      haptic.switchClick();
    } else if (pointInRect(p.x, p.y, LAYOUT.pauseRestartBtn)) {
      sound.playUiClick(true);
      if (state.runMode === 'endless') startEndlessRun();
      else startNight(state.night);
    } else if (pointInRect(p.x, p.y, LAYOUT.pauseSettingsBtn)) {
      ui.settingsReturnMode = 'paused';
      state.mode = 'settings';
      sound.playUiClick();
      haptic.latrTick();
    } else if (pointInRect(p.x, p.y, LAYOUT.pauseMenuBtn)) {
      sound.playUiClick();
      goToMenu();
    }
    return;
  }

  // Shared Settings screen
  if (state.mode === 'settings') {
    if (pointInRect(p.x, p.y, LAYOUT.backBtn)) {
      state.mode = ui.settingsReturnMode;
      sound.playUiClick();
      haptic.latrTick();
      return;
    }
    if (pointInRectPadded(p.x, p.y, LAYOUT.settingMasterSlider, 24, 18)) {
      activePointerId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      pointerMode = 'slider_master';
      updateSliderValue('master', p.x);
      sound.playUiClick();
      return;
    }
    if (pointInRectPadded(p.x, p.y, LAYOUT.settingHumSlider, 24, 18)) {
      activePointerId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      pointerMode = 'slider_hum';
      updateSliderValue('hum', p.x);
      sound.playUiClick();
      return;
    }
    if (pointInRect(p.x, p.y, LAYOUT.settingHapticsBtn)) {
      ui.settings.hapticsEnabled = !ui.settings.hapticsEnabled;
      applyAndPersistSettings();
      sound.playUiClick();
      if (ui.settings.hapticsEnabled) haptic.switchClick();
      return;
    }
    if (pointInRect(p.x, p.y, LAYOUT.settingShakeBtn)) {
      ui.settings.screenShakeEnabled = !ui.settings.screenShakeEnabled;
      applyAndPersistSettings();
      sound.playUiClick();
      haptic.latrTick();
      return;
    }
    if (pointInRect(p.x, p.y, LAYOUT.settingLangBtn)) {
      ui.settings.language = ui.settings.language === 'ru' ? 'en' : 'ru';
      applyAndPersistSettings();
      state.statusMessageTimer = 0; // Clear stale previous-language ticker message
      sound.playUiClick();
      haptic.latrTick();
      return;
    }
    if (pointInRect(p.x, p.y, LAYOUT.settingReplayTutBtn)) {
      sound.playUiClick(true);
      resetTutorialDone();
      startNight(1);
      return;
    }
    const levels: LatrSensitivityLevel[] = ['low', 'normal', 'high'];
    for (let i = 0; i < LAYOUT.settingLatrBtns.length; i++) {
      if (pointInRect(p.x, p.y, LAYOUT.settingLatrBtns[i])) {
        ui.settings.latrSensitivity = levels[i];
        applyAndPersistSettings();
        sound.playUiClick();
        haptic.latrTick();
        return;
      }
    }
    return;
  }

  // How-To-Play screen
  if (state.mode === 'howto') {
    if (pointInRect(p.x, p.y, LAYOUT.howtoReplayTutBtn)) {
      sound.playUiClick(true);
      resetTutorialDone();
      startNight(1);
      return;
    }
    if (pointInRect(p.x, p.y, LAYOUT.backBtn)) {
      state.mode = 'menu';
      sound.playUiClick();
      haptic.latrTick();
    }
    return;
  }

  // Dev Level Select screen
  if (state.mode === 'dev_select') {
    if (pointInRect(p.x, p.y, LAYOUT.backBtn)) {
      state.mode = 'menu';
      sound.playUiClick();
      haptic.latrTick();
      return;
    }
    for (let i = 0; i < LAYOUT.devNightCards.length; i++) {
      if (pointInRect(p.x, p.y, LAYOUT.devNightCards[i])) {
        sound.playUiClick(true);
        startNight(i + 1);
        return;
      }
    }
    return;
  }

  // Victory / Game Over screens
  if (state.mode === 'victory' || state.mode === 'gameover') {
    if (pointInRect(p.x, p.y, LAYOUT.overlayPrimaryBtn)) {
      sound.playUiClick(true);
      if (state.mode === 'victory') {
        const nextNight = Math.min(NIGHTS.length, state.night + 1);
        startNight(nextNight);
      } else if (state.runMode === 'endless') {
        startEndlessRun();
      } else {
        startNight(state.night);
      }
    } else if (pointInRect(p.x, p.y, LAYOUT.overlayMenuBtn)) {
      sound.playUiClick();
      goToMenu();
    }
    return;
  }

  activePointerId = e.pointerId;
  canvas.setPointerCapture(e.pointerId);

  // 1. Red Mushroom Ground Discharge Button
  if (pointInRect(p.x, p.y, LAYOUT.dischargeBtn)) {
    const center = rectCenter(LAYOUT.dischargeBtn);
    if (triggerGroundDischarge(state, center.x, center.y - 30)) {
      haptic.groundDischarge();
    }
    activePointerId = null;
    return;
  }

  // 2. Dynamo Flashlight Button
  if (pointInRect(p.x, p.y, LAYOUT.dynamoBtn)) {
    pumpDynamo(state);
    haptic.dynamoPump();
    activePointerId = null;
    return;
  }

  // 3. ЛАТР rotary dial
  if (pointInCircle(p.x, p.y, LAYOUT.latr, 12)) {
    pointerMode = 'latr';
    lastLatrAngle = Math.atan2(p.y - LAYOUT.latr.y, p.x - LAYOUT.latr.x);
    lastLatrY = p.y;
    return;
  }

  // 4. Spare Fuses Tray
  if (pointInRect(p.x, p.y, LAYOUT.spareTray)) {
    if (state.spareFuses > 0) {
      pointerMode = 'drag';
      ui.dragTool = 'fuse';
      ui.dragX = p.x;
      ui.dragY = p.y;
      dragStartX = p.x;
      dragStartY = p.y;
      dragMoved = false;
    } else {
      activePointerId = null;
    }
    return;
  }

  // 5. Copper Wire Coil («Жучок»)
  if (pointInRect(p.x, p.y, LAYOUT.copperCoil)) {
    pointerMode = 'drag';
    ui.dragTool = 'jumper';
    ui.dragX = p.x;
    ui.dragY = p.y;
    dragStartX = p.x;
    dragStartY = p.y;
    dragMoved = false;
    return;
  }

  // 6. Fuse Sockets (Гнезда пробок)
  for (let i = 0; i < LAYOUT.fuses.length; i++) {
    if (pointInRect(p.x, p.y, LAYOUT.fuses[i])) {
      const f = state.fuses[i];
      if (f.status === 'blown' || f.status === 'jumper') {
        if (pullBlownFuse(state, i)) {
          haptic.fuseAction();
        }
      } else if (f.status === 'empty') {
        if (ui.selectedTool === 'fuse') {
          if (insertSpareFuse(state, i)) {
            haptic.fuseAction();
            ui.selectedTool = 'none';
          }
        } else if (ui.selectedTool === 'jumper') {
          if (installJumper(state, i)) {
            haptic.fuseAction();
            ui.selectedTool = 'none';
          }
        }
      }
      activePointerId = null;
      return;
    }
  }

  // 7. Consumer Toggle Switches
  for (let i = 0; i < LAYOUT.consumers.length; i++) {
    if (pointInRect(p.x, p.y, LAYOUT.consumers[i])) {
      if (state.consumers[i].disabled) {
        activePointerId = null;
        return;
      }
      pointerMode = 'switch';
      activeSwitchIdx = i;
      switchStartY = p.y;
      switchSwiped = false;
      return;
    }
  }

  ui.selectedTool = 'none';
  activePointerId = null;
}

function onPointerMove(e: PointerEvent): void {
  if (activePointerId !== e.pointerId) return;
  const p = toVirtual(e);

  if (pointerMode === 'slider_master') {
    updateSliderValue('master', p.x);
    return;
  }
  if (pointerMode === 'slider_hum') {
    updateSliderValue('hum', p.x);
    return;
  }

  if (pointerMode === 'latr') {
    const angle = Math.atan2(p.y - LAYOUT.latr.y, p.x - LAYOUT.latr.x);
    let dAngle = angle - lastLatrAngle;
    if (dAngle > Math.PI) dAngle -= Math.PI * 2;
    if (dAngle < -Math.PI) dAngle += Math.PI * 2;

    const factors = getLatrFactors(ui.settings.latrSensitivity);
    const dist = Math.hypot(p.x - LAYOUT.latr.x, p.y - LAYOUT.latr.y);
    const delta = dist > 16 ? dAngle * factors.angle : (lastLatrY - p.y) * factors.vertical;
    adjustLatr(state, delta);
    if (state.events.latrTick) haptic.latrTick();

    lastLatrAngle = angle;
    lastLatrY = p.y;
  } else if (pointerMode === 'drag') {
    ui.dragX = p.x;
    ui.dragY = p.y;
    if (Math.hypot(p.x - dragStartX, p.y - dragStartY) > 12) {
      dragMoved = true;
    }
  } else if (pointerMode === 'switch' && activeSwitchIdx >= 0) {
    const dy = p.y - switchStartY;
    if (Math.abs(dy) > 18 && !switchSwiped) {
      setConsumerSwitch(state, activeSwitchIdx, dy < 0);
      haptic.switchClick();
      switchSwiped = true;
    }
  }
}

function onPointerUp(e: PointerEvent): void {
  if (activePointerId !== e.pointerId) return;
  const p = toVirtual(e);

  if (pointerMode === 'drag') {
    const tool: DragTool = ui.dragTool;
    let dropped = false;
    if (dragMoved) {
      for (let i = 0; i < LAYOUT.fuses.length; i++) {
        const r = LAYOUT.fuses[i];
        const padded = { x: r.x - 12, y: r.y - 12, w: r.w + 24, h: r.h + 24 };
        if (pointInRect(p.x, p.y, padded)) {
          if (tool === 'fuse' && insertSpareFuse(state, i)) {
            haptic.fuseAction();
            dropped = true;
          } else if (tool === 'jumper' && installJumper(state, i)) {
            haptic.fuseAction();
            dropped = true;
          }
        }
      }
    } else {
      ui.selectedTool = ui.selectedTool === tool ? 'none' : tool;
      haptic.latrTick();
    }
    if (dropped) {
      ui.selectedTool = 'none';
    }
    ui.dragTool = 'none';
  } else if (pointerMode === 'switch' && activeSwitchIdx >= 0 && !switchSwiped) {
    toggleConsumer(state, activeSwitchIdx);
    haptic.switchClick();
  }

  activePointerId = null;
  pointerMode = 'none';
  activeSwitchIdx = -1;
}

canvas.addEventListener('pointerdown', onPointerDown);
canvas.addEventListener('pointermove', onPointerMove);
canvas.addEventListener('pointerup', onPointerUp);
canvas.addEventListener('pointercancel', onPointerUp);
window.addEventListener('resize', resizeCanvas);
window.visualViewport?.addEventListener('resize', resizeCanvas);
window.addEventListener('androidBack', () => {
  sound.playUiClick();
  if (state.mode === 'playing') {
    state.mode = 'paused';
    ui.dragTool = 'none';
    haptic.latrTick();
  } else if (state.mode === 'paused') {
    state.mode = 'playing';
    haptic.latrTick();
  } else if (state.mode === 'settings') {
    state.mode = ui.settingsReturnMode;
    haptic.latrTick();
  } else if (state.mode === 'howto' || state.mode === 'dev_select') {
    state.mode = 'menu';
    haptic.latrTick();
  } else if (state.mode === 'victory' || state.mode === 'gameover') {
    goToMenu();
  }
});
resizeCanvas();

let lastTime = performance.now();

function loop(now: number): void {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  stepGame(state, dt, fuseCenters);
  sound.update(state, dt);

  if (state.events.victory) {
    if (state.runMode === 'campaign' && state.night >= ui.unlockedNight && state.night < NIGHTS.length) {
      ui.unlockedNight = state.night + 1;
      saveUnlockedNight(ui.unlockedNight);
    } else if (state.runMode === 'endless' && state.night > ui.endlessBest) {
      ui.endlessBest = state.night;
      saveEndlessBest(ui.endlessBest);
    }
  }

  if (state.events.fuseBlow || state.events.jumperBlowout) haptic.fuseBlow();
  if (state.events.anomalyStrike) haptic.anomalyStrike();
  if (state.events.sabotageFlip) haptic.switchClick();
  if (state.events.eventSuccess) haptic.fuseAction();
  if (state.events.eventFail) haptic.fuseBlow();

  // Flush events AFTER audio & haptics have consumed BOTH user-input events and simulation events!
  state.events = createEmptyEvents();

  if (state.mode === 'playing' && !state.silenceActive && state.anomaly > 58) {
    hapticPulseTimer -= dt;
    if (hapticPulseTimer <= 0) {
      const intensity = (state.anomaly - 58) / 42;
      haptic.anomalyPulse(intensity);
      hapticPulseTimer = Math.max(0.35, 1.35 - intensity * 0.95);
    }
  }

  renderGame(ctx, state, ui, currentDpr);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
