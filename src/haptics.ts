import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

const isNative = Capacitor.isNativePlatform();
let enabled = true;

export function setHapticsEnabled(v: boolean): void {
  enabled = v;
}

function webVibrate(pattern: number | number[]): void {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore if blocked before user gesture
    }
  }
}

export const haptic = {
  switchClick(): void {
    if (!enabled) return;
    if (isNative) {
      void Haptics.impact({ style: ImpactStyle.Medium });
    } else {
      webVibrate(18);
    }
  },
  latrTick(): void {
    if (!enabled) return;
    if (isNative) {
      void Haptics.selectionChanged();
    } else {
      webVibrate(8);
    }
  },
  fuseAction(): void {
    if (!enabled) return;
    if (isNative) {
      void Haptics.impact({ style: ImpactStyle.Light });
    } else {
      webVibrate([14, 24, 14]);
    }
  },
  dynamoPump(): void {
    if (!enabled) return;
    if (isNative) {
      void Haptics.impact({ style: ImpactStyle.Light });
    } else {
      webVibrate(12);
    }
  },
  fuseBlow(): void {
    if (!enabled) return;
    if (isNative) {
      void Haptics.notification({ type: NotificationType.Warning });
    } else {
      webVibrate([40, 30, 80]);
    }
  },
  groundDischarge(): void {
    if (!enabled) return;
    if (isNative) {
      void Haptics.impact({ style: ImpactStyle.Heavy });
    } else {
      webVibrate([90, 40, 140]);
    }
  },
  anomalyStrike(): void {
    if (!enabled) return;
    if (isNative) {
      void Haptics.notification({ type: NotificationType.Error });
    } else {
      webVibrate([120, 40, 120, 40, 180]);
    }
  },
  anomalyPulse(intensity: number): void {
    if (!enabled) return;
    const ms = Math.round(10 + intensity * 22);
    if (isNative) {
      void Haptics.vibrate({ duration: ms });
    } else {
      webVibrate(ms);
    }
  }
};
