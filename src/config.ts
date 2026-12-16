import type { RandomEventKind } from './types';

/**
 * Удобный флаг для разработки/тестирования:
 * поставь `false`, чтобы полностью убрать кнопку "[DEV] ВЫБОР НОЧИ" из главного меню.
 */
export const ENABLE_DEV_LEVEL_SELECT = false;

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
  subtitle: string;
  shiftDuration: number; // real seconds for 00:00..06:00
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
  radioLog: string[];
}

export const NIGHTS: NightConfig[] = [
  {
    night: 1,
    title: 'ВВОД В СМЕНУ',
    subtitle: '3 контура · базовая нагрузка · знакомство со щитом',
    shiftDuration: 240,
    spareFuses: 5,
    consumers: [
      { id: 'pump', label: 'НАСОС', shortLabel: 'НАСОС', phaseIndex: 0, loadAmps: 1.05, quotaTarget: 115 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 0.95, quotaTarget: 100 },
      { id: 'vent', label: 'РЕЗЕРВ', shortLabel: 'ОТКЛ.', phaseIndex: 1, loadAmps: 0, quotaTarget: 0, disabled: true },
      { id: 'server', label: 'СЕРВЕР', shortLabel: 'СЕРВЕР', phaseIndex: 2, loadAmps: 1.15, quotaTarget: 110 }
    ],
    allowedEvents: ['lurker', 'resonance', 'supply_request'],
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
    radioLog: [
      '«...на отметке 04:12 частота в шахте',
      'синхронизировалась с биением в кабеле.',
      'Оно не ломает щит – оно ищет, кто',
      'держит рубильник. Смена 2: подключи',
      'четвертый контур вентиляции.»'
    ]
  },
  {
    night: 2,
    title: 'ВЕНТИЛЯЦИЯ',
    subtitle: '+4-й контур на Фазе B · пробои фаз и перегруз Ф2',
    shiftDuration: 250,
    spareFuses: 5,
    consumers: [
      { id: 'pump', label: 'НАСОС', shortLabel: 'НАСОС', phaseIndex: 0, loadAmps: 1.05, quotaTarget: 105 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 0.95, quotaTarget: 85 },
      { id: 'vent', label: 'ВЕНТИЛ.', shortLabel: 'ВЕНТ.', phaseIndex: 1, loadAmps: 0.9, quotaTarget: 90 },
      { id: 'server', label: 'СЕРВЕР', shortLabel: 'СЕРВЕР', phaseIndex: 2, loadAmps: 1.15, quotaTarget: 100 }
    ],
    allowedEvents: ['lurker', 'resonance', 'supply_request', 'arc_fault'],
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
    radioLog: [
      '«...воздух из ствола пахнет озоном',
      'и мокрым железом. Пробка Ф2 не тянет',
      'шлюз и вентиляцию сразу на скачке.',
      'Завтра лампа в коридоре начнет',
      'садиться – держи динамо под рукой.»'
    ]
  },
  {
    night: 3,
    title: 'ГОЛОДАЮЩИЙ СВЕТ',
    subtitle: 'Частая темнота · Тень в щели · саботаж тумблеров',
    shiftDuration: 260,
    spareFuses: 5,
    consumers: [
      { id: 'pump', label: 'НАСОС', shortLabel: 'НАСОС', phaseIndex: 0, loadAmps: 1.1, quotaTarget: 105 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 0.95, quotaTarget: 88 },
      { id: 'vent', label: 'ВЕНТИЛ.', shortLabel: 'ВЕНТ.', phaseIndex: 1, loadAmps: 0.9, quotaTarget: 90 },
      { id: 'server', label: 'СЕРВЕР', shortLabel: 'СЕРВЕР', phaseIndex: 2, loadAmps: 1.2, quotaTarget: 100 }
    ],
    allowedEvents: ['lurker', 'lamp_fail', 'arc_fault', 'supply_request', 'resonance'],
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
    radioLog: [
      '«...лампа не сгорела, она просто',
      'остывает до красной нити, когда оно',
      'подходит к двери. Тумблеры отщелкивает',
      'само – не верь памяти, проверяй лампы',
      'при свете динамо-фонаря.»'
    ]
  },
  {
    night: 4,
    title: 'РЕЗОНАНС СКВАЖИНЫ',
    subtitle: 'Сильный дрейф 50 Гц · 4 пробки · риск с «жучком»',
    shiftDuration: 270,
    spareFuses: 4,
    consumers: [
      { id: 'pump', label: 'НАСОС', shortLabel: 'НАСОС', phaseIndex: 0, loadAmps: 1.15, quotaTarget: 105 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 1.0, quotaTarget: 88 },
      { id: 'vent', label: 'ВЕНТИЛ.', shortLabel: 'ВЕНТ.', phaseIndex: 1, loadAmps: 0.95, quotaTarget: 90 },
      { id: 'server', label: 'СЕРВЕР', shortLabel: 'СЕРВЕР', phaseIndex: 2, loadAmps: 1.25, quotaTarget: 100 }
    ],
    allowedEvents: ['resonance', 'arc_fault', 'lurker', 'supply_request', 'lamp_fail'],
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
    radioLog: [
      '«...буровая колонна гудит ровно на',
      '47 герцах, тащит за собой всю сеть.',
      'Керамических пробок на складе почти',
      'нет – на крайний случай крути медный',
      'жучок, но не дай ему зажечь щит.»'
    ]
  },
  {
    night: 5,
    title: 'СВЯЗЬ С ПОВЕРХНОСТЬЮ',
    subtitle: 'Контур СВЯЗЬ притягивает аномалию как радиомаяк',
    shiftDuration: 280,
    spareFuses: 4,
    consumers: [
      { id: 'pump', label: 'НАСОС', shortLabel: 'НАСОС', phaseIndex: 0, loadAmps: 1.15, quotaTarget: 105 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 1.0, quotaTarget: 88 },
      { id: 'vent', label: 'ВЕНТИЛ.', shortLabel: 'ВЕНТ.', phaseIndex: 1, loadAmps: 0.95, quotaTarget: 90 },
      { id: 'server', label: 'СВЯЗЬ', shortLabel: 'СВЯЗЬ', phaseIndex: 2, loadAmps: 1.4, quotaTarget: 108 }
    ],
    allowedEvents: ['lurker', 'resonance', 'arc_fault', 'supply_request', 'lamp_fail'],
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
    radioLog: [
      '«...передатчик пробил толщу породы!',
      'Сверху ответили, но сигнал шел с',
      'задержкой и нашим же голосом.',
      'Скважина греется – завтра придется',
      'держать контур охлаждения.»'
    ]
  },
  {
    night: 6,
    title: 'ОХЛАЖДЕНИЕ СКВАЖИНЫ',
    subtitle: 'Контур ОХЛАЖД. · всего 3 пробки · частые пробои',
    shiftDuration: 290,
    spareFuses: 3,
    consumers: [
      { id: 'pump', label: 'ОХЛАЖД.', shortLabel: 'ОХЛАЖД.', phaseIndex: 0, loadAmps: 1.38, quotaTarget: 108 },
      { id: 'airlock', label: 'ШЛЮЗ', shortLabel: 'ШЛЮЗ', phaseIndex: 1, loadAmps: 1.05, quotaTarget: 88 },
      { id: 'vent', label: 'ВЕНТИЛ.', shortLabel: 'ВЕНТ.', phaseIndex: 1, loadAmps: 1.0, quotaTarget: 88 },
      { id: 'server', label: 'СВЯЗЬ', shortLabel: 'СВЯЗЬ', phaseIndex: 2, loadAmps: 1.35, quotaTarget: 102 }
    ],
    allowedEvents: ['arc_fault', 'resonance', 'lurker', 'lamp_fail', 'supply_request'],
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
    radioLog: [
      '«...рубашка скважины трещит, но',
      'насосы выстояли. На следующей смене',
      'грядет полная противофаза – все линии',
      'под пиковым напряжением. Продержись',
      'последнюю ночь до пересменки.»'
    ]
  },
  {
    night: 7,
    title: 'ПРОТИВОФАЗА (ФИНАЛ)',
    subtitle: 'Макс. нагрузка · агрессивная аномалия · 1.55с тишина',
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
    radioLog: [
      '«...06:00. Противофаза схлопнулась,',
      'датчики на нуле. Лифт с поверхности',
      'уже спускается за дежурным. Узел-7',
      'удержан, щитовая цела. Кампания',
      'пройдена!»'
    ]
  }
];

export function getNightConfig(nightNumber: number): NightConfig {
  const idx = Math.max(0, Math.min(NIGHTS.length - 1, nightNumber - 1));
  return NIGHTS[idx];
}
