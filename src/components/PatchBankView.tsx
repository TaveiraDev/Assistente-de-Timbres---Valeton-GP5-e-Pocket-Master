import React, { useMemo, useRef, useState } from 'react';
import { Check, Download, FileDown, FileUp, Save, Search } from 'lucide-react';
import { getDeviceProfile } from '../data/deviceProfiles';
import { usePedalStore } from '../store/usePedalStore';

interface PatchBankViewProps {
  onSelectAndOpenEditor: () => void;
}

export const PatchBankView: React.FC<PatchBankViewProps> = ({
  onSelectAndOpenEditor,
}) => {
  const activeDeviceId = usePedalStore((s) => s.activeDeviceId);
  const patchBank = usePedalStore((s) => s.patchBank);
  const currentPatchIndex = usePedalStore((s) => s.currentPatchIndex);
  const patchName = usePedalStore((s) => s.patchName);
  const localPatchCache = usePedalStore((s) => s.localPatchCache);
  const selectPatch = usePedalStore((s) => s.selectPatch);
  const saveCurrentPatch = usePedalStore((s) => s.saveCurrentPatch);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [bankFilter, setBankFilter] = useState<'all' | 'saved' | 'empty'>('all');

  const profile = getDeviceProfile(activeDeviceId);

  const formatSlot = (idx: number) => {
    if (activeDeviceId === 'pocket_master') {
      if (idx < 50) return `P${String(idx + 1).padStart(2, '0')}`;
      return `F${String(idx - 49).padStart(2, '0')}`;
    }
    return String(idx).padStart(2, '0');
  };

  const handleExportJson = () => {
    const dataToExport = {
      device: activeDeviceId,
      version: '1.0',
      exportedAt: new Date().toISOString(),
      bank: localPatchCache[activeDeviceId] ?? {},
    };
    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDeviceId}_patches_backup.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed && typeof parsed.bank === 'object') {
          usePedalStore.setState((state) => {
            const nextCache = {
              ...state.localPatchCache,
              [activeDeviceId]: {
                ...(state.localPatchCache[activeDeviceId] ?? {}),
                ...parsed.bank,
              },
            };
            const updatedBank = state.patchBank.map((p) => {
              const imported = nextCache[activeDeviceId]?.[p.patchIndex];
              if (!imported) return p;
              return {
                ...p,
                patchName: imported.patchName,
                category: 'Importado',
                isUserModified: true,
              };
            });
            return {
              localPatchCache: nextCache,
              patchBank: updatedBank,
            };
          });
          alert('Presets importados com sucesso para o banco!');
        }
      } catch {
        alert('Arquivo JSON inválido para presets.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const filteredPatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patchBank.filter((p) => {
      if (bankFilter === 'saved' && !p.isUserModified) return false;
      if (bankFilter === 'empty' && p.isUserModified) return false;
      if (!q) return true;
      const slotStr = formatSlot(p.patchIndex).toLowerCase();
      return (
        slotStr.includes(q) ||
        p.patchName.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [bankFilter, patchBank, search, activeDeviceId]);

  const bankTitle =
    activeDeviceId === 'pocket_master'
      ? 'Sonicake Pocket Master Patch Bank (P01–P50 / F01–F50)'
      : 'Valeton GP-5 Patch Bank (00–99)';

  return (
    <section
      aria-label="Banco de Patches da Pedaleira"
      className="bg-[#11151D] border border-white/8 rounded-xl p-5"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={handleImportJson}
      />

      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">{bankTitle}</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Slot Ativo {formatSlot(currentPatchIndex)} · {patchName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-[#0B0D11] border border-white/10 rounded-lg hover:text-white hover:border-white/20 transition-colors"
              title="Exportar backup dos patches salvos em arquivo JSON"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Exportar</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-[#0B0D11] border border-white/10 rounded-lg hover:text-white hover:border-white/20 transition-colors"
              title="Importar presets de arquivo JSON"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>Importar</span>
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0B0D11] border border-white/8 rounded-lg">
            {(
              [
                { id: 'all', label: `Todos (${profile.maxSlots})` },
                { id: 'saved', label: 'Salvos' },
                { id: 'empty', label: 'Vazios' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBankFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  bankFilter === tab.id
                    ? 'bg-[#1D2433] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar por slot ou nome..."
              className="pl-9 pr-3 py-2 text-xs bg-[#0B0D11] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-orange-500 w-52"
            />
          </div>
        </div>
      </div>

      {filteredPatches.length === 0 ? (
        <div className="py-14 text-center text-sm text-slate-400 border border-dashed border-white/10 rounded-lg">
          Nenhum patch corresponde ao filtro atual.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-[600px] overflow-y-auto pr-1">
          {filteredPatches.map((patch) => {
            const isActive = patch.patchIndex === currentPatchIndex;
            const slotStr = formatSlot(patch.patchIndex);
            return (
              <div
                key={patch.patchIndex}
                className={`flex items-center justify-between gap-2 p-3 rounded-lg border transition-colors ${
                  isActive
                    ? 'bg-[#1D2433] border-orange-500/80'
                    : 'bg-[#141923] border-white/6 hover:border-white/15'
                }`}
              >
                <button
                  type="button"
                  onClick={async () => {
                    await selectPatch(patch.patchIndex);
                    onSelectAndOpenEditor();
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left"
                >
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                      isActive ? 'text-orange-400' : 'text-slate-400'
                    }`}
                  >
                    {slotStr}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-100 truncate">
                      {patch.patchName}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {patch.category}
                      {patch.isUserModified ? ' · Editado' : ''}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {isActive ? (
                    <span
                      title="Patch Ativo"
                      className="p-1.5 text-orange-400"
                    >
                      <Check className="w-4 h-4" />
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => selectPatch(patch.patchIndex)}
                        title={`Carregar Slot ${slotStr}`}
                        className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-white/8 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => saveCurrentPatch(patch.patchIndex)}
                        title={`Salvar patch atual no Slot ${slotStr}`}
                        className="p-1.5 rounded text-slate-400 hover:text-orange-400 hover:bg-white/8 transition-colors"
                      >
                        <Save className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
