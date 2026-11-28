import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import {
  getGuitarModel,
  getPickupType,
  GUITAR_MODELS,
  PICKUP_LAYOUT_LABELS,
  PickupSlotKey,
} from '../data/guitarProfiles';
import { usePedalStore } from '../store/usePedalStore';

interface GuitarSetupViewProps {
  onContinueToChain: () => void;
}

export const GuitarSetupView: React.FC<GuitarSetupViewProps> = ({
  onContinueToChain,
}) => {
  const guitarSetup = usePedalStore((s) => s.guitarSetup);
  const selectGuitarModel = usePedalStore((s) => s.selectGuitarModel);
  const setGuitarNotes = usePedalStore((s) => s.setGuitarNotes);

  const selectedModel = getGuitarModel(guitarSetup.modelId);

  const formatPickupsLine = (
    slots: Partial<Record<PickupSlotKey, (typeof GUITAR_MODELS)[number]['defaultSlots']['bridge']>>
  ): string => {
    const order: PickupSlotKey[] = ['neck', 'middle', 'bridge'];
    return order
      .filter((slot) => Boolean(slots[slot]))
      .map((slot) => {
        const label =
          slot === 'neck' ? 'Braço' : slot === 'middle' ? 'Meio' : 'Ponte';
        const p = getPickupType(slots[slot]);
        return `${label}: ${p.shortName}`;
      })
      .join(' · ');
  };

  return (
    <div className="space-y-5">
      {/* Intro & Primary Action */}
      <section
        aria-label="Seleção do Modelo de Instrumento"
        className="bg-[#11151D] border border-white/8 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="space-y-1 max-w-3xl">
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-100">
            Qual é o modelo da sua guitarra?
          </h1>
          <p className="text-sm text-slate-400">
            Selecione o modelo do instrumento com seus respectivos captadores para que a IA
            ajuste ganho, gate e equalização ao montar o timbre.
          </p>
        </div>

        <button
          type="button"
          onClick={onContinueToChain}
          className="flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-orange-500 rounded-lg hover:bg-orange-400 transition-colors whitespace-nowrap shrink-0"
        >
          <span>Ir para Signal Chain e IA</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>

      {/* Instrument Model Grid with Respective Pickups */}
      <section
        aria-label="Modelos de Instrumento e Captadores"
        className="bg-[#11151D] border border-white/8 rounded-xl p-5 space-y-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-100">
            Modelo do Instrumento e Captadores
          </h2>
          <span className="text-xs text-slate-400">
            Selecionado: <span className="text-slate-100 font-medium">{selectedModel.name}</span> ·{' '}
            {PICKUP_LAYOUT_LABELS[selectedModel.defaultLayout].name}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {GUITAR_MODELS.filter((m) => m.id !== 'custom_guitar').map((model) => {
            const isSelected = model.id === guitarSetup.modelId;
            const pickupsText = formatPickupsLine(model.defaultSlots);

            return (
              <button
                key={model.id}
                type="button"
                onClick={() => selectGuitarModel(model.id)}
                className={`text-left p-4 rounded-lg border transition-colors flex flex-col justify-between gap-2.5 ${
                  isSelected
                    ? 'bg-orange-500/12 border-orange-500/70 text-slate-100'
                    : 'bg-[#0B0D11] border-white/8 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-100">
                      {model.name}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {model.brandStyle}
                    </div>
                  </div>
                  {isSelected && (
                    <Check className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                  )}
                </div>

                <div className="pt-2 border-t border-white/8 space-y-1">
                  <div className="text-xs font-medium text-orange-300">
                    {model.defaultLayout.replace('_', '+')} · {pickupsText}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {model.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Optional Notes */}
        <div className="pt-3 border-t border-white/8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <label className="flex-1 block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">
              Afinação ou detalhes do instrumento (opcional)
            </span>
            <input
              type="text"
              value={guitarSetup.tuningOrNotes}
              onChange={(e) => setGuitarNotes(e.target.value)}
              placeholder="Ex: Afinação Eb, cordas 0.10, tocando direto em interface / caixa FRFR..."
              className="w-full px-3.5 py-2 text-xs bg-[#0B0D11] border border-white/12 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-orange-500"
            />
          </label>
        </div>
      </section>
    </div>
  );
};
