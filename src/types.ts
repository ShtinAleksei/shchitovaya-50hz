export type ScreenMode =
  | 'menu'
  | 'howto'
  | 'settings'
  | 'paused'
  | 'dev_select'
  | 'playing'
  | 'victory'
  | 'gameover';

export type LatrSensitivityLevel = 'low' | 'normal' | 'high';

export interface UserSettings {
  masterVolume: number; // 0..1
  humVolume: number; // 0..1
  hapticsEnabled: boolean;
  latrSensitivity: LatrSensitivityLevel;
  screenShakeEnabled: boolean;
}

export type FuseStatus = 'ok' | 'blown' | 'empty' | 'jumper';

export type RandomEventKind =
  | 'lurker'
  | 'resonance'
  | 'supply_request'
  | 'arc_fault'
  | 'lamp_fail';

export interface ActiveRandomEvent {
  kind: RandomEventKind;
  title: string;
  hint: string;
  timeLeft: number;
  duration: number;
  progress: number; // 0..1 completion progress
  targetPhase?: number; // for arc_fault
  targetConsumer?: number; // for supply_request
}

export interface FuseSocket {
  id: number; // 0, 1, 2 (Фаза A, B, C)
  label: string;
  status: FuseStatus;
  stress: number; // 0..1 -> blows at 1 for normal fuse
  heat: number; // 0..1 -> fire at 1 for copper jumper
  smokeTimer: number;
}

export interface ConsumerLine {
  id: string;
  label: string;
  shortLabel: string;
  phaseIndex: number; // 0, 1, or 2
  switchOn: boolean;
  powered: boolean; // switchOn && fuse conductive
  disabled: boolean; // locked on Night 1 (e.g. 4th circuit)
  loadAmps: number; // relative load weight
  quotaTarget: number; // seconds needed
  quotaDone: number; // seconds accumulated
  priorityTimer: number; // > 0 when station urgently requests this line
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
  gameOver: boolean;
  victory: boolean;
}

export interface GameState {
  mode: ScreenMode;
  night: number; // 1..7
  holdPhase: boolean; // true when 100% plan reached before 06:00 (clock speeds up 1.8x to 06:00)
  shiftDuration: number;
  elapsed: number;

  // Electrical readings
  voltage: number; // nominal ~220V (range 140..300)
  frequency: number; // nominal 50.0 Hz (range 45..55)
  inSync50Hz: boolean;
  boreholeDrift: number;
  boreholeDriftTarget: number;
  driftChangeTimer: number;
  latrValue: number; // -4.5 .. +4.5 Hz correction controlled by player

  // Surge / Wave state
  surgeIntensity: number; // 0..1
  nextWaveTime: number;
  waveCount: number;

  // Random events
  activeEvent: ActiveRandomEvent | null;
  nextEventTimer: number;
  lastEventKind: RandomEventKind | null;
  eventsCompleted: number;

  // Anomaly & Horror
  anomaly: number; // 0..100
  integrity: number; // 0..3 hits before total breach
  silenceActive: boolean;
  silenceTimer: number;
  silenceDuration: number;
  silenceCooldown: number;
  sabotageTimer: number;
  reflectionAlpha: number;

  // Corridor & Lighting
  corridorLight: number; // 0..1
  blackoutTimer: number; // > 0 after ground discharge
  dynamoCharge: number; // 0..1 flashlight energy
  arcFlashAlpha: number; // 0..1 blinding white-blue discharge flash
  screenShake: number; // 0..1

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
