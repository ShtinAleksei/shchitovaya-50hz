import {
  getEndlessShiftConfig,
  getLocalizedNightTitle,
  getNightConfig,
  type NightConfig
} from './config';
import {
  consumerLabel,
  fuseLabel,
  getLanguage,
  tr,
  WHISPERS_EN,
  WHISPERS_RU
} from './i18n';
import type {
  ActiveRandomEvent,
  ConsumerLine,
  EndlessModifiers,
  FuseSocket,
  GameEvents,
  GameState,
  RandomEventKind,
  RunMode,
  UpgradeId
} from './types';
import { createDefaultModifiers, rollSupplyChoices } from './upgrades';

const STORAGE_KEY_TUTORIAL = 'shchitovaya_50hz_tutorial_done_v1';

export function isTutorialDone(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_TUTORIAL) === '1';
  } catch {
    return false;
  }
}

export function markTutorialDone(): void {
  try {
    localStorage.setItem(STORAGE_KEY_TUTORIAL, '1');
  } catch {
    // Ignore storage errors
  }
}

export function resetTutorialDone(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_TUTORIAL);
  } catch {
    // Ignore storage errors
  }
}

export function skipTutorial(state: GameState): void {
  if (state.tutorialStep === 'none' || state.tutorialStep === 'done') return;
  const cfg = getActiveShiftConfig(state);
  state.tutorialStep = 'done';
  state.tutorialTimer = 0;
  state.silenceActive = false;
  state.silenceTimer = 0;
  state.silenceDuration = cfg.silenceWindow + state.endlessMods.silenceWindowBonus;
  state.blackoutTimer = 0;
  state.dynamoCharge = Math.max(state.dynamoCharge, 0.35);
  state.nextEventTimer = 14;
  state.silenceCooldown = 22;
  markTutorialDone();
  setStatus(
    state,
    tr('ОБУЧЕНИЕ ПРОПУЩЕНО · УДАЧНОЙ СМЕНЫ ДО 06:00!', 'TUTORIAL SKIPPED · GOOD LUCK UNTIL 06:00!'),
    2.6
  );
}

function finishTutorialCleanup(state: GameState): void {
  const cfg = getActiveShiftConfig(state);
  state.tutorialStep = 'done';
  state.tutorialTimer = 0;
  state.silenceDuration = cfg.silenceWindow + state.endlessMods.silenceWindowBonus;
  state.nextEventTimer = 15;
  state.silenceCooldown = 28;
  markTutorialDone();
}

export function computeShiftRank(state: GameState): 'S' | 'A' | 'B' | 'C' {
  const plan = getPlanProgress(state);
  let score = 0;
  if (plan >= 0.99) score += 3;
  else if (plan >= 0.92) score += 2;
  else score += 1;

  if (state.integrity === 3) score += 3;
  else if (state.integrity === 2) score += 2;
  else score += 1;

  if (state.eventsCompleted >= 4) score += 2;
  else if (state.eventsCompleted >= 2) score += 1;

  if (state.spareFuses >= 2) score += 1;

  if (score >= 8) return 'S';
  if (score >= 6) return 'A';
  if (score >= 4) return 'B';
  return 'C';
}

export function createEmptyEvents(): GameEvents {
  return {
    switchFlip: false,
    fusePull: false,
    fuseInsert: false,
    jumperInstall: false,
    fuseBlow: false,
    groundDischarge: false,
    dynamoPump: false,
    silenceStart: false,
    silenceSurvive: false,
    anomalyStrike: false,
    sabotageFlip: false,
    latrTick: false,
    priorityPing: false,
    eventStart: false,
    eventSuccess: false,
    eventFail: false,
    doorKnock: false,
    doorKnockPan: 0,
    phantomSilence: false,
    jumperBlowout: false,
    gameOver: false,
    victory: false
  };
}

export function getActiveShiftConfig(state: GameState): NightConfig {
  return state.runMode === 'endless'
    ? getEndlessShiftConfig(state.night)
    : getNightConfig(state.night);
}

export function createInitialState(
  mode: GameState['mode'] = 'menu',
  nightNumber = 1,
  runMode: RunMode = 'campaign',
  carry?: {
    integrity: number;
    spareFuses: number;
    endlessMods: EndlessModifiers;
    appliedUpgrades: UpgradeId[];
  }
): GameState {
  const cfg =
    runMode === 'endless' ? getEndlessShiftConfig(nightNumber) : getNightConfig(nightNumber);
  const mods = carry ? { ...carry.endlessMods } : createDefaultModifiers();

  const fuses: FuseSocket[] = [
    { id: 0, label: fuseLabel(0), status: 'ok', stress: 0, heat: 0, smokeTimer: 0, lockTimer: 0 },
    { id: 1, label: fuseLabel(1), status: 'ok', stress: 0, heat: 0, smokeTimer: 0, lockTimer: 0 },
    { id: 2, label: fuseLabel(2), status: 'ok', stress: 0, heat: 0, smokeTimer: 0, lockTimer: 0 }
  ];

  const consumers: ConsumerLine[] = cfg.consumers.map((p) => ({
    id: p.id,
    label: p.label,
    shortLabel: p.shortLabel,
    phaseIndex: p.phaseIndex,
    switchOn: false,
    powered: false,
    disabled: Boolean(p.disabled),
    loadAmps: p.loadAmps,
    quotaTarget: p.quotaTarget,
    quotaDone: 0,
    priorityTimer: 0
  }));

  const integrity = carry ? carry.integrity : 3;
  const spareFuses = carry
    ? Math.min(mods.maxSpareFuses, carry.spareFuses + 1)
    : cfg.spareFuses;

  const shouldRunTutorial =
    mode === 'playing' && runMode === 'campaign' && nightNumber === 1 && !isTutorialDone();

  return {
    mode,
    runMode,
    night: cfg.night,
    holdPhase: false,
    shiftDuration: cfg.shiftDuration,
    elapsed: 0,

    endlessMods: mods,
    supplyChoices: [],
    appliedUpgrades: carry ? [...carry.appliedUpgrades] : [],

    tutorialStep: shouldRunTutorial ? 'flip_switch' : 'none',
    tutorialTimer: 0,

    voltage: 220,
    frequency: 50.0,
    inSync50Hz: true,
    syncStreak: 0,
    boreholeDrift: 0,
    boreholeDriftTarget: 0.55,
    driftChangeTimer: 6,
    latrValue: 0,

    surgeIntensity: 0,
    nextWaveTime: Math.max(18, cfg.surgeInterval * 0.7),
    waveCount: 0,

    activeEvent: null,
    nextEventTimer: shouldRunTutorial ? 999 : 14,
    lastEventKind: null,
    eventsCompleted: 0,

    anomaly: 8,
    integrity,
    glassCracks: Math.max(0, 3 - integrity),
    whisperText: '',
    whisperTimer: 0,
    knockCooldown: 18,
    silenceActive: false,
    silenceTimer: 0,
    silenceDuration: cfg.silenceWindow + mods.silenceWindowBonus,
    silenceCooldown: shouldRunTutorial ? 999 : 22,
    phantomSilenceTimer: 0,
    phantomCooldown: 28,
    sabotageTimer: 10,
    reflectionAlpha: 0,

    waterLevel: 0,
    fogLevel: 0,
    surgeWarningTimer: 0,

    corridorLight: 0.72,
    blackoutTimer: 0,
    dynamoCharge: 0.28,
    arcFlashAlpha: 0,
    screenShake: 0,

    dischargeCooldown: 0,
    dischargeMaxCooldown: Math.max(4.5, 10 - mods.dischargeCooldownBonus),

    fuses,
    consumers,
    spareFuses,
    fusesBlownCount: 0,

    statusMessage: shouldRunTutorial
      ? tr('ОБУЧЕНИЕ: ВКЛЮЧИ ТУМБЛЕР «НАСОС» ВНИЗУ ЩИТА', 'TUTORIAL: FLIP THE "PUMP" SWITCH BELOW')
      : tr(
          `${runMode === 'endless' ? 'ВАХТА' : 'НОЧЬ'} ${cfg.night}: ${getLocalizedNightTitle(cfg)} · ПРОДЕРЖИСЬ ДО 06:00`,
          `${runMode === 'endless' ? 'SHIFT' : 'NIGHT'} ${cfg.night}: ${getLocalizedNightTitle(cfg)} · SURVIVE TO 06:00`
        ),
    statusMessageTimer: 4.5,
    failReason: '',
    failTitle: '',

    sparks: [],
    smoke: [],
    events: createEmptyEvents()
  };
}

export function setStatus(state: GameState, msg: string, duration = 3.2): void {
  state.statusMessage = msg;
  state.statusMessageTimer = duration;
}

export function spawnSparks(
  state: GameState,
  x: number,
  y: number,
  count: number,
  color = '#ffd27a'
): void {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 45 + Math.random() * 170;
    const maxLife = 0.2 + Math.random() * 0.45;
    state.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 35,
      life: maxLife,
      maxLife,
      color,
      size: 1.5 + Math.random() * 2.2
    });
  }
}

export function spawnSmoke(state: GameState, x: number, y: number): void {
  const maxLife = 0.9 + Math.random() * 0.8;
  state.smoke.push({
    x: x + (Math.random() - 0.5) * 12,
    y,
    vx: (Math.random() - 0.5) * 14,
    vy: -20 - Math.random() * 26,
    life: maxLife,
    maxLife,
    radius: 5 + Math.random() * 6
  });
}

export function toggleConsumer(state: GameState, index: number): void {
  if (state.mode !== 'playing') return;
  const line = state.consumers[index];
  if (!line || line.disabled) return;
  line.switchOn = !line.switchOn;
  state.events.switchFlip = true;
}

export function setConsumerSwitch(state: GameState, index: number, value: boolean): void {
  if (state.mode !== 'playing') return;
  const line = state.consumers[index];
  if (!line || line.disabled || line.switchOn === value) return;
  line.switchOn = value;
  state.events.switchFlip = true;
}

export function pullBlownFuse(state: GameState, fuseIndex: number): boolean {
  if (state.mode !== 'playing') return false;
  const f = state.fuses[fuseIndex];
  if (!f) return false;
  if (f.status === 'blown' || f.status === 'jumper') {
    f.status = 'empty';
    f.stress = 0;
    f.heat = 0;
    state.events.fusePull = true;
    const lbl = fuseLabel(f.id);
    if (state.tutorialStep === 'pull_fuse' && fuseIndex === 0) {
      state.tutorialStep = 'insert_fuse';
      setStatus(
        state,
        tr('ОТЛИЧНО! ТЕПЕРЬ ПОТЯНИ НОВУЮ ПРОБКУ СНИЗУ В ГНЕЗДО Ф1', 'NICE! NOW DRAG A SPARE FUSE INTO SOCKET F1'),
        4.5
      );
    } else {
      setStatus(
        state,
        state.spareFuses > 0
          ? tr(`${lbl}: ПУСТО · ТЯНИ НОВУЮ ПРОБКУ В ГНЕЗДО`, `${lbl}: EMPTY · DRAG SPARE FUSE INTO SOCKET`)
          : tr(`${lbl}: ПРОБОК НЕТ · ТЯНИ МЕДНЫЙ ЖУЧОК!`, `${lbl}: NO FUSES · DRAG COPPER JUMPER!`),
        2.6
      );
    }
    return true;
  }
  return false;
}

export function insertSpareFuse(state: GameState, fuseIndex: number): boolean {
  if (state.mode !== 'playing') return false;
  const f = state.fuses[fuseIndex];
  if (!f || f.status !== 'empty') return false;
  if (f.lockTimer > 0) {
    setStatus(
      state,
      tr(
        `${fuseLabel(f.id)}: КЗ ПОСЛЕ ПРОБОЯ (${Math.ceil(f.lockTimer)}с)`,
        `${fuseLabel(f.id)}: THERMAL LOCKOUT (${Math.ceil(f.lockTimer)}s)`
      ),
      1.8
    );
    return false;
  }
  if (state.spareFuses <= 0) {
    setStatus(
      state,
      tr('ПРОБОК НЕТ · ТЯНИ МЕДЬ (ЖУЧОК) В ПУСТОЕ ГНЕЗДО!', 'NO FUSES LEFT · DRAG COPPER JUMPER!'),
      2.8
    );
    return false;
  }
  state.spareFuses -= 1;
  f.status = 'ok';
  f.stress = 0;
  f.heat = 0;
  state.events.fuseInsert = true;
  const lbl = fuseLabel(f.id);
  if (state.tutorialStep === 'insert_fuse') {
    state.tutorialStep = 'pump_dynamo';
    state.tutorialTimer = 0;
    state.dynamoCharge = 0.08;
    state.blackoutTimer = 14;
    setStatus(
      state,
      tr('СВЕТ СЕЛ! ПОЖМИ ФОНАРЬ СНИЗУ, ЧТОБЫ ПРОБИТЬ ТЕМНОТУ', 'LIGHTS OUT! PUMP FLASHLIGHT BELOW TO SEE'),
      4.5
    );
  } else {
    setStatus(state, tr(`${lbl}: НОВАЯ ПРОБКА В ГНЕЗДЕ`, `${lbl}: NEW FUSE INSTALLED`), 2.0);
  }
  return true;
}

export function installJumper(state: GameState, fuseIndex: number): boolean {
  if (state.mode !== 'playing') return false;
  const f = state.fuses[fuseIndex];
  if (!f || f.status !== 'empty') return false;
  if (f.lockTimer > 0) {
    setStatus(
      state,
      tr(
        `${fuseLabel(f.id)}: КЗ ПОСЛЕ ПРОБОЯ (${Math.ceil(f.lockTimer)}с)`,
        `${fuseLabel(f.id)}: THERMAL LOCKOUT (${Math.ceil(f.lockTimer)}s)`
      ),
      1.8
    );
    return false;
  }
  f.status = 'jumper';
  f.stress = 0;
  f.heat = 0.06;
  state.events.jumperInstall = true;
  const lbl = fuseLabel(f.id);
  if (state.tutorialStep === 'insert_fuse') {
    state.tutorialStep = 'pump_dynamo';
    state.tutorialTimer = 0;
    state.dynamoCharge = 0.08;
    state.blackoutTimer = 14;
    setStatus(
      state,
      tr('СВЕТ СЕЛ! ПОЖМИ ФОНАРЬ СНИЗУ, ЧТОБЫ ПРОБИТЬ ТЕМНОТУ', 'LIGHTS OUT! PUMP FLASHLIGHT BELOW TO SEE'),
      4.5
    );
  } else {
    setStatus(
      state,
      tr(`${lbl}: МЕДНЫЙ ЖУЧОК! НЕ ПЕРЕГОРИТ, НО ГРЕЕТСЯ`, `${lbl}: COPPER JUMPER! WON'T BLOW, BUT HEATS UP`),
      3.0
    );
  }
  return true;
}

export function pumpDynamo(state: GameState): void {
  if (state.mode !== 'playing') return;
  const gain = 0.3 * state.endlessMods.dynamoChargeMult;
  state.dynamoCharge = Math.min(1, state.dynamoCharge + gain);
  state.events.dynamoPump = true;
}

export function adjustLatr(state: GameState, delta: number): void {
  if (state.mode !== 'playing') return;
  const prevStep = Math.round(state.latrValue * 5);
  state.latrValue = Math.max(-4.5, Math.min(4.5, state.latrValue + delta));
  const nextStep = Math.round(state.latrValue * 5);
  if (nextStep !== prevStep) {
    state.events.latrTick = true;
  }
}

export function triggerGroundDischarge(state: GameState, arcX: number, arcY: number): boolean {
  if (state.mode !== 'playing') return false;
  if (state.dischargeCooldown > 0) {
    setStatus(
      state,
      tr(
        `КОНДЕНСАТОР ЗАРЯЖАЕТСЯ (${Math.ceil(state.dischargeCooldown)}с)`,
        `CAPACITOR CHARGING (${Math.ceil(state.dischargeCooldown)}s)`
      ),
      1.6
    );
    return false;
  }

  state.dischargeCooldown = state.dischargeMaxCooldown;
  state.blackoutTimer = 5.0;
  state.arcFlashAlpha = 1.0;
  state.screenShake = Math.max(state.screenShake, 0.85);
  state.events.groundDischarge = true;
  spawnSparks(state, arcX, arcY, 26, '#9ce8ff');

  if (state.activeEvent && (state.activeEvent.kind === 'arc_fault' || state.activeEvent.kind === 'lurker')) {
    state.activeEvent = null;
    state.eventsCompleted += 1;
    state.events.eventSuccess = true;
  }

  if (state.silenceActive) {
    state.silenceActive = false;
    state.silenceTimer = 0;
    state.silenceCooldown = 34;
    state.anomaly = Math.max(10, state.anomaly - 48);
    state.surgeIntensity = Math.max(0, state.surgeIntensity - 0.7);
    state.events.silenceSurvive = true;
    if (state.tutorialStep === 'silence_drop') {
      finishTutorialCleanup(state);
      state.blackoutTimer = 2.0;
      setStatus(
        state,
        tr('РАЦИЯ: КРАСАВА! КОНЧАТСЯ ПРОБКИ – ТЯНИ ЖУЧОК. ДЕРЖИСЬ ДО 06:00!', 'RADIO: NICE! USE COPPER WIRE IF OUT OF FUSES. HOLD TO 06:00!'),
        4.2
      );
    } else {
      setStatus(
        state,
        tr('СБРОС ПРОШЕЛ! АНОМАЛИЯ ОТБРОШЕНА · КАЧАЙ ФОНАРЬ', 'GROUND DROP OK! ANOMALY PUSHED BACK · PUMP LIGHT'),
        3.0
      );
    }
  } else {
    state.anomaly = Math.max(6, state.anomaly - 34);
    state.surgeIntensity = Math.max(0, state.surgeIntensity - 0.5);
    const inTut = state.tutorialStep !== 'none' && state.tutorialStep !== 'done';
    const poweredNow = state.consumers.filter((c) => !c.disabled && c.powered).length;
    if (!inTut && poweredNow >= 2) {
      for (const f of state.fuses) {
        if (f.status === 'ok') {
          f.stress = Math.min(0.95, f.stress + 0.12);
        }
      }
      setStatus(
        state,
        tr('СБРОС ПОД НАГРУЗКОЙ · УДАР ПО ПРОБКАМ · ТЕМНОТА 5с', 'LOADED GROUND DROP · FUSE KICKBACK · 5s DARK'),
        3.0
      );
    } else {
      setStatus(
        state,
        tr('СБРОС НА ЗЕМЛЮ · ТЕМНОТА 5с (КАЧАЙ ФОНАРЬ!)', 'GROUND DROP · 5s BLACKOUT (PUMP FLASHLIGHT!)'),
        3.0
      );
    }
  }
  return true;
}

export function getPlanProgress(state: GameState): number {
  let done = 0;
  let target = 0;
  for (const c of state.consumers) {
    if (c.disabled || c.quotaTarget <= 0) continue;
    done += Math.min(c.quotaDone, c.quotaTarget);
    target += c.quotaTarget;
  }
  return target > 0 ? done / target : 0;
}

export function formatShiftClock(elapsed: number, duration: number): string {
  const ratio = Math.max(0, Math.min(1, elapsed / duration));
  const totalMinutes = Math.floor(ratio * 360);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function triggerGameOver(state: GameState, title: string, reason: string): void {
  state.mode = 'gameover';
  state.failTitle = title;
  state.failReason = reason;
  state.screenShake = 1.0;
  state.events.gameOver = true;
}

function spawnRandomEvent(state: GameState, shiftProgress: number): void {
  const cfg = getActiveShiftConfig(state);
  const filtered = cfg.allowedEvents.filter((k) => {
    if (k === state.lastEventKind && cfg.allowedEvents.length > 1) return false;
    if (k === 'arc_fault') {
      const anyPowered = state.consumers.some(
        (c) => !c.disabled && c.powered && state.fuses[c.phaseIndex].status === 'ok'
      );
      if (!anyPowered) return false;
    }
    if (k === 'supply_request') {
      const anyIncomplete = state.consumers.some(
        (c) => !c.disabled && c.quotaDone < c.quotaTarget * 0.96
      );
      if (!anyIncomplete) return false;
    }
    return true;
  });

  const kind: RandomEventKind =
    filtered[Math.floor(Math.random() * filtered.length)] ?? cfg.allowedEvents[0] ?? 'lurker';
  state.lastEventKind = kind;
  state.events.eventStart = true;

  let ev: ActiveRandomEvent;
  if (kind === 'lurker') {
    const dur = Math.max(5.8, 7.8 - shiftProgress * 1.4);
    ev = {
      kind,
      title: tr('ТЕНЬ В ЩЕЛИ', 'SHADOW IN THE SLIT'),
      hint: tr('КАЧАЙ ДИНАМО-ФОНАРЬ И ОСВЕТИ КОРИДОР!', 'PUMP FLASHLIGHT TO DRIVE IT BACK!'),
      duration: dur,
      timeLeft: dur,
      progress: 0
    };
  } else if (kind === 'resonance') {
    const dir = Math.random() > 0.5 ? 1 : -1;
    state.boreholeDriftTarget = dir * Math.min(4.2, cfg.driftMax * 0.95);
    state.driftChangeTimer = 11;
    ev = {
      kind,
      title: tr('РЕЗОНАНС СКВАЖИНЫ', 'BOREHOLE RESONANCE'),
      hint: tr('ПОЙМАЙ 50 Гц РЕГУЛЯТОРОМ ЛАТР И УДЕРЖИ!', 'DIAL LATR TO 50 Hz AND HOLD!'),
      duration: 10.5,
      timeLeft: 10.5,
      progress: 0
    };
  } else if (kind === 'supply_request') {
    const candidates = state.consumers
      .map((c, idx) => ({ c, idx }))
      .filter(({ c }) => !c.disabled && c.quotaDone < c.quotaTarget * 0.96);
    const pick =
      candidates[Math.floor(Math.random() * candidates.length)] ?? {
        c: state.consumers[0],
        idx: 0
      };
    pick.c.priorityTimer = 13.5;
    const cName = consumerLabel(pick.c.id, pick.c.label);
    ev = {
      kind,
      title: tr(`СРОЧНО: ${cName}`, `URGENT · ${cName}`),
      hint: tr('ЗАПИТАЙ НА 5.5с → БОНУС ПЛАНА И +1 ПРОБКА', 'POWER 5.5s → BONUS PLAN & +1 FUSE'),
      duration: 13.5,
      timeLeft: 13.5,
      progress: 0,
      targetConsumer: pick.idx
    };
  } else if (kind === 'arc_fault') {
    const activePhases = [0, 1, 2].filter(
      (pi) =>
        state.fuses[pi].status === 'ok' &&
        state.consumers.some((c) => !c.disabled && c.phaseIndex === pi && c.powered)
    );
    const phaseIdx = activePhases[Math.floor(Math.random() * activePhases.length)] ?? 0;
    const fl = fuseLabel(phaseIdx);
    ev = {
      kind,
      title: tr(`ПРОБОЙ НА ${fl}`, `ARC FAULT ON ${fl}`),
      hint: tr('ВЫКЛЮЧИ ЛИНИИ ЭТОЙ ФАЗЫ НА 1.5с!', 'TURN OFF THIS PHASE FOR 1.5s!'),
      duration: 8.0,
      timeLeft: 8.0,
      progress: 0,
      targetPhase: phaseIdx
    };
  } else if (kind === 'calm_window') {
    ev = {
      kind: 'calm_window',
      title: tr('ОКНО ПРОДУВКИ (10с)', 'PURGE WINDOW (10s)'),
      hint: tr('ПРОБКИ НЕ ГРЕЮТСЯ! ВРУБАЙ ВСЁ НА ПОЛНУЮ!', 'ZERO OVERLOAD! FLIP ALL SWITCHES ON!'),
      duration: 10.0,
      timeLeft: 10.0,
      progress: 0
    };
  } else {
    ev = {
      kind: 'lamp_fail',
      title: tr('ЛАМПА КОРИДОРА ПОГАСЛА', 'CORRIDOR LAMP DEAD'),
      hint: tr('ПОДСВЕЧИВАЙ ЩИТОК ДИНАМО-ФОНАРЕМ', 'USE DYNAMO FLASHLIGHT TO SEE'),
      duration: 9.0,
      timeLeft: 9.0,
      progress: 0
    };
  }

  state.events.priorityPing = true;
  // SERVER / COMMS online grants +2.5s extra reaction window on non-positive events
  const serverOnline = state.consumers.some((c) => !c.disabled && c.id === 'server' && c.powered);
  if (serverOnline && ev.kind !== 'calm_window' && ev.kind !== 'lamp_fail') {
    ev.duration += 2.5;
    ev.timeLeft += 2.5;
  }
  state.activeEvent = ev;
  setStatus(state, `${ev.title} · ${ev.hint}`, 3.5);
}

function stepActiveEvent(
  state: GameState,
  dt: number,
  fuseCoords: Array<{ x: number; y: number }>
): void {
  const ev = state.activeEvent;
  if (!ev) return;

  const airlockSealed = state.consumers.some(
    (c) => !c.disabled && c.id === 'airlock' && c.powered
  );
  ev.timeLeft -= ev.kind === 'lurker' && airlockSealed ? dt * 0.7 : dt;

  if (ev.kind === 'lurker') {
    if (state.dynamoCharge >= 0.6) {
      ev.progress = Math.min(1, ev.progress + dt / 1.45);
    } else {
      ev.progress = Math.max(0, ev.progress - dt * 0.2);
    }

    if (ev.progress >= 1) {
      state.activeEvent = null;
      state.eventsCompleted += 1;
      state.anomaly = Math.max(8, state.anomaly - 9);
      state.events.eventSuccess = true;
      setStatus(
        state,
        tr('ЛУЧ ОТОГНАЛ ТЕНЬ В ГЛУБЬ КОРИДОРА (-9% ШУМ)', 'BEAM DROVE THE SHADOW BACK (-9% NOISE)'),
        3.0
      );
      return;
    }

    if (ev.timeLeft <= 0) {
      state.activeEvent = null;
      state.events.eventFail = true;
      state.anomaly = Math.min(96, state.anomaly + 16);
      state.screenShake = Math.max(state.screenShake, 0.55);
      const onLines = state.consumers.filter((c) => !c.disabled && c.switchOn);
      for (let i = 0; i < Math.min(2, onLines.length); i++) {
        onLines[i].switchOn = false;
      }
      state.events.sabotageFlip = true;
      setStatus(
        state,
        tr('ТЕНЬ ДОТЯНУЛАСЬ ДО ЩИТА! ТУМБЛЕРЫ СБИТЫ', 'SHADOW REACHED THE PANEL! SWITCHES TRIPPED'),
        3.2
      );
    }
  } else if (ev.kind === 'resonance') {
    if (state.inSync50Hz) {
      ev.progress = Math.min(1, ev.progress + dt / 2.2);
    } else {
      ev.progress = Math.max(0, ev.progress - dt * 0.25);
    }

    if (ev.progress >= 1) {
      state.activeEvent = null;
      state.eventsCompleted += 1;
      state.anomaly = Math.max(8, state.anomaly - 7);
      state.surgeIntensity = Math.max(0, state.surgeIntensity - 0.35);
      state.events.eventSuccess = true;
      setStatus(
        state,
        tr('РЕЗОНАНС ПОГАШЕН · СЕТЬ СТАБИЛЬНА (-7% ШУМ)', 'RESONANCE CLEARED · GRID STABLE (-7% NOISE)'),
        3.0
      );
      return;
    }

    if (ev.timeLeft <= 0) {
      state.activeEvent = null;
      state.events.eventFail = true;
      state.surgeIntensity = Math.min(1, state.surgeIntensity + 0.65);
      state.screenShake = Math.max(state.screenShake, 0.4);
      setStatus(
        state,
        tr('РЕЗОНАНС УДАРИЛ В СЕТЬ · ПЕРЕГРУЗ ПРОБОК!', 'RESONANCE SURGE HIT THE GRID!'),
        3.0
      );
    }
  } else if (ev.kind === 'supply_request') {
    const idx = ev.targetConsumer ?? 0;
    const line = state.consumers[idx];
    if (line && line.powered) {
      ev.progress = Math.min(1, ev.progress + dt / 5.5);
    }

    if (ev.progress >= 1) {
      state.activeEvent = null;
      state.eventsCompleted += 1;
      if (line) {
        line.quotaDone = Math.min(line.quotaTarget, line.quotaDone + 10);
        line.priorityTimer = 0;
      }
      const gaveFuse = state.spareFuses < state.endlessMods.maxSpareFuses;
      if (gaveFuse) state.spareFuses += 1;
      state.events.eventSuccess = true;
      setStatus(
        state,
        gaveFuse
          ? tr('ЗАПРОС ВЫПОЛНЕН! +10с К ПЛАНУ И +1 ПРОБКА', 'REQUEST DONE! +10s PLAN & +1 SPARE FUSE')
          : tr('ЗАПРОС ВЫПОЛНЕН! +10с БОНУСА К ПЛАНУ', 'REQUEST DONE! +10s BONUS PLAN'),
        3.2
      );
      return;
    }

    if (ev.timeLeft <= 0) {
      state.activeEvent = null;
      if (line) line.priorityTimer = 0;
      state.events.eventFail = true;
      state.anomaly = Math.min(95, state.anomaly + 7);
      setStatus(
        state,
        tr('ЗАПРОС СТАНЦИИ ПРОПУЩЕН · ШУМ РАСТЕТ', 'STATION REQUEST MISSED · NOISE RISING'),
        2.6
      );
    }
  } else if (ev.kind === 'arc_fault') {
    const pi = ev.targetPhase ?? 0;
    const fuse = state.fuses[pi];
    const pos = fuseCoords[pi] ?? { x: 140, y: 340 };
    const phasePowered = state.consumers.some((c) => !c.disabled && c.phaseIndex === pi && c.powered);

    if (Math.random() < dt * 8) {
      spawnSparks(state, pos.x, pos.y, 2, '#99dcff');
    }

    if (!phasePowered) {
      ev.progress = Math.min(1, ev.progress + dt / 1.5);
    } else if (fuse && fuse.status === 'ok') {
      fuse.stress = Math.min(0.98, fuse.stress + dt * 0.14);
    }

    if (ev.progress >= 1) {
      state.activeEvent = null;
      state.eventsCompleted += 1;
      if (fuse) fuse.stress = Math.max(0, fuse.stress - 0.55);
      state.events.eventSuccess = true;
      setStatus(
        state,
        tr(`ДУГА НА ${fuseLabel(pi)} ПОТУШЕНА · ПРОБКА СПАСЕНА`, `ARC ON ${fuseLabel(pi)} CLEARED · FUSE SAVED`),
        2.8
      );
      return;
    }

    if (ev.timeLeft <= 0) {
      state.activeEvent = null;
      state.events.eventFail = true;
      if (fuse && fuse.status === 'ok') {
        fuse.status = 'blown';
        fuse.stress = 0;
        state.fusesBlownCount += 1;
        state.events.fuseBlow = true;
        state.screenShake = Math.max(state.screenShake, 0.45);
        spawnSparks(state, pos.x, pos.y, 20, '#ffae42');
        setStatus(
          state,
          tr(`ПРОБОЙ ВЫБИЛ ${fuseLabel(pi)}! ТАП ВЫНУТЬ`, `ARC BLEW ${fuseLabel(pi)}! TAP TO PULL`),
          3.5
        );
      }
    }
  } else if (ev.kind === 'calm_window') {
    ev.progress = 1 - Math.max(0, ev.timeLeft / ev.duration);
    if (ev.timeLeft <= 0) {
      state.activeEvent = null;
      state.eventsCompleted += 1;
      state.events.eventSuccess = true;
      setStatus(
        state,
        tr('ОКНО ПРОДУВКИ ЗАКРЫТО · СЛЕДИ ЗА ПЕРЕГРУЗОМ!', 'PURGE WINDOW CLOSED · WATCH FUSE LOAD!'),
        2.6
      );
    }
  } else if (ev.kind === 'lamp_fail') {
    ev.progress = 1 - Math.max(0, ev.timeLeft / ev.duration);
    if (ev.timeLeft <= 0) {
      state.activeEvent = null;
      state.eventsCompleted += 1;
      state.events.eventSuccess = true;
      setStatus(
        state,
        tr('АВАРИЙНАЯ ЛАМПА КОРИДОРА ВНОВЬ ЗАЖГЛАСЬ', 'EMERGENCY CORRIDOR LAMP RESTORED'),
        2.5
      );
    }
  }
}

function stepTutorial(
  state: GameState,
  dt: number,
  fuseCoords: Array<{ x: number; y: number }>
): void {
  if (state.tutorialStep === 'none' || state.tutorialStep === 'done') return;

  state.tutorialTimer += dt;

  if (state.tutorialStep === 'flip_switch') {
    const anyOn = state.consumers.some((c) => !c.disabled && c.switchOn);
    if (anyOn && state.tutorialTimer >= 1.8) {
      state.boreholeDrift = -2.4;
      state.boreholeDriftTarget = -2.4;
      state.driftChangeTimer = 25;
      state.tutorialStep = 'tune_latr';
      state.tutorialTimer = 0;
      state.events.priorityPing = true;
      setStatus(
        state,
        tr('РАЦИЯ: ЧАСТОТА ПОПЛЫЛА! КРУТИ ЧЕРНЫЙ ДИСК ЛАТР К 50 Гц', 'RADIO: FREQ DRIFTING! DIAL THE LATR KNOB TO 50 Hz'),
        5.0
      );
    }
  } else if (state.tutorialStep === 'tune_latr') {
    if (state.inSync50Hz && state.tutorialTimer >= 1.2) {
      const f0 = state.fuses[0];
      if (f0.status !== 'blown') {
        f0.status = 'blown';
        f0.stress = 0;
        state.fusesBlownCount += 1;
        state.events.fuseBlow = true;
        state.screenShake = 0.35;
        const pos = fuseCoords[0] ?? { x: 52, y: 340 };
        spawnSparks(state, pos.x, pos.y, 16, '#ffae42');
      }
      state.tutorialStep = 'pull_fuse';
      state.tutorialTimer = 0;
      setStatus(
        state,
        tr('РАЦИЯ: ПРОБКУ Ф1 ВЫБИЛО! ТАП ПО ГНЕЗДУ Ф1 ВЫДЕРНУТЬ', 'RADIO: FUSE F1 BLEW! TAP SOCKET F1 TO PULL IT OUT'),
        5.0
      );
    }
  } else if (state.tutorialStep === 'pump_dynamo') {
    if (state.dynamoCharge >= 0.58) {
      state.blackoutTimer = 0;
      state.tutorialStep = 'silence_drop';
      state.tutorialTimer = 0;
      state.events.eventSuccess = true;
      setStatus(
        state,
        tr('РАЦИЯ: ОТЛИЧНЫЙ СВЕТ! СТОП... СЛЫШИШЬ? ГОТОВЬСЯ К ТИШИНЕ!', 'RADIO: GOOD BEAM! WAIT... HEAR THAT? GET READY!'),
        3.5
      );
    }
  } else if (state.tutorialStep === 'silence_drop') {
    if (!state.silenceActive && state.tutorialTimer >= 3.2) {
      // Ensure at least one switch is ON so silence doesn't instantly auto-pass on frame 0
      if (!state.consumers.some((c) => !c.disabled && c.switchOn)) {
        state.consumers[0].switchOn = true;
      }
      state.silenceActive = true;
      state.silenceDuration = 4.2;
      state.silenceTimer = 4.2;
      state.events.silenceStart = true;
      setStatus(
        state,
        tr('РАЦИЯ: ГУЛ ПРОПАЛ! ЖМИ КРАСНУЮ КНОПКУ «СБРОС НА ЗЕМЛЮ»!', 'RADIO: HUM STOPPED! HIT RED "GROUND DROP" NOW!'),
        4.0
      );
    }
  }
}

export function stepGame(
  state: GameState,
  dt: number,
  fuseCoords: Array<{ x: number; y: number }>
): void {
  // NOTE: state.events is intentionally NOT wiped here; main.ts clears it AFTER audio & haptics consume input + step events!

  state.arcFlashAlpha = Math.max(0, state.arcFlashAlpha - dt * 2.4);
  state.screenShake = Math.max(0, state.screenShake - dt * 2.2);

  for (let i = state.sparks.length - 1; i >= 0; i--) {
    const s = state.sparks[i];
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 320 * dt;
    if (s.life <= 0) state.sparks.splice(i, 1);
  }

  for (let i = state.smoke.length - 1; i >= 0; i--) {
    const sm = state.smoke[i];
    sm.life -= dt;
    sm.x += sm.vx * dt;
    sm.y += sm.vy * dt;
    sm.radius += 8 * dt;
    if (sm.life <= 0) state.smoke.splice(i, 1);
  }

  if (state.mode !== 'playing') return;

  const cfg = getActiveShiftConfig(state);
  const mods = state.endlessMods;

  const currentPlan = getPlanProgress(state);
  if (currentPlan >= 0.999 && !state.holdPhase) {
    state.holdPhase = true;
    setStatus(
      state,
      tr('ПЛАН 100% ВЫПОЛНЕН! ДЕРЖИ ЩИТ ДО 06:00 (ВРЕМЯ ×1.8)', '100% PLAN DONE! HOLD UNTIL 06:00 (CLOCK ×1.8)'),
      3.6
    );
  }
  const inActiveTutorial =
    state.tutorialStep !== 'none' && state.tutorialStep !== 'done';
  const blockingEvent = state.activeEvent && state.activeEvent.kind !== 'calm_window';
  const clockMult =
    state.holdPhase && !state.silenceActive && !blockingEvent ? 1.8 : 1.0;
  state.elapsed += dt * clockMult;
  const shiftProgress = Math.min(1, state.elapsed / state.shiftDuration);

  // Run guided Night 1 tutorial if active
  stepTutorial(state, dt, fuseCoords);

  if (state.statusMessageTimer > 0) {
    state.statusMessageTimer = Math.max(0, state.statusMessageTimer - dt);
  }
  if (state.whisperTimer > 0) {
    state.whisperTimer = Math.max(0, state.whisperTimer - dt);
  }
  if (state.knockCooldown > 0) {
    state.knockCooldown = Math.max(0, state.knockCooldown - dt);
  }
  if (state.dischargeCooldown > 0) {
    state.dischargeCooldown = Math.max(0, state.dischargeCooldown - dt);
  }
  if (state.blackoutTimer > 0) {
    state.blackoutTimer = Math.max(0, state.blackoutTimer - dt);
  }
  if (state.silenceCooldown > 0) {
    state.silenceCooldown = Math.max(0, state.silenceCooldown - dt);
  }
  if (state.phantomSilenceTimer > 0) {
    state.phantomSilenceTimer = Math.max(0, state.phantomSilenceTimer - dt);
  }
  if (state.phantomCooldown > 0) {
    state.phantomCooldown = Math.max(0, state.phantomCooldown - dt);
  }
  if (state.surgeWarningTimer > 0) {
    state.surgeWarningTimer = Math.max(0, state.surgeWarningTimer - dt);
  }
  for (const f of state.fuses) {
    if (f.lockTimer > 0) {
      f.lockTimer = Math.max(0, f.lockTimer - dt);
    }
  }

  state.dynamoCharge = Math.max(0, state.dynamoCharge - dt * 0.105 * mods.dynamoDrainMult);

  // Borehole frequency drift & voltage surges
  state.driftChangeTimer -= dt;
  if (state.driftChangeTimer <= 0) {
    const maxDrift = cfg.driftMax * mods.driftMult * (0.65 + shiftProgress * 0.35);
    state.boreholeDriftTarget = (Math.random() * 2 - 1) * maxDrift;
    state.driftChangeTimer = 6.0 + Math.random() * 5.5;
  }
  state.boreholeDrift += (state.boreholeDriftTarget - state.boreholeDrift) * Math.min(1, dt * 0.55);

  const serverOnline = state.consumers.some((c) => !c.disabled && c.id === 'server' && c.powered);
  if (
    !inActiveTutorial &&
    serverOnline &&
    state.surgeWarningTimer <= 0 &&
    state.nextWaveTime - state.elapsed <= 3.0 &&
    state.nextWaveTime - state.elapsed > 0.5
  ) {
    state.surgeWarningTimer = 3.2;
    state.events.priorityPing = true;
    setStatus(
      state,
      tr('СЕРВЕР: ЗАФИКСИРОВАН СКАЧОК В СКВАЖИНЕ (3с)!', 'SERVER: INCOMING BOREHOLE SURGE (3s)!'),
      2.6
    );
  }

  if (!inActiveTutorial && state.elapsed >= state.nextWaveTime) {
    state.waveCount += 1;
    state.surgeIntensity = Math.min(1, 0.72 + shiftProgress * 0.28);
    state.boreholeDriftTarget = (Math.random() > 0.5 ? 1 : -1) * Math.min(4.2, cfg.driftMax * 0.9);
    state.nextWaveTime = state.elapsed + cfg.surgeInterval + Math.random() * 10;
    setStatus(
      state,
      tr('СКАЧОК ВОЛЬТАЖА ИЗ СКВАЖИНЫ · БЕРЕГИ ПРОБКИ!', 'VOLTAGE SURGE FROM BOREHOLE · WATCH FUSES!'),
      3.2
    );
  }
  state.surgeIntensity = Math.max(0, state.surgeIntensity - dt * 0.065);

  // Frequency calculation
  const microJitter =
    (Math.sin(state.elapsed * 15) * 0.04 + Math.cos(state.elapsed * 23) * 0.03) *
    (1 + (state.anomaly / 100) * 1.8);
  const rawLoadEst = state.consumers.reduce(
    (acc, c) =>
      acc +
      (!c.disabled &&
      c.switchOn &&
      (state.fuses[c.phaseIndex].status === 'ok' || state.fuses[c.phaseIndex].status === 'jumper')
        ? c.loadAmps
        : 0),
    0
  );
  state.frequency = Math.max(
    45,
    Math.min(55, 50.0 + state.boreholeDrift + state.latrValue - rawLoadEst * 0.12 + microJitter)
  );
  const freqError = Math.abs(state.frequency - 50.0);
  state.inSync50Hz = freqError <= 1.05;
  if (freqError <= 0.55) {
    state.syncStreak = Math.min(8, state.syncStreak + dt);
  } else {
    state.syncStreak = Math.max(0, state.syncStreak - dt * 1.8);
  }
  const ideal50Hz = state.syncStreak >= 4.0;

  // Powered consumers & phase loads
  const phaseLoad = [0, 0, 0];
  let totalLoad = 0;
  let activeCount = 0;
  const syncQuotaMult = ideal50Hz
    ? 1.35 + mods.syncQuotaBonus
    : state.inSync50Hz
      ? 1.15 + mods.syncQuotaBonus
      : mods.offSyncQuotaMult;
  const anyHotJumper = state.fuses.some((f) => f.status === 'jumper' && f.heat > 0.4);
  const thermocoupleMult = mods.thermocouple && anyHotJumper ? 1.25 : 1.0;

  for (const c of state.consumers) {
    if (c.disabled) {
      c.switchOn = false;
      c.powered = false;
      continue;
    }
    const fuse = state.fuses[c.phaseIndex];
    const conductive = fuse.status === 'ok' || fuse.status === 'jumper';
    c.powered = c.switchOn && conductive;
    if (c.powered) {
      phaseLoad[c.phaseIndex] += c.loadAmps;
      totalLoad += c.loadAmps;
      activeCount += 1;
      const priorityMult = c.priorityTimer > 0 ? 1.35 : 1.0;
      const jumperBoost = fuse.status === 'jumper' && fuse.heat > 0.3 ? 1.4 : 1.0;
      c.quotaDone = Math.min(
        c.quotaTarget,
        c.quotaDone + dt * syncQuotaMult * priorityMult * jumperBoost * thermocoupleMult
      );
    }
    if (c.priorityTimer > 0) {
      c.priorityTimer = Math.max(0, c.priorityTimer - dt);
    }
  }

  // Stage 2 Physical Circuit Roles:
  // 1) PUMP drains groundwater (high waterLevel > 0.45 dampens fuses); COOLING cools hot jumpers!
  const pumpLine = state.consumers.find((c) => !c.disabled && c.id === 'pump');
  if (pumpLine && !inActiveTutorial) {
    if (pumpLine.powered) {
      state.waterLevel = Math.max(0, state.waterLevel - dt * 0.085);
    } else {
      state.waterLevel = Math.min(1, state.waterLevel + dt * 0.017);
    }
  }
  const coolingOnline = Boolean(pumpLine && pumpLine.powered && pumpLine.label === 'ОХЛАЖД.');
  const dampStressMult = state.waterLevel > 0.45 ? 1.25 : 1.0;

  // 2) VENT clears condensation fog from the 3 gauge dials (Night 2+ / Endless)
  const ventLine = state.consumers.find((c) => !c.disabled && c.id === 'vent');
  if (ventLine && !inActiveTutorial) {
    if (ventLine.powered) {
      state.fogLevel = Math.max(0, state.fogLevel - dt * 0.11);
    } else {
      state.fogLevel = Math.min(1, state.fogLevel + dt * 0.02);
    }
  } else {
    state.fogLevel = 0;
  }

  // 3) AIRLOCK electromagnetic seal halves sabotage frequency
  const airlockSealed = state.consumers.some((c) => !c.disabled && c.id === 'airlock' && c.powered);

  // Random events (paused during silenceActive so player isn't double-punished)
  if (!state.activeEvent && !state.silenceActive) {
    state.nextEventTimer -= dt;
    if (state.nextEventTimer <= 0 && state.elapsed < state.shiftDuration - 16) {
      spawnRandomEvent(state, shiftProgress);
      const span = Math.max(3, cfg.eventIntervalMax - cfg.eventIntervalMin);
      state.nextEventTimer = cfg.eventIntervalMin + Math.random() * span;
    }
  } else if (state.activeEvent && !state.silenceActive) {
    stepActiveEvent(state, dt, fuseCoords);
  }

  // Voltage (calm_window pins voltage safely to 220V!)
  const isCalmWindow = state.activeEvent?.kind === 'calm_window';
  const targetVoltage = isCalmWindow
    ? 220
    : 220 +
      state.surgeIntensity * 62 +
      freqError * 11 +
      Math.max(0, totalLoad - 2.2) * 14 +
      (state.anomaly > 58 ? Math.sin(state.elapsed * 25) * (state.anomaly - 58) * 0.25 : 0);
  state.voltage += (targetVoltage - state.voltage) * Math.min(1, dt * 4.2);
  state.voltage = Math.max(140, Math.min(300, state.voltage));

  // Fuse thermal stress & Copper jumper heat (zero stress during calm_window!)
  const overVoltageFactor = isCalmWindow ? 0 : Math.max(0, (state.voltage - 230) / 42);
  const freqStressFactor = isCalmWindow ? 0 : Math.max(0, (freqError - 0.95) / 2.2);
  const gridOverloadBonus = isCalmWindow ? 0 : activeCount >= 3 ? 0.048 * (activeCount - 2) : 0;

  for (let i = 0; i < state.fuses.length; i++) {
    const f = state.fuses[i];
    const load = phaseLoad[i];
    const pos = fuseCoords[i] ?? { x: 140, y: 340 };

    if (f.status === 'ok') {
      if (load > 0 && !isCalmWindow && !inActiveTutorial) {
        const phaseOverload = Math.max(0, load - 1.12) * 0.14;
        const rawRate =
          (overVoltageFactor * 0.2 + freqStressFactor * 0.15 + phaseOverload + gridOverloadBonus) *
          cfg.fuseStressMult *
          mods.fuseStressMult *
          dampStressMult *
          (0.65 + load * 0.45);

        if (rawRate > 0.015) {
          f.stress = Math.min(1, f.stress + rawRate * dt);
          if (f.stress > 0.72 && Math.random() < dt * 3.5) {
            spawnSparks(state, pos.x, pos.y, 1, '#ff9d47');
          }
        } else {
          const shuntCool = mods.latrShunt && state.inSync50Hz ? 2.0 : 1.0;
          f.stress = Math.max(
            0,
            f.stress - dt * shuntCool * (ideal50Hz ? 0.14 : state.inSync50Hz ? 0.075 : 0.04)
          );
        }
      } else {
        const shuntCool = mods.latrShunt && state.inSync50Hz ? 1.6 : 1.0;
        f.stress = Math.max(0, f.stress - dt * shuntCool * (isCalmWindow ? 0.22 : 0.14));
      }

      // Roguelite module: AP-50 Auto-Breaker trips heaviest switch on phase at 92% stress
      if (mods.autoBreaker && f.stress >= 0.92) {
        const onPhase = state.consumers
          .filter((c) => !c.disabled && c.phaseIndex === i && c.switchOn)
          .sort((a, b) => b.loadAmps - a.loadAmps);
        if (onPhase.length > 0) {
          onPhase[0].switchOn = false;
          f.stress = 0.62;
          state.events.sabotageFlip = true;
          setStatus(
            state,
            tr(`АП-50: ОТСЕК «${consumerLabel(onPhase[0].id, onPhase[0].label)}» НА ${fuseLabel(i)}`, `AP-50: TRIPPED "${consumerLabel(onPhase[0].id, onPhase[0].label)}" ON ${fuseLabel(i)}`),
            2.4
          );
        }
      }

      if (f.stress >= 1) {
        f.status = 'blown';
        f.stress = 0;
        state.fusesBlownCount += 1;
        state.events.fuseBlow = true;
        state.screenShake = Math.max(state.screenShake, 0.48);
        spawnSparks(state, pos.x, pos.y, 18, '#ffae42');
        const fl = fuseLabel(i);
        if (mods.sacrificialFuse) {
          state.anomaly = Math.max(6, state.anomaly - 22);
          state.dynamoCharge = Math.min(1, state.dynamoCharge + 0.25);
          setStatus(
            state,
            tr(`ЖЕРТВЕННАЯ ${fl}: -22% ШУМ И +25% ФОНАРЬ!`, `SACRIFICIAL ${fl}: -22% NOISE & +25% LIGHT!`),
            3.4
          );
        } else {
          setStatus(
            state,
            tr(`ВЫБИЛО ПРОБКУ ${fl}! ВЫДЕРНИ И ЗАМЕНИ`, `FUSE ${fl} BLEW! PULL & REPLACE`),
            3.4
          );
        }
      }
    } else if (f.status === 'blown') {
      f.smokeTimer -= dt;
      if (f.smokeTimer <= 0) {
        spawnSmoke(state, pos.x, pos.y - 10);
        f.smokeTimer = 0.22 + Math.random() * 0.15;
      }
    } else if (f.status === 'jumper') {
      if (load > 0) {
        const coolingMult = coolingOnline ? 0.65 : 1.0;
        const heatRate =
          (0.062 * load + overVoltageFactor * 0.08 + freqStressFactor * 0.055) *
          (0.85 + cfg.fuseStressMult * 0.15) *
          mods.jumperHeatMult *
          coolingMult;
        f.heat = Math.min(1, f.heat + heatRate * dt);
        if (f.heat > 0.52) {
          f.smokeTimer -= dt;
          if (f.smokeTimer <= 0) {
            spawnSmoke(state, pos.x, pos.y - 8);
            f.smokeTimer = 0.18;
          }
        }
        if (f.heat >= 1) {
          // Stage 2: Thermal Blowout instead of instant Game Over!
          f.status = 'empty';
          f.heat = 0;
          f.stress = 0;
          f.lockTimer = 10.0;
          for (const c of state.consumers) {
            if (c.phaseIndex === i) c.switchOn = false;
          }
          state.integrity -= 1;
          state.glassCracks = Math.min(2, 3 - state.integrity);
          state.screenShake = 0.95;
          state.arcFlashAlpha = 0.65;
          state.events.jumperBlowout = true;
          spawnSparks(state, pos.x, pos.y, 35, '#ff4d2e');
          if (state.integrity <= 0) {
            triggerGameOver(
              state,
              tr('ВОЗГОРАНИЕ ЩИТКА', 'CABINET FIRE'),
              tr(
                `Медный жучок на ${fuseLabel(i)} прожег изоляцию и добил щитовую.`,
                `The copper jumper on ${fuseLabel(i)} melted through and destroyed the cabinet.`
              )
            );
            return;
          } else {
            setStatus(
              state,
              tr(`ПРОБОЙ ЖУЧКА ${fuseLabel(i)}! -1 ЗАЩИТА · КЗ 10с`, `JUMPER BLOWOUT ${fuseLabel(i)}! -1 SHIELD · LOCK 10s`),
              3.8
            );
          }
        }
      } else {
        f.heat = Math.max(0, f.heat - dt * (coolingOnline ? 0.22 : 0.13));
      }
    }
  }

  // Horror audio/ticker flavor when anomaly is high
  if (state.anomaly >= 66 && !state.silenceActive) {
    if (state.whisperTimer <= 0 && Math.random() < dt * 0.085) {
      const list = getLanguage() === 'en' ? WHISPERS_EN : WHISPERS_RU;
      state.whisperText = list[Math.floor(Math.random() * list.length)];
      state.whisperTimer = 1.6;
    }
    if (state.knockCooldown <= 0 && Math.random() < dt * 0.12) {
      state.events.doorKnock = true;
      state.events.doorKnockPan = Math.random() > 0.5 ? 0.85 : -0.85;
      state.knockCooldown = 24 + Math.random() * 15;
    }
  }

  // Stage 2 Diegetic Horror: Phantom Silence (brief 0.65s false hum cut on Night 3+ / Endless 2+)
  const phantomAllowed =
    !inActiveTutorial &&
    ((state.runMode === 'campaign' && state.night >= 3) ||
      (state.runMode === 'endless' && state.night >= 2));
  if (
    phantomAllowed &&
    !state.silenceActive &&
    state.phantomSilenceTimer <= 0 &&
    state.phantomCooldown <= 0 &&
    state.anomaly >= 54 &&
    state.anomaly < 83 &&
    Math.random() < dt * 0.08
  ) {
    state.phantomSilenceTimer = 0.65;
    state.phantomCooldown = 28 + Math.random() * 18;
    state.events.phantomSilence = true;
    state.events.doorKnock = true;
    state.events.doorKnockPan = Math.random() > 0.5 ? 0.85 : -0.85;
  }

  // Anomaly AI
  if (!state.silenceActive) {
    const beamBright = state.dynamoCharge >= 0.55;
    const beamOverdrive = state.dynamoCharge >= 0.78;
    const lightDeterrent = beamBright ? 0.85 : 1.0;
    const loadAttraction = totalLoad * (0.95 + shiftProgress * 0.5) * cfg.anomalyRateMult * mods.anomalyRateMult;
    const freqAttraction = freqError > 1.3 ? (freqError - 1.3) * 1.05 : 0;
    const baseCreep = (0.34 + shiftProgress * 0.45) * cfg.anomalyRateMult * mods.anomalyRateMult;
    const commBeacon = state.consumers.some((c) => !c.disabled && c.powered && c.label === 'СВЯЗЬ')
      ? 0.72
      : 0;
    const shuntDrain = mods.latrShunt && state.inSync50Hz ? 1.1 : 0;

    if (activeCount === 0) {
      state.anomaly = Math.max(4, state.anomaly - dt * (beamBright ? 3.2 : 2.2));
    } else {
      state.anomaly = Math.max(
        4,
        Math.min(
          100,
          state.anomaly +
            ((baseCreep + loadAttraction + freqAttraction + commBeacon) * lightDeterrent - shuntDrain) * dt
        )
      );
    }

    if (state.anomaly >= 86 && state.silenceCooldown <= 0) {
      state.silenceActive = true;
      state.silenceDuration =
        Math.max(1.4, cfg.silenceWindow - shiftProgress * 0.22) + mods.silenceWindowBonus;
      state.silenceTimer = state.silenceDuration;
      state.events.silenceStart = true;
      // Diegetic horror: explicit text hint ONLY on Night 1 Campaign! Night 2+ & Endless rely on audio + dark atmosphere!
      if (state.runMode === 'campaign' && state.night === 1) {
        setStatus(
          state,
          tr('ТИШИНА... ОБЕСТОЧЬ ЩИТ ИЛИ ЖМИ «СБРОС НА ЗЕМЛЮ»!', 'SILENCE... CUT POWER OR HIT "GROUND DROP"!'),
          2.4
        );
      }
    }

    if (cfg.sabotageEnabled && state.anomaly >= 62 && !beamOverdrive) {
      state.sabotageTimer -= airlockSealed ? dt * 0.5 : dt;
      if (state.sabotageTimer <= 0) {
        state.sabotageTimer = 5.5 + Math.random() * 4.5;
        const onConsumers = state.consumers.filter((c) => !c.disabled && c.switchOn);
        if (onConsumers.length > 0 && Math.random() < 0.75) {
          const target = onConsumers[Math.floor(Math.random() * onConsumers.length)];
          target.switchOn = false;
          state.events.sabotageFlip = true;
          state.screenShake = Math.max(state.screenShake, 0.25);
          const cname = consumerLabel(target.id, target.label);
          setStatus(
            state,
            tr(`САБОТАЖ: ТУМБЛЕР «${cname}» ОТЩЕЛКНУЛСЯ САМ`, `SABOTAGE: "${cname}" SWITCH TRIPPED`),
            2.4
          );
        }
      }
    }
  } else {
    state.silenceTimer -= dt;
    if (activeCount === 0) {
      state.silenceActive = false;
      state.silenceTimer = 0;
      state.silenceCooldown = 32;
      state.anomaly = Math.max(22, state.anomaly - 36);
      state.events.silenceSurvive = true;
      if (state.tutorialStep === 'silence_drop') {
        finishTutorialCleanup(state);
      }
      setStatus(
        state,
        tr('ПРОШЛО МИМО · ЩИТ ОБЕСТОЧЕН ВОВРЕМЯ', 'IT PASSED · PANEL CUT IN TIME'),
        2.8
      );
    } else if (state.silenceTimer <= 0) {
      state.silenceActive = false;
      state.silenceTimer = 0;
      state.silenceCooldown = 30;
      state.integrity -= 1;
      state.glassCracks = Math.min(2, 3 - state.integrity);
      state.anomaly = Math.max(36, state.anomaly - 34);
      state.screenShake = 1.0;
      state.arcFlashAlpha = 0.75;
      state.events.anomalyStrike = true;

      if (state.tutorialStep === 'silence_drop') {
        finishTutorialCleanup(state);
      }

      const okFuses = state.fuses.filter((f) => f.status === 'ok');
      if (okFuses.length > 0) {
        const victim = okFuses[Math.floor(Math.random() * okFuses.length)];
        victim.status = 'blown';
        victim.stress = 0;
        state.fusesBlownCount += 1;
        const pos = fuseCoords[victim.id] ?? { x: 195, y: 390 };
        spawnSparks(state, pos.x, pos.y, 24, '#ff7755');
      }

      if (state.integrity <= 0) {
        triggerGameOver(
          state,
          tr('ПРОРЫВ АНОМАЛИИ', 'ANOMALY BREACH'),
          tr(
            'Электромагнитная сущность вошла в щит. Узел-7 ушел в полный блэкаут.',
            'The electromagnetic entity entered the cabinet. Node-7 went into total blackout.'
          )
        );
        return;
      } else {
        setStatus(
          state,
          tr(`УДАР ПО ЩИТУ! ЗАЩИТА КОНТУРА: ${state.integrity}/3`, `PANEL HIT! INTEGRITY: ${state.integrity}/3`),
          3.4
        );
      }
    }
  }

  // Corridor light
  if (state.blackoutTimer > 0 || state.activeEvent?.kind === 'lamp_fail') {
    state.corridorLight = 0.02;
  } else if (state.activeEvent?.kind === 'lurker') {
    state.corridorLight = 0.09;
  } else {
    const starve = Math.max(0.05, 0.72 - (state.anomaly / 100) * 0.85 * cfg.lampStarveMult);
    const flicker = state.anomaly > 38 ? (Math.sin(state.elapsed * 37) > 0.7 ? -0.15 : 0) : 0;
    state.corridorLight = Math.max(0.04, Math.min(0.75, starve + flicker));
  }

  const targetRefl = state.anomaly > 62 ? Math.min(0.65, ((state.anomaly - 62) / 38) * 0.65) : 0;
  state.reflectionAlpha += (targetRefl - state.reflectionAlpha) * Math.min(1, dt * 3);

  // Shift ends at 06:00 (need >= 85% plan)
  const plan = getPlanProgress(state);
  if (state.elapsed >= state.shiftDuration) {
    if (plan >= 0.85) {
      state.events.victory = true;
      if (state.runMode === 'endless') {
        state.supplyChoices = rollSupplyChoices(state);
        state.mode = 'supply_box';
      } else {
        state.mode = 'victory';
      }
    } else {
      triggerGameOver(
        state,
        tr('СМЕНА ПРОВАЛЕНА', 'SHIFT FAILED'),
        tr(
          `К 06:00 выполнено только ${Math.round(plan * 100)}% плана (нужно 85%). Подземные узлы встали.`,
          `Only ${Math.round(plan * 100)}% of the power plan met by 06:00 (85% required). Station systems failed.`
        )
      );
    }
  }
}
