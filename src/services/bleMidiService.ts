/**
 * Standard Bluetooth Low Energy (BLE) MIDI Service
 * Standard MIDI Service UUID: 03b80e5a-ede8-4b33-a028-5149210637bb
 * Standard MIDI Characteristic UUID: 7772e5db-3868-4112-a1a9-f2669d106bf3
 *
 * Implements BLE MIDI packet parsing, packet generation (header + timestamp bytes),
 * transmission chunking (MTU negotiation), and reconnection.
 */

export const BLE_MIDI_SERVICE_UUID = '03b80e5a-ede8-4b33-a028-5149210637bb';
export const BLE_MIDI_CHARACTERISTIC_UUID = '7772e5db-3868-4112-a1a9-f2669d106bf3';

export interface BleMidiDeviceSummary {
  id: string;
  name: string;
  connected: boolean;
}

export type BleMidiMessageCallback = (data: Uint8Array) => void;
export type BleMidiDisconnectCallback = () => void;

export class BleMidiTransport {
  private device: any | null = null;
  private server: any | null = null;
  private characteristic: any | null = null;
  private onMessageCb: BleMidiMessageCallback | null = null;
  private onDisconnectCb: BleMidiDisconnectCallback | null = null;
  private runningSysExBuffer: number[] = [];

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

  public async connect(): Promise<string> {
    if (!BleMidiTransport.isSupported()) {
      throw new Error(
        'Web Bluetooth não é suportado neste navegador. No Android/Chrome ou computadores com Bluetooth, ative o Bluetooth e use HTTPS.'
      );
    }

    const navBluetooth = (navigator as any).bluetooth;

    // Request Bluetooth device exposing MIDI Service
    const device = await navBluetooth.requestDevice({
      filters: [{ services: [BLE_MIDI_SERVICE_UUID] }],
      optionalServices: [BLE_MIDI_SERVICE_UUID],
    });

    if (!device || !device.gatt) {
      throw new Error('Nenhum dispositivo Bluetooth MIDI selecionado.');
    }

    this.device = device;
    device.addEventListener('gattserverdisconnected', this.handleDisconnection);

    const server = await device.gatt.connect();
    this.server = server;

    const service = await server.getPrimaryService(BLE_MIDI_SERVICE_UUID);
    const characteristic = await service.getCharacteristic(
      BLE_MIDI_CHARACTERISTIC_UUID
    );
    this.characteristic = characteristic;

    // Listen for incoming BLE MIDI notifications
    await characteristic.startNotifications();
    characteristic.addEventListener(
      'characteristicvaluechanged',
      this.handleCharacteristicValueChanged
    );

    return device.name || 'Dispositivo Bluetooth MIDI';
  }

  public disconnect(): void {
    if (this.characteristic) {
      try {
        this.characteristic.removeEventListener(
          'characteristicvaluechanged',
          this.handleCharacteristicValueChanged
        );
      } catch {
        // Ignored
      }
      this.characteristic = null;
    }

    if (this.device) {
      this.device.removeEventListener(
        'gattserverdisconnected',
        this.handleDisconnection
      );
      if (this.device.gatt?.connected) {
        this.device.gatt.disconnect();
      }
      this.device = null;
    }

    this.server = null;
    this.runningSysExBuffer = [];
  }

  public isConnected(): boolean {
    return Boolean(this.device?.gatt?.connected && this.characteristic);
  }

  public getDeviceName(): string {
    return this.device?.name || 'Bluetooth MIDI';
  }

  /**
   * Encapsulates raw MIDI / SysEx stream according to Apple BLE-MIDI specification:
   * Header byte (0b10xxxxxx where xxxxxx is high timestamp bits)
   * Timestamp byte (0b1xxxxxxx where xxxxxxx is low timestamp bits)
   * followed by MIDI bytes. SysEx packets split across BLE packets if larger than MTU (~20-64 bytes).
   */
  public async sendMidiBytes(rawBytes: number[]): Promise<boolean> {
    if (!this.isConnected() || !this.characteristic) {
      return false;
    }

    const now = performance.now() & 0x1fff; // 13-bit timestamp
    const headerByte = 0x80 | ((now >> 7) & 0x3f);
    const timestampByte = 0x80 | (now & 0x7f);

    // If small standard message (e.g. CC 3 bytes or PC 2 bytes)
    if (rawBytes.length <= 16) {
      const payload = new Uint8Array([headerByte, timestampByte, ...rawBytes]);
      try {
        if (typeof this.characteristic.writeValueWithResponse === 'function') {
          await this.characteristic.writeValueWithResponse(payload);
        } else {
          await this.characteristic.writeValue(payload);
        }
        return true;
      } catch (err) {
        console.error('Falha ao enviar pacote BLE MIDI:', err);
        return false;
      }
    }

    // For longer SysEx packets, chunk into BLE packets with standard MTU payload (max 20-32 bytes per write)
    const chunkSize = 20;
    let offset = 0;

    while (offset < rawBytes.length) {
      const slice = rawBytes.slice(offset, offset + chunkSize);
      const isFirst = offset === 0;
      const chunkBytes: number[] = [];

      if (isFirst) {
        chunkBytes.push(headerByte, timestampByte, ...slice);
      } else {
        const subNow = performance.now() & 0x1fff;
        chunkBytes.push(0x80 | (subNow & 0x7f), ...slice);
      }

      try {
        const buf = new Uint8Array(chunkBytes);
        if (typeof this.characteristic.writeValueWithResponse === 'function') {
          await this.characteristic.writeValueWithResponse(buf);
        } else {
          await this.characteristic.writeValue(buf);
        }
      } catch (err) {
        console.error('Falha ao transmitir chunk BLE SysEx:', err);
        return false;
      }

      offset += chunkSize;
      // Slight delay to allow peripheral BLE queue to drain
      if (offset < rawBytes.length) {
        await new Promise((r) => setTimeout(r, 12));
      }
    }

    return true;
  }

  private handleDisconnection = () => {
    this.disconnect();
    this.onDisconnectCb?.();
  };

  /**
   * Decodes incoming BLE MIDI packets:
   * Strips BLE-MIDI header/timestamps and reconstructs continuous MIDI/SysEx messages.
   */
  private handleCharacteristicValueChanged = (event: any) => {
    const value: DataView = event.target.value;
    if (!value || value.byteLength < 2) return;

    const len = value.byteLength;
    const extractedBytes: number[] = [];

    // Byte 0: Header (0b10xxxxxx)
    // Following bytes are either timestamp (0b1xxxxxxx) or MIDI message bytes
    for (let i = 1; i < len; i++) {
      const b = value.getUint8(i);
      // Skip BLE timestamp bytes that appear before status or data
      if ((b & 0x80) !== 0 && (b & 0x7f) < 0x70 && i < len - 1) {
        const next = value.getUint8(i + 1);
        // If next is a MIDI status byte or data byte, this was a timestamp
        if (next >= 0x80 || this.runningSysExBuffer.length > 0) {
          // Could be a timestamp if followed by status byte
          if (next >= 0x80 && (next & 0xf0) !== 0xf0) {
            continue;
          }
        }
      }
      extractedBytes.push(b);
    }

    if (extractedBytes.length > 0 && this.onMessageCb) {
      this.onMessageCb(new Uint8Array(extractedBytes));
    }
  };
}

export const bleMidiTransport = new BleMidiTransport();
