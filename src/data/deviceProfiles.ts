/**
 * Unified Hardware Profile Registry (Valeton GP-5 & Sonicake Pocket Master)
 */

import {
  createDefaultParamsForModel,
  DEFAULT_SIGNAL_CHAIN_ORDER,
  GP5_GLOBAL_CC,
  GP5_MODULES,
  GP5_SYSEX_PROTOCOL,
  GP5EffectModel,
  GP5ModuleDefinition,
  GP5ModuleId,
  GP5ModuleRuntimeState,
  GP5PatchState,
  GP5PatchSummary,
} from './gp5Definitions';
import {
  POCKET_MASTER_AS_UNIFIED_MODULES,
  POCKET_MASTER_CHAIN_ORDER,
  POCKET_MASTER_GLOBAL_CC,
  POCKET_MASTER_SYSEX_PROTOCOL,
} from './pocketMasterDefinitions';

export type PedalDeviceId = 'gp5' | 'pocket_master';

export type AnyModuleId = GP5ModuleId | 'FX1' | 'DRV' | 'FX2';

export interface PedalDeviceProfile {
  id: PedalDeviceId;
  name: string;
  brand: string;
  shortLabel: string;
  sysexHeader: readonly number[];
  modules: GP5ModuleDefinition[];
  moduleMap: Record<string, GP5ModuleDefinition>;
  defaultChainOrder: string[];
  globalCC: {
    MIDI_CHANNEL: number;
    PATCH_SELECT: number;
    PATCH_VOLUME: number;
    TUNER_TOGGLE: number;
    MASTER_VOLUME?: number;
  };
  maxSlots: number;
  portKeywords: string[];
}

function buildModuleMap(
  modules: GP5ModuleDefinition[]
): Record<string, GP5ModuleDefinition> {
  return modules.reduce(
    (acc, mod) => {
      acc[mod.id] = mod;
      return acc;
    },
    {} as Record<string, GP5ModuleDefinition>
  );
}

export const PEDAL_PROFILES: Record<PedalDeviceId, PedalDeviceProfile> = {
  gp5: {
    id: 'gp5',
    name: 'Valeton GP-5',
    brand: 'Valeton',
    shortLabel: 'GP-5',
    sysexHeader: GP5_SYSEX_PROTOCOL.DEVICE_HEADER,
    modules: GP5_MODULES,
    moduleMap: buildModuleMap(GP5_MODULES),
    defaultChainOrder: [...DEFAULT_SIGNAL_CHAIN_ORDER],
    globalCC: {
      MIDI_CHANNEL: GP5_GLOBAL_CC.MIDI_CHANNEL,
      PATCH_SELECT: GP5_GLOBAL_CC.PATCH_SELECT,
      PATCH_VOLUME: GP5_GLOBAL_CC.PATCH_VOLUME,
      TUNER_TOGGLE: GP5_GLOBAL_CC.TUNER_TOGGLE,
    },
    maxSlots: 100,
    portKeywords: ['gp-5', 'gp5', 'valeton'],
  },
  pocket_master: {
    id: 'pocket_master',
    name: 'Sonicake Pocket Master',
    brand: 'Sonicake',
    shortLabel: 'Pocket Master',
    sysexHeader: POCKET_MASTER_SYSEX_PROTOCOL.DEVICE_HEADER,
    modules: POCKET_MASTER_AS_UNIFIED_MODULES,
    moduleMap: buildModuleMap(POCKET_MASTER_AS_UNIFIED_MODULES),
    defaultChainOrder: [...POCKET_MASTER_CHAIN_ORDER],
    globalCC: {
      MIDI_CHANNEL: POCKET_MASTER_GLOBAL_CC.MIDI_CHANNEL,
      PATCH_SELECT: POCKET_MASTER_GLOBAL_CC.PATCH_SELECT,
      PATCH_VOLUME: POCKET_MASTER_GLOBAL_CC.PRESET_VOLUME,
      TUNER_TOGGLE: POCKET_MASTER_GLOBAL_CC.TUNER_TOGGLE,
      MASTER_VOLUME: POCKET_MASTER_GLOBAL_CC.MASTER_VOLUME,
    },
    maxSlots: 100,
    portKeywords: [
      'pocket master',
      'pocketmaster',
      'sonic master',
      'sonicmaster',
      'sonicake',
      'qme-10',
      'qme10',
    ],
  },
};

export function getDeviceProfile(deviceId: PedalDeviceId): PedalDeviceProfile {
  return PEDAL_PROFILES[deviceId] ?? PEDAL_PROFILES.gp5;
}

export function getProfileModule(
  deviceId: PedalDeviceId,
  moduleId: string
): GP5ModuleDefinition | undefined {
  return getDeviceProfile(deviceId).moduleMap[moduleId];
}

export function getProfileEffectModel(
  deviceId: PedalDeviceId,
  moduleId: string,
  modelId: string
): GP5EffectModel | undefined {
  const mod = getProfileModule(deviceId, moduleId);
  if (!mod) return undefined;
  return mod.models.find((m) => m.id === modelId) ?? mod.models[0];
}

export function getProfileEffectModelByByte(
  deviceId: PedalDeviceId,
  moduleId: string,
  modelIdByte: number
): GP5EffectModel | undefined {
  const mod = getProfileModule(deviceId, moduleId);
  return mod?.models.find((m) => m.modelIdByte === modelIdByte);
}

export function createUnidentifiedPatchState(
  deviceId: PedalDeviceId,
  slotIndex = 0
): GP5PatchState {
  const profile = getDeviceProfile(deviceId);
  const clamped = Math.max(0, Math.min(profile.maxSlots - 1, slotIndex));
  const modules = {} as Record<GP5ModuleId, GP5ModuleRuntimeState>;

  for (const mod of profile.modules) {
    const firstModel = mod.models[0];
    (modules as Record<string, GP5ModuleRuntimeState>)[mod.id] = {
      enabled: false,
      modelId: firstModel.id,
      params: createDefaultParamsForModel(firstModel),
    };
  }

  return {
    patchIndex: clamped,
    patchName: `Slot ${String(clamped).padStart(2, '0')}`,
    patchVolume: 75,
    bpm: 120,
    signalChainOrder: [...profile.defaultChainOrder] as GP5ModuleId[],
    modules,
  };
}

export function createEmptyBankForDevice(deviceId: PedalDeviceId): GP5PatchSummary[] {
  const profile = getDeviceProfile(deviceId);
  return Array.from({ length: profile.maxSlots }, (_, index) => ({
    patchIndex: index,
    patchName: `Slot ${String(index).padStart(2, '0')}`,
    category: 'Não identificado',
    isUserModified: false,
  }));
}
