/**
 * Multi-Pedal Web MIDI & SysEx Communication Service
 * Supports Valeton GP-5 and Sonicake Pocket Master (QME-10).
 * Handles USB-MIDI discovery, hardware identification, bidirectional SysEx framing,
 * 50ms per-parameter debouncing, and preset persistence.
 */

import {
  computeSysExChecksum,
  createDefaultParamsForModel,
  decode7BitToAscii,
  decodeNibblesToU16,
  denormalizeWireValueToParam,
  encodeAsciiTo7Bit,
  encodeU16ToNibbles,
  GP5_SYSEX_PROTOCOL,
  GP5ModuleId,
  GP5ModuleRuntimeState,
  GP5PatchState,
  normalizeParamToWireValue,
} from '../data/gp5Definitions';
import {
  createUnidentifiedPatchState,
  getDeviceProfile,
  getProfileEffectModel,
  getProfileEffectModelByByte,
  getProfileModule,
  PEDAL_PROFILES,
  PedalDeviceId,
} from '../data/deviceProfiles';
import { bleMidiTransport, BleMidiTransport } from './bleMidiService';

export type MidiConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

export interface MidiPortInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
}

export interface MidiPacketLog {
  id: string;
  timestamp: number;
  direction: 'TX' | 'RX';
  protocol: 'SysEx' | 'CC' | 'PC';
  label: string;
  hex: string;
  byteCount: number;
  bytes: number[];
}

export interface HardwareIdentificationResult {
  detectedDeviceId: PedalDeviceId;
  firmwareVersion: string;
  deviceLabel: string;
  patch: GP5PatchState | null;
  identifiedModelBytes: Record<string, number[]>;
  sysexResponded: boolean;
}

export type MidiServiceEvents = {
  onConnectionChange?: (status: MidiConnectionStatus, error?: string) => void;
  onPortsChange?: (inputs: MidiPortInfo[], outputs: MidiPortInfo[]) => void;
  onPatchReceived?: (patch: GP5PatchState) => void;
  onParameterReceived?: (
    moduleId: string,
    paramId: string,
    value: number
  ) => void;
  onModuleToggleReceived?: (moduleId: string, enabled: boolean) => void;
  onModelChangeReceived?: (moduleId: string, modelId: string) => void;
  onProgramChangeReceived?: (patchIndex: number) => void;
  onDeviceIdentityReceived?: (
    firmwareVersion: string,
    deviceLabel: string,
    detectedDeviceId?: PedalDeviceId
  ) => void;
  onCatalogReceived?: (identifiedModelBytes: Record<string, number[]>) => void;
  onPacketLog?: (entry: MidiPacketLog) => void;
};

interface PendingDebouncedWrite {
  timer: ReturnType<typeof setTimeout>;
  moduleId: string;
  paramId: string;
  value: number;
  modelId?: string;
}

export function formatBytesToHex(bytes: Uint8Array | number[]): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');
}

export class GP5MidiService {
  private midiAccess: MIDIAccess | null = null;
  private activeInput: MIDIInput | null = null;
  private activeOutput: MIDIOutput | null = null;
  private isBluetoothConnected = false;
  private bluetoothDeviceName = '';
  private status: MidiConnectionStatus = 'disconnected';
  private sysexGranted = false;
  private activeDeviceId: PedalDeviceId = 'gp5';

  private events: MidiServiceEvents = {};
  private pendingParamWrites = new Map<string, PendingDebouncedWrite>();
  private pendingPatchReadResolver: ((patch: GP5PatchState) => void) | null = null;
  private pendingPatchReadRejecter: ((err: Error) => void) | null = null;
  private pendingCatalogResolver:
    | ((catalog: Record<string, number[]>) => void)
    | null = null;
  private pendingIdentityResolver:
    | ((info: { fw: string; label: string; deviceId?: PedalDeviceId }) => void)
    | null = null;
  private pendingSaveAckResolver: ((ok: boolean) => void) | null = null;
  private packetCounter = 0;

  public setActiveDeviceId(deviceId: PedalDeviceId): void {
    this.flushPendingParameterWrites();
    this.activeDeviceId = deviceId;
  }

  public getActiveDeviceId(): PedalDeviceId {
    return this.activeDeviceId;
  }

  public setEventHandlers(handlers: MidiServiceEvents): void {
    this.events = { ...this.events, ...handlers };
  }

  public isWebMidiSupported(): boolean {
    return (
      (typeof navigator !== 'undefined' &&
        typeof navigator.requestMIDIAccess === 'function') ||
      BleMidiTransport.isSupported()
    );
  }

  public isBluetoothSupported(): boolean {
    return BleMidiTransport.isSupported();
  }

  public isUsingBluetooth(): boolean {
    return this.isBluetoothConnected;
  }

  public getBluetoothDeviceName(): string {
    return this.bluetoothDeviceName;
  }

  public isSysExEnabled(): boolean {
    return this.sysexGranted;
  }

  public getStatus(): MidiConnectionStatus {
    return this.status;
  }

  public getActivePortIds(): { inputId: string | null; outputId: string | null } {
    return {
      inputId: this.activeInput?.id ?? null,
      outputId: this.activeOutput?.id ?? null,
    };
  }

  public getAvailablePorts(): { inputs: MidiPortInfo[]; outputs: MidiPortInfo[] } {
    if (!this.midiAccess) {
      return { inputs: [], outputs: [] };
    }

    const inputs: MidiPortInfo[] = [];
    this.midiAccess.inputs.forEach((input) => {
      inputs.push({
        id: input.id,
        name: input.name || 'Unknown MIDI Input',
        manufacturer: input.manufacturer || 'Generic',
        state: input.state,
      });
    });

    const outputs: MidiPortInfo[] = [];
    this.midiAccess.outputs.forEach((output) => {
      outputs.push({
        id: output.id,
        name: output.name || 'Unknown MIDI Output',
        manufacturer: output.manufacturer || 'Generic',
        state: output.state,
      });
    });

    return { inputs, outputs };
  }

  public async requestAccess(): Promise<{
    inputs: MidiPortInfo[];
    outputs: MidiPortInfo[];
    sysex: boolean;
  }> {
    if (!this.isWebMidiSupported()) {
      const msg =
        'Web MIDI API não é suportada neste navegador. Use Chrome, Edge ou Opera via HTTPS.';
      this.setStatus('error', msg);
      throw new Error(msg);
    }

    this.setStatus('connecting');

    try {
      this.midiAccess = await navigator.requestMIDIAccess({ sysex: true });
      this.sysexGranted = true;
    } catch {
      try {
        this.midiAccess = await navigator.requestMIDIAccess({ sysex: false });
        this.sysexGranted = false;
      } catch (err) {
        const msg =
          err instanceof Error
            ? `Acesso MIDI negado: ${err.message}`
            : 'Permissão MIDI negada pelo navegador.';
        this.setStatus('error', msg);
        throw new Error(msg);
      }
    }

    this.midiAccess.onstatechange = () => {
      const ports = this.getAvailablePorts();
      this.events.onPortsChange?.(ports.inputs, ports.outputs);

      if (this.activeInput && this.activeInput.state === 'disconnected') {
        this.disconnect();
      }
    };

    const ports = this.getAvailablePorts();
    this.events.onPortsChange?.(ports.inputs, ports.outputs);
    return { ...ports, sysex: this.sysexGranted };
  }

  public detectDeviceFromPortName(portName: string): PedalDeviceId | null {
    const lower = portName.toLowerCase();
    for (const profile of Object.values(PEDAL_PROFILES)) {
      if (profile.portKeywords.some((kw) => lower.includes(kw))) {
        return profile.id;
      }
    }
    return null;
  }

  public async connectBluetooth(showAllDevices = false): Promise<{
    deviceName: string;
    detectedDeviceId: PedalDeviceId;
  }> {
    this.flushPendingParameterWrites();
    this.detachListeners();
    if (this.activeInput) {
      try {
        this.activeInput.close();
      } catch {
        // Ignore
      }
      this.activeInput = null;
    }
    if (this.activeOutput) {
      try {
        this.activeOutput.close();
      } catch {
        // Ignore
      }
      this.activeOutput = null;
    }

    this.setStatus('connecting');
    try {
      bleMidiTransport.setCallbacks(
        (data: Uint8Array) => {
          this.handleMidiData(data);
        },
        () => {
          this.isBluetoothConnected = false;
          this.bluetoothDeviceName = '';
          this.setStatus('disconnected', 'Dispositivo Bluetooth desconectado');
        }
      );

      const deviceName = await bleMidiTransport.connect(showAllDevices);
      this.isBluetoothConnected = true;
      this.bluetoothDeviceName = deviceName;
      this.sysexGranted = true; // BLE MIDI transports raw SysEx chunks natively

      const detected = this.detectDeviceFromPortName(deviceName) ?? this.activeDeviceId;
      this.activeDeviceId = detected;
      this.setStatus('connected');

      return {
        deviceName,
        detectedDeviceId: detected,
      };
    } catch (err) {
      this.isBluetoothConnected = false;
      this.bluetoothDeviceName = '';
      const msg = err instanceof Error ? err.message : 'Falha ao conectar Bluetooth MIDI';
      this.setStatus('error', msg);
      throw new Error(msg);
    }
  }
  public async connect(
    preferredInputId?: string,
    preferredOutputId?: string
  ): Promise<{
    inputName: string;
    outputName: string;
    detectedDeviceId: PedalDeviceId;
  }> {
    if (!this.midiAccess) {
      await this.requestAccess();
    }
    if (!this.midiAccess) {
      throw new Error('Subsistema MIDI indisponível.');
    }

    this.detachListeners();

    const inputs = Array.from(this.midiAccess.inputs.values());
    const outputs = Array.from(this.midiAccess.outputs.values());

    const activeKeywords = getDeviceProfile(this.activeDeviceId).portKeywords;
    const allKeywords = [
      ...activeKeywords,
      ...PEDAL_PROFILES.gp5.portKeywords,
      ...PEDAL_PROFILES.pocket_master.portKeywords,
      'hotone',
    ];

    const matchesPedal = (port: MIDIPort): boolean => {
      const haystack = `${port.name ?? ''} ${port.manufacturer ?? ''}`.toLowerCase();
      return allKeywords.some((kw) => haystack.includes(kw));
    };

    const selectedInput =
      (preferredInputId
        ? inputs.find((i) => i.id === preferredInputId)
        : undefined) ??
      inputs.find(matchesPedal) ??
      inputs[0] ??
      null;

    const selectedOutput =
      (preferredOutputId
        ? outputs.find((o) => o.id === preferredOutputId)
        : undefined) ??
      outputs.find(matchesPedal) ??
      outputs[0] ??
      null;

    if (!selectedInput && !selectedOutput) {
      this.setStatus(
        'disconnected',
        'Nenhum dispositivo USB MIDI detectado. Conecte a Valeton GP-5 ou Sonicake Pocket Master via USB-C.'
      );
      throw new Error(
        'Nenhum dispositivo USB MIDI encontrado. Conecte sua pedaleira via USB-C.'
      );
    }

    if (selectedInput) {
      await selectedInput.open();
      selectedInput.onmidimessage = this.handleMidiMessage;
      this.activeInput = selectedInput;
    }

    if (selectedOutput) {
      await selectedOutput.open();
      this.activeOutput = selectedOutput;
    }

    const detectedFromPort =
      this.detectDeviceFromPortName(
        `${selectedOutput?.name ?? ''} ${selectedInput?.name ?? ''}`
      ) ?? this.activeDeviceId;

    this.activeDeviceId = detectedFromPort;
    this.setStatus('connected');

    return {
      inputName: this.activeInput?.name ?? 'None',
      outputName: this.activeOutput?.name ?? 'None',
      detectedDeviceId: detectedFromPort,
    };
  }

  public disconnect(): void {
    this.flushPendingParameterWrites();
    this.detachListeners();

    if (this.isBluetoothConnected) {
      bleMidiTransport.disconnect();
      this.isBluetoothConnected = false;
      this.bluetoothDeviceName = '';
    }

    if (this.activeInput) {
      try {
        this.activeInput.close();
      } catch {
        // Ignore
      }
      this.activeInput = null;
    }

    if (this.activeOutput) {
      try {
        this.activeOutput.close();
      } catch {
        // Ignore
      }
      this.activeOutput = null;
    }

    this.setStatus('disconnected');
  }

  private detachListeners(): void {
    if (this.activeInput) {
      this.activeInput.onmidimessage = null;
    }
  }

  private setStatus(status: MidiConnectionStatus, error?: string): void {
    this.status = status;
    this.events.onConnectionChange?.(status, error);
  }

  // -------------------------------------------------------------------------
  // SysEx Packet Construction (Active Hardware Profile)
  // -------------------------------------------------------------------------

  public buildSysExPacket(opcode: number, payload: number[]): number[] {
    const profile = getDeviceProfile(this.activeDeviceId);
    const body = [
      ...GP5_SYSEX_PROTOCOL.MANUFACTURER_ID,
      ...profile.sysexHeader,
      opcode & 0x7f,
      ...payload.map((b) => b & 0x7f),
    ];
    const checksum = computeSysExChecksum(body);
    return [
      GP5_SYSEX_PROTOCOL.START_BYTE,
      ...body,
      checksum,
      GP5_SYSEX_PROTOCOL.END_BYTE,
    ];
  }

  private sendRawBytes(
    bytes: number[],
    protocol: MidiPacketLog['protocol'],
    label: string
  ): boolean {
    const sanitized = bytes.map((b, idx) => {
      const isStatus = idx === 0;
      const isSysExEnd =
        protocol === 'SysEx' && idx === bytes.length - 1;
      if (isStatus || isSysExEnd) return b & 0xff;
      return b & 0x7f;
    });

    this.emitPacketLog('TX', protocol, label, sanitized);

    if (this.status !== 'connected') {
      return false;
    }

    // Route to Web Bluetooth transport if connected via BLE MIDI
    if (this.isBluetoothConnected) {
      void bleMidiTransport.sendMidiBytes(sanitized);
      return true;
    }

    if (!this.activeOutput) {
      return false;
    }

    if (protocol === 'SysEx' && !this.sysexGranted) {
      return false;
    }

    try {
      this.activeOutput.send(sanitized);
      return true;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Falha ao enviar pacote MIDI';
      this.events.onConnectionChange?.('error', msg);
      return false;
    }
  }

  private emitPacketLog(
    direction: 'TX' | 'RX',
    protocol: MidiPacketLog['protocol'],
    label: string,
    bytes: number[]
  ): void {
    this.packetCounter += 1;
    this.events.onPacketLog?.({
      id: `pkt-${Date.now()}-${this.packetCounter}`,
      timestamp: Date.now(),
      direction,
      protocol,
      label,
      hex: formatBytesToHex(bytes),
      byteCount: bytes.length,
      bytes,
    });
  }

  // -------------------------------------------------------------------------
  // Hardware Identification & Patch Reading over MIDI
  // -------------------------------------------------------------------------

  public async identifyHardwareAndSync(): Promise<HardwareIdentificationResult> {
    if (this.status !== 'connected') {
      throw new Error('Conecte uma pedaleira via USB ou Bluetooth MIDI antes de identificar.');
    }

    let detectedDeviceId = this.activeDeviceId;
    let firmwareVersion = this.isBluetoothConnected ? 'BLE MIDI' : 'USB MIDI';
    let deviceLabel = this.isBluetoothConnected
      ? this.bluetoothDeviceName
      : getDeviceProfile(detectedDeviceId).name;
    let sysexResponded = false;
    let identifiedModelBytes: Record<string, number[]> = {};
    let patch: GP5PatchState | null = null;

    if (this.sysexGranted && (this.activeOutput || this.isBluetoothConnected)) {
      const idTimeout = this.isBluetoothConnected ? 1400 : 700;
      const catTimeout = this.isBluetoothConnected ? 1500 : 800;
      const patchTimeout = this.isBluetoothConnected ? 1800 : 1000;

      // 1. Universal Device Inquiry (F0 7E 7F 06 01 F7)
      const identityPromise = new Promise<{
        fw: string;
        label: string;
        deviceId?: PedalDeviceId;
      } | null>((resolve) => {
        const timer = setTimeout(() => {
          this.pendingIdentityResolver = null;
          resolve(null);
        }, idTimeout);
        this.pendingIdentityResolver = (info) => {
          clearTimeout(timer);
          this.pendingIdentityResolver = null;
          resolve(info);
        };
      });

      this.sendRawBytes(
        [...GP5_SYSEX_PROTOCOL.UNIVERSAL_DEVICE_INQUIRY],
        'SysEx',
        'Universal Device Inquiry'
      );

      const idRes = await identityPromise;
      if (idRes) {
        sysexResponded = true;
        firmwareVersion = idRes.fw;
        deviceLabel = idRes.label;
        if (idRes.deviceId) {
          detectedDeviceId = idRes.deviceId;
          this.activeDeviceId = idRes.deviceId;
        }
      }

      // 2. Query installed effects / amps catalog on the pedal (0x1C)
      const catalogPromise = new Promise<Record<string, number[]> | null>(
        (resolve) => {
          const timer = setTimeout(() => {
            this.pendingCatalogResolver = null;
            resolve(null);
          }, catTimeout);
          this.pendingCatalogResolver = (catalog) => {
            clearTimeout(timer);
            this.pendingCatalogResolver = null;
            resolve(catalog);
          };
        }
      );

      const catalogReq = this.buildSysExPacket(0x1c, [0x7f]);
      this.sendRawBytes(
        catalogReq,
        'SysEx',
        `Query Installed Effects & Amps (${getDeviceProfile(this.activeDeviceId).shortLabel})`
      );

      const catalogRes = await catalogPromise;
      if (catalogRes) {
        sysexResponded = true;
        identifiedModelBytes = catalogRes;
      }

      // 3. Query active patch buffer & parameter values (0x11)
      try {
        patch = await this.readCurrentPatch(undefined, patchTimeout);
        sysexResponded = true;
      } catch {
        patch = null;
      }
    }

    return {
      detectedDeviceId,
      firmwareVersion,
      deviceLabel,
      patch,
      identifiedModelBytes,
      sysexResponded,
    };
  }

  public readCurrentPatch(
    patchIndex?: number,
    timeoutMs = 1500
  ): Promise<GP5PatchState> {
    const targetSlot =
      typeof patchIndex === 'number'
        ? Math.max(0, Math.min(99, patchIndex))
        : 0x7f;

    const packet = this.buildSysExPacket(
      GP5_SYSEX_PROTOCOL.OPCODES.READ_PATCH,
      [targetSlot]
    );

    if (this.pendingPatchReadRejecter) {
      this.pendingPatchReadRejecter(
        new Error('Superseded by newer patch read request.')
      );
      this.pendingPatchReadResolver = null;
      this.pendingPatchReadRejecter = null;
    }

    return new Promise<GP5PatchState>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingPatchReadResolver = null;
        this.pendingPatchReadRejecter = null;
        reject(new Error('Tempo esgotado aguardando resposta SysEx da pedaleira.'));
      }, timeoutMs);

      this.pendingPatchReadResolver = (patch) => {
        clearTimeout(timer);
        this.pendingPatchReadResolver = null;
        this.pendingPatchReadRejecter = null;
        resolve(patch);
      };

      this.pendingPatchReadRejecter = (err) => {
        clearTimeout(timer);
        this.pendingPatchReadResolver = null;
        this.pendingPatchReadRejecter = null;
        reject(err);
      };

      const sent = this.sendRawBytes(
        packet,
        'SysEx',
        targetSlot === 0x7f
          ? 'Read Active Patch Buffer'
          : `Read Patch Slot ${String(targetSlot).padStart(2, '0')}`
      );

      if (!sent && this.status !== 'connected') {
        clearTimeout(timer);
        this.pendingPatchReadResolver = null;
        this.pendingPatchReadRejecter = null;
        reject(new Error('Pedaleira não conectada via MIDI.'));
      }
    });
  }

  // -------------------------------------------------------------------------
  // Real-Time Parameter Updates (50ms Per-Parameter Debounce)
  // -------------------------------------------------------------------------

  public sendParameterChange(
    moduleId: string,
    paramId: string,
    value: number,
    modelId?: string
  ): void {
    const key = `${this.activeDeviceId}:${moduleId}:${paramId}`;
    const existing = this.pendingParamWrites.get(key);
    if (existing) {
      clearTimeout(existing.timer);
    }

    const timer = setTimeout(() => {
      this.pendingParamWrites.delete(key);
      this.transmitParameterPacket(moduleId, paramId, value, modelId);
    }, GP5_SYSEX_PROTOCOL.PARAMETER_DEBOUNCE_MS);

    this.pendingParamWrites.set(key, {
      timer,
      moduleId,
      paramId,
      value,
      modelId,
    });
  }

  public flushPendingParameterWrites(): void {
    for (const [key, entry] of this.pendingParamWrites.entries()) {
      clearTimeout(entry.timer);
      this.pendingParamWrites.delete(key);
      this.transmitParameterPacket(
        entry.moduleId,
        entry.paramId,
        entry.value,
        entry.modelId
      );
    }
  }

  private transmitParameterPacket(
    moduleId: string,
    paramId: string,
    value: number,
    modelId?: string
  ): void {
    const modDef = getProfileModule(this.activeDeviceId, moduleId);
    if (!modDef) return;

    const model =
      (modelId ? modDef.models.find((m) => m.id === modelId) : undefined) ??
      modDef.models.find((m) => m.parameters.some((p) => p.id === paramId)) ??
      modDef.models[0];
    const paramDef = model?.parameters.find((p) => p.id === paramId);
    if (!paramDef) return;

    const wireVal = normalizeParamToWireValue(paramDef, value);
    const valueNibbles = encodeU16ToNibbles(wireVal);

    const packet = this.buildSysExPacket(
      GP5_SYSEX_PROTOCOL.OPCODES.WRITE_PARAM,
      [
        modDef.sysexAddress.moduleByte,
        paramDef.paramByte,
        ...valueNibbles,
      ]
    );

    this.sendRawBytes(
      packet,
      'SysEx',
      `Set ${moduleId}.${paramDef.shortName} = ${value}`
    );
  }

  // -------------------------------------------------------------------------
  // Module Bypass, Model Switching & Chain Order
  // -------------------------------------------------------------------------

  public sendModuleToggle(moduleId: string, enabled: boolean): void {
    const modDef = getProfileModule(this.activeDeviceId, moduleId);
    if (!modDef) return;

    const profile = getDeviceProfile(this.activeDeviceId);
    const stateByte = enabled ? 0x01 : 0x00;

    const sysexPacket = this.buildSysExPacket(
      GP5_SYSEX_PROTOCOL.OPCODES.TOGGLE_MODULE,
      [
        modDef.sysexAddress.moduleByte,
        modDef.sysexAddress.bypassParamByte,
        stateByte,
      ]
    );
    this.sendRawBytes(
      sysexPacket,
      'SysEx',
      `Toggle ${moduleId} -> ${enabled ? 'ON' : 'BYPASS'}`
    );

    const ccStatus = 0xb0 | (profile.globalCC.MIDI_CHANNEL & 0x0f);
    const ccValue = enabled ? 127 : 0;
    this.sendRawBytes(
      [ccStatus, modDef.bypassCC, ccValue],
      'CC',
      `CC#${modDef.bypassCC} (${moduleId}) = ${ccValue}`
    );
  }

  public sendModelChange(moduleId: string, modelId: string): void {
    const modDef = getProfileModule(this.activeDeviceId, moduleId);
    const model = getProfileEffectModel(this.activeDeviceId, moduleId, modelId);
    if (!modDef || !model) return;

    const modelNibbles = encodeU16ToNibbles(model.modelIdByte);
    const packet = this.buildSysExPacket(
      GP5_SYSEX_PROTOCOL.OPCODES.SELECT_MODEL,
      [
        modDef.sysexAddress.moduleByte,
        modDef.sysexAddress.modelParamByte,
        ...modelNibbles,
      ]
    );

    this.sendRawBytes(
      packet,
      'SysEx',
      `Model ${moduleId} -> ${model.name} (0x${model.modelIdByte
        .toString(16)
        .toUpperCase()
        .padStart(4, '0')})`
    );
  }

  public sendChainReorder(order: string[]): void {
    const profile = getDeviceProfile(this.activeDeviceId);
    const orderBytes = order
      .map((id) => profile.moduleMap[id]?.sysexAddress.moduleByte)
      .filter((b): b is number => typeof b === 'number');

    const packet = this.buildSysExPacket(
      GP5_SYSEX_PROTOCOL.OPCODES.REORDER_CHAIN,
      orderBytes
    );
    this.sendRawBytes(
      packet,
      'SysEx',
      `Chain Order: ${order.join(' → ')}`
    );
  }

  // -------------------------------------------------------------------------
  // Program Change, Volume, BPM, Tuner & Preset Saving
  // -------------------------------------------------------------------------

  public sendProgramChange(patchIndex: number): void {
    const profile = getDeviceProfile(this.activeDeviceId);
    const clamped = Math.max(
      0,
      Math.min(profile.maxSlots - 1, Math.round(patchIndex))
    );
    const ccStatus = 0xb0 | (profile.globalCC.MIDI_CHANNEL & 0x0f);
    const pcStatus = 0xc0 | (profile.globalCC.MIDI_CHANNEL & 0x0f);

    const ccPatchValue =
      this.activeDeviceId === 'pocket_master' ? clamped + 1 : clamped;

    this.sendRawBytes(
      [ccStatus, profile.globalCC.PATCH_SELECT, ccPatchValue],
      'CC',
      `Patch Select CC#${profile.globalCC.PATCH_SELECT} -> ${String(
        ccPatchValue
      ).padStart(2, '0')}`
    );
    this.sendRawBytes(
      [pcStatus, clamped],
      'PC',
      `Program Change -> ${String(clamped).padStart(2, '0')}`
    );
  }

  public sendPatchVolume(volume0to100: number): void {
    const profile = getDeviceProfile(this.activeDeviceId);
    const clamped = Math.max(0, Math.min(100, Math.round(volume0to100)));
    const ccVal = Math.round((clamped / 100) * 127);
    const ccStatus = 0xb0 | (profile.globalCC.MIDI_CHANNEL & 0x0f);

    this.sendRawBytes(
      [ccStatus, profile.globalCC.PATCH_VOLUME, ccVal],
      'CC',
      `Patch Volume CC#${profile.globalCC.PATCH_VOLUME} = ${clamped}%`
    );
  }

  public sendBpm(bpm: number): void {
    const clamped = Math.max(40, Math.min(240, Math.round(bpm)));
    const nibbles = encodeU16ToNibbles(clamped);
    const packet = this.buildSysExPacket(
      GP5_SYSEX_PROTOCOL.OPCODES.PATCH_META,
      [0x01, ...nibbles]
    );
    this.sendRawBytes(packet, 'SysEx', `Set Tempo = ${clamped} BPM`);
  }

  public sendTunerToggle(active: boolean): void {
    const profile = getDeviceProfile(this.activeDeviceId);
    const ccStatus = 0xb0 | (profile.globalCC.MIDI_CHANNEL & 0x0f);
    this.sendRawBytes(
      [ccStatus, profile.globalCC.TUNER_TOGGLE, active ? 127 : 0],
      'CC',
      `Tuner ${active ? 'ON' : 'OFF'}`
    );
  }

  public async savePreset(
    slotIndex: number,
    patchName: string,
    patchState: GP5PatchState
  ): Promise<{ packetHex: string; hardwareAcked: boolean }> {
    this.flushPendingParameterWrites();

    const profile = getDeviceProfile(this.activeDeviceId);
    const clampedSlot = Math.max(
      0,
      Math.min(profile.maxSlots - 1, Math.round(slotIndex))
    );
    const safeName = patchName
      .trim()
      .slice(0, GP5_SYSEX_PROTOCOL.MAX_PATCH_NAME_LENGTH)
      .padEnd(GP5_SYSEX_PROTOCOL.MAX_PATCH_NAME_LENGTH, ' ');

    const payload: number[] = [
      clampedSlot,
      ...encodeAsciiTo7Bit(safeName, GP5_SYSEX_PROTOCOL.MAX_PATCH_NAME_LENGTH),
      Math.max(0, Math.min(100, Math.round(patchState.patchVolume))),
      ...encodeU16ToNibbles(patchState.bpm),
      ...patchState.signalChainOrder
        .map((id) => profile.moduleMap[id]?.sysexAddress.moduleByte)
        .filter((b): b is number => typeof b === 'number'),
    ];

    for (const modDef of profile.modules) {
      const modState = (
        patchState.modules as Record<string, GP5ModuleRuntimeState>
      )[modDef.id];
      if (!modState) continue;
      const model =
        getProfileEffectModel(this.activeDeviceId, modDef.id, modState.modelId) ??
        modDef.models[0];
      payload.push(
        modDef.sysexAddress.moduleByte,
        modState.enabled ? 0x01 : 0x00,
        ...encodeU16ToNibbles(model.modelIdByte),
        model.parameters.length & 0x7f
      );

      for (const paramDef of model.parameters) {
        const val = modState.params[paramDef.id] ?? paramDef.defaultValue;
        const wire = normalizeParamToWireValue(paramDef, val);
        payload.push(paramDef.paramByte, ...encodeU16ToNibbles(wire));
      }
    }

    const packet = this.buildSysExPacket(
      GP5_SYSEX_PROTOCOL.OPCODES.SAVE_PATCH,
      payload
    );
    const packetHex = formatBytesToHex(packet);

    const sent = this.sendRawBytes(
      packet,
      'SysEx',
      `Save Preset [${String(clampedSlot).padStart(2, '0')}] "${patchName.trim()}"`
    );

    if (!sent || !this.sysexGranted) {
      return { packetHex, hardwareAcked: false };
    }

    const hardwareAcked = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        this.pendingSaveAckResolver = null;
        resolve(true);
      }, 900);

      this.pendingSaveAckResolver = (ok) => {
        clearTimeout(timer);
        this.pendingSaveAckResolver = null;
        resolve(ok);
      };
    });

    return { packetHex, hardwareAcked };
  }

  // -------------------------------------------------------------------------
  // Incoming MIDI / SysEx Stream Parser
  // -------------------------------------------------------------------------

  private handleMidiMessage = (event: MIDIMessageEvent): void => {
    const data = event.data;
    if (!data || data.length === 0) return;
    this.handleMidiData(data);
  };

  private handleMidiData = (data: Uint8Array): void => {
    if (!data || data.length === 0) return;

    const status = data[0];

    if (status === GP5_SYSEX_PROTOCOL.START_BYTE) {
      this.parseIncomingSysEx(data);
      return;
    }

    const profile = getDeviceProfile(this.activeDeviceId);
    const messageType = status & 0xf0;

    if (messageType === 0xb0 && data.length >= 3) {
      const cc = data[1];
      const val = data[2];
      this.emitPacketLog('RX', 'CC', `CC#${cc} = ${val}`, Array.from(data));

      if (cc === profile.globalCC.PATCH_SELECT || cc === 0 || cc === 1) {
        if (cc === profile.globalCC.PATCH_SELECT) {
          const mappedIndex =
            this.activeDeviceId === 'pocket_master'
              ? Math.max(0, Math.min(99, val - 1))
              : Math.min(99, val);
          this.events.onProgramChangeReceived?.(mappedIndex);
          return;
        }
      }

      const matchedModule = profile.modules.find((m) => m.bypassCC === cc);
      if (matchedModule) {
        this.events.onModuleToggleReceived?.(matchedModule.id, val >= 64);
      }
      return;
    }

    if (messageType === 0xc0 && data.length >= 2) {
      const patchIndex = Math.min(99, data[1]);
      this.emitPacketLog(
        'RX',
        'PC',
        `Program Change -> ${String(patchIndex).padStart(2, '0')}`,
        Array.from(data)
      );
      this.events.onProgramChangeReceived?.(patchIndex);
    }
  };

  private parseIncomingSysEx(data: Uint8Array): void {
    const bytes = Array.from(data);

    // Universal Device Inquiry Reply: F0 7E <ch> 06 02 <mfr...> F7
    if (
      bytes.length >= 12 &&
      bytes[1] === 0x7e &&
      bytes[3] === 0x06 &&
      bytes[4] === 0x02
    ) {
      this.emitPacketLog('RX', 'SysEx', 'Device Identity Reply', bytes);
      const fwMajor = bytes[10] ?? 1;
      const fwMinor = bytes[11] ?? 0;
      const fwPatch = bytes[12] ?? 0;
      const fw = `v${fwMajor}.${fwMinor}.${fwPatch}`;

      const familyByte = bytes[7] ?? 0;
      const detectedDeviceId: PedalDeviceId =
        familyByte === 0x51 || familyByte === 0x10 ? 'pocket_master' : 'gp5';
      const label = getDeviceProfile(detectedDeviceId).name;

      this.pendingIdentityResolver?.({
        fw,
        label,
        deviceId: detectedDeviceId,
      });
      this.events.onDeviceIdentityReceived?.(fw, label, detectedDeviceId);
      return;
    }

    let offset = 1;
    if (
      bytes[offset] === GP5_SYSEX_PROTOCOL.MANUFACTURER_ID[0] &&
      bytes[offset + 1] === GP5_SYSEX_PROTOCOL.MANUFACTURER_ID[1]
    ) {
      offset += 2;
    } else if (
      bytes[offset] === GP5_SYSEX_PROTOCOL.MANUFACTURER_ID_EXTENDED[0] &&
      bytes[offset + 1] === GP5_SYSEX_PROTOCOL.MANUFACTURER_ID_EXTENDED[1] &&
      bytes[offset + 2] === GP5_SYSEX_PROTOCOL.MANUFACTURER_ID_EXTENDED[2]
    ) {
      offset += 3;
    } else {
      this.emitPacketLog('RX', 'SysEx', 'External SysEx Frame', bytes);
      return;
    }

    // Detect device header ("GP-5" vs "QME1")
    if (bytes[offset] === 0x7e) {
      if (bytes[offset + 1] === 0x51 && bytes[offset + 2] === 0x4d) {
        this.activeDeviceId = 'pocket_master';
      } else if (bytes[offset + 1] === 0x47 && bytes[offset + 2] === 0x50) {
        this.activeDeviceId = 'gp5';
      }
      offset += 5;
    }

    const profile = getDeviceProfile(this.activeDeviceId);
    const opcode = bytes[offset];
    const payload = bytes.slice(offset + 1, bytes.length - 2);

    switch (opcode) {
      case GP5_SYSEX_PROTOCOL.OPCODES.PATCH_DATA_RESPONSE: {
        this.emitPacketLog('RX', 'SysEx', 'Patch Dump Response', bytes);
        const parsed = this.decodePatchDumpPayload(payload);
        if (parsed) {
          this.events.onPatchReceived?.(parsed);
          this.pendingPatchReadResolver?.(parsed);
        }
        break;
      }

      case 0x1d: {
        // Effect Catalog Response
        this.emitPacketLog('RX', 'SysEx', 'Installed Effects Catalog', bytes);
        const catalog = this.decodeCatalogPayload(payload);
        this.events.onCatalogReceived?.(catalog);
        this.pendingCatalogResolver?.(catalog);
        break;
      }

      case GP5_SYSEX_PROTOCOL.OPCODES.WRITE_PARAM: {
        const modByte = payload[0];
        const paramByte = payload[1];
        const wireVal = decodeNibblesToU16(payload, 2);
        const modDef = profile.modules.find(
          (m) => m.sysexAddress.moduleByte === modByte
        );
        if (modDef) {
          for (const model of modDef.models) {
            const pDef = model.parameters.find((p) => p.paramByte === paramByte);
            if (pDef) {
              const val = denormalizeWireValueToParam(pDef, wireVal);
              this.emitPacketLog(
                'RX',
                'SysEx',
                `Param Sync ${modDef.id}.${pDef.shortName} = ${val}`,
                bytes
              );
              this.events.onParameterReceived?.(modDef.id, pDef.id, val);
              break;
            }
          }
        }
        break;
      }

      case GP5_SYSEX_PROTOCOL.OPCODES.TOGGLE_MODULE: {
        const modByte = payload[0];
        const enabled = payload[2] === 0x01;
        const modDef = profile.modules.find(
          (m) => m.sysexAddress.moduleByte === modByte
        );
        if (modDef) {
          this.emitPacketLog(
            'RX',
            'SysEx',
            `Toggle ${modDef.id} -> ${enabled ? 'ON' : 'OFF'}`,
            bytes
          );
          this.events.onModuleToggleReceived?.(modDef.id, enabled);
        }
        break;
      }

      case GP5_SYSEX_PROTOCOL.OPCODES.SELECT_MODEL: {
        const modByte = payload[0];
        const modelByte = decodeNibblesToU16(payload, 2);
        const modDef = profile.modules.find(
          (m) => m.sysexAddress.moduleByte === modByte
        );
        const model = modDef
          ? getProfileEffectModelByByte(this.activeDeviceId, modDef.id, modelByte)
          : undefined;
        if (modDef && model) {
          this.emitPacketLog(
            'RX',
            'SysEx',
            `Model Sync ${modDef.id} -> ${model.name}`,
            bytes
          );
          this.events.onModelChangeReceived?.(modDef.id, model.id);
        }
        break;
      }

      case GP5_SYSEX_PROTOCOL.OPCODES.SAVE_PATCH_ACK: {
        this.emitPacketLog('RX', 'SysEx', 'Save Preset ACK', bytes);
        this.pendingSaveAckResolver?.(true);
        break;
      }

      default: {
        this.emitPacketLog(
          'RX',
          'SysEx',
          `${profile.shortLabel} Opcode 0x${(opcode ?? 0)
            .toString(16)
            .toUpperCase()}`,
          bytes
        );
      }
    }
  }

  private decodeCatalogPayload(payload: number[]): Record<string, number[]> {
    const profile = getDeviceProfile(this.activeDeviceId);
    const catalog: Record<string, number[]> = {};
    let cursor = 0;

    while (cursor + 2 <= payload.length) {
      const modByte = payload[cursor++];
      const count = payload[cursor++] ?? 0;
      const modDef = profile.modules.find(
        (m) => m.sysexAddress.moduleByte === modByte
      );
      const modelBytes: number[] = [];
      for (let i = 0; i < count && cursor + 4 <= payload.length; i++) {
        modelBytes.push(decodeNibblesToU16(payload, cursor));
        cursor += 4;
      }
      if (modDef) {
        catalog[modDef.id] = modelBytes;
      }
    }
    return catalog;
  }

  private decodePatchDumpPayload(payload: number[]): GP5PatchState | null {
    const profile = getDeviceProfile(this.activeDeviceId);
    if (payload.length < 22) return null;

    let cursor = 0;
    const patchIndex = Math.max(0, Math.min(99, payload[cursor++] ?? 0));
    const patchName =
      decode7BitToAscii(
        payload.slice(cursor, cursor + GP5_SYSEX_PROTOCOL.MAX_PATCH_NAME_LENGTH)
      ) || `Slot ${String(patchIndex).padStart(2, '0')}`;
    cursor += GP5_SYSEX_PROTOCOL.MAX_PATCH_NAME_LENGTH;

    const patchVolume = Math.max(0, Math.min(100, payload[cursor++] ?? 75));
    const bpm = Math.max(
      40,
      Math.min(240, decodeNibblesToU16(payload, cursor) || 120)
    );
    cursor += 4;

    const chainLen = profile.defaultChainOrder.length;
    const chainBytes = payload.slice(cursor, cursor + chainLen);
    cursor += chainLen;

    const decodedOrder: string[] = [];
    for (const byte of chainBytes) {
      const mod = profile.modules.find(
        (m) => m.sysexAddress.moduleByte === byte
      );
      if (mod && !decodedOrder.includes(mod.id)) {
        decodedOrder.push(mod.id);
      }
    }
    for (const fallbackId of profile.defaultChainOrder) {
      if (!decodedOrder.includes(fallbackId)) {
        decodedOrder.push(fallbackId);
      }
    }

    const base = createUnidentifiedPatchState(this.activeDeviceId, patchIndex);
    base.patchName = patchName;
    base.patchVolume = patchVolume;
    base.bpm = bpm;
    base.signalChainOrder = decodedOrder as GP5ModuleId[];
    const modules = { ...base.modules } as Record<
      string,
      GP5ModuleRuntimeState
    >;

    while (cursor + 7 <= payload.length) {
      const modByte = payload[cursor++];
      const enabled = payload[cursor++] === 0x01;
      const modelIdByte = decodeNibblesToU16(payload, cursor);
      cursor += 4;
      const paramCount = payload[cursor++] ?? 0;

      const modDef = profile.modules.find(
        (m) => m.sysexAddress.moduleByte === modByte
      );
      if (!modDef) {
        cursor += paramCount * 5;
        continue;
      }

      const model =
        getProfileEffectModelByByte(this.activeDeviceId, modDef.id, modelIdByte) ??
        modDef.models[0];
      const params = createDefaultParamsForModel(model);

      for (let i = 0; i < paramCount && cursor + 5 <= payload.length; i++) {
        const paramByte = payload[cursor++];
        const wireVal = decodeNibblesToU16(payload, cursor);
        cursor += 4;
        const pDef = model.parameters.find((p) => p.paramByte === paramByte);
        if (pDef) {
          params[pDef.id] = denormalizeWireValueToParam(pDef, wireVal);
        }
      }

      modules[modDef.id] = {
        enabled,
        modelId: model.id,
        params,
      };
    }

    return {
      ...base,
      modules: modules as Record<GP5ModuleId, GP5ModuleRuntimeState>,
    };
  }
}

export const midiService = new GP5MidiService();
