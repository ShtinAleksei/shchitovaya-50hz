import { getLanguage } from './i18n';
import type { RandomEventKind } from './types';

/**
 * Управляется переменной сборки VITE_DEV_LEVEL_SELECT=true:
 * - Shchitovaya-50Hz-debug.apk собирается с DEV-кнопкой выбора ночей (1–7)
 * - Shchitovaya-50Hz.apk и GitHub Pages собираются чистыми (false)
 */
export const ENABLE_DEV_LEVEL_SELECT =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_DEV_LEVEL_SELECT === 'true';

export interface NightConsumerPreset {
  id: string;
  label: string;
  shortLabel: string;
  phaseIndex: number;
  loadAmps: number;
  quotaTarget: number;
  disabled?: boolean;
}

export interface NightConfig {
  night: number;
  title: string;
  titleEn: string;
  subtitle: string;
  subtitleEn: string;
  shiftDuration: number;
  spareFuses: number;
  consumers: NightConsumerPreset[];
  allowedEvents: RandomEventKind[];
  eventIntervalMin: number;
  eventIntervalMax: number;
  surgeInterval: number;
  driftMax: number;
  anomalyRateMult: number;
  fuseStressMult: number;
  sabotageEnabled: boolean;
  silenceWindow: number;
  lampStarveMult: number;
  radioTitle: string;
  radioTitleEn: string;
  radioLog: string[];
  radioLogEn: string[];
}

export const NIGHTS: NightConfig[] = [
  {
    night: 1,
    title: 'ВВОД В СМЕНУ',
    titleEn: 'FIRST WATCH',
    subtitle: '3 контура · базовая нагрузка · знакомство со щитом',
    subtitleEn: '3 circuits · basic load · panel onboarding',
    shiftDuration: 240,
    spareFuses: 5,
    consumers: [
      { id: 'pump', label: 'НАСОС', shortLabel: 'НАСОС', phaseIndex: 0, loadAmps: 1.05, quotaTarget: 115 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 0.95, quotaTarget: 100 },
      { id: 'vent', label: 'РЕЗЕРВ', shortLabel: 'ОТКЛ.', phaseIndex: 1, loadAmps: 0, quotaTarget: 0, disabled: true },
      { id: 'server', label: 'СЕРВЕР', shortLabel: 'СЕРВЕР', phaseIndex: 2, loadAmps: 1.15, quotaTarget: 110 }
    ],
    allowedEvents: ['lurker', 'resonance', 'supply_request', 'calm_window'],
    eventIntervalMin: 20,
    eventIntervalMax: 28,
    surgeInterval: 34,
    driftMax: 2.3,
    anomalyRateMult: 0.9,
    fuseStressMult: 1.0,
    sabotageEnabled: false,
    silenceWindow: 2.15,
    lampStarveMult: 0.85,
    radioTitle: 'РАДИОПЕРЕХВАТ #01 · ГОРИЗОНТ -1140м',
    radioTitleEn: 'RADIO INTERCEPT #01 · LEVEL -1140m',
    radioLog: [
      '«...на отметке 04:12 частота в шахте',
      'синхронизировалась с биением в кабеле.',
      'Оно не ломает щит – оно ищет, кто',
      'держит рубильник. Смена 2: подключи',
      'четвертый контур вентиляции.»'
    ],
    radioLogEn: [
      '"...at 04:12 the shaft frequency',
      'locked onto the pulse in the cable.',
      'It is not breaking the panel—it is',
      'looking for who holds the switch.',
      'Shift 2: bring Ventilation online."'
    ]
  },
  {
    night: 2,
    title: 'ВЕНТИЛЯЦИЯ',
    titleEn: 'VENTILATION',
    subtitle: '+4-й контур на Фазе B · пробои фаз и перегруз Ф2',
    subtitleEn: '+4th circuit on Phase B · arc faults & F2 overload',
    shiftDuration: 250,
    spareFuses: 5,
    consumers: [
      { id: 'pump', label: 'НАСОС', shortLabel: 'НАСОС', phaseIndex: 0, loadAmps: 1.05, quotaTarget: 105 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 0.95, quotaTarget: 85 },
      { id: 'vent', label: 'ВЕНТИЛ.', shortLabel: 'ВЕНТ.', phaseIndex: 1, loadAmps: 0.9, quotaTarget: 90 },
      { id: 'server', label: 'СЕРВЕР', shortLabel: 'СЕРВЕР', phaseIndex: 2, loadAmps: 1.15, quotaTarget: 100 }
    ],
    allowedEvents: ['lurker', 'resonance', 'supply_request', 'arc_fault', 'calm_window'],
    eventIntervalMin: 18,
    eventIntervalMax: 26,
    surgeInterval: 32,
    driftMax: 2.6,
    anomalyRateMult: 1.0,
    fuseStressMult: 1.15,
    sabotageEnabled: false,
    silenceWindow: 2.0,
    lampStarveMult: 1.0,
    radioTitle: 'РАДИОПЕРЕХВАТ #02 · ШАХТА ВЕНТИЛЯЦИИ',
    radioTitleEn: 'RADIO INTERCEPT #02 · VENT SHAFT',
    radioLog: [
      '«...воздух из ствола пахнет озоном',
      'и мокрым железом. Пробка Ф2 не тянет',
      'шлюз и вентиляцию сразу на скачке.',
      'Завтра лампа в коридоре начнет',
      'садиться – держи динамо под рукой.»'
    ],
    radioLogEn: [
      '"...air from the shaft smells of ozone',
      'and wet iron. Fuse F2 cannot hold',
      'Airlock and Vent together in a surge.',
      'Tomorrow the hallway lamp will starve',
      '—keep the dynamo close."'
    ]
  },
  {
    night: 3,
    title: 'ГОЛОДАЮЩИЙ СВЕТ',
    titleEn: 'STARVING LIGHT',
    subtitle: 'Частая темнота · Тень в щели · саботаж тумблеров',
    subtitleEn: 'Frequent darkness · corridor shadow · switch sabotage',
    shiftDuration: 260,
    spareFuses: 5,
    consumers: [
      { id: 'pump', label: 'НАСОС', shortLabel: 'НАСОС', phaseIndex: 0, loadAmps: 1.1, quotaTarget: 105 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 0.95, quotaTarget: 88 },
      { id: 'vent', label: 'ВЕНТИЛ.', shortLabel: 'ВЕНТ.', phaseIndex: 1, loadAmps: 0.9, quotaTarget: 90 },
      { id: 'server', label: 'СЕРВЕР', shortLabel: 'СЕРВЕР', phaseIndex: 2, loadAmps: 1.2, quotaTarget: 100 }
    ],
    allowedEvents: ['lurker', 'lamp_fail', 'arc_fault', 'supply_request', 'resonance', 'calm_window'],
    eventIntervalMin: 16,
    eventIntervalMax: 23,
    surgeInterval: 30,
    driftMax: 2.8,
    anomalyRateMult: 1.1,
    fuseStressMult: 1.2,
    sabotageEnabled: true,
    silenceWindow: 1.9,
    lampStarveMult: 1.35,
    radioTitle: 'РАДИОПЕРЕХВАТ #03 · КОРИДОР Б-4',
    radioTitleEn: 'RADIO INTERCEPT #03 · CORRIDOR B-4',
    radioLog: [
      '«...лампа не сгорела, она просто',
      'остывает до красной нити, когда оно',
      'подходит к двери. Тумблеры отщелкивает',
      'само – не верь памяти, проверяй лампы',
      'при свете динамо-фонаря.»'
    ],
    radioLogEn: [
      '"...the bulb did not burn out—it cools',
      'to a red ember whenever it approaches.',
      'Switches trip on their own now.',
      'Trust the pilot lamps, not your memory,',
      'under the dynamo beam."'
    ]
  },
  {
    night: 4,
    title: 'РЕЗОНАНС СКВАЖИНЫ',
    titleEn: 'BOREHOLE RESONANCE',
    subtitle: 'Сильный дрейф 50 Гц · 4 пробки · риск с «жучком»',
    subtitleEn: 'Heavy 50 Hz drift · 4 fuses · copper jumper risk',
    shiftDuration: 270,
    spareFuses: 4,
    consumers: [
      { id: 'pump', label: 'НАСОС', shortLabel: 'НАСОС', phaseIndex: 0, loadAmps: 1.15, quotaTarget: 105 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 1.0, quotaTarget: 88 },
      { id: 'vent', label: 'ВЕНТИЛ.', shortLabel: 'ВЕНТ.', phaseIndex: 1, loadAmps: 0.95, quotaTarget: 90 },
      { id: 'server', label: 'СЕРВЕР', shortLabel: 'СЕРВЕР', phaseIndex: 2, loadAmps: 1.25, quotaTarget: 100 }
    ],
    allowedEvents: ['resonance', 'arc_fault', 'lurker', 'supply_request', 'lamp_fail', 'calm_window'],
    eventIntervalMin: 15,
    eventIntervalMax: 21,
    surgeInterval: 25,
    driftMax: 3.6,
    anomalyRateMult: 1.15,
    fuseStressMult: 1.35,
    sabotageEnabled: true,
    silenceWindow: 1.85,
    lampStarveMult: 1.15,
    radioTitle: 'РАДИОПЕРЕХВАТ #04 · ГЛУБИНА -12200м',
    radioTitleEn: 'RADIO INTERCEPT #04 · DEPTH -12200m',
    radioLog: [
      '«...буровая колонна гудит ровно на',
      '47 герцах, тащит за собой всю сеть.',
      'Керамических пробок на складе почти',
      'нет – на крайний случай крути медный',
      'жучок, но не дай ему зажечь щит.»'
    ],
    radioLogEn: [
      '"...the drill column hums at 47 Hz,',
      'dragging the whole grid off-phase.',
      'Ceramic fuses are running low—twist a',
      'copper jumper if you must, just do not',
      'let it ignite the cabinet."'
    ]
  },
  {
    night: 5,
    title: 'СВЯЗЬ С ПОВЕРХНОСТЬЮ',
    titleEn: 'SURFACE COMMS',
    subtitle: 'Контур СВЯЗЬ притягивает аномалию как радиомаяк',
    subtitleEn: 'COMMS circuit draws anomaly like a radio beacon',
    shiftDuration: 280,
    spareFuses: 4,
    consumers: [
      { id: 'pump', label: 'НАСОС', shortLabel: 'НАСОС', phaseIndex: 0, loadAmps: 1.15, quotaTarget: 105 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 1.0, quotaTarget: 88 },
      { id: 'vent', label: 'ВЕНТИЛ.', shortLabel: 'ВЕНТ.', phaseIndex: 1, loadAmps: 0.95, quotaTarget: 90 },
      { id: 'server', label: 'СВЯЗЬ', shortLabel: 'СВЯЗЬ', phaseIndex: 2, loadAmps: 1.4, quotaTarget: 108 }
    ],
    allowedEvents: ['lurker', 'resonance', 'arc_fault', 'supply_request', 'lamp_fail', 'calm_window'],
    eventIntervalMin: 14,
    eventIntervalMax: 20,
    surgeInterval: 24,
    driftMax: 3.7,
    anomalyRateMult: 1.28,
    fuseStressMult: 1.4,
    sabotageEnabled: true,
    silenceWindow: 1.75,
    lampStarveMult: 1.25,
    radioTitle: 'РАДИОПЕРЕХВАТ #05 · ПОВЕРХНОСТЬ',
    radioTitleEn: 'RADIO INTERCEPT #05 · SURFACE LINK',
    radioLog: [
      '«...передатчик пробил толщу породы!',
      'Сверху ответили, но сигнал шел с',
      'задержкой и нашим же голосом.',
      'Скважина греется – завтра придется',
      'держать контур охлаждения.»'
    ],
    radioLogEn: [
      '"...the transmitter punched through the',
      'bedrock! Surface replied, delayed, in',
      'our own voice. The borehole is heating',
      'up—tomorrow you must run the Cooling',
      'circuit."'
    ]
  },
  {
    night: 6,
    title: 'ОХЛАЖДЕНИЕ СКВАЖИНЫ',
    titleEn: 'BOREHOLE COOLING',
    subtitle: 'Контур ОХЛАЖД. · всего 3 пробки · частые пробои',
    subtitleEn: 'COOLING circuit · only 3 fuses · frequent arc faults',
    shiftDuration: 290,
    spareFuses: 3,
    consumers: [
      { id: 'pump', label: 'ОХЛАЖД.', shortLabel: 'ОХЛАЖД.', phaseIndex: 0, loadAmps: 1.38, quotaTarget: 108 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 1.05, quotaTarget: 88 },
      { id: 'vent', label: 'ВЕНТИЛ.', shortLabel: 'ВЕНТ.', phaseIndex: 1, loadAmps: 1.0, quotaTarget: 88 },
      { id: 'server', label: 'СВЯЗЬ', shortLabel: 'СВЯЗЬ', phaseIndex: 2, loadAmps: 1.35, quotaTarget: 102 }
    ],
    allowedEvents: ['arc_fault', 'resonance', 'lurker', 'lamp_fail', 'supply_request', 'calm_window'],
    eventIntervalMin: 13,
    eventIntervalMax: 19,
    surgeInterval: 22,
    driftMax: 3.9,
    anomalyRateMult: 1.35,
    fuseStressMult: 1.55,
    sabotageEnabled: true,
    silenceWindow: 1.65,
    lampStarveMult: 1.35,
    radioTitle: 'РАДИОПЕРЕХВАТ #06 · СЕКТОР ОХЛАЖДЕНИЯ',
    radioTitleEn: 'RADIO INTERCEPT #06 · COOLING SECTOR',
    radioLog: [
      '«...рубашка скважины трещит, но',
      'насосы выстояли. На следующей смене',
      'грядет полная противофаза – все линии',
      'под пиковым напряжением. Продержись',
      'последнюю ночь до пересменки.»'
    ],
    radioLogEn: [
      '"...the borehole jacket is groaning,',
      'but the pumps held. Next shift brings',
      'full counter-phase—every rail at peak',
      'voltage. Hold the cabinet one last',
      'night until relief arrives."'
    ]
  },
  {
    night: 7,
    title: 'ПРОТИВОФАЗА (ФИНАЛ)',
    titleEn: 'COUNTER-PHASE (FINALE)',
    subtitle: 'Макс. нагрузка · агрессивная аномалия · 1.55с тишина',
    subtitleEn: 'Peak load · aggressive anomaly · 1.55s silence window',
    shiftDuration: 295,
    spareFuses: 3,
    consumers: [
      { id: 'pump', label: 'ОХЛАЖД.', shortLabel: 'ОХЛАЖД.', phaseIndex: 0, loadAmps: 1.4, quotaTarget: 100 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 1.1, quotaTarget: 85 },
      { id: 'vent', label: 'ВЕНТИЛ.', shortLabel: 'ВЕНТ.', phaseIndex: 1, loadAmps: 1.05, quotaTarget: 85 },
      { id: 'server', label: 'СВЯЗЬ', shortLabel: 'СВЯЗЬ', phaseIndex: 2, loadAmps: 1.4, quotaTarget: 95 }
    ],
    allowedEvents: ['lurker', 'resonance', 'arc_fault', 'lamp_fail', 'supply_request'],
    eventIntervalMin: 12,
    eventIntervalMax: 17,
    surgeInterval: 20,
    driftMax: 4.1,
    anomalyRateMult: 1.45,
    fuseStressMult: 1.65,
    sabotageEnabled: true,
    silenceWindow: 1.55,
    lampStarveMult: 1.45,
    radioTitle: 'РАДИОПЕРЕХВАТ #07 · СМЕНА ЗАКРЫТА',
    radioTitleEn: 'RADIO INTERCEPT #07 · SHIFT COMPLETE',
    radioLog: [
      '«...06:00. Противофаза схлопнулась,',
      'датчики на нуле. Лифт с поверхности',
      'уже спускается за дежурным. Узел-7',
      'удержан, щитовая цела. Кампания',
      'пройдена!»'
    ],
    radioLogEn: [
      '"...06:00. Counter-phase collapsed,',
      'meters reading zero. Surface elevator',
      'is descending for the relief crew.',
      'Node-7 held, cabinet intact. Campaign',
      'complete!"'
    ]
  }
];

export function getNightConfig(nightNumber: number): NightConfig {
  const idx = Math.max(0, Math.min(NIGHTS.length - 1, nightNumber - 1));
  return NIGHTS[idx];
}

export function getEndlessShiftConfig(shiftNum: number): NightConfig {
  const s = Math.max(1, shiftNum);
  const tier = Math.min(12, s - 1);
  const useComms = s >= 3;
  const useCooling = s >= 4;

  return {
    night: s,
    title: `СМЕНА #${s}`,
    titleEn: `SECTOR #${s}`,
    subtitle: 'Ящик снабжения после каждой смены',
    subtitleEn: 'Supply Box upgrade after every shift',
    shiftDuration: Math.min(270, 200 + tier * 8),
    spareFuses: 4,
    consumers: [
      {
        id: 'pump',
        label: useCooling ? 'ОХЛАЖД.' : 'НАСОС',
        shortLabel: useCooling ? 'ОХЛАЖД.' : 'НАСОС',
        phaseIndex: 0,
        loadAmps: 1.1 + Math.min(0.45, tier * 0.05),
        quotaTarget: Math.round(85 + tier * 5)
      },
      {
        id: 'airlock',
        label: 'ШЛЮЗ',
        shortLabel: 'ШЛЮЗ',
        phaseIndex: 1,
        loadAmps: 0.95 + Math.min(0.25, tier * 0.03),
        quotaTarget: Math.round(75 + tier * 4)
      },
      {
        id: 'vent',
        label: 'ВЕНТИЛ.',
        shortLabel: 'ВЕНТ.',
        phaseIndex: 1,
        loadAmps: 0.9 + Math.min(0.25, tier * 0.03),
        quotaTarget: Math.round(75 + tier * 4)
      },
      {
        id: 'server',
        label: useComms ? 'СВЯЗЬ' : 'СЕРВЕР',
        shortLabel: useComms ? 'СВЯЗЬ' : 'СЕРВЕР',
        phaseIndex: 2,
        loadAmps: 1.15 + Math.min(0.45, tier * 0.05),
        quotaTarget: Math.round(85 + tier * 5)
      }
    ],
    allowedEvents: ['lurker', 'resonance', 'arc_fault', 'lamp_fail', 'supply_request'],
    eventIntervalMin: Math.max(10, 18 - tier),
    eventIntervalMax: Math.max(15, 25 - tier),
    surgeInterval: Math.max(17, 30 - tier * 1.4),
    driftMax: Math.min(4.3, 2.5 + tier * 0.22),
    anomalyRateMult: 1.0 + tier * 0.085,
    fuseStressMult: 1.1 + tier * 0.09,
    sabotageEnabled: s >= 2,
    silenceWindow: Math.max(1.4, 2.05 - tier * 0.07),
    lampStarveMult: Math.min(1.6, 1.0 + tier * 0.07),
    radioTitle: `ВАХТА #${s} ЗАКРЫТА`,
    radioTitleEn: `SHIFT #${s} COMPLETE`,
    radioLog: [],
    radioLogEn: []
  };
}

export function getLocalizedNightTitle(cfg: NightConfig): string {
  return getLanguage() === 'en' ? cfg.titleEn : cfg.title;
}

export function getLocalizedNightSubtitle(cfg: NightConfig): string {
  return getLanguage() === 'en' ? cfg.subtitleEn : cfg.subtitle;
}

export function getLocalizedRadio(cfg: NightConfig): { title: string; lines: string[] } {
  return getLanguage() === 'en'
    ? { title: cfg.radioTitleEn, lines: cfg.radioLogEn }
    : { title: cfg.radioTitle, lines: cfg.radioLog };
}
