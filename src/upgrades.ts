import { tr } from './i18n';
import type { EndlessModifiers, GameState, UpgradeId } from './types';

export interface UpgradeDef {
  id: UpgradeId;
  color: string;
  title: () => string;
  desc: () => string;
  tradeoff?: () => string;
}

export function createDefaultModifiers(): EndlessModifiers {
  return {
    fuseStressMult: 1.0,
    dischargeCooldownBonus: 0,
    dynamoChargeMult: 1.0,
    dynamoDrainMult: 1.0,
    jumperHeatMult: 1.0,
    silenceWindowBonus: 0,
    syncQuotaBonus: 0,
    maxSpareFuses: 6,
    autoBreaker: false,
    thermocouple: false,
    sacrificialFuse: false,
    latrShunt: false,
    anomalyRateMult: 1.0,
    driftMult: 1.0,
    offSyncQuotaMult: 1.0
  };
}

export const UPGRADE_POOL: UpgradeDef[] = [
  {
    id: 'ceramic_fuses',
    color: '#d9a441',
    title: () => tr('КЕРАМИЧЕСКИЕ ПРОБКИ', 'CERAMIC FUSES'),
    desc: () => tr('Нагрев пробок -25% + 1 запасная пробка', 'Fuse stress -25% + 1 spare fuse')
  },
  {
    id: 'spare_pack',
    color: '#e5d8aa',
    title: () => tr('ЯЩИК ПРОБОК', 'FUSE CRATE'),
    desc: () => tr('+3 запасные пробки (лимит +2)', '+3 spare fuses (max capacity +2)')
  },
  {
    id: 'capacitor_bank',
    color: '#7cc7e8',
    title: () => tr('КОНДЕНСАТОРНЫЙ БУФЕР', 'CAPACITOR BANK'),
    desc: () => tr('Перезарядка «Сброса на землю» быстрее на 2.5с', 'Ground Discharge cooldown -2.5s')
  },
  {
    id: 'super_dynamo',
    color: '#f5d469',
    title: () => tr('УСИЛЕННОЕ ДИНАМО', 'TURBO DYNAMO'),
    desc: () => tr('Фонарь заряжается на 40% быстрее и держит дольше', 'Flashlight charges +40% faster & lasts longer')
  },
  {
    id: 'thick_copper',
    color: '#eb9e52',
    title: () => tr('ТОЛСТАЯ МЕДЬ', 'HEAVY COPPER WIRE'),
    desc: () => tr('Медный жучок греется на 35% медленнее', 'Copper jumper heats up 35% slower')
  },
  {
    id: 'silence_buffer',
    color: '#9be7ff',
    title: () => tr('РЕЛЕ ЗАДЕРЖКИ', 'COUNTER-PHASE RELAY'),
    desc: () => tr('+0.35с к окну реакции при «Схлопывании тишины»', '+0.35s reaction window during Silence Collapse')
  },
  {
    id: 'grid_stabilizer',
    color: '#68d47b',
    title: () => tr('СТАБИЛИЗАТОР 50 Гц', '50 Hz STABILIZER'),
    desc: () => tr('+15% к скорости плана при удержании 50 Гц', '+15% extra plan speed while locked at 50 Hz')
  },
  {
    id: 'hull_repair',
    color: '#57c96b',
    title: () => tr('РЕМКОМПЛЕКТ ЩИТА', 'CABINET REPAIR KIT'),
    desc: () => tr('Восстанавливает защиту щита (+1) и +1 пробку', 'Restores +1 Cabinet Integrity & +1 spare fuse')
  },
  // Stage 2 Roguelite Synergy Modules with Trade-offs
  {
    id: 'auto_breaker',
    color: '#f07c41',
    title: () => tr('АВТОМАТ АП-50', 'AP-50 BREAKER'),
    desc: () => tr('+ Сам отключает линию при 92% нагрева пробки', '+ Auto-trips circuit at 92% stress before fuse blows'),
    tradeoff: () => tr('− Шум аномалии растет на 10% быстрее', '− Anomaly noise builds 10% faster')
  },
  {
    id: 'thermocouple',
    color: '#ff9642',
    title: () => tr('ТЕРМОПАРА ЖУЧКА', 'JUMPER THERMOCOUPLE'),
    desc: () => tr('+ Горячий жучок: +25% к плану ВСЕХ линий и -20% нагрева', '+ Hot jumper: +25% ALL circuits plan & -20% heat'),
    tradeoff: () => tr('− Лимит запасных пробок -1', '− Max spare fuse capacity -1')
  },
  {
    id: 'stealth_coil',
    color: '#79d2f2',
    title: () => tr('КОНТУР «ШТИЛЬ»', '"STILLNESS" COIL'),
    desc: () => tr('+ Аномалия -25%, окно Тишины +0.4с', '+ Anomaly -25%, Silence window +0.4s'),
    tradeoff: () => tr('− Скорость плана без 50 Гц ниже на 10%', '− Plan speed -10% when off 50 Hz')
  },
  {
    id: 'sacrificial_fuse',
    color: '#e6655a',
    title: () => tr('ЖЕРТВЕННЫЕ ПРОБКИ', 'SACRIFICIAL FUSES'),
    desc: () => tr('+ Сгорание пробки сбрасывает -22% шума и +25% фонаря', '+ Blown fuse vents -22% noise & +25% flashlight'),
    tradeoff: () => tr('− Пробки греются на 15% быстрее', '− Fuses heat up 15% faster')
  },
  {
    id: 'latr_shunt',
    color: '#5de08d',
    title: () => tr('ШУНТ ЛАТР 50 Гц', '50 Hz LATR SHUNT'),
    desc: () => tr('+ На 50 Гц пробки остывают ×2 и шум медленно тает', '+ At 50 Hz fuses cool ×2 & noise slowly decays'),
    tradeoff: () => tr('− Дрейф частоты скважины сильнее на 20%', '− Borehole frequency drift +20% stronger')
  }
];

export function getUpgradeDef(id: UpgradeId): UpgradeDef {
  return UPGRADE_POOL.find((u) => u.id === id) ?? UPGRADE_POOL[0];
}

export function rollSupplyChoices(state: GameState): UpgradeId[] {
  const m = state.endlessMods;
  const pool = UPGRADE_POOL.filter((u) => {
    switch (u.id) {
      case 'hull_repair':
        return state.integrity < 3;
      case 'ceramic_fuses':
        return m.fuseStressMult > 0.42;
      case 'spare_pack':
        return m.maxSpareFuses < 10 || state.spareFuses < m.maxSpareFuses;
      case 'capacitor_bank':
        return m.dischargeCooldownBonus < 5.0;
      case 'super_dynamo':
        return m.dynamoChargeMult < 2.15;
      case 'thick_copper':
        return m.jumperHeatMult > 0.36;
      case 'silence_buffer':
        return m.silenceWindowBonus < 0.99;
      case 'grid_stabilizer':
        return m.syncQuotaBonus < 0.44;
      case 'auto_breaker':
        return !m.autoBreaker;
      case 'thermocouple':
        return !m.thermocouple;
      case 'stealth_coil':
        return m.anomalyRateMult > 0.78;
      case 'sacrificial_fuse':
        return !m.sacrificialFuse;
      case 'latr_shunt':
        return !m.latrShunt;
      default:
        return true;
    }
  });
  const source = pool.length >= 3 ? pool : UPGRADE_POOL;
  const shuffled = [...source].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 3).map((u) => u.id);
}

export function applySupplyUpgrade(state: GameState, id: UpgradeId): void {
  const m = state.endlessMods;
  state.appliedUpgrades.push(id);

  switch (id) {
    case 'ceramic_fuses':
      m.fuseStressMult = Math.max(0.4, m.fuseStressMult * 0.75);
      state.spareFuses = Math.min(m.maxSpareFuses, state.spareFuses + 1);
      break;
    case 'spare_pack':
      m.maxSpareFuses = Math.min(10, m.maxSpareFuses + 2);
      state.spareFuses = Math.min(m.maxSpareFuses, state.spareFuses + 3);
      break;
    case 'capacitor_bank':
      m.dischargeCooldownBonus = Math.min(5.0, m.dischargeCooldownBonus + 2.5);
      break;
    case 'super_dynamo':
      m.dynamoChargeMult = Math.min(2.2, m.dynamoChargeMult * 1.4);
      m.dynamoDrainMult = Math.max(0.45, m.dynamoDrainMult * 0.72);
      break;
    case 'thick_copper':
      m.jumperHeatMult = Math.max(0.35, m.jumperHeatMult * 0.65);
      break;
    case 'silence_buffer':
      m.silenceWindowBonus = Math.min(1.0, m.silenceWindowBonus + 0.35);
      break;
    case 'grid_stabilizer':
      m.syncQuotaBonus = Math.min(0.45, m.syncQuotaBonus + 0.15);
      break;
    case 'hull_repair':
      state.integrity = Math.min(3, state.integrity + 1);
      state.glassCracks = Math.max(0, 3 - state.integrity);
      state.spareFuses = Math.min(m.maxSpareFuses, state.spareFuses + 1);
      break;
    case 'auto_breaker':
      m.autoBreaker = true;
      m.anomalyRateMult *= 1.1;
      break;
    case 'thermocouple':
      m.thermocouple = true;
      m.jumperHeatMult = Math.max(0.3, m.jumperHeatMult * 0.8);
      m.maxSpareFuses = Math.max(3, m.maxSpareFuses - 1);
      state.spareFuses = Math.min(m.maxSpareFuses, state.spareFuses);
      break;
    case 'stealth_coil':
      m.anomalyRateMult *= 0.75;
      m.silenceWindowBonus = Math.min(1.2, m.silenceWindowBonus + 0.4);
      m.offSyncQuotaMult *= 0.9;
      break;
    case 'sacrificial_fuse':
      m.sacrificialFuse = true;
      m.fuseStressMult *= 1.15;
      break;
    case 'latr_shunt':
      m.latrShunt = true;
      m.driftMult *= 1.2;
      break;
  }
}
