import React, { useState } from 'react';
import { Loader2, SlidersHorizontal } from 'lucide-react';
import { getProfileEffectModel } from '../data/deviceProfiles';
import { usePedalStore } from '../store/usePedalStore';

export const ToneModelerPanel: React.FC = () => {
  const [instruction, setInstruction] = useState('');

  const activeDeviceId = usePedalStore((s) => s.activeDeviceId);
  const isChainIdentified = usePedalStore((s) => s.isChainIdentified);
  const modules = usePedalStore((s) => s.modules);
  const isModelingTone = usePedalStore((s) => s.isModelingTone);
  const isGeneratingTone = usePedalStore((s) => s.isGeneratingTone);
  const modelToneWithAI = usePedalStore((s) => s.modelToneWithAI);
  const setParameter = usePedalStore((s) => s.setParameter);
  const toggleModule = usePedalStore((s) => s.toggleModule);

  const handleModelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instruction.trim() || isModelingTone || isGeneratingTone) return;
    await modelToneWithAI(instruction);
    setInstruction('');
  };

  // Resolve direct macro sculpting targets from active AMP/NS, Drive, Delay, Reverb
  const ampModId = modules.AMP?.enabled
    ? 'AMP'
    : modules.NS?.enabled
      ? 'NS'
      : 'AMP';
  const ampState = modules[ampModId];
  const ampModel = ampState
    ? getProfileEffectModel(activeDeviceId, ampModId, ampState.modelId)
    : undefined;

  const driveModId = activeDeviceId === 'pocket_master' ? 'DRV' : 'DST';
  const driveState = modules[driveModId];
  const driveModel = driveState
    ? getProfileEffectModel(activeDeviceId, driveModId, driveState.modelId)
    : undefined;

  const dlyState = modules.DLY;
  const dlyModel = dlyState
    ? getProfileEffectModel(activeDeviceId, 'DLY', dlyState.modelId)
    : undefined;

  const rvbState = modules.RVB;
  const rvbModel = rvbState
    ? getProfileEffectModel(activeDeviceId, 'RVB', rvbState.modelId)
    : undefined;

  const macroControls = [
    {
      label: `${driveModId} Ganho`,
      moduleId: driveModId,
      paramId: driveModel?.parameters.find(
        (p) => p.id === 'gain' || p.id === 'sustain' || p.id === 'fuzz'
      )?.id,
      state: driveState,
      model: driveModel,
    },
    {
      label: `${ampModId} Ganho`,
      moduleId: ampModId,
      paramId: ampModel?.parameters.find((p) => p.id === 'gain')?.id,
      state: ampState,
      model: ampModel,
    },
    {
      label: `${ampModId} Graves`,
      moduleId: ampModId,
      paramId: ampModel?.parameters.find((p) => p.id === 'bass')?.id,
      state: ampState,
      model: ampModel,
    },
    {
      label: `${ampModId} Médios`,
      moduleId: ampModId,
      paramId: ampModel?.parameters.find((p) => p.id === 'mid')?.id,
      state: ampState,
      model: ampModel,
    },
    {
      label: `${ampModId} Agudos`,
      moduleId: ampModId,
      paramId: ampModel?.parameters.find((p) => p.id === 'treble')?.id,
      state: ampState,
      model: ampModel,
    },
    {
      label: 'Delay Mix',
      moduleId: 'DLY',
      paramId: dlyModel?.parameters.find((p) => p.id === 'mix')?.id,
      state: dlyState,
      model: dlyModel,
    },
    {
      label: 'Reverb Mix',
      moduleId: 'RVB',
      paramId: rvbModel?.parameters.find((p) => p.id === 'mix')?.id,
      state: rvbState,
      model: rvbModel,
    },
  ].filter(
    (
      item
    ): item is {
      label: string;
      moduleId: string;
      paramId: string;
      state: NonNullable<typeof item.state>;
      model: NonNullable<typeof item.model>;
    } => Boolean(item.paramId && item.state && item.model)
  );

  return (
    <section
      aria-label="Modelador de Timbre"
      className="bg-[#11151D] border border-white/8 rounded-xl p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <SlidersHorizontal className="w-4 h-4 text-orange-400 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-100">
            Modelador de Timbre
          </h2>
          <span aria-hidden="true">·</span>
          <span>
            Peça ajustes cirúrgicos à IA ou modele ganho, EQ e ambiência
            diretamente via MIDI
          </span>
        </div>
      </div>

      {/* Campo de Refinamento / Modelagem por Texto */}
      <form
        onSubmit={handleModelSubmit}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="text"
          value={instruction}
          disabled={!isChainIdentified || isModelingTone || isGeneratingTone}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder={
            isChainIdentified
              ? 'Descreva o ajuste desejado: Ex: Tire um pouco de graves, dê mais brilho no amp e adicione um delay analógico sutil...'
              : 'Identifique a pedaleira via MIDI ou gere um timbre com IA acima para habilitar a modelagem...'
          }
          aria-label="Campo para modelar o timbre"
          className="flex-1 px-3.5 py-2.5 text-sm bg-[#0B0D11] border border-white/12 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-orange-500 disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={
            !isChainIdentified ||
            !instruction.trim() ||
            isModelingTone ||
            isGeneratingTone
          }
          className="flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-slate-100 bg-[#1B2230] border border-orange-500/60 rounded-lg hover:bg-orange-500 hover:text-slate-950 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
        >
          {isModelingTone ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Modelando...</span>
            </>
          ) : (
            <span>Modelar Timbre</span>
          )}
        </button>
      </form>

      {/* Controles Macro de Modelagem Direta (visível apenas após identificação MIDI ou geração IA) */}
      {isChainIdentified && macroControls.length > 0 && (
        <div className="pt-3 border-t border-white/8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3">
          {macroControls.map((ctrl) => {
            const pDef = ctrl.model.parameters.find(
              (p) => p.id === ctrl.paramId
            );
            if (!pDef) return null;
            const currentVal = ctrl.state.params[pDef.id] ?? pDef.defaultValue;

            return (
              <div
                key={`${ctrl.moduleId}-${ctrl.paramId}`}
                className="flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => toggleModule(ctrl.moduleId)}
                    className={`font-medium transition-colors text-left ${
                      ctrl.state.enabled
                        ? 'text-slate-200 hover:text-white'
                        : 'text-slate-500 hover:text-slate-300 line-through'
                    }`}
                    title={`Clique para ligar/desligar ${ctrl.moduleId}`}
                  >
                    {ctrl.label}
                  </button>
                  <span className="font-mono tabular-nums text-slate-300">
                    {Math.round(currentVal)}
                    {pDef.unit ? ` ${pDef.unit}` : ''}
                  </span>
                </div>
                <input
                  type="range"
                  min={pDef.min}
                  max={pDef.max}
                  step={pDef.step}
                  value={currentVal}
                  onChange={(e) => {
                    if (!ctrl.state.enabled) {
                      toggleModule(ctrl.moduleId);
                    }
                    setParameter(
                      ctrl.moduleId,
                      pDef.id,
                      Number(e.target.value)
                    );
                  }}
                  className="w-full accent-orange-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
