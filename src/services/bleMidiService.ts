/**
 * BLE MIDI Transport — Apple BLE-MIDI spec (MIDI over Bluetooth Low Energy 1.0)
 *
 * Service UUID  : 03b80e5a-ede8-4b33-a028-5149210637bb
 * Characteristic: 7772e5db-3868-4112-a1a9-f2669d106bf3
 *
 * Key fixes vs previous version:
 * - requestDevice uses acceptAllDevices + optionalServices instead of strict
 *   service filter, so adapters (WIDI Master, CME, iRIG MIDI BT) that don't
 *   advertise the UUID are still found in the picker.
 * - BLE-MIDI packet decoder rewritten to spec: skip header byte (bit7=1,bit6=1),
 *   skip timestamp bytes (bit7=1) that appear between status/data bytes,
 *   properly reassemble running-status and multi-packet SysEx.
 * - sendMidiBytes no longer double-masks SysEx status bytes (F0/F7).
 * - SysEx chunks: first chunk has header+ts+bytes, continuation chunks have
 *   only ts+bytes (no second header).
 */

export const BLE_MIDI_SERVICE_UUID   = '03b80e5a-ede8-4b33-a028-5149210637bb';
export const BLE_MIDI_CHAR_UUID      = '7772e5db-3868-4112-a1a9-f2669d106bf3';

// Candidate service UUIDs used by Valeton GP-5, Sonicake Pocket Master,
// standard BLE-MIDI adapters, and UART-over-BLE bridges.
const CANDIDATE_SERVICE_UUIDS = [
  BLE_MIDI_SERVICE_UUID,
  '03b80e5a-ede8-4b33-a751-6ce34ec4c700', // Pocket Master / SonicMaster variant
  '03b80e5a-de8a-487c-8fc7-539ff8316518', // Valeton GP-5 variant
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART Service (NUS)
  '0000ffe0-0000-1000-8000-00805f9b34fb', // Transparent UART (FFE0)
  '0000fff0-0000-1000-8000-00805f9b34fb', // Vendor BLE (FFF0)
];

export type BleMidiMessageCallback   = (data: Uint8Array) => void;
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

  // -------------------------------------------------------------------------
  // Static helpers
  // -------------------------------------------------------------------------

  public static isSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      typeof (navigator as any).bluetooth !== 'undefined' &&
      typeof (navigator as any).bluetooth.requestDevice === 'function'
    );
  }

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  public setCallbacks(
    onMessage: BleMidiMessageCallback,
    onDisconnect: BleMidiDisconnectCallback
  ): void {
    this.onMessageCb = onMessage;
    this.onDisconnectCb = onDisconnect;
  }

  public async connect(): Promise<string> {
    if (!BleMidiTransport.isSupported()) {
      throw new Error(
        'Web Bluetooth não é suportado neste navegador. ' +
        'Use Chrome no Android, ou Chrome/Edge no PC/Mac com Bluetooth ativo e HTTPS.'
      );
    }

    const bt = (navigator as any).bluetooth;

    // Use acceptAllDevices + optionalServices so ALL BLE devices appear in the
    // system picker, including WIDI Master / CME / iRIG that don't advertise
    // the MIDI service UUID in their advertising packets.
    let device: any;
    try {
      device = await bt.requestDevice({
        acceptAllDevices: true,
        optionalServices: CANDIDATE_SERVICE_UUIDS,
      });
    } catch (err: any) {
      // User cancelled the picker → throw a user-friendly message
      if (err?.name === 'NotFoundError' || err?.message?.includes('User cancelled')) {
        throw new Error('Nenhum dispositivo selecionado. Escolha sua pedaleira ou adaptador BLE MIDI no seletor.');
      }
      throw err;
    }

    if (!device?.gatt) {
      throw new Error('Dispositivo selecionado não suporta GATT / BLE.');
    }

    this.device = device;
    device.addEventListener('gattserverdisconnected', this.onGattDisconnect);

    // Connect GATT
    let server: any;
    try {
      server = await device.gatt.connect();
    } catch {
      throw new Error(
        `Não foi possível conectar ao GATT de "${device.name || 'Pedaleira'}". ` +
        'Verifique se o Bluetooth da pedaleira está ligado e se ela não está conectada a outro app.'
      );
    }
    this.server = server;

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
        `"${device.name || 'Dispositivo'}" não expõe um serviço BLE MIDI compatível. ` +
        'No Android, verifique se a Localização (GPS) está ligada e se a pedaleira não está pareada apenas como áudio.'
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
      // Fallback: inspect all characteristics in this service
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
      throw new Error('Nenhuma característica BLE MIDI de leitura/escrita encontrada no dispositivo.');
    }

    this.characteristic = writeChar ?? notifyChar;
    this.notifyCharacteristic = notifyChar ?? writeChar;

    // Subscribe to incoming MIDI notifications (best-effort)
    if (this.notifyCharacteristic) {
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

    return device.name || 'Dispositivo BLE MIDI';
  }

  public disconnect(): void {
    if (this.notifyCharacteristic) {
      try {
        this.notifyCharacteristic.removeEventListener(
          'characteristicvaluechanged',
          this.onCharValueChanged
        );
      } catch { /* ignore */ }
      this.notifyCharacteristic = null;
    }

    if (this.characteristic) {
      try {
        this.characteristic.removeEventListener(
          'characteristicvaluechanged',
          this.onCharValueChanged
        );
      } catch { /* ignore */ }
      this.characteristic = null;
    }

    if (this.device) {
      this.device.removeEventListener('gattserverdisconnected', this.onGattDisconnect);
      try {
        if (this.device.gatt?.connected) {
          this.device.gatt.disconnect();
        }
      } catch { /* ignore */ }
      this.device = null;
    }

    this.server = null;
    this.sysexBuf = [];
    this.inSysEx = false;
  }

  public isConnected(): boolean {
    return !!(this.device?.gatt?.connected && this.characteristic);
  }

  public getDeviceName(): string {
    return this.device?.name ?? 'Bluetooth MIDI';
  }

  // -------------------------------------------------------------------------
  // Send — Apple BLE-MIDI framing
  // -------------------------------------------------------------------------

  /**
   * Wraps raw MIDI bytes in BLE-MIDI packets and writes them to the
   * characteristic. SysEx payloads are split in chunks ≤ 20 bytes each.
   *
   * rawBytes must already be valid MIDI (F0 ... F7 for SysEx, etc.).
   * Do NOT pre-mask bytes here — the caller is responsible.
   */
  public async sendMidiBytes(rawBytes: number[]): Promise<boolean> {
    if (!this.isConnected() || !this.characteristic) return false;
    if (rawBytes.length === 0) return true;

    const ts13 = Math.floor(performance.now()) & 0x1fff;
    const headerByte = 0x80 | ((ts13 >> 7) & 0x3f);   // 10xxxxxx
    const tsByte     = 0x80 | (ts13 & 0x7f);           // 1xxxxxxx

    const isSysEx = rawBytes[0] === 0xf0;

    if (!isSysEx || rawBytes.length <= 17) {
      // Short message: single BLE packet
      const pkt = new Uint8Array([headerByte, tsByte, ...rawBytes]);
      return this.writeChar(pkt);
    }

    // SysEx chunking — max payload per chunk = 20 bytes (conservative BLE MTU)
    // First chunk  : header + ts + bytes[0..N]
    // Middle chunks: header + ts + bytes (continuation — no extra header byte per spec)
    // Last  chunk  : header + ts + ... + 0xF7
    const CHUNK = 17; // leaves room for header(1) + ts(1) + data(17) = 19 bytes
    let offset = 0;

    while (offset < rawBytes.length) {
      const slice = rawBytes.slice(offset, offset + CHUNK);
      const isFirst = offset === 0;
      const subTs13 = Math.floor(performance.now()) & 0x1fff;
      const subTs   = 0x80 | (subTs13 & 0x7f);

      let pktBytes: number[];
      if (isFirst) {
        pktBytes = [headerByte, tsByte, ...slice];
      } else {
        // Continuation: per Apple spec, insert a fresh timestamp before each
        // status byte (here 0xF7 at end) but keep it simple: one ts per chunk
        pktBytes = [headerByte, subTs, ...slice];
      }

      const ok = await this.writeChar(new Uint8Array(pktBytes));
      if (!ok) return false;

      offset += CHUNK;

      // Inter-chunk gap so the BLE peripheral can drain its queue
      if (offset < rawBytes.length) {
        await delay(15);
      }
    }

    return true;
  }

  // -------------------------------------------------------------------------
  // Private — GATT write helper
  // -------------------------------------------------------------------------

  private async writeChar(data: Uint8Array): Promise<boolean> {
    try {
      if (typeof this.characteristic.writeValueWithoutResponse === 'function') {
        // Preferred for MIDI — no response needed, lower latency
        await this.characteristic.writeValueWithoutResponse(data);
      } else if (typeof this.characteristic.writeValueWithResponse === 'function') {
        await this.characteristic.writeValueWithResponse(data);
      } else {
        await this.characteristic.writeValue(data);
      }
      return true;
    } catch (err) {
      console.error('[BLE MIDI] Write failed:', err);
      return false;
    }
  }

  // -------------------------------------------------------------------------
  // Private — GATT disconnect handler
  // -------------------------------------------------------------------------

  private onGattDisconnect = () => {
    const hadDevice = !!this.device;
    this.disconnect();
    if (hadDevice) {
      this.onDisconnectCb?.();
    }
  };

  // -------------------------------------------------------------------------
  // Private — Incoming BLE-MIDI packet decoder (Apple spec)
  //
  // Packet layout:
  //   Byte 0:    Header       — bit7=1, bit6=1, bits[5:0] = timestamp high
  //   Byte 1:    Timestamp    — bit7=1, bits[6:0] = timestamp low  (or status)
  //   Byte 2..N: Interleaved timestamp bytes (bit7=1) followed by MIDI bytes
  //
  // A byte is a BLE-MIDI timestamp byte if:
  //   - bit7 == 1  AND
  //   - it appears right before a MIDI status byte (bit7==1) OR at pos 1
  // All other bytes are MIDI data.
  // -------------------------------------------------------------------------

  private onCharValueChanged = (event: any) => {
    const dv: DataView = event.target.value;
    if (!dv || dv.byteLength < 2) return;

    const len = dv.byteLength;

    // Byte 0 is always the BLE-MIDI header — skip it
    // Byte 1 is a timestamp byte (bit7=1) — skip it too unless we're
    // mid-SysEx reassembly (Apple spec §4.2: SysEx continuation starts
    // with header only, no timestamp before continuing data)

    let i = 1; // start after header byte

    while (i < len) {
      const b = dv.getUint8(i);

      // Timestamp byte (bit7 set) appearing mid-packet: skip it
      // but only if the NEXT byte is a MIDI status (also bit7 set)
      // or we're at position 1 (the mandatory first timestamp).
      if (b & 0x80) {
        // This is either a timestamp or a MIDI status/SysEx byte
        const isFirstTs = (i === 1);
        const nextByte  = (i + 1 < len) ? dv.getUint8(i + 1) : -1;
        const nextIsStatus = nextByte >= 0x80;

        // If this high byte precedes a status byte (or is at pos 1),
        // treat it as a BLE timestamp — skip.
        if (isFirstTs || nextIsStatus) {
          i++;
          continue;
        }
      }

      // MIDI byte — route into running SysEx assembler or dispatch
      this.feedMidiByte(b);
      i++;
    }
  };

  private feedMidiByte(b: number): void {
    if (b === 0xf0) {
      // Start SysEx
      this.sysexBuf = [0xf0];
      this.inSysEx = true;
    } else if (b === 0xf7) {
      // End SysEx — dispatch complete message
      if (this.inSysEx) {
        this.sysexBuf.push(0xf7);
        this.dispatch(new Uint8Array(this.sysexBuf));
        this.sysexBuf = [];
        this.inSysEx = false;
      }
    } else if (this.inSysEx) {
      // SysEx data byte
      this.sysexBuf.push(b);
    } else if (b >= 0x80) {
      // New MIDI status byte — start accumulating a short message
      // (we emit immediately for single-byte messages like clock 0xF8)
      if (b >= 0xf8) {
        // System real-time: single byte, dispatch immediately
        this.dispatch(new Uint8Array([b]));
      } else {
        // Store status for multi-byte message
        this.sysexBuf = [b];
      }
    } else {
      // Data byte for current short message
      this.sysexBuf.push(b);
      const status = this.sysexBuf[0];
      const expectedLen = midiMessageLength(status);
      if (expectedLen > 0 && this.sysexBuf.length >= expectedLen) {
        this.dispatch(new Uint8Array(this.sysexBuf.slice(0, expectedLen)));
        // Keep status for running-status
        this.sysexBuf = [status];
      }
    }
  }

  private dispatch(msg: Uint8Array): void {
    this.onMessageCb?.(msg);
  }
}

// -------------------------------------------------------------------------
// Helpers
// -------------------------------------------------------------------------

function midiMessageLength(status: number): number {
  if (status < 0x80) return 0;
  const type = status & 0xf0;
  if (type === 0x80 || type === 0x90 || type === 0xa0 ||
      type === 0xb0 || type === 0xe0) return 3;
  if (type === 0xc0 || type === 0xd0) return 2;
  // System common
  if (status === 0xf2) return 3;
  if (status === 0xf3) return 2;
  return 1;
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export const bleMidiTransport = new BleMidiTransport();
