/**
 * BLE MIDI Transport — Apple BLE-MIDI 1.0 Specification
 *
 * Official MMA / Apple BLE-MIDI UUIDs:
 *   Service UUID       : 03b80e5a-ede8-4b33-a751-6ce34ec4c700
 *   Characteristic UUID: 7772e5db-3868-4112-a1a9-f2669d106bf3
 *
 * Supports direct BLE connection (no external adapter) to Valeton GP-5
 * and Sonicake Pocket Master, plus standard BLE-MIDI adapters.
 */

export const BLE_MIDI_SERVICE_UUID = '03b80e5a-ede8-4b33-a751-6ce34ec4c700';
export const BLE_MIDI_CHAR_UUID = '7772e5db-3868-4112-a1a9-f2669d106bf3';

// Candidate service UUIDs used by Valeton GP-5, Sonicake Pocket Master,
// standard BLE-MIDI adapters, and UART-over-BLE bridges.
const CANDIDATE_SERVICE_UUIDS = [
  BLE_MIDI_SERVICE_UUID,
  '03b80e5a-ede8-4b33-a028-5149210637bb', // Legacy variant
  '03b80e5a-de8a-487c-8fc7-539ff8316518', // Alternative GP-5 variant
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART Service (NUS)
  '0000ffe0-0000-1000-8000-00805f9b34fb', // Transparent UART (FFE0)
  '0000fff0-0000-1000-8000-00805f9b34fb', // Vendor BLE (FFF0)
  '0000ae30-0000-1000-8000-00805f9b34fb', // Vendor BLE (AE30)
  '0000ae00-0000-1000-8000-00805f9b34fb', // Vendor BLE (AE00)
];

export type BleMidiMessageCallback = (data: Uint8Array) => void;
export type BleMidiDisconnectCallback = () => void;

export class BleMidiTransport {
  private device: any | null = null;
  private server: any | null = null;
  private characteristic: any | null = null;
  private notifyCharacteristic: any | null = null;
  private onMessageCb: BleMidiMessageCallback | null = null;
  private onDisconnectCb: BleMidiDisconnectCallback | null = null;

  // Running SysEx reassembly buffer
  private sysexBuf: number[] = [];
  private inSysEx = false;

  // Serialized GATT write queue (Web Bluetooth forbids concurrent writes)
  private writeQueue: Promise<boolean> = Promise.resolve(true);

  public static isSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      typeof (navigator as any).bluetooth !== 'undefined' &&
      typeof (navigator as any).bluetooth.requestDevice === 'function'
    );
  }

  public setCallbacks(
    onMessage: BleMidiMessageCallback,
    onDisconnect: BleMidiDisconnectCallback
  ): void {
    this.onMessageCb = onMessage;
    this.onDisconnectCb = onDisconnect;
  }

  public async connect(showAllDevices = false): Promise<string> {
    if (!BleMidiTransport.isSupported()) {
      throw new Error(
        'Web Bluetooth não é suportado neste navegador. ' +
          'Use Google Chrome ou Microsoft Edge (Android, Windows ou Mac) via HTTPS com o Bluetooth ligado.'
      );
    }

    // Clean up any stale connection first
    this.disconnect();

    const bt = (navigator as any).bluetooth;

    let device: any;
    try {
      device = await bt.requestDevice(
        showAllDevices
          ? {
              acceptAllDevices: true,
              optionalServices: CANDIDATE_SERVICE_UUIDS,
            }
          : {
              filters: [
                { services: [BLE_MIDI_SERVICE_UUID] },
                { namePrefix: 'GP-5' },
                { namePrefix: 'GP5' },
                { namePrefix: 'Valeton' },
                { namePrefix: 'Pocket' },
                { namePrefix: 'Sonic' },
                { namePrefix: 'QME' },
                { namePrefix: 'WIDI' },
                { namePrefix: 'Hotone' },
              ],
              optionalServices: CANDIDATE_SERVICE_UUIDS,
            }
      );
    } catch (err: any) {
      if (
        err?.name === 'NotFoundError' ||
        err?.message?.includes('User cancelled')
      ) {
        throw new Error(
          'Nenhum dispositivo selecionado. Escolha sua pedaleira no seletor Bluetooth.'
        );
      }
      throw new Error(
        err?.message || 'Não foi possível abrir o seletor Bluetooth do navegador.'
      );
    }

    if (!device?.gatt) {
      throw new Error('O dispositivo selecionado não suporta Bluetooth Low Energy (GATT).');
    }

    this.device = device;
    device.addEventListener('gattserverdisconnected', this.onGattDisconnect);

    // Connect GATT with one retry (Android & Windows often fail the first handshake)
    let server: any = null;
    let lastConnectErr: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        server = await device.gatt.connect();
        if (server?.connected) break;
      } catch (err) {
        lastConnectErr = err;
        await delay(350);
      }
    }

    if (!server?.connected) {
      this.disconnect();
      const reason =
        lastConnectErr instanceof Error ? ` (${lastConnectErr.message})` : '';
      throw new Error(
        `Falha ao conectar ao GATT de "${device.name || 'Pedaleira'}"${reason}. ` +
          'Coloque a GP-5 em modo pareamento (segure PARA até o ícone BT piscar) ou ative o BT na Pocket Master, e certifique-se de que nenhum outro app está conectado.'
      );
    }
    this.server = server;

    // Small settle delay for Windows/Android BLE stack before service discovery
    await delay(150);

    // Discover first matching MIDI / UART service
    let service: any = null;
    for (const uuid of CANDIDATE_SERVICE_UUIDS) {
      try {
        service = await server.getPrimaryService(uuid);
        if (service) break;
      } catch {
        // Try next candidate UUID
      }
    }

    if (!service) {
      this.disconnect();
      throw new Error(
        `"${device.name || 'Dispositivo'}" conectou, mas não expôs o serviço BLE MIDI (${BLE_MIDI_SERVICE_UUID}). ` +
          'Se apareceu mais de uma entrada para a pedaleira (ex: Audio vs BLE), tente a outra entrada, ou verifique se o BLE está ativo na pedaleira.'
      );
    }

    // Discover write & notify characteristics
    let writeChar: any = null;
    let notifyChar: any = null;

    try {
      const stdChar = await service.getCharacteristic(BLE_MIDI_CHAR_UUID);
      writeChar = stdChar;
      notifyChar = stdChar;
    } catch {
      try {
        const chars: any[] = await service.getCharacteristics();
        for (const c of chars) {
          const props = c.properties || {};
          if (!writeChar && (props.writeWithoutResponse || props.write)) {
            writeChar = c;
          }
          if (!notifyChar && (props.notify || props.indicate)) {
            notifyChar = c;
          }
        }
      } catch {
        // Ignored
      }
    }

    if (!writeChar && !notifyChar) {
      this.disconnect();
      throw new Error(
        'Serviço BLE encontrado, mas sem característica de leitura/escrita MIDI.'
      );
    }

    this.characteristic = writeChar ?? notifyChar;
    this.notifyCharacteristic = notifyChar ?? writeChar;

    if (
      this.notifyCharacteristic &&
      (this.notifyCharacteristic.properties?.notify ||
        this.notifyCharacteristic.properties?.indicate)
    ) {
      try {
        await this.notifyCharacteristic.startNotifications();
        this.notifyCharacteristic.addEventListener(
          'characteristicvaluechanged',
          this.onCharValueChanged
        );
      } catch (err) {
        console.warn('[BLE MIDI] startNotifications aviso:', err);
      }
    }

    return device.name || 'Pedaleira BLE MIDI';
  }

  public disconnect(): void {
    if (this.notifyCharacteristic) {
      try {
        this.notifyCharacteristic.removeEventListener(
          'characteristicvaluechanged',
          this.onCharValueChanged
        );
      } catch {
        // ignore
      }
      this.notifyCharacteristic = null;
    }

    if (this.characteristic) {
      try {
        this.characteristic.removeEventListener(
          'characteristicvaluechanged',
          this.onCharValueChanged
        );
      } catch {
        // ignore
      }
      this.characteristic = null;
    }

    if (this.device) {
      this.device.removeEventListener(
        'gattserverdisconnected',
        this.onGattDisconnect
      );
      try {
        if (this.device.gatt?.connected) {
          this.device.gatt.disconnect();
        }
      } catch {
        // ignore
      }
      this.device = null;
    }

    this.server = null;
    this.sysexBuf = [];
    this.inSysEx = false;
    this.writeQueue = Promise.resolve(true);
  }

  public isConnected(): boolean {
    return Boolean(this.device?.gatt?.connected && this.characteristic);
  }

  public getDeviceName(): string {
    return this.device?.name ?? 'Bluetooth MIDI';
  }

  /**
   * Serializes BLE-MIDI writes so GATT operations never overlap.
   * Implements Apple BLE-MIDI framing:
   * - Standard short MIDI (CC/PC): [header, ts, ...bytes]
   * - SysEx <= 17 bytes: [header, ts, 0xF0, ...data, ts, 0xF7] (or [header, ts, ...rawBytes])
   * - SysEx > 17 bytes:
   *     Chunk 0: [header, ts, 0xF0, ...data]
   *     Middle : [header, ...data] (no extra timestamp before data!)
   *     End    : [header, ...remainingData, ts, 0xF7]
   */
  public sendMidiBytes(rawBytes: number[]): Promise<boolean> {
    if (!this.isConnected() || !this.characteristic) {
      return Promise.resolve(false);
    }
    if (rawBytes.length === 0) return Promise.resolve(true);

    const run = async (): Promise<boolean> => {
      if (!this.isConnected() || !this.characteristic) return false;

      const packets = this.encodeBleMidiPackets(rawBytes);
      for (let idx = 0; idx < packets.length; idx++) {
        const ok = await this.writeChar(packets[idx]);
        if (!ok) return false;
        if (idx < packets.length - 1) {
          await delay(14);
        }
      }
      return true;
    };

    const next = this.writeQueue.then(run, run);
    this.writeQueue = next.catch(() => false);
    return next;
  }

  private encodeBleMidiPackets(rawBytes: number[]): Uint8Array[] {
    const ts13 = Math.floor(performance.now()) & 0x1fff;
    const headerByte = 0x80 | ((ts13 >> 7) & 0x3f); // 10xxxxxx
    const tsByte = 0x80 | (ts13 & 0x7f); // 1xxxxxxx

    const isSysEx =
      rawBytes[0] === 0xf0 && rawBytes[rawBytes.length - 1] === 0xf7;

    if (!isSysEx) {
      return [new Uint8Array([headerByte, tsByte, ...rawBytes])];
    }

    // Apple BLE-MIDI puts a timestamp before F0 and a timestamp before F7.
    // Single-packet SysEx (<= 16 bytes payload): [header, ts, F0, ...body, ts, F7]
    const body = rawBytes.slice(1, rawBytes.length - 1);
    if (rawBytes.length <= 16) {
      return [new Uint8Array([headerByte, tsByte, 0xf0, ...body, tsByte, 0xf7])];
    }

    // Multi-packet SysEx (MTU conservative payload = 20 bytes)
    const packets: Uint8Array[] = [];
    const firstBodySlice = body.slice(0, 17); // header + ts + F0 + 17 = 20 bytes
    packets.push(new Uint8Array([headerByte, tsByte, 0xf0, ...firstBodySlice]));

    let offset = firstBodySlice.length;
    while (offset < body.length) {
      const subTs13 = Math.floor(performance.now()) & 0x1fff;
      const subHeader = 0x80 | ((subTs13 >> 7) & 0x3f);
      const subTs = 0x80 | (subTs13 & 0x7f);

      const remaining = body.length - offset;
      // Leave 2 bytes at the end for [subTs, 0xF7] when finishing
      if (remaining <= 17) {
        packets.push(
          new Uint8Array([subHeader, ...body.slice(offset), subTs, 0xf7])
        );
        offset = body.length;
        return packets;
      }

      const slice = body.slice(offset, offset + 19); // header + 19 = 20 bytes
      packets.push(new Uint8Array([subHeader, ...slice]));
      offset += slice.length;
    }

    // In case body ended exactly at the end of a full chunk
    const endTs13 = Math.floor(performance.now()) & 0x1fff;
    packets.push(
      new Uint8Array([
        0x80 | ((endTs13 >> 7) & 0x3f),
        0x80 | (endTs13 & 0x7f),
        0xf7,
      ])
    );
    return packets;
  }

  private async writeChar(data: Uint8Array): Promise<boolean> {
    if (!this.characteristic) return false;
    const props = this.characteristic.properties || {};

    try {
      if (
        props.writeWithoutResponse &&
        typeof this.characteristic.writeValueWithoutResponse === 'function'
      ) {
        await this.characteristic.writeValueWithoutResponse(data);
        return true;
      }
      if (
        props.write &&
        typeof this.characteristic.writeValueWithResponse === 'function'
      ) {
        await this.characteristic.writeValueWithResponse(data);
        return true;
      }
      if (typeof this.characteristic.writeValue === 'function') {
        await this.characteristic.writeValue(data);
        return true;
      }
      if (typeof this.characteristic.writeValueWithResponse === 'function') {
        await this.characteristic.writeValueWithResponse(data);
        return true;
      }
      return false;
    } catch (err) {
      // Fallback to writeValueWithResponse if writeWithoutResponse failed
      if (typeof this.characteristic.writeValueWithResponse === 'function') {
        try {
          await this.characteristic.writeValueWithResponse(data);
          return true;
        } catch (fallbackErr) {
          console.error('[BLE MIDI] Write failed:', fallbackErr);
          return false;
        }
      }
      console.error('[BLE MIDI] Write failed:', err);
      return false;
    }
  }

  private onGattDisconnect = () => {
    const hadDevice = Boolean(this.device);
    this.disconnect();
    if (hadDevice) {
      this.onDisconnectCb?.();
    }
  };

  /**
   * Decodes incoming Apple BLE-MIDI packets:
   * - Byte 0: Header (10xxxxxx)
   * - Subsequent bytes:
   *   - If inSysEx and byte < 0x80 -> SysEx data byte
   *   - If byte === 0xF7 -> End of SysEx (even if preceded by a timestamp byte)
   *   - Timestamp byte (bit7 === 1) right before a status byte (>= 0x80) -> skip timestamp
   */
  private onCharValueChanged = (event: any) => {
    const dv: DataView = event?.target?.value;
    if (!dv || dv.byteLength < 2) return;

    const len = dv.byteLength;
    let i = 1; // skip header byte 0

    while (i < len) {
      const b = dv.getUint8(i);

      if (b >= 0x80) {
        const nextByte = i + 1 < len ? dv.getUint8(i + 1) : -1;

        // If `b` is a BLE timestamp (high bit set) followed by a real MIDI
        // status / SysEx start / SysEx end byte (>= 0x80), skip `b` as timestamp.
        // Note: Real-time single-byte messages (0xF8..0xFF) could appear,
        // otherwise a timestamp always precedes a status byte or 0xF7.
        if (nextByte >= 0x80 && b !== 0xf7 && b < 0xf8) {
          i++;
          continue;
        }

        // First byte after header when NOT continuing SysEx is a timestamp
        if (i === 1 && !this.inSysEx && b !== 0xf0 && b < 0xf8) {
          i++;
          continue;
        }
      }

      this.feedMidiByte(b);
      i++;
    }
  };

  private feedMidiByte(b: number): void {
    if (b === 0xf0) {
      this.sysexBuf = [0xf0];
      this.inSysEx = true;
      return;
    }

    if (b === 0xf7) {
      if (this.inSysEx) {
        this.sysexBuf.push(0xf7);
        this.dispatch(new Uint8Array(this.sysexBuf));
        this.sysexBuf = [];
        this.inSysEx = false;
      }
      return;
    }

    if (this.inSysEx) {
      // Real-time system messages (0xF8..0xFF) can be interleaved inside SysEx
      if (b >= 0xf8) {
        this.dispatch(new Uint8Array([b]));
      } else if (b < 0x80) {
        this.sysexBuf.push(b);
      }
      return;
    }

    if (b >= 0x80) {
      if (b >= 0xf8) {
        this.dispatch(new Uint8Array([b]));
      } else {
        this.sysexBuf = [b];
      }
      return;
    }

    // Data byte (< 0x80) for channel message
    if (this.sysexBuf.length === 0) return;
    this.sysexBuf.push(b);
    const status = this.sysexBuf[0];
    const expectedLen = midiMessageLength(status);
    if (expectedLen > 0 && this.sysexBuf.length >= expectedLen) {
      this.dispatch(new Uint8Array(this.sysexBuf.slice(0, expectedLen)));
      this.sysexBuf = [status];
    }
  }

  private dispatch(msg: Uint8Array): void {
    this.onMessageCb?.(msg);
  }
}

function midiMessageLength(status: number): number {
  if (status < 0x80) return 0;
  const type = status & 0xf0;
  if (
    type === 0x80 ||
    type === 0x90 ||
    type === 0xa0 ||
    type === 0xb0 ||
    type === 0xe0
  ) {
    return 3;
  }
  if (type === 0xc0 || type === 0xd0) return 2;
  if (status === 0xf2) return 3;
  if (status === 0xf3) return 2;
  return 1;
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export const bleMidiTransport = new BleMidiTransport();
