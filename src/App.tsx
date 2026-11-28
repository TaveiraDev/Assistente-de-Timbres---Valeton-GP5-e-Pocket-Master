/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Radio,
  RefreshCw,
  Save,
  Volume2,
} from 'lucide-react';
import { getDeviceProfile, PedalDeviceId } from './data/deviceProfiles';
import { AITonePromptBar } from './components/AITonePromptBar';
import { GuitarSetupView } from './components/GuitarSetupView';
import { MidiConnectionModal } from './components/MidiConnectionModal';
import { ModuleEditor } from './components/ModuleEditor';
import { PatchBankView } from './components/PatchBankView';
import { SignalChainStrip } from './components/SignalChainStrip';
import { SysExInspectorView } from './components/SysExInspectorView';
import { ToneModelerPanel } from './components/ToneModelerPanel';
import { usePedalStore } from './store/usePedalStore';

type WorkspaceTab = 'guitar' | 'chain' | 'bank' | 'sysex';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('guitar');
  const [midiModalOpen, setMidiModalOpen] = useState(false);

  const activeDeviceId = usePedalStore((s) => s.activeDeviceId);
  const setActiveDevice = usePedalStore((s) => s.setActiveDevice);
  const initMidiListeners = usePedalStore((s) => s.initMidiListeners);
  const connectionStatus = usePedalStore((s) => s.connectionStatus);
  const transportMode = usePedalStore((s) => s.transportMode);
  const deviceLabel = usePedalStore((s) => s.deviceLabel);
  const firmwareVersion = usePedalStore((s) => s.firmwareVersion);

  const currentPatchIndex = usePedalStore((s) => s.currentPatchIndex);
  const patchName = usePedalStore((s) => s.patchName);
  const patchVolume = usePedalStore((s) => s.patchVolume);
  const bpm = usePedalStore((s) => s.bpm);
  const isDirty = usePedalStore((s) => s.isDirty);
  const isSaving = usePedalStore((s) => s.isSaving);
  const isSyncing = usePedalStore((s) => s.isSyncing);
  const tunerActive = usePedalStore((s) => s.tunerActive);
  const lastSaveNotice = usePedalStore((s) => s.lastSaveNotice);

  const selectPatch = usePedalStore((s) => s.selectPatch);
  const identifyPedalViaMidi = usePedalStore((s) => s.identifyPedalViaMidi);
  const renamePatch = usePedalStore((s) => s.renamePatch);
  const setPatchVolume = usePedalStore((s) => s.setPatchVolume);
  const setBpm = usePedalStore((s) => s.setBpm);
  const saveCurrentPatch = usePedalStore((s) => s.saveCurrentPatch);
  const toggleTuner = usePedalStore((s) => s.toggleTuner);

  useEffect(() => {
    initMidiListeners();
  }, [initMidiListeners]);

  const profile = getDeviceProfile(activeDeviceId);
  const slotLabel =
    activeDeviceId === 'pocket_master'
      ? currentPatchIndex < 50
        ? `P${String(currentPatchIndex + 1).padStart(2, '0')}`
        : `F${String(currentPatchIndex - 49).padStart(2, '0')}`
      : String(currentPatchIndex).padStart(2, '0');

  return (
    <div className="min-h-screen bg-[#0B0D11] text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-white/8 bg-[#0E1117] sticky top-0 z-40">
        <div className="max-w-[1400px] mx-auto px-3 sm:px-6 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-3 sm:gap-6">
          {/* Zone 1: Single-line Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('guitar');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            Ho-Tone Assistant
          </a>

          {/* Zone 2: Single-line navigation links */}
          <nav className="flex items-center gap-3 sm:gap-6 text-sm font-medium overflow-x-auto py-1">
            {(
              [
                { id: 'guitar', label: 'Guitarra' },
                { id: 'chain', label: 'Signal Chain' },
                { id: 'bank', label: 'Patch Bank' },
                { id: 'sysex', label: 'SysEx Inspector' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeTab === item.id
                    ? 'text-slate-100 border-orange-500'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

            {/* Zone 3: Single Primary Action */}
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => setMidiModalOpen(true)}
                className={`px-3 sm:px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  connectionStatus === 'connected'
                    ? transportMode === 'ble_midi'
                      ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40 hover:bg-blue-600/30'
                      : 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-600/30'
                    : 'bg-orange-500 text-slate-950 hover:bg-orange-400'
                }`}
              >
                {connectionStatus === 'connected' ? (
                  transportMode === 'ble_midi' ? (
                    'Bluetooth Conectado'
                  ) : (
                    'USB MIDI Conectado'
                  )
                ) : (
                  'Conectar MIDI'
                )}
              </button>
            </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5">
        {/* Hardware Selector + Patch Control Strip */}
        <section
          aria-label="Seleção de Pedaleira e Controle de Patch"
          className="bg-[#11151D] border border-white/8 rounded-xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
        >
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            {/* Hardware Selector: Valeton GP-5 vs Sonicake Pocket Master */}
            <div
              role="group"
              aria-label="Selecionar Pedaleira"
              className="flex items-center gap-1 p-1 bg-[#0B0D11] border border-white/10 rounded-lg"
            >
              {(
                [
                  { id: 'gp5', label: 'Valeton GP-5' },
                  { id: 'pocket_master', label: 'Pocket Master' },
                ] as Array<{ id: PedalDeviceId; label: string }>
              ).map((hw) => {
                const active = activeDeviceId === hw.id;
                return (
                  <button
                    key={hw.id}
                    type="button"
                    onClick={() => setActiveDevice(hw.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-orange-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {hw.label}
                  </button>
                );
              })}
            </div>

            {/* Patch Slot Stepper & Editable Name */}
            <div className="flex items-center bg-[#0B0D11] border border-white/10 rounded-lg overflow-hidden">
              <button
                type="button"
                aria-label="Patch Anterior"
                onClick={() =>
                  selectPatch(
                    currentPatchIndex > 0
                      ? currentPatchIndex - 1
                      : profile.maxSlots - 1
                  )
                }
                className="p-2.5 text-slate-400 hover:text-white hover:bg-white/6 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 font-mono text-lg font-semibold text-orange-400 tabular-nums">
                {slotLabel}
              </span>
              <button
                type="button"
                aria-label="Próximo Patch"
                onClick={() =>
                  selectPatch(
                    currentPatchIndex < profile.maxSlots - 1
                      ? currentPatchIndex + 1
                      : 0
                  )
                }
                className="p-2.5 text-slate-400 hover:text-white hover:bg-white/6 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col">
              <input
                type="text"
                aria-label="Nome do Patch"
                maxLength={16}
                value={patchName}
                onChange={(e) => renamePatch(e.target.value)}
                className="bg-transparent border-b border-transparent hover:border-white/15 focus:border-orange-500 focus:outline-none font-display text-lg font-semibold text-slate-100 px-1 py-0.5 w-44 sm:w-52"
              />
              <div className="flex items-center gap-2 text-xs text-slate-400 px-1">
                <span>{deviceLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{firmwareVersion}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {transportMode === 'ble_midi'
                    ? 'BLE MIDI'
                    : transportMode === 'usb_sysex'
                      ? 'SysEx Ativo'
                      : transportMode === 'usb_cc'
                        ? 'USB CC'
                        : 'Desconectado'}
                </span>
                {isDirty && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-400 font-medium">
                      Não salvo
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Global Patch Volume, BPM, Tuner, Sync & Save */}
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <Volume2 className="w-4 h-4 text-slate-400" />
              <span>Vol</span>
              <input
                type="range"
                min={0}
                max={100}
                value={patchVolume}
                onChange={(e) => setPatchVolume(Number(e.target.value))}
                className="w-20 accent-orange-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
              />
              <span className="font-mono tabular-nums w-8 text-right text-slate-100">
                {patchVolume}%
              </span>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <span>BPM</span>
              <input
                type="number"
                min={40}
                max={240}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value) || 120)}
                className="w-16 px-2 py-1.5 bg-[#0B0D11] border border-white/10 rounded-lg font-mono text-xs tabular-nums text-slate-100 focus:outline-none focus:border-orange-500"
              />
            </label>

            <button
              type="button"
              onClick={toggleTuner}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                tunerActive
                  ? 'bg-orange-500/20 text-orange-300 border-orange-500/50'
                  : 'bg-[#171C27] text-slate-300 border-white/10 hover:text-white'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>{tunerActive ? 'Afinador ON' : 'Afinador'}</span>
            </button>

            {connectionStatus === 'connected' && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => identifyPedalViaMidi()}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 bg-[#171C27] border border-white/10 rounded-lg hover:text-white disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                />
                <span>Ler Pedal</span>
              </button>
            )}

            <button
              type="button"
              disabled={isSaving}
              onClick={() => saveCurrentPatch()}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-orange-500 rounded-lg hover:bg-orange-400 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Salvando...' : `Salvar Slot ${slotLabel}`}</span>
            </button>
          </div>
        </section>

        {lastSaveNotice && (
          <div className="px-4 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center justify-between">
            <span>{lastSaveNotice}</span>
            <button
              type="button"
              onClick={() => usePedalStore.getState().clearSaveNotice()}
              className="text-emerald-300 hover:text-white font-medium"
            >
              Fechar
            </button>
          </div>
        )}

        {/* Active View Content */}
        {activeTab === 'guitar' && (
          <GuitarSetupView onContinueToChain={() => setActiveTab('chain')} />
        )}

        {activeTab === 'chain' && (
          <div className="space-y-5">
            <AITonePromptBar onEditGuitar={() => setActiveTab('guitar')} />
            <SignalChainStrip onOpenMidiModal={() => setMidiModalOpen(true)} />
            <ToneModelerPanel />
            <ModuleEditor onOpenMidiModal={() => setMidiModalOpen(true)} />
          </div>
        )}

        {activeTab === 'bank' && (
          <PatchBankView
            onSelectAndOpenEditor={() => setActiveTab('chain')}
          />
        )}

        {activeTab === 'sysex' && <SysExInspectorView />}
      </main>

      <MidiConnectionModal
        isOpen={midiModalOpen}
        onClose={() => setMidiModalOpen(false)}
      />
    </div>
  );
}
