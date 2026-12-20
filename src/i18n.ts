import type { Language } from './types';

let currentLang: Language = 'ru';

export function setLanguage(lang: Language): void {
  currentLang = lang;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.title = lang === 'en' ? 'Switchboard 50 Hz' : 'Щитовая 50 Гц';
  }
}

export function getLanguage(): Language {
  return currentLang;
}

export function detectDefaultLanguage(): Language {
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('ru') ? 'ru' : 'en';
  }
  return 'ru';
}

export function tr(ru: string, en: string): string {
  return currentLang === 'en' ? en : ru;
}

export function consumerLabel(id: string, ruFallback: string): string {
  if (currentLang === 'ru') return ruFallback;
  switch (id) {
    case 'pump':
      return ruFallback === 'ОХЛАЖД.' ? 'COOLING' : 'PUMP';
    case 'airlock':
      return 'AIRLOCK';
    case 'vent':
      return ruFallback === 'ОТКЛ.' || ruFallback === 'РЕЗЕРВ' ? 'LOCKED' : 'VENT';
    case 'server':
      return ruFallback === 'СВЯЗЬ' ? 'COMMS' : 'SERVER';
    default:
      return ruFallback;
  }
}

export function fuseLabel(phaseIdx: number): string {
  const letters = ['A', 'B', 'C'];
  const prefix = currentLang === 'en' ? 'F' : 'Ф';
  return `${prefix}${phaseIdx + 1} · ${letters[phaseIdx] ?? 'A'}`;
}

export const WHISPERS_RU = [
  'НЕ СМОТРИ В СТЕКЛО',
  '50.000000 Гц · ОНО В КАБЕЛЕ',
  'КТО СТОИТ ЗА ДВЕРЬЮ?',
  'СНИМИ НАГРУЗКУ... СНИМИ...'
];

export const WHISPERS_EN = [
  'DO NOT LOOK IN THE GLASS',
  '50.000000 Hz · IT IS IN THE WIRE',
  'WHO IS BEHIND THE DOOR?',
  'CUT THE POWER... CUT IT...'
];
