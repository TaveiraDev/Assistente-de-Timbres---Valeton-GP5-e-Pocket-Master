/**
 * Multi-Pedal Global Zustand State Store (Valeton GP-5 & Sonicake Pocket Master)
 * Synchronizes UI state, MIDI hardware identification, AI tone generation/modeling,
 * and bidirectional Web MIDI events.
 */

import { create } from 'zustand';
import {
  createDefaultParamsForModel,
  GP5_SYSEX_PROTOCOL,
  GP5ModuleId,
  GP5ModuleRuntimeState,
  GP5PatchState,
  GP5PatchSummary,
} from '../data/gp5Definitions';
import {
  createEmptyBankForDevice,
  createUnidentifiedPatchState,
  getDeviceProfile,
  getProfileEffectModel,
  getProfileModule,
  PedalDeviceId,
} from '../data/deviceProfiles';
import {
  MidiConnectionStatus,
  MidiPacketLog,
  MidiPortInfo,
  midiService,
} from '../services/midiService';
import {
  BlendWiringMode,
  buildGuitarAiPromptContext,
  createInitialGuitarSetup,
  getGuitarModel,
  getPositionsForSetup,
  PickupLayoutId,
  PickupSlotKey,
  PickupTypeId,
  SelectedGuitarSetup,
} from '../data/guitarProfiles';

export type TransportMode =
  | 'disconnected'
  | 'usb_sysex'
  | 'usb_cc'
  | 'ble_midi';
export type ChainIdentificationSource = 'none' | 'midi' | 'ai';

export interface PedalStoreState {
  // Selected Hardware Profile
  activeDeviceId: PedalDeviceId;

  // Connection & Transport
  connectionStatus: MidiConnectionStatus;
  transportMode: TransportMode;
  midiSupported: boolean;
  bluetoothSupported: boolean;
  sysexEnabled: boolean;
  availableInputs: MidiPortInfo[];
  availableOutputs: MidiPortInfo[];
  selectedInputId: string | null;
  selectedOutputId: string | null;
  deviceLabel: string;
  firmwareVersion: string;
  connectionError: string | null;

  // MIDI Identification State (prevents pre-filled parameters before MIDI/AI)
  isChainIdentified: boolean;
  identificationSource: ChainIdentificationSource;
  isIdentifyingMidi: boolean;
  midiIdentificationNotice: string | null;
  identifiedModelIdsByModule: Record<string, string[]>;

  // Active Patch Editor State
  currentPatchIndex: number;
  patchName: string;
  patchVolume: number;
  bpm: number;
  signalChainOrder: string[];
  modules: Record<string, GP5ModuleRuntimeState>;
  selectedModuleId: string;
  isDirty: boolean;
  isSyncing: boolean;
  isSaving: boolean;
  lastSaveNotice: string | null;
  tunerActive: boolean;

  // 100-Slot Patch Bank & Local Snapshot Cache per device
  patchBank: GP5PatchSummary[];
  localPatchCache: Record<string, Record<number, GP5PatchState>>;

  // AI Tone Generator & Modeler
  isGeneratingTone: boolean;
  isModelingTone: boolean;
  aiError: string | null;
  aiToneNotes: string | null;
  lastAiPrompt: string;

  // MIDI Packet Monitor
  midiLogs: MidiPacketLog[];

  // Guitar & Pickup Rig Setup
  guitarSetup: SelectedGuitarSetup;

  // Actions
  selectGuitarModel: (modelId: string) => void;
  setPickupLayout: (layout: PickupLayoutId) => void;
  setSlotPickupType: (slot: PickupSlotKey, pickupType: PickupTypeId) => void;
  setPickupPositionId: (positionId: string) => void;
  toggleBridgeCoilSplit: () => void;
  toggleNeckCoilSplit: () => void;
  toggleSevenWayMod: () => void;
  setBlendWiringMode: (mode: BlendWiringMode) => void;
  setGuitarNotes: (notes: string) => void;
  setActiveDevice: (deviceId: PedalDeviceId) => void;
  initMidiListeners: () => void;
  scanPorts: () => Promise<void>;
  connectDevice: (inputId?: string, outputId?: string) => Promise<void>;
  connectBluetooth: (showAllDevices?: boolean) => Promise<void>;
  disconnectDevice: () => void;
  identifyPedalViaMidi: () => Promise<void>;

  selectPatch: (slotIndex: number) => Promise<void>;
  refreshCurrentPatch: () => Promise<void>;
  renamePatch: (name: string) => void;
  setPatchVolume: (volume: number) => void;
  setBpm: (bpm: number) => void;

  selectModule: (moduleId: string) => void;
  toggleModule: (moduleId: string) => void;
  setModuleModel: (moduleId: string, modelId: string) => void;
  setParameter: (moduleId: string, paramId: string, value: number) => void;
  moveModuleInChain: (fromIndex: number, toIndex: number) => void;
  resetModuleToDefaults: (moduleId: string) => void;
  resetPatchToBlank: () => void;

  generateToneWithAI: (prompt: string) => Promise<void>;
  modelToneWithAI: (instruction: string) => Promise<void>;

  saveCurrentPatch: (targetSlot?: number, newName?: string) => Promise<void>;
  toggleTuner: () => void;
  clearMidiLogs: () => void;
  clearSaveNotice: () => void;
  clearAiError: () => void;
  clearMidiNotice: () => void;
}

const LOCAL_STORAGE_KEY = 'hotone_assistant_patches_v3';
const GUITAR_STORAGE_KEY = 'hotone_assistant_guitar_v1';

function loadSavedGuitarSetup(): SelectedGuitarSetup {
  if (typeof window === 'undefined') return createInitialGuitarSetup('strat_hss');
  try {
    const raw = window.localStorage.getItem(GUITAR_STORAGE_KEY);
    if (!raw) return createInitialGuitarSetup('strat_hss');
    const parsed = JSON.parse(raw) as Partial<SelectedGuitarSetup>;
    const base = createInitialGuitarSetup(parsed.modelId ?? 'strat_hss');
    return {
      ...base,
      ...parsed,
      slots: { ...base.slots, ...(parsed.slots ?? {}) },
    };
  } catch {
    return createInitialGuitarSetup('strat_hss');
  }
}

function persistGuitarSetup(setup: SelectedGuitarSetup): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUITAR_STORAGE_KEY, JSON.stringify(setup));
  } catch {
    // Ignore storage quota errors
  }
}

function loadCachedPatches(): Record<string, Record<number, GP5PatchState>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, Record<number, GP5PatchState>>;
  } catch {
    return {};
  }
}

function persistCachedPatches(
  cache: Record<string, Record<number, GP5PatchState>>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

async function parseApiJsonResponse(
  response: Response,
  fallbackError: string
): Promise<Record<string, unknown>> {
  const raw = await response.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      throw new Error(parsed.error);
    }
    if (response.status === 404) {
      throw new Error(
        'Endpoint de IA (/api/ai) não encontrado no servidor. Verifique se as APIs serverless estão implantadas.'
      );
    }
    throw new Error(
      raw.trim().slice(0, 200) || `${fallbackError} (HTTP ${response.status}).`
    );
  }

  if (!parsed) {
    throw new Error(
      'Resposta inválida do servidor de IA (não retornou JSON válido).'
    );
  }
  return parsed;
}

const initialDeviceId: PedalDeviceId = 'gp5';
const initialProfile = getDeviceProfile(initialDeviceId);
const initialPatch = createUnidentifiedPatchState(initialDeviceId, 0);
const initialCache = loadCachedPatches();
const initialBank = createEmptyBankForDevice(initialDeviceId).map((summary) => {
  const cached = initialCache[initialDeviceId]?.[summary.patchIndex];
  if (!cached) return summary;
  return {
    ...summary,
    patchName: cached.patchName,
    category: 'Salvo',
    isUserModified: true,
  };
});

let listenersBound = false;

function normalizeAiPatchResponse(
  deviceId: PedalDeviceId,
  slot: number,
  data: Record<string, unknown>
): {
  patchName: string;
  patchVolume: number;
  bpm: number;
  signalChainOrder: string[];
  modules: Record<string, GP5ModuleRuntimeState>;
  reasoning: string | null;
} {
  const profile = getDeviceProfile(deviceId);
  const validIds = new Set<string>(profile.defaultChainOrder);
  const rawOrder = Array.isArray(data.signalChainOrder)
    ? (data.signalChainOrder as string[])
    : [];

  const nextOrder: string[] = [];
  for (const id of rawOrder) {
    if (validIds.has(id) && !nextOrder.includes(id)) {
      nextOrder.push(id);
    }
  }
  for (const fallbackId of profile.defaultChainOrder) {
    if (!nextOrder.includes(fallbackId)) {
      nextOrder.push(fallbackId);
    }
  }

  const basePatch = createUnidentifiedPatchState(deviceId, slot);
  const nextModules = { ...basePatch.modules } as Record<
    string,
    GP5ModuleRuntimeState
  >;

  const aiModules = Array.isArray(data.modules) ? data.modules : [];
  for (const modDef of profile.modules) {
    const aiMod = aiModules.find(
      (m: { moduleId?: string }) => m.moduleId === modDef.id
    );
    if (!aiMod) continue;

    const chosenModel =
      getProfileEffectModel(
        deviceId,
        modDef.id,
        typeof aiMod.modelId === 'string' ? aiMod.modelId : modDef.models[0].id
      ) ?? modDef.models[0];
    const params = createDefaultParamsForModel(chosenModel);

    if (Array.isArray(aiMod.params)) {
      for (const pEntry of aiMod.params as Array<{
        paramId?: string;
        value?: number;
      }>) {
        const pDef = chosenModel.parameters.find(
          (p) => p.id === pEntry.paramId
        );
        if (
          pDef &&
          typeof pEntry.value === 'number' &&
          !Number.isNaN(pEntry.value)
        ) {
          const clamped = Math.max(pDef.min, Math.min(pDef.max, pEntry.value));
          const stepped = Math.round(clamped / pDef.step) * pDef.step;
          params[pDef.id] = Math.max(pDef.min, Math.min(pDef.max, stepped));
        }
      }
    }

    nextModules[modDef.id] = {
      enabled: Boolean(aiMod.enabled),
      modelId: chosenModel.id,
      params,
    };
  }

  // Enforce GP-5 simultaneous 9-block maximum hardware limit
  if (deviceId === 'gp5') {
    const enabledBlocks = Object.keys(nextModules).filter((k) => nextModules[k]?.enabled);
    if (enabledBlocks.length > 9) {
      // Disabling less critical block (e.g. NS or PRE) to strictly honor 9-block limit
      if (nextModules['NS']?.enabled) {
        nextModules['NS'] = { ...nextModules['NS'], enabled: false };
      } else if (nextModules['PRE']?.enabled) {
        nextModules['PRE'] = { ...nextModules['PRE'], enabled: false };
      }
    }
  }

  const nextName =
    typeof data.patchName === 'string' && data.patchName.trim()
      ? data.patchName
          .trim()
          .slice(0, GP5_SYSEX_PROTOCOL.MAX_PATCH_NAME_LENGTH)
      : `AI ${profile.shortLabel} ${String(slot).padStart(2, '0')}`;

  const nextVol =
    typeof data.patchVolume === 'number'
      ? Math.max(0, Math.min(100, Math.round(data.patchVolume)))
      : 75;

  const nextBpm =
    typeof data.bpm === 'number'
      ? Math.max(40, Math.min(240, Math.round(data.bpm)))
      : 120;

  return {
    patchName: nextName,
    patchVolume: nextVol,
    bpm: nextBpm,
    signalChainOrder: nextOrder,
    modules: nextModules,
    reasoning:
      typeof data.reasoning === 'string' ? data.reasoning.trim() : null,
  };
}

function dispatchPatchToHardware(
  deviceId: PedalDeviceId,
  order: string[],
  patchVolume: number,
  bpm: number,
  modules: Record<string, GP5ModuleRuntimeState>
): void {
  const profile = getDeviceProfile(deviceId);
  midiService.sendChainReorder(order);
  midiService.sendPatchVolume(patchVolume);
  midiService.sendBpm(bpm);
  
  // Sequential paced transmission to prevent MIDI/SysEx input buffer congestion on hardware
  let delayMs = 15;
  for (const modDef of profile.modules) {
    const modState = modules[modDef.id];
    if (!modState) continue;

    const currentModState = modState;
    setTimeout(() => {
      midiService.sendModelChange(modDef.id, currentModState.modelId);
      midiService.sendModuleToggle(modDef.id, currentModState.enabled);
      if (currentModState.enabled) {
        for (const [paramId, value] of Object.entries(currentModState.params)) {
          midiService.sendParameterChange(
            modDef.id,
            paramId,
            value,
            currentModState.modelId
          );
        }
      }
    }, delayMs);
    delayMs += 25;
  }
}

export const usePedalStore = create<PedalStoreState>((set, get) => ({
  activeDeviceId: initialDeviceId,

  connectionStatus: 'disconnected',
  transportMode: 'disconnected',
  midiSupported: midiService.isWebMidiSupported(),
  bluetoothSupported: midiService.isBluetoothSupported(),
  sysexEnabled: false,
  availableInputs: [],
  availableOutputs: [],
  selectedInputId: null,
  selectedOutputId: null,
  deviceLabel: initialProfile.name,
  firmwareVersion: 'Aguardando MIDI',
  connectionError: null,

  isChainIdentified: false,
  identificationSource: 'none',
  isIdentifyingMidi: false,
  midiIdentificationNotice: null,
  identifiedModelIdsByModule: {},

  currentPatchIndex: initialPatch.patchIndex,
  patchName: initialPatch.patchName,
  patchVolume: initialPatch.patchVolume,
  bpm: initialPatch.bpm,
  signalChainOrder: [...initialPatch.signalChainOrder],
  modules: initialPatch.modules,
  selectedModuleId: 'AMP',
  isDirty: false,
  isSyncing: false,
  isSaving: false,
  lastSaveNotice: null,
  tunerActive: false,

  patchBank: initialBank,
  localPatchCache: initialCache,

  isGeneratingTone: false,
  isModelingTone: false,
  aiError: null,
  aiToneNotes: null,
  lastAiPrompt: '',

  midiLogs: [],

  guitarSetup: loadSavedGuitarSetup(),

  selectGuitarModel: (modelId: string) => {
    const model = getGuitarModel(modelId);
    const nextSetup: SelectedGuitarSetup = {
      ...createInitialGuitarSetup(model.id),
      tuningOrNotes: get().guitarSetup.tuningOrNotes,
    };
    persistGuitarSetup(nextSetup);
    set({ guitarSetup: nextSetup });
  },

  setPickupLayout: (layout: PickupLayoutId) => {
    const curr = get().guitarSetup;
    const defaultSlotsForLayout: Partial<Record<PickupSlotKey, PickupTypeId>> =
      layout === 'HSS'
        ? {
            neck: curr.slots.neck ?? 'single_vintage',
            middle: curr.slots.middle ?? 'single_vintage',
            bridge:
              curr.slots.bridge && curr.slots.bridge.includes('humbucker')
                ? curr.slots.bridge
                : 'humbucker_paf',
          }
        : layout === 'SSS'
          ? {
              neck: 'single_vintage',
              middle: 'single_vintage',
              bridge: 'single_vintage',
            }
          : layout === 'HSH'
            ? {
                neck: 'humbucker_paf',
                middle: 'single_hot',
                bridge: 'humbucker_high_gain',
              }
            : layout === 'HH'
              ? { neck: 'humbucker_paf', bridge: 'humbucker_paf' }
              : layout === 'SS'
                ? { neck: 'tele_neck', bridge: 'tele_bridge' }
                : layout === 'HS'
                  ? { neck: 'humbucker_paf', bridge: 'tele_bridge' }
                  : layout === 'P90_P90'
                    ? { neck: 'p90_soapbar', bridge: 'p90_soapbar' }
                    : layout === 'H_ONLY'
                      ? { bridge: 'humbucker_high_gain' }
                      : layout === 'S_ONLY'
                        ? { bridge: 'tele_bridge' }
                        : layout === 'PIEZO'
                          ? { bridge: 'piezo_acoustic' }
                          : { neck: 'bass_split_p', bridge: 'bass_single_j' };

    const draft: SelectedGuitarSetup = {
      ...curr,
      layout,
      slots: defaultSlotsForLayout,
      coilSplitBridge: false,
      coilSplitNeck: false,
    };
    const positions = getPositionsForSetup(draft);
    draft.positionId =
      positions.find((p) => p.id === curr.positionId)?.id ??
      positions[0]?.id ??
      'pos1_bridge';
    persistGuitarSetup(draft);
    set({ guitarSetup: draft });
  },

  setSlotPickupType: (slot: PickupSlotKey, pickupType: PickupTypeId) => {
    const curr = get().guitarSetup;
    const next: SelectedGuitarSetup = {
      ...curr,
      slots: {
        ...curr.slots,
        [slot]: pickupType,
      },
    };
    persistGuitarSetup(next);
    set({ guitarSetup: next });
  },

  setPickupPositionId: (positionId: string) => {
    const curr = get().guitarSetup;
    const next: SelectedGuitarSetup = {
      ...curr,
      positionId,
    };
    persistGuitarSetup(next);
    set({ guitarSetup: next });
  },

  toggleBridgeCoilSplit: () => {
    const curr = get().guitarSetup;
    const next: SelectedGuitarSetup = {
      ...curr,
      coilSplitBridge: !curr.coilSplitBridge,
    };
    const positions = getPositionsForSetup(next);
    if (!positions.some((p) => p.id === next.positionId)) {
      next.positionId = positions[0]?.id ?? 'pos1_bridge';
    }
    persistGuitarSetup(next);
    set({ guitarSetup: next });
  },

  toggleNeckCoilSplit: () => {
    const curr = get().guitarSetup;
    const next: SelectedGuitarSetup = {
      ...curr,
      coilSplitNeck: !curr.coilSplitNeck,
    };
    const positions = getPositionsForSetup(next);
    if (!positions.some((p) => p.id === next.positionId)) {
      next.positionId = positions[0]?.id ?? 'pos1_bridge';
    }
    persistGuitarSetup(next);
    set({ guitarSetup: next });
  },

  toggleSevenWayMod: () => {
    const curr = get().guitarSetup;
    const next: SelectedGuitarSetup = {
      ...curr,
      sevenWayMod: !curr.sevenWayMod,
    };
    const positions = getPositionsForSetup(next);
    if (!positions.some((p) => p.id === next.positionId)) {
      next.positionId = positions[0]?.id ?? 'pos1_bridge';
    }
    persistGuitarSetup(next);
    set({ guitarSetup: next });
  },

  setBlendWiringMode: (wiringMode: BlendWiringMode) => {
    const curr = get().guitarSetup;
    const next: SelectedGuitarSetup = {
      ...curr,
      wiringMode,
    };
    persistGuitarSetup(next);
    set({ guitarSetup: next });
  },

  setGuitarNotes: (tuningOrNotes: string) => {
    const curr = get().guitarSetup;
    const next: SelectedGuitarSetup = {
      ...curr,
      tuningOrNotes: tuningOrNotes.slice(0, 200),
    };
    persistGuitarSetup(next);
    set({ guitarSetup: next });
  },

  setActiveDevice: (deviceId: PedalDeviceId) => {
    const profile = getDeviceProfile(deviceId);
    midiService.setActiveDeviceId(deviceId);
    const blank = createUnidentifiedPatchState(deviceId, 0);
    const deviceCache = get().localPatchCache[deviceId] ?? {};
    const bank = createEmptyBankForDevice(deviceId).map((summary) => {
      const cached = deviceCache[summary.patchIndex];
      if (!cached) return summary;
      return {
        ...summary,
        patchName: cached.patchName,
        category: 'Salvo',
        isUserModified: true,
      };
    });

    set({
      activeDeviceId: deviceId,
      deviceLabel: profile.name,
      firmwareVersion:
        get().connectionStatus === 'connected'
          ? get().firmwareVersion
          : 'Aguardando MIDI',
      isChainIdentified: false,
      identificationSource: 'none',
      identifiedModelIdsByModule: {},
      midiIdentificationNotice: null,
      currentPatchIndex: 0,
      patchName: blank.patchName,
      patchVolume: blank.patchVolume,
      bpm: blank.bpm,
      signalChainOrder: [...blank.signalChainOrder],
      modules: blank.modules,
      selectedModuleId: 'AMP',
      isDirty: false,
      aiToneNotes: null,
      aiError: null,
      patchBank: bank,
    });
  },

  initMidiListeners: () => {
    if (listenersBound) return;
    listenersBound = true;

    midiService.setEventHandlers({
      onConnectionChange: (status, error) => {
        set({
          connectionStatus: status,
          connectionError: error ?? null,
          sysexEnabled: midiService.isSysExEnabled(),
          transportMode:
            status === 'connected'
              ? midiService.isUsingBluetooth()
                ? 'ble_midi'
                : midiService.isSysExEnabled()
                  ? 'usb_sysex'
                  : 'usb_cc'
              : 'disconnected',
        });
      },

      onPortsChange: (inputs, outputs) => {
        const active = midiService.getActivePortIds();
        set({
          availableInputs: inputs,
          availableOutputs: outputs,
          selectedInputId: active.inputId,
          selectedOutputId: active.outputId,
        });
      },

      onDeviceIdentityReceived: (firmwareVersion, deviceLabel, detectedId) => {
        if (detectedId && detectedId !== get().activeDeviceId) {
          get().setActiveDevice(detectedId);
        }
        set({ firmwareVersion, deviceLabel });
      },

      onCatalogReceived: (identifiedModelBytes) => {
        const deviceId = get().activeDeviceId;
        const profile = getDeviceProfile(deviceId);
        const mapped: Record<string, string[]> = {};
        for (const [modId, bytes] of Object.entries(identifiedModelBytes)) {
          const modDef = profile.moduleMap[modId];
          if (!modDef) continue;
          mapped[modId] = modDef.models
            .filter((m) => bytes.includes(m.modelIdByte))
            .map((m) => m.id);
        }
        set({ identifiedModelIdsByModule: mapped });
      },

      onPatchReceived: (patch) => {
        set((state) => ({
          currentPatchIndex: patch.patchIndex,
          patchName: patch.patchName,
          patchVolume: patch.patchVolume,
          bpm: patch.bpm,
          signalChainOrder: [...patch.signalChainOrder],
          modules: patch.modules,
          isChainIdentified: true,
          identificationSource: 'midi',
          isDirty: false,
          isSyncing: false,
          patchBank: state.patchBank.map((p) =>
            p.patchIndex === patch.patchIndex
              ? { ...p, patchName: patch.patchName }
              : p
          ),
        }));
      },

      onParameterReceived: (moduleId, paramId, value) => {
        set((state) => {
          const currentMod = state.modules[moduleId];
          if (!currentMod) return state;
          return {
            modules: {
              ...state.modules,
              [moduleId]: {
                ...currentMod,
                params: {
                  ...currentMod.params,
                  [paramId]: value,
                },
              },
            },
            isChainIdentified: true,
            identificationSource:
              state.identificationSource === 'none'
                ? 'midi'
                : state.identificationSource,
            isDirty: true,
          };
        });
      },

      onModuleToggleReceived: (moduleId, enabled) => {
        set((state) => {
          const currentMod = state.modules[moduleId];
          if (!currentMod) return state;
          return {
            modules: {
              ...state.modules,
              [moduleId]: {
                ...currentMod,
                enabled,
              },
            },
            isChainIdentified: true,
            identificationSource:
              state.identificationSource === 'none'
                ? 'midi'
                : state.identificationSource,
            isDirty: true,
          };
        });
      },

      onModelChangeReceived: (moduleId, modelId) => {
        const deviceId = get().activeDeviceId;
        const model = getProfileEffectModel(deviceId, moduleId, modelId);
        if (!model) return;
        set((state) => {
          const currentMod = state.modules[moduleId];
          if (!currentMod) return state;
          return {
            modules: {
              ...state.modules,
              [moduleId]: {
                ...currentMod,
                modelId: model.id,
                params: createDefaultParamsForModel(model),
              },
            },
            isChainIdentified: true,
            identificationSource:
              state.identificationSource === 'none'
                ? 'midi'
                : state.identificationSource,
            isDirty: true,
          };
        });
      },

      onProgramChangeReceived: (patchIndex) => {
        const { activeDeviceId, localPatchCache, sysexEnabled } = get();
        const profile = getDeviceProfile(activeDeviceId);
        const clamped = Math.max(
          0,
          Math.min(profile.maxSlots - 1, Math.round(patchIndex))
        );
        const cached = localPatchCache[activeDeviceId]?.[clamped];

        if (cached) {
          set({
            currentPatchIndex: clamped,
            patchName: cached.patchName,
            patchVolume: cached.patchVolume,
            bpm: cached.bpm,
            signalChainOrder: [...cached.signalChainOrder],
            modules: cached.modules,
            isChainIdentified: true,
            identificationSource: 'midi',
            isDirty: false,
          });
        } else {
          const slotLabel =
            activeDeviceId === 'pocket_master'
              ? clamped < 50
                ? `P${String(clamped + 1).padStart(2, '0')}`
                : `F${String(clamped - 49).padStart(2, '0')}`
              : `Slot ${String(clamped).padStart(2, '0')}`;
          set({
            currentPatchIndex: clamped,
            patchName: slotLabel,
            isDirty: false,
          });
        }

        if (sysexEnabled) {
          void get().refreshCurrentPatch();
        }
      },

      onPacketLog: (entry) => {
        set((state) => ({
          midiLogs: [entry, ...state.midiLogs].slice(0, 60),
        }));
      },
    });
  },

  scanPorts: async () => {
    get().initMidiListeners();
    try {
      const { inputs, outputs, sysex } = await midiService.requestAccess();
      set({
        availableInputs: inputs,
        availableOutputs: outputs,
        sysexEnabled: sysex,
        connectionError: null,
      });
    } catch (err) {
      set({
        connectionError:
          err instanceof Error
            ? err.message
            : 'Não foi possível acessar as portas Web MIDI.',
      });
    }
  },

  connectDevice: async (inputId?: string, outputId?: string) => {
    get().initMidiListeners();
    set({ connectionStatus: 'connecting', connectionError: null });
    try {
      const { inputName, outputName, detectedDeviceId } =
        await midiService.connect(inputId, outputId);

      if (detectedDeviceId !== get().activeDeviceId) {
        get().setActiveDevice(detectedDeviceId);
      }

      const active = midiService.getActivePortIds();
      const ports = midiService.getAvailablePorts();
      const profile = getDeviceProfile(detectedDeviceId);

      set({
        connectionStatus: 'connected',
        transportMode: midiService.isSysExEnabled() ? 'usb_sysex' : 'usb_cc',
        sysexEnabled: midiService.isSysExEnabled(),
        availableInputs: ports.inputs,
        availableOutputs: ports.outputs,
        selectedInputId: active.inputId,
        selectedOutputId: active.outputId,
        deviceLabel:
          outputName !== 'None'
            ? outputName
            : inputName !== 'None'
              ? inputName
              : profile.name,
        connectionError: null,
      });

      await get().identifyPedalViaMidi();
    } catch (err) {
      set({
        connectionStatus: 'error',
        connectionError:
          err instanceof Error
            ? err.message
            : 'Falha ao conectar à pedaleira.',
      });
    }
  },

  connectBluetooth: async (showAllDevices = false) => {
    get().initMidiListeners();
    set({ connectionStatus: 'connecting', connectionError: null });
    try {
      const { deviceName, detectedDeviceId } =
        await midiService.connectBluetooth(showAllDevices);
      if (detectedDeviceId !== get().activeDeviceId) {
        get().setActiveDevice(detectedDeviceId);
      }

      set({
        connectionStatus: 'connected',
        transportMode: 'ble_midi',
        sysexEnabled: true,
        deviceLabel: deviceName,
        connectionError: null,
      });

      await get().identifyPedalViaMidi();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Falha ao emparelhar com dispositivo Bluetooth.';
      // If the user simply cancelled the system picker, go back to
      // 'disconnected' instead of showing an error state.
      const isCancelled =
        msg.includes('Nenhum dispositivo selecionado') ||
        msg.includes('User cancelled') ||
        msg.includes('NotFoundError');
      set({
        connectionStatus: isCancelled ? 'disconnected' : 'error',
        connectionError: isCancelled ? null : msg,
      });
      throw err; // re-throw so modal stays open
    }
  },

  disconnectDevice: () => {
    midiService.disconnect();
    const profile = getDeviceProfile(get().activeDeviceId);
    set({
      connectionStatus: 'disconnected',
      transportMode: 'disconnected',
      selectedInputId: null,
      selectedOutputId: null,
      deviceLabel: profile.name,
      firmwareVersion: 'Aguardando MIDI',
      connectionError: null,
    });
  },

  identifyPedalViaMidi: async () => {
    const state = get();
    if (state.connectionStatus !== 'connected') {
      set({
        midiIdentificationNotice:
          'Conecte a pedaleira via USB MIDI primeiro para ler os efeitos e amplificadores.',
      });
      return;
    }

    set({
      isIdentifyingMidi: true,
      midiIdentificationNotice: null,
    });

    try {
      const res = await midiService.identifyHardwareAndSync();
      if (res.detectedDeviceId !== get().activeDeviceId) {
        get().setActiveDevice(res.detectedDeviceId);
      }

      const profile = getDeviceProfile(res.detectedDeviceId);

      if (res.patch) {
        set({
          deviceLabel: res.deviceLabel,
          firmwareVersion: res.firmwareVersion,
          currentPatchIndex: res.patch.patchIndex,
          patchName: res.patch.patchName,
          patchVolume: res.patch.patchVolume,
          bpm: res.patch.bpm,
          signalChainOrder: [...res.patch.signalChainOrder],
          modules: res.patch.modules,
          isChainIdentified: true,
          identificationSource: 'midi',
          isIdentifyingMidi: false,
          midiIdentificationNotice: `Efeitos e amplificadores identificados via SysEx (${profile.name} · ${res.firmwareVersion}).`,
        });
      } else {
        // Hardware connected via USB MIDI (e.g. CC-only or firmware without SysEx catalog reply):
        // Activate the hardware's real MIDI CC/model profile cleanly so the user can inspect & control all blocks via MIDI.
        const blankHardwareMap = createUnidentifiedPatchState(
          res.detectedDeviceId,
          get().currentPatchIndex
        );
        const transportLabel =
          get().transportMode === 'ble_midi' ? 'Bluetooth BLE MIDI' : 'USB MIDI';
        set({
          deviceLabel: res.deviceLabel,
          firmwareVersion: res.firmwareVersion,
          signalChainOrder: [...blankHardwareMap.signalChainOrder],
          modules: blankHardwareMap.modules,
          isChainIdentified: true,
          identificationSource: 'midi',
          isIdentifyingMidi: false,
          midiIdentificationNotice: res.sysexResponded
            ? `Hardware ${profile.name} identificado via ${transportLabel}. Blocos sincronizados para controle direto.`
            : `${profile.name} conectada via ${transportLabel} (sem resposta de dump SysEx). Mapa MIDI de ${profile.modules.length} módulos carregado para controle ao vivo.`,
        });
      }
    } catch (err) {
      set({
        isIdentifyingMidi: false,
        midiIdentificationNotice:
          err instanceof Error
            ? err.message
            : 'Erro ao identificar efeitos via MIDI.',
      });
    }
  },

  selectPatch: async (slotIndex: number) => {
    const { activeDeviceId, connectionStatus, sysexEnabled, localPatchCache } =
      get();
    const profile = getDeviceProfile(activeDeviceId);
    const clamped = Math.max(
      0,
      Math.min(profile.maxSlots - 1, Math.round(slotIndex))
    );

    midiService.sendProgramChange(clamped);

    if (connectionStatus === 'connected' && sysexEnabled) {
      set({ isSyncing: true });
      try {
        const hardwarePatch = await midiService.readCurrentPatch(clamped, 1200);
        set({
          currentPatchIndex: hardwarePatch.patchIndex,
          patchName: hardwarePatch.patchName,
          patchVolume: hardwarePatch.patchVolume,
          bpm: hardwarePatch.bpm,
          signalChainOrder: [...hardwarePatch.signalChainOrder],
          modules: hardwarePatch.modules,
          isChainIdentified: true,
          identificationSource: 'midi',
          isDirty: false,
          isSyncing: false,
        });
        return;
      } catch {
        set({ isSyncing: false });
      }
    }

    const cachedPatch = localPatchCache[activeDeviceId]?.[clamped];
    if (cachedPatch) {
      set({
        currentPatchIndex: clamped,
        patchName: cachedPatch.patchName,
        patchVolume: cachedPatch.patchVolume,
        bpm: cachedPatch.bpm,
        signalChainOrder: [...cachedPatch.signalChainOrder],
        modules: cachedPatch.modules,
        isChainIdentified: true,
        identificationSource: 'midi',
        isDirty: false,
        lastSaveNotice: null,
      });
    } else {
      const blank = createUnidentifiedPatchState(activeDeviceId, clamped);
      set({
        currentPatchIndex: clamped,
        patchName: blank.patchName,
        patchVolume: blank.patchVolume,
        bpm: blank.bpm,
        signalChainOrder: [...blank.signalChainOrder],
        modules: blank.modules,
        isChainIdentified: false,
        identificationSource: 'none',
        isDirty: false,
        lastSaveNotice: null,
      });
    }
  },

  refreshCurrentPatch: async () => {
    const { connectionStatus, sysexEnabled, currentPatchIndex } = get();
    if (connectionStatus !== 'connected' || !sysexEnabled) return;

    set({ isSyncing: true });
    try {
      const hardwarePatch = await midiService.readCurrentPatch(
        currentPatchIndex,
        1400
      );
      set({
        currentPatchIndex: hardwarePatch.patchIndex,
        patchName: hardwarePatch.patchName,
        patchVolume: hardwarePatch.patchVolume,
        bpm: hardwarePatch.bpm,
        signalChainOrder: [...hardwarePatch.signalChainOrder],
        modules: hardwarePatch.modules,
        isChainIdentified: true,
        identificationSource: 'midi',
        isDirty: false,
        isSyncing: false,
      });
    } catch {
      set({ isSyncing: false });
    }
  },

  renamePatch: (name: string) => {
    const trimmed = name.slice(0, GP5_SYSEX_PROTOCOL.MAX_PATCH_NAME_LENGTH);
    set({
      patchName: trimmed,
      isDirty: true,
    });
  },

  setPatchVolume: (volume: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    midiService.sendPatchVolume(clamped);
    set({
      patchVolume: clamped,
      isDirty: true,
    });
  },

  setBpm: (bpm: number) => {
    const clamped = Math.max(40, Math.min(240, Math.round(bpm)));
    midiService.sendBpm(clamped);
    set({
      bpm: clamped,
      isDirty: true,
    });
  },

  selectModule: (moduleId: string) => {
    set({ selectedModuleId: moduleId });
  },

  toggleModule: (moduleId: string) => {
    const current = get().modules[moduleId];
    if (!current) return;
    const nextEnabled = !current.enabled;

    // Check GP-5 simultaneous active blocks hardware restriction (max 9)
    if (nextEnabled && get().activeDeviceId === 'gp5') {
      const activeCount = Object.values(get().modules).filter((m) => m.enabled).length;
      if (activeCount >= 9) {
        set({
          midiIdentificationNotice:
            'A Valeton GP-5 suporta até 9 módulos simultâneos ativos. Desative um bloco antes de ligar outro.',
        });
        return;
      }
    }

    midiService.sendModuleToggle(moduleId, nextEnabled);

    set((state) => ({
      modules: {
        ...state.modules,
        [moduleId]: {
          ...state.modules[moduleId],
          enabled: nextEnabled,
        },
      },
      isDirty: true,
    }));
  },

  setModuleModel: (moduleId: string, modelId: string) => {
    const deviceId = get().activeDeviceId;
    const model = getProfileEffectModel(deviceId, moduleId, modelId);
    if (!model) return;

    const defaultParams = createDefaultParamsForModel(model);
    midiService.sendModelChange(moduleId, model.id);

    set((state) => ({
      modules: {
        ...state.modules,
        [moduleId]: {
          ...state.modules[moduleId],
          modelId: model.id,
          params: defaultParams,
        },
      },
      isDirty: true,
    }));
  },

  setParameter: (moduleId: string, paramId: string, value: number) => {
    const activeModelId = get().modules[moduleId]?.modelId;
    midiService.sendParameterChange(moduleId, paramId, value, activeModelId);

    set((state) => {
      const mod = state.modules[moduleId];
      if (!mod) return state;
      return {
        modules: {
          ...state.modules,
          [moduleId]: {
            ...mod,
            params: {
              ...mod.params,
              [paramId]: value,
            },
          },
        },
        isDirty: true,
      };
    });
  },

  moveModuleInChain: (fromIndex: number, toIndex: number) => {
    const currentOrder = [...get().signalChainOrder];
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= currentOrder.length ||
      toIndex >= currentOrder.length ||
      fromIndex === toIndex
    ) {
      return;
    }

    const [moved] = currentOrder.splice(fromIndex, 1);
    currentOrder.splice(toIndex, 0, moved);

    midiService.sendChainReorder(currentOrder);

    set({
      signalChainOrder: currentOrder,
      isDirty: true,
    });
  },

  resetModuleToDefaults: (moduleId: string) => {
    const { activeDeviceId, modules } = get();
    const modState = modules[moduleId];
    if (!modState) return;
    const model = getProfileEffectModel(
      activeDeviceId,
      moduleId,
      modState.modelId
    );
    if (!model) return;

    const defaults = createDefaultParamsForModel(model);
    for (const [paramId, val] of Object.entries(defaults)) {
      midiService.sendParameterChange(moduleId, paramId, val, model.id);
    }

    set((state) => ({
      modules: {
        ...state.modules,
        [moduleId]: {
          ...state.modules[moduleId],
          params: defaults,
        },
      },
      isDirty: true,
    }));
  },

  resetPatchToBlank: () => {
    const { activeDeviceId, currentPatchIndex } = get();
    const profile = getDeviceProfile(activeDeviceId);
    const blank = createUnidentifiedPatchState(activeDeviceId, currentPatchIndex);

    midiService.sendChainReorder(blank.signalChainOrder);
    for (const modDef of profile.modules) {
      midiService.sendModuleToggle(modDef.id, false);
    }

    set({
      patchName: blank.patchName,
      patchVolume: blank.patchVolume,
      bpm: blank.bpm,
      signalChainOrder: [...blank.signalChainOrder],
      modules: blank.modules,
      isChainIdentified: false,
      identificationSource: 'none',
      isDirty: false,
      aiToneNotes: null,
      aiError: null,
      midiIdentificationNotice: null,
    });
  },

  generateToneWithAI: async (prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      set({ aiError: 'Descreva o timbre que você deseja gerar.' });
      return;
    }

    const { activeDeviceId, currentPatchIndex, guitarSetup } = get();
    set({
      isGeneratingTone: true,
      aiError: null,
      lastAiPrompt: trimmed,
    });

    try {
      const response = await fetch('/api/ai/generate-tone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          deviceId: activeDeviceId,
          guitarContext: buildGuitarAiPromptContext(guitarSetup),
        }),
      });

      const data = await parseApiJsonResponse(response, 'Erro ao gerar timbre');

      const normalized = normalizeAiPatchResponse(
        activeDeviceId,
        currentPatchIndex,
        data
      );

      dispatchPatchToHardware(
        activeDeviceId,
        normalized.signalChainOrder,
        normalized.patchVolume,
        normalized.bpm,
        normalized.modules
      );

      const focusModule = normalized.modules.AMP?.enabled
        ? 'AMP'
        : normalized.modules.NS?.enabled
          ? 'NS'
          : (normalized.signalChainOrder.find(
              (id) => normalized.modules[id]?.enabled
            ) ?? 'AMP');

      set({
        patchName: normalized.patchName,
        patchVolume: normalized.patchVolume,
        bpm: normalized.bpm,
        signalChainOrder: normalized.signalChainOrder,
        modules: normalized.modules,
        selectedModuleId: focusModule,
        isChainIdentified: true,
        identificationSource: 'ai',
        isDirty: true,
        isGeneratingTone: false,
        aiError: null,
        aiToneNotes: normalized.reasoning,
      });
    } catch (err) {
      set({
        isGeneratingTone: false,
        aiError:
          err instanceof Error
            ? err.message
            : 'Não foi possível gerar o timbre com a IA.',
      });
    }
  },

  modelToneWithAI: async (instruction: string) => {
    const trimmed = instruction.trim();
    if (!trimmed) {
      set({ aiError: 'Descreva a mudança que deseja aplicar ao timbre.' });
      return;
    }

    const state = get();
    const { activeDeviceId, currentPatchIndex, guitarSetup } = state;

    set({
      isModelingTone: true,
      aiError: null,
    });

    try {
      const currentPatchPayload = {
        patchName: state.patchName,
        patchVolume: state.patchVolume,
        bpm: state.bpm,
        signalChainOrder: state.signalChainOrder,
        modules: Object.entries(state.modules).map(([moduleId, mod]) => ({
          moduleId,
          enabled: mod.enabled,
          modelId: mod.modelId,
          params: Object.entries(mod.params).map(([paramId, value]) => ({
            paramId,
            value,
          })),
        })),
      };

      const response = await fetch('/api/ai/model-tone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction: trimmed,
          deviceId: activeDeviceId,
          currentPatch: currentPatchPayload,
          guitarContext: buildGuitarAiPromptContext(guitarSetup),
        }),
      });

      const data = await parseApiJsonResponse(response, 'Erro ao modelar timbre');

      const normalized = normalizeAiPatchResponse(
        activeDeviceId,
        currentPatchIndex,
        data
      );

      dispatchPatchToHardware(
        activeDeviceId,
        normalized.signalChainOrder,
        normalized.patchVolume,
        normalized.bpm,
        normalized.modules
      );

      set({
        patchName: normalized.patchName,
        patchVolume: normalized.patchVolume,
        bpm: normalized.bpm,
        signalChainOrder: normalized.signalChainOrder,
        modules: normalized.modules,
        isChainIdentified: true,
        identificationSource: 'ai',
        isDirty: true,
        isModelingTone: false,
        aiError: null,
        aiToneNotes: normalized.reasoning,
      });
    } catch (err) {
      set({
        isModelingTone: false,
        aiError:
          err instanceof Error
            ? err.message
            : 'Não foi possível modelar o timbre.',
      });
    }
  },

  saveCurrentPatch: async (targetSlot?: number, newName?: string) => {
    const state = get();
    const profile = getDeviceProfile(state.activeDeviceId);
    const slot =
      typeof targetSlot === 'number'
        ? Math.max(0, Math.min(profile.maxSlots - 1, Math.round(targetSlot)))
        : state.currentPatchIndex;
    const finalName =
      (newName ?? state.patchName).trim() ||
      `Patch ${String(slot).padStart(2, '0')}`;

    set({ isSaving: true, lastSaveNotice: null });

    const patchSnapshot: GP5PatchState = {
      patchIndex: slot,
      patchName: finalName,
      patchVolume: state.patchVolume,
      bpm: state.bpm,
      signalChainOrder: [...state.signalChainOrder] as GP5ModuleId[],
      modules: JSON.parse(JSON.stringify(state.modules)) as Record<
        GP5ModuleId,
        GP5ModuleRuntimeState
      >,
    };

    try {
      const { hardwareAcked } = await midiService.savePreset(
        slot,
        finalName,
        patchSnapshot
      );

      const deviceCache = state.localPatchCache[state.activeDeviceId] ?? {};
      const updatedCache = {
        ...state.localPatchCache,
        [state.activeDeviceId]: {
          ...deviceCache,
          [slot]: patchSnapshot,
        },
      };
      persistCachedPatches(updatedCache);

      set((curr) => ({
        currentPatchIndex: slot,
        patchName: finalName,
        isDirty: false,
        isSaving: false,
        localPatchCache: updatedCache,
        patchBank: curr.patchBank.map((p) =>
          p.patchIndex === slot
            ? {
                ...p,
                patchName: finalName,
                category: 'Salvo',
                isUserModified: true,
              }
            : p
        ),
        lastSaveNotice: hardwareAcked
          ? `Salvo no slot ${String(slot).padStart(2, '0')} (${profile.shortLabel})`
          : `Preset SysEx salvo no slot ${String(slot).padStart(2, '0')}`,
      }));
    } catch {
      set({
        isSaving: false,
        lastSaveNotice: 'Falha ao salvar — verifique a conexão MIDI (USB ou Bluetooth)',
      });
    }
  },

  toggleTuner: () => {
    const next = !get().tunerActive;
    midiService.sendTunerToggle(next);
    set({ tunerActive: next });
  },

  clearMidiLogs: () => {
    set({ midiLogs: [] });
  },

  clearSaveNotice: () => {
    set({ lastSaveNotice: null });
  },

  clearAiError: () => {
    set({ aiError: null });
  },

  clearMidiNotice: () => {
    set({ midiIdentificationNotice: null });
  },
}));
