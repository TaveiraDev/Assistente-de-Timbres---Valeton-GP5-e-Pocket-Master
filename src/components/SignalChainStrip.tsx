import React from 'react';
import { ArrowLeft, ArrowRight, Power, Radar, Usb } from 'lucide-react';
import {
  getDeviceProfile,
  getProfileEffectModel,
} from '../data/deviceProfiles';
import { usePedalStore } from '../store/usePedalStore';

interface SignalChainStripProps {
  onOpenMidiModal: () => void;
}

export const SignalChainStrip: React.FC<SignalChainStripProps> = ({
  onOpenMidiModal,
}) => {
  const activeDeviceId = usePedalStore((s) => s.activeDeviceId);
  const connectionStatus = usePedalStore((s) => s.connectionStatus);
  const isChainIdentified = usePedalStore((s) => s.isChainIdentified);
  const identificationSource = usePedalStore((s) => s.identificationSource);
  const isIdentifyingMidi = usePedalStore((s) => s.isIdentifyingMidi);
  const midiIdentificationNotice = usePedalStore(
    (s) => s.midiIdentificationNotice
  );

  const signalChainOrder = usePedalStore((s) => s.signalChainOrder);
  const modules = usePedalStore((s) => s.modules);
  const selectedModuleId = usePedalStore((s) => s.selectedModuleId);
  const selectModule = usePedalStore((s) => s.selectModule);
  const toggleModule = usePedalStore((s) => s.toggleModule);
  const moveModuleInChain = usePedalStore((s) => s.moveModuleInChain);
  const identifyPedalViaMidi = usePedalStore((s) => s.identifyPedalViaMidi);
  const clearMidiNotice = usePedalStore((s) => s.clearMidiNotice);

  const profile = getDeviceProfile(activeDeviceId);

  return (
    <section
      aria-label={`${profile.name} Signal Chain`}
      className="bg-[#11151D] border border-white/8 rounded-xl p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-400">
          <h2 className="text-sm font-semibold text-slate-100">
            Signal Chain ({profile.shortLabel})
          </h2>
          <span aria-hidden="true">·</span>
          <span>
            {isChainIdentified
              ? identificationSource === 'midi'
                ? 'Efeitos e amps identificados via MIDI'
                : 'Cadeia configurada via IA'
              : 'Aguardando leitura via MIDI ou criação por IA'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {connectionStatus === 'connected' ? (
            <button
              type="button"
              disabled={isIdentifyingMidi}
              onClick={() => identifyPedalViaMidi()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-300 bg-emerald-600/15 border border-emerald-500/35 rounded-lg hover:bg-emerald-600/25 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Radar className="w-3.5 h-3.5" />
              <span>
                {isIdentifyingMidi
                  ? 'Identificando...'
                  : 'Identificar Efeitos via MIDI'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenMidiModal}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#171C27] border border-white/12 rounded-lg hover:border-orange-500/60 hover:text-white transition-colors whitespace-nowrap"
            >
              <Usb className="w-3.5 h-3.5 text-orange-400" />
              <span>Conectar & Identificar MIDI</span>
            </button>
          )}
        </div>
      </div>

      {midiIdentificationNotice && (
        <div className="mb-3 px-3.5 py-2 rounded-lg bg-[#171C27] border border-white/10 text-xs text-slate-200 flex items-center justify-between gap-3">
          <span>{midiIdentificationNotice}</span>
          <button
            type="button"
            onClick={clearMidiNotice}
            className="text-slate-400 hover:text-white font-medium shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      <div
        className={`grid gap-2 ${
          signalChainOrder.length === 9
            ? 'grid-cols-3 sm:grid-cols-5 lg:grid-cols-9'
            : 'grid-cols-2 sm:grid-cols-5 lg:grid-cols-10'
        }`}
      >
        {signalChainOrder.map((moduleId: string, index: number) => {
          const def = profile.moduleMap[moduleId];
          if (!def) return null;

          const state = modules[moduleId];
          const activeModel =
            isChainIdentified && state
              ? getProfileEffectModel(activeDeviceId, moduleId, state.modelId)
              : undefined;
          const isSelected = isChainIdentified && selectedModuleId === moduleId;
          const isEnabled = Boolean(isChainIdentified && state?.enabled);
          const isMovable = def.movable !== false;

          return (
            <div
              key={moduleId}
              className={`group relative flex flex-col justify-between rounded-lg border transition-colors ${
                !isChainIdentified
                  ? 'bg-[#0E1117] border-dashed border-white/10'
                  : isSelected
                    ? 'bg-[#1B2230] border-orange-500/80'
                    : isEnabled
                      ? 'bg-[#151A24] border-white/10 hover:border-white/20'
                      : 'bg-[#0E1117] border-white/5 hover:border-white/15 opacity-70'
              }`}
            >
              {/* Top Hardware LED Bar */}
              <div
                className="h-1 w-full rounded-t-lg transition-opacity"
                style={{
                  backgroundColor: isEnabled ? def.colorHex : '#262E3D',
                  opacity: isEnabled ? 1 : 0.5,
                }}
              />

              {/* Block Body */}
              <button
                type="button"
                disabled={!isChainIdentified}
                onClick={() => isChainIdentified && selectModule(moduleId)}
                className="flex flex-col items-start text-left p-2.5 w-full focus-visible:outline-2 focus-visible:outline-orange-500 rounded-t-md disabled:cursor-default"
              >
                <div className="flex items-center justify-between w-full gap-1">
                  <span className="font-display text-sm font-semibold tracking-tight text-slate-100">
                    {def.shortName}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                    CC#{def.bypassCC}
                  </span>
                </div>

                {isChainIdentified && activeModel ? (
                  <>
                    <span className="mt-1.5 text-xs font-medium text-slate-200 truncate w-full">
                      {activeModel.name}
                    </span>
                    <span className="text-[11px] text-slate-400 truncate w-full">
                      {isEnabled ? 'Ativo' : 'Bypass'}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="mt-1.5 text-xs text-slate-500 truncate w-full">
                      Sem dados
                    </span>
                    <span className="text-[11px] text-slate-600 truncate w-full">
                      Aguardando MIDI
                    </span>
                  </>
                )}
              </button>

              {/* Bottom Controls: Reorder + Bypass Footswitch */}
              <div className="flex items-center justify-between px-2 py-1.5 border-t border-white/6 bg-[#0E1219]/70 rounded-b-lg">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={!isChainIdentified || !isMovable || index === 0}
                    onClick={() => moveModuleInChain(index, index - 1)}
                    aria-label={`Mover ${def.shortName} para esquerda`}
                    title={isMovable ? 'Mover antes na cadeia' : 'Bloco com posição fixa no hardware'}
                    className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-white/8 disabled:opacity-25 disabled:pointer-events-none transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      !isChainIdentified ||
                      !isMovable ||
                      index === signalChainOrder.length - 1
                    }
                    onClick={() => moveModuleInChain(index, index + 1)}
                    aria-label={`Mover ${def.shortName} para direita`}
                    title={isMovable ? 'Mover depois na cadeia' : 'Bloco com posição fixa no hardware'}
                    className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-white/8 disabled:opacity-25 disabled:pointer-events-none transition-colors"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!isChainIdentified}
                  onClick={() => toggleModule(moduleId)}
                  aria-label={`Alternar ${def.name}`}
                  aria-pressed={isEnabled}
                  title={isEnabled ? 'Desligar módulo' : 'Ligar módulo'}
                  className={`flex items-center justify-center w-7 h-6 rounded text-xs font-medium transition-colors disabled:opacity-25 disabled:pointer-events-none ${
                    isEnabled
                      ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-600/35'
                      : 'bg-slate-800/80 text-slate-400 border border-white/8 hover:text-slate-200'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
