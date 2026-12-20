export type Language = 'ru' | 'en';

export type ScreenMode =
  | 'menu'
  | 'howto'
  | 'settings'
  | 'paused'
  | 'dev_select'
  | 'playing'
  | 'supply_box'
  | 'victory'
  | 'gameover';

export type RunMode = 'campaign' | 'endless';

export type LatrSensitivityLevel = 'low' | 'normal' | 'high';

export interface UserSettings {
  masterVolume: number; // 0..1
  humVolume: number; // 0..1
  hapticsEnabled: boolean;
  latrSensitivity: LatrSensitivityLevel;
  screenShakeEnabled: boolean;
  language: Language;
}

export type FuseStatus = 'ok' | 'blown' | 'empty' | 'jumper';

export type RandomEventKind =
  | 'lurker'
  | 'resonance'
  | 'supply_request'
  | 'arc_fault'
  | 'lamp_fail'
  | 'calm_window';

export type UpgradeId =
  | 'ceramic_fuses'
  | 'spare_pack'
  | 'capacitor_bank'
  | 'super_dynamo'
  | 'thick_copper'
  | 'silence_buffer'
  | 'grid_stabilizer'
  | 'hull_repair'
  | 'auto_breaker'
  | 'thermocouple'
  | 'stealth_coil'
  | 'sacrificial_fuse'
  | 'latr_shunt';

export interface EndlessModifiers {
  fuseStressMult: number;
  dischargeCooldownBonus: number;
  dynamoChargeMult: number;
  dynamoDrainMult: number;
  jumperHeatMult: number;
  silenceWindowBonus: number;
  syncQuotaBonus: number;
  maxSpareFuses: number;
  // Stage 2 synergy flags & trade-offs
  autoBreaker: boolean;
  thermocouple: boolean;
  sacrificialFuse: boolean;
  latrShunt: boolean;
  anomalyRateMult: number;
  driftMult: number;
  offSyncQuotaMult: number;
}

export interface ActiveRandomEvent {
  kind: RandomEventKind;
  title: string;
  hint: string;
  timeLeft: number;
  duration: number;
  progress: number;
  targetPhase?: number;
  targetConsumer?: number;
}

export interface FuseSocket {
  id: number;
  label: string;
  status: FuseStatus;
  stress: number;
  heat: number;
  smokeTimer: number;
  lockTimer: number; // Thermal lockout after jumper blowout (seconds)
}

export interface ConsumerLine {
  id: string;
  label: string;
  shortLabel: string;
  phaseIndex: number;
  switchOn: boolean;
  powered: boolean;
  disabled: boolean;
  loadAmps: number;
  quotaTarget: number;
  quotaDone: number;
  priorityTimer: number;
}

export interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface SmokeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  radius: number;
}

export type TutorialStep =
  | 'none'
  | 'flip_switch'
  | 'tune_latr'
  | 'pull_fuse'
  | 'insert_fuse'
  | 'pump_dynamo'
  | 'silence_drop'
  | 'done';

export interface GameEvents {
  switchFlip: boolean;
  fusePull: boolean;
  fuseInsert: boolean;
  jumperInstall: boolean;
  fuseBlow: boolean;
  groundDischarge: boolean;
  dynamoPump: boolean;
  silenceStart: boolean;
  silenceSurvive: boolean;
  anomalyStrike: boolean;
  sabotageFlip: boolean;
  latrTick: boolean;
  priorityPing: boolean;
  eventStart: boolean;
  eventSuccess: boolean;
  eventFail: boolean;
  doorKnock: boolean;
  doorKnockPan: number; // -1 left .. +1 right
  phantomSilence: boolean;
  jumperBlowout: boolean;
  gameOver: boolean;
  victory: boolean;
}

export interface GameState {
  mode: ScreenMode;
  runMode: RunMode;
  night: number; // Campaign 1..7 or Endless shift 1..N
  holdPhase: boolean;
  shiftDuration: number;
  elapsed: number;

  // Endless roguelike state
  endlessMods: EndlessModifiers;
  supplyChoices: UpgradeId[];
  appliedUpgrades: UpgradeId[];

  // Interactive Night 1 tutorial
  tutorialStep: TutorialStep;
  tutorialTimer: number;

  // Electrical readings
  voltage: number;
  frequency: number;
  inSync50Hz: boolean;
  syncStreak: number; // seconds held in 49.5..50.5 Hz -> >= 4s = IDEAL 50.0 Hz!
  boreholeDrift: number;
  boreholeDriftTarget: number;
  driftChangeTimer: number;
  latrValue: number;

  // Surge / Wave state
  surgeIntensity: number;
  nextWaveTime: number;
  waveCount: number;

  // Random events
  activeEvent: ActiveRandomEvent | null;
  nextEventTimer: number;
  lastEventKind: RandomEventKind | null;
  eventsCompleted: number;

  // Anomaly & Horror
  anomaly: number;
  integrity: number;
  glassCracks: number; // 0, 1, 2 visual cracks on gauges after strikes
  whisperText: string;
  whisperTimer: number;
  knockCooldown: number;
  silenceActive: boolean;
  silenceTimer: number;
  silenceDuration: number;
  silenceCooldown: number;
  phantomSilenceTimer: number; // Brief 0.65s false hum cut on Night 3+
  phantomCooldown: number;
  sabotageTimer: number;
  reflectionAlpha: number;

  // Stage 2 Physical Circuit Hazards
  waterLevel: number; // 0..1 rises when PUMP is off; dampens fuses above 0.45
  fogLevel: number; // 0..1 condensation on gauge glass when VENT is off
  surgeWarningTimer: number; // >0 when SERVER/COMMS detects incoming voltage surge

  // Corridor & Lighting
  corridorLight: number;
  blackoutTimer: number;
  dynamoCharge: number;
  arcFlashAlpha: number;
  screenShake: number;

  // Ground discharge button
  dischargeCooldown: number;
  dischargeMaxCooldown: number;

  // Panel hardware
  fuses: FuseSocket[];
  consumers: ConsumerLine[];
  spareFuses: number;
  fusesBlownCount: number;

  // Messages / Logs
  statusMessage: string;
  statusMessageTimer: number;
  failReason: string;
  failTitle: string;

  // Visual particles
  sparks: SparkParticle[];
  smoke: SmokeParticle[];

  // Per-frame events for audio & haptics
  events: GameEvents;
}
