import React, { useEffect, useState } from 'react';
import { Bluetooth, RefreshCw, Smartphone, Usb, X } from 'lucide-react';
import { getDeviceProfile } from '../data/deviceProfiles';
import { usePedalStore } from '../store/usePedalStore';

interface MidiConnectionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MidiConnectionModal: React.FC<MidiConnectionModalProps> = ({
  isOpen,
  onClose,
}) => {
  const activeDeviceId = usePedalStore((s) => s.activeDeviceId);
  const midiSupported = usePedalStore((s) => s.midiSupported);
  const bluetoothSupported = usePedalStore((s) => s.bluetoothSupported);
  const connectionStatus = usePedalStore((s) => s.connectionStatus);
  const transportMode = usePedalStore((s) => s.transportMode);
  const availableInputs = usePedalStore((s) => s.availableInputs);
  const availableOutputs = usePedalStore((s) => s.availableOutputs);
  const selectedInputId = usePedalStore((s) => s.selectedInputId);
  const selectedOutputId = usePedalStore((s) => s.selectedOutputId);
  const connectionError = usePedalStore((s) => s.connectionError);
  const sysexEnabled = usePedalStore((s) => s.sysexEnabled);
  const scanPorts = usePedalStore((s) => s.scanPorts);
  const connectDevice = usePedalStore((s) => s.connectDevice);
  const connectBluetooth = usePedalStore((s) => s.connectBluetooth);
  const disconnectDevice = usePedalStore((s) => s.disconnectDevice);

  const [activeTab, setActiveTab] = useState<'usb' | 'ble'>('usb');
  const [showAllBleDevices, setShowAllBleDevices] = useState(false);
  const [chosenInput, setChosenInput] = useState<string>(selectedInputId ?? '');
  const [chosenOutput, setChosenOutput] = useState<string>(
    selectedOutputId ?? ''
  );

  const profile = getDeviceProfile(activeDeviceId);

  useEffect(() => {
    if (isOpen && midiSupported) {
      void scanPorts();
    }
  }, [isOpen, midiSupported, scanPorts]);

  useEffect(() => {
    if (selectedInputId) setChosenInput(selectedInputId);
    else if (availableInputs[0]) setChosenInput(availableInputs[0].id);
  }, [availableInputs, selectedInputId]);

  useEffect(() => {
    if (selectedOutputId) setChosenOutput(selectedOutputId);
    else if (availableOutputs[0]) setChosenOutput(availableOutputs[0].id);
  }, [availableOutputs, selectedOutputId]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="midi-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-md bg-[#131720] border border-white/12 rounded-xl p-4 sm:p-5 shadow-2xl my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-white/8">
          <div className="flex items-center gap-2">
            {activeTab === 'usb' ? (
              <Usb className="w-4 h-4 text-orange-400" />
            ) : (
              <Bluetooth className="w-4 h-4 text-blue-400" />
            )}
            <h2
              id="midi-modal-title"
              className="text-base font-semibold text-slate-100"
            >
              Conexão MIDI ({profile.name})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Selection: USB-C Cable vs Bluetooth MIDI */}
        <div className="flex items-center p-1 mt-3 bg-[#0B0D11] border border-white/8 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('usb')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'usb'
                ? 'bg-orange-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Usb className="w-3.5 h-3.5" />
            <span>Cabo USB-C</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ble')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'ble'
                ? 'bg-blue-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Bluetooth className="w-3.5 h-3.5" />
            <span>Bluetooth MIDI</span>
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {activeTab === 'ble' ? (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 text-xs text-blue-200 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-blue-100">
                  <Smartphone className="w-4 h-4" />
                  <span>Conexão Direta via Bluetooth (Sem Adaptadores)</span>
                </div>
                <p className="leading-relaxed">
                  Conecte seu celular diretamente à <strong>Valeton GP-5</strong> ou <strong>Sonicake Pocket Master</strong> pelo Bluetooth embutido da pedaleira.
                </p>
                <p className="text-[11px] text-blue-300 leading-relaxed">
                  <strong>Valeton GP-5:</strong> Segure o knob <strong>PARA</strong> até o ícone Bluetooth piscar.
                  <br />
                  <strong>Pocket Master:</strong> Ative o Bluetooth no menu global (aparece como <em>Sonic Master BLE</em>).
                  <br />
                  <strong>Android (Chrome):</strong> Ligue Bluetooth e <strong>Localização (GPS)</strong>. Não pareie nas configurações do sistema antes — clique direto em <em>Emparelhar Bluetooth</em>.
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showAllBleDevices}
                  onChange={(e) => setShowAllBleDevices(e.target.checked)}
                  className="accent-blue-500 rounded"
                />
                <span>Não encontrou? Mostrar todos os dispositivos Bluetooth próximos</span>
              </label>

              {!bluetoothSupported && (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                  Seu navegador não expõe a Web Bluetooth API diretamente. No iOS (iPhone/iPad), recomendamos navegadores com suporte a Web Bluetooth/MIDI como o <strong>Bluefy</strong> ou <strong>WebBLE</strong>.
                </div>
              )}

              {transportMode === 'ble_midi' && connectionStatus === 'connected' && (
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Bluetooth MIDI conectado e ativo!</span>
                </div>
              )}
            </div>
          ) : (
            <>
              {!midiSupported ? (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200">
                  Web MIDI API não está disponível neste navegador. Use Google Chrome,
                  Microsoft Edge ou Opera via HTTPS para conectar sua{' '}
                  {profile.name} via USB-C.
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>
                      Permissão SysEx:{' '}
                      <strong className="text-slate-200">
                        {sysexEnabled ? 'Concedida' : 'Pendente / Fallback CC'}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => scanPorts()}
                      className="flex items-center gap-1 text-orange-400 hover:text-orange-300 font-medium"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Atualizar Portas</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    <label className="block text-xs">
                      <span className="text-slate-300 font-medium">
                        Porta de Entrada MIDI (Da pedaleira)
                      </span>
                      <select
                        value={chosenInput}
                        onChange={(e) => setChosenInput(e.target.value)}
                        className="mt-1.5 w-full px-3 py-2 text-sm bg-[#0B0D11] border border-white/10 rounded-lg text-slate-100 focus:outline-none focus:border-orange-500"
                      >
                        {availableInputs.length === 0 ? (
                          <option value="">Nenhuma entrada MIDI detectada</option>
                        ) : (
                          availableInputs.map((port) => (
                            <option key={port.id} value={port.id}>
                              {port.name} ({port.manufacturer})
                            </option>
                          ))
                        )}
                      </select>
                    </label>

                    <label className="block text-xs">
                      <span className="text-slate-300 font-medium">
                        Porta de Saída MIDI (Para a pedaleira)
                      </span>
                      <select
                        value={chosenOutput}
                        onChange={(e) => setChosenOutput(e.target.value)}
                        className="mt-1.5 w-full px-3 py-2 text-sm bg-[#0B0D11] border border-white/10 rounded-lg text-slate-100 focus:outline-none focus:border-orange-500"
                      >
                        {availableOutputs.length === 0 ? (
                          <option value="">Nenhuma saída MIDI detectada</option>
                        ) : (
                          availableOutputs.map((port) => (
                            <option key={port.id} value={port.id}>
                              {port.name} ({port.manufacturer})
                            </option>
                          ))
                        )}
                      </select>
                    </label>
                  </div>
                </>
              )}
            </>
          )}

          {connectionError && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
              {connectionError}
            </div>
          )}
        </div>

        <div className="mt-5 pt-4 border-t border-white/8 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-xs font-medium text-slate-300 bg-[#171C27] border border-white/10 rounded-lg hover:text-white transition-colors"
          >
            Fechar
          </button>

          {connectionStatus === 'connected' && (
            <button
              type="button"
              onClick={() => {
                disconnectDevice();
                onClose();
              }}
              className="px-3 py-2 text-xs font-medium text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg hover:bg-red-500/20 transition-colors"
            >
              Desconectar
            </button>
          )}

          {activeTab === 'ble' ? (
            <button
              type="button"
              disabled={connectionStatus === 'connecting'}
              onClick={async () => {
                try {
                  await connectBluetooth(showAllBleDevices);
                  onClose();
                } catch {
                  // Stay open to display connectionError
                }
              }}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-blue-500 rounded-lg hover:bg-blue-400 disabled:opacity-40 transition-colors"
            >
              <Bluetooth className="w-3.5 h-3.5" />
              <span>
                {connectionStatus === 'connecting'
                  ? 'Emparelhando...'
                  : 'Emparelhar Bluetooth'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!midiSupported || availableOutputs.length === 0}
              onClick={async () => {
                await connectDevice(
                  chosenInput || undefined,
                  chosenOutput || undefined
                );
                if (usePedalStore.getState().connectionStatus === 'connected') {
                  onClose();
                }
              }}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-orange-500 rounded-lg hover:bg-orange-400 disabled:opacity-40 transition-colors"
            >
              {connectionStatus === 'connecting'
                ? 'Conectando...'
                : 'Conectar & Identificar'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
