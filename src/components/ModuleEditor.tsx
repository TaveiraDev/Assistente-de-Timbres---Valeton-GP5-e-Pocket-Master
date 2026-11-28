import React, { useMemo, useState } from 'react';
import { Power, Radar, RotateCcw, Search, Usb } from 'lucide-react';
import { formatParamDisplayValue } from '../data/gp5Definitions';
import {
  getDeviceProfile,
  getProfileEffectModel,
  getProfileModule,
} from '../data/deviceProfiles';
import { usePedalStore } from '../store/usePedalStore';
import { RotaryKnob } from './RotaryKnob';

interface ModuleEditorProps {
  onOpenMidiModal: () => void;
}

export const ModuleEditor: React.FC<ModuleEditorProps> = ({
  onOpenMidiModal,
}) => {
  const activeDeviceId = usePedalStore((s) => s.activeDeviceId);
  const connectionStatus = usePedalStore((s) => s.connectionStatus);
  const isChainIdentified = usePedalStore((s) => s.isChainIdentified);
  const isIdentifyingMidi = usePedalStore((s) => s.isIdentifyingMidi);
  const identifiedModelIdsByModule = usePedalStore(
    (s) => s.identifiedModelIdsByModule
  );

  const selectedModuleId = usePedalStore((s) => s.selectedModuleId);
  const moduleState = usePedalStore((s) => s.modules[s.selectedModuleId]);
  const toggleModule = usePedalStore((s) => s.toggleModule);
  const setModuleModel = usePedalStore((s) => s.setModuleModel);
  const setParameter = usePedalStore((s) => s.setParameter);
  const resetModuleToDefaults = usePedalStore((s) => s.resetModuleToDefaults);
  const identifyPedalViaMidi = usePedalStore((s) => s.identifyPedalViaMidi);

  const [modelSearch, setModelSearch] = useState('');

  const profile = getDeviceProfile(activeDeviceId);
  const modDef =
    getProfileModule(activeDeviceId, selectedModuleId) ?? profile.modules[0];

  const filteredModels = useMemo(() => {
    const query = modelSearch.trim().toLowerCase();
    const hardwareCatalogIds = identifiedModelIdsByModule[modDef.id];
    const baseList =
      hardwareCatalogIds && hardwareCatalogIds.length > 0
        ? modDef.models.filter((m) => hardwareCatalogIds.includes(m.id))
        : modDef.models;

    if (!query) return baseList;
    return baseList.filter(
      (m) =>
        m.name.toLowerCase().includes(query) ||
        m.basedOn.toLowerCase().includes(query) ||
        m.category.toLowerCase().includes(query)
    );
  }, [identifiedModelIdsByModule, modDef.id, modDef.models, modelSearch]);

  if (!isChainIdentified) {
    return (
      <section
        aria-label="Aguardando identificação MIDI"
        className="bg-[#11151D] border border-dashed border-white/12 rounded-xl px-6 py-12 text-center"
      >
        <h3 className="text-base font-semibold text-slate-100">
          Nenhum efeito ou amplificador carregado para {profile.name}
        </h3>
        <p className="text-sm text-slate-400 mt-1.5 max-w-xl mx-auto">
          Para evitar parâmetros pré-prontos, conecte sua {profile.name} via USB
          MIDI para identificar os efeitos e amplificadores reais do hardware, ou
          descreva o som desejado no campo de IA acima.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {connectionStatus === 'connected' ? (
            <button
              type="button"
              disabled={isIdentifyingMidi}
              onClick={() => identifyPedalViaMidi()}
              className="flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-slate-950 bg-orange-500 rounded-lg hover:bg-orange-400 disabled:opacity-50 transition-colors"
            >
              <Radar className="w-4 h-4" />
              <span>
                {isIdentifyingMidi
                  ? 'Lendo efeitos via MIDI...'
                  : `Identificar Efeitos da ${profile.shortLabel} via MIDI`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenMidiModal}
              className="flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-slate-950 bg-orange-500 rounded-lg hover:bg-orange-400 transition-colors"
            >
              <Usb className="w-4 h-4" />
              <span>Conectar {profile.shortLabel} via USB MIDI</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  const activeModel =
    getProfileEffectModel(
      activeDeviceId,
      modDef.id,
      moduleState?.modelId ?? modDef.models[0].id
    ) ?? modDef.models[0];

  const continuousParams = activeModel.parameters.filter(
    (p) => p.scaleType !== 'enum' && p.scaleType !== 'boolean'
  );
  const discreteParams = activeModel.parameters.filter(
    (p) => p.scaleType === 'enum' || p.scaleType === 'boolean'
  );

  return (
    <section
      aria-label={`Editor ${modDef.name}`}
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5"
    >
      {/* Left Column: Effect Model Catalog */}
      <div className="lg:col-span-4 bg-[#11151D] border border-white/8 rounded-xl p-3.5 sm:p-4 flex flex-col">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              {modDef.name} ({profile.shortLabel})
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {filteredModels.length} modelos · Addr 0x
              {modDef.sysexAddress.moduleByte
                .toString(16)
                .toUpperCase()
                .padStart(2, '0')}
            </p>
          </div>
        </div>

        <div className="relative mb-3">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={modelSearch}
            onChange={(e) => setModelSearch(e.target.value)}
            placeholder={`Buscar modelos em ${modDef.shortName}...`}
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#0B0D11] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-orange-500"
          />
        </div>

        <div className="flex flex-col gap-1.5 max-h-[420px] overflow-y-auto pr-1">
          {filteredModels.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Nenhum modelo encontrado para "{modelSearch}".
            </div>
          ) : (
            filteredModels.map((model) => {
              const isCurrent = model.id === activeModel.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => setModuleModel(modDef.id, model.id)}
                  className={`flex flex-col items-start text-left px-3 py-2.5 rounded-lg border transition-colors ${
                    isCurrent
                      ? 'bg-[#1D2433] border-orange-500/70'
                      : 'bg-[#141923] border-white/6 hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between w-full gap-2">
                    <span className="text-sm font-medium text-slate-100 truncate">
                      {model.name}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      0x
                      {model.modelIdByte
                        .toString(16)
                        .toUpperCase()
                        .padStart(4, '0')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5 truncate w-full">
                    <span className="truncate">{model.basedOn}</span>
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0">{model.category}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Column: Active Model Parameters & Rotary Knobs */}
      <div className="lg:col-span-8 bg-[#11151D] border border-white/8 rounded-xl p-3.5 sm:p-5 flex flex-col justify-between">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/8">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: modDef.colorHex }}
                  aria-hidden="true"
                />
                <h2 className="text-xl font-semibold text-slate-100 truncate">
                  {activeModel.name}
                </h2>
              </div>
              <p className="text-sm text-slate-300 mt-1">
                Baseado em {activeModel.basedOn} · {activeModel.category}
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                {activeModel.description}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => resetModuleToDefaults(modDef.id)}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 bg-[#171C27] border border-white/10 rounded-lg hover:text-white hover:border-white/20 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Padrão do Modelo</span>
              </button>

              <button
                type="button"
                onClick={() => toggleModule(modDef.id)}
                className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  moduleState?.enabled
                    ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-600/30'
                    : 'bg-slate-800 text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{moduleState?.enabled ? 'Ativo' : 'Bypass'}</span>
              </button>
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-3">
              <span>Parâmetros ({activeModel.parameters.length})</span>
              <span className="font-mono tabular-nums">
                Debounce: 50ms · Módulo 0x
                {modDef.sysexAddress.moduleByte
                  .toString(16)
                  .toUpperCase()
                  .padStart(2, '0')}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {continuousParams.map((param) => {
                const val =
                  moduleState?.params[param.id] ?? param.defaultValue;
                return (
                  <RotaryKnob
                    key={param.id}
                    param={param}
                    value={val}
                    accentColor={modDef.colorHex}
                    onChange={(nextVal) =>
                      setParameter(modDef.id, param.id, nextVal)
                    }
                  />
                );
              })}
            </div>
          </div>

          {discreteParams.length > 0 && (
            <div className="mt-5 pt-4 border-t border-white/8 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {discreteParams.map((param) => {
                const currentVal =
                  moduleState?.params[param.id] ?? param.defaultValue;
                const labels = param.enumLabels ?? [];
                return (
                  <div key={param.id} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">
                        {param.name}
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {formatParamDisplayValue(param, currentVal)} · 0x
                        {param.paramByte
                          .toString(16)
                          .toUpperCase()
                          .padStart(2, '0')}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 p-1 bg-[#0B0D11] border border-white/8 rounded-lg">
                      {labels.map((label, idx) => {
                        const active = Math.round(currentVal) === idx;
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() =>
                              setParameter(modDef.id, param.id, idx)
                            }
                            className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-orange-500 text-slate-950 font-semibold'
                                : 'text-slate-400 hover:text-slate-100'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-6 pt-4 border-t border-white/8">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
            {continuousParams.map((param) => {
              const val = moduleState?.params[param.id] ?? param.defaultValue;
              return (
                <label
                  key={`slider-${param.id}`}
                  className="flex items-center gap-3 text-xs"
                >
                  <span className="w-20 text-slate-400 truncate shrink-0">
                    {param.shortName}
                  </span>
                  <input
                    type="range"
                    min={param.min}
                    max={param.max}
                    step={param.step}
                    value={val}
                    onChange={(e) =>
                      setParameter(modDef.id, param.id, Number(e.target.value))
                    }
                    className="flex-1 accent-orange-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                  />
                  <span className="w-16 text-right font-mono tabular-nums text-slate-200 shrink-0">
                    {formatParamDisplayValue(param, val)}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
