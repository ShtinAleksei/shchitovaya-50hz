import { detectDefaultLanguage } from './i18n';
import type { LatrSensitivityLevel, UserSettings } from './types';

const STORAGE_KEY_SETTINGS = 'shchitovaya_50hz_settings_v1';

export const DEFAULT_SETTINGS: UserSettings = {
  masterVolume: 0.8,
  humVolume: 0.75,
  hapticsEnabled: true,
  latrSensitivity: 'normal',
  screenShakeEnabled: true,
  language: detectDefaultLanguage()
};

export function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      masterVolume:
        typeof parsed.masterVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.masterVolume))
          : DEFAULT_SETTINGS.masterVolume,
      humVolume:
        typeof parsed.humVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.humVolume))
          : DEFAULT_SETTINGS.humVolume,
      hapticsEnabled:
        typeof parsed.hapticsEnabled === 'boolean'
          ? parsed.hapticsEnabled
          : DEFAULT_SETTINGS.hapticsEnabled,
      latrSensitivity:
        parsed.latrSensitivity === 'low' ||
        parsed.latrSensitivity === 'normal' ||
        parsed.latrSensitivity === 'high'
          ? parsed.latrSensitivity
          : DEFAULT_SETTINGS.latrSensitivity,
      screenShakeEnabled:
        typeof parsed.screenShakeEnabled === 'boolean'
          ? parsed.screenShakeEnabled
          : DEFAULT_SETTINGS.screenShakeEnabled,
      language: parsed.language === 'ru' || parsed.language === 'en'
        ? parsed.language
        : DEFAULT_SETTINGS.language
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: UserSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(s));
  } catch {
    // Ignore storage errors
  }
}

export function getLatrFactors(level: LatrSensitivityLevel): { angle: number; vertical: number } {
  if (level === 'low') return { angle: 0.38, vertical: 0.01 };
  if (level === 'high') return { angle: 0.9, vertical: 0.024 };
  return { angle: 0.58, vertical: 0.015 };
}
