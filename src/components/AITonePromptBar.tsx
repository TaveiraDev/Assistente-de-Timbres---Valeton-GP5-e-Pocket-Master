import React, { useState } from 'react';
import { Loader2, RotateCcw, Send } from 'lucide-react';
import { getDeviceProfile } from '../data/deviceProfiles';
import { formatGuitarSetupSummary } from '../data/guitarProfiles';
import { usePedalStore } from '../store/usePedalStore';

interface AITonePromptBarProps {
  onEditGuitar?: () => void;
}

export const AITonePromptBar: React.FC<AITonePromptBarProps> = ({
  onEditGuitar,
}) => {
  const [prompt, setPrompt] = useState('');
  const activeDeviceId = usePedalStore((s) => s.activeDeviceId);
  const guitarSetup = usePedalStore((s) => s.guitarSetup);
  const isGeneratingTone = usePedalStore((s) => s.isGeneratingTone);
  const isModelingTone = usePedalStore((s) => s.isModelingTone);
  const aiError = usePedalStore((s) => s.aiError);
  const aiToneNotes = usePedalStore((s) => s.aiToneNotes);
  const generateToneWithAI = usePedalStore((s) => s.generateToneWithAI);
  const resetPatchToBlank = usePedalStore((s) => s.resetPatchToBlank);
  const clearAiError = usePedalStore((s) => s.clearAiError);

  const profile = getDeviceProfile(activeDeviceId);
  const guitarSummary = formatGuitarSetupSummary(guitarSetup);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGeneratingTone || isModelingTone) return;
    await generateToneWithAI(prompt);
  };

  return (
    <section
      aria-label="Gerador de Timbre por IA"
      className="bg-[#11151D] border border-white/8 rounded-xl p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <h2 className="text-sm font-semibold text-slate-100">
              Criar Timbre com IA ({profile.shortLabel})
            </h2>
            <span aria-hidden="true">·</span>
            <span>
              Descreva o timbre desejado para montar a cadeia na {profile.name}{' '}
              (baseado no manual oficial{' '}
              {profile.id === 'gp5' ? 'V1.0.3' : 'V1.3.0'} anexado)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>
              Guitarra ativa:{' '}
              <span className="text-slate-200 font-medium">{guitarSummary}</span>
            </span>
            {onEditGuitar && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onEditGuitar}
                  className="text-orange-400 hover:text-orange-300 underline-offset-2 hover:underline font-medium"
                >
                  Alterar guitarra/captadores
                </button>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={isGeneratingTone || isModelingTone}
          onClick={() => {
            resetPatchToBlank();
            setPrompt('');
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-[#171C27] border border-white/10 rounded-lg hover:text-white hover:border-white/20 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Limpar Cadeia</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={prompt}
          disabled={isGeneratingTone || isModelingTone}
          onChange={(e) => {
            setPrompt(e.target.value);
            if (aiError) clearAiError();
          }}
          placeholder={`Descreva o timbre para a ${profile.name} (ex: Timbre limpo estilo John Mayer com Twin e spring reverb, ou High-gain moderno com 5150)...`}
          aria-label="Descreva o timbre que você quer"
          className="flex-1 px-3.5 py-2.5 text-sm bg-[#0B0D11] border border-white/12 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-orange-500 disabled:opacity-60"
        />

        <button
          type="submit"
          disabled={isGeneratingTone || isModelingTone || !prompt.trim()}
          className="flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-slate-950 bg-orange-500 rounded-lg hover:bg-orange-400 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
        >
          {isGeneratingTone ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Montando Timbre...</span>
            </>
          ) : (
            <>
              <Send className="w-3.5 h-3.5" />
              <span>Gerar Timbre</span>
            </>
          )}
        </button>
      </form>

      {aiError && (
        <div
          role="alert"
          className="mt-3 px-3.5 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200 flex items-center justify-between gap-3"
        >
          <span>{aiError}</span>
          <button
            type="button"
            onClick={clearAiError}
            className="text-red-300 hover:text-white font-medium shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {aiToneNotes && !aiError && (
        <p className="mt-3 text-xs text-slate-300 border-t border-white/6 pt-2.5">
          {aiToneNotes}
        </p>
      )}
    </section>
  );
};
