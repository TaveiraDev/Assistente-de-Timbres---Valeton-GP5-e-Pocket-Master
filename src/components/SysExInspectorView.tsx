import React, { useState } from 'react';
import { Check, Copy, Trash2 } from 'lucide-react';
import { GP5_SYSEX_PROTOCOL } from '../data/gp5Definitions';
import { getDeviceProfile } from '../data/deviceProfiles';
import { formatBytesToHex } from '../services/midiService';
import { usePedalStore } from '../store/usePedalStore';

export const SysExInspectorView: React.FC = () => {
  const activeDeviceId = usePedalStore((s) => s.activeDeviceId);
  const midiLogs = usePedalStore((s) => s.midiLogs);
  const clearMidiLogs = usePedalStore((s) => s.clearMidiLogs);
  const identifyPedalViaMidi = usePedalStore((s) => s.identifyPedalViaMidi);
  const connectionStatus = usePedalStore((s) => s.connectionStatus);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const profile = getDeviceProfile(activeDeviceId);
  const headerHex = formatBytesToHex([
    0xf0,
    ...GP5_SYSEX_PROTOCOL.MANUFACTURER_ID,
    ...profile.sysexHeader,
  ]);

  const handleCopy = async (id: string, hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1200);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <section
      aria-label="SysEx and MIDI Packet Inspector"
      className="bg-[#11151D] border border-white/8 rounded-xl p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/8">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Web MIDI & SysEx Inspector ({profile.name})
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
            Header: {headerHex} · Debounce:{' '}
            {GP5_SYSEX_PROTOCOL.PARAMETER_DEBOUNCE_MS}ms · {midiLogs.length} pacotes
          </p>
        </div>

        <div className="flex items-center gap-2">
          {connectionStatus === 'connected' && (
            <button
              type="button"
              onClick={() => identifyPedalViaMidi()}
              className="px-3 py-2 text-xs font-medium text-slate-200 bg-[#171C27] border border-white/10 rounded-lg hover:border-white/20 transition-colors whitespace-nowrap"
            >
              Identificar & Ler Patch (0x1C / 0x11)
            </button>
          )}
          <button
            type="button"
            onClick={clearMidiLogs}
            disabled={midiLogs.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 bg-[#171C27] border border-white/10 rounded-lg hover:text-white disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Limpar Registro</span>
          </button>
        </div>
      </div>

      {midiLogs.length === 0 ? (
        <div className="py-14 text-center text-sm text-slate-400">
          Nenhum pacote MIDI ou SysEx registrado até o momento. Gire um knob,
          alterne um módulo ou salve um preset para inspecionar os quadros hexadecimais gerados.
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/8 text-[11px] font-medium text-slate-400">
                <th className="py-2 pr-3 whitespace-nowrap">Hora</th>
                <th className="py-2 pr-3 whitespace-nowrap">Dir</th>
                <th className="py-2 pr-3 whitespace-nowrap">Tipo</th>
                <th className="py-2 pr-3 whitespace-nowrap">Comando</th>
                <th className="py-2 pr-3">Quadro Hex</th>
                <th className="py-2 text-right whitespace-nowrap">Bytes</th>
                <th className="py-2 pl-2 text-right whitespace-nowrap">Copiar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6 text-xs">
              {midiLogs.map((log) => {
                const timeStr = new Date(log.timestamp).toLocaleTimeString(
                  [],
                  {
                    hour12: false,
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  }
                );
                return (
                  <tr
                    key={log.id}
                    className="hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="py-2.5 pr-3 font-mono text-slate-400 tabular-nums whitespace-nowrap">
                      {timeStr}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold whitespace-nowrap">
                      <span
                        className={
                          log.direction === 'TX'
                            ? 'text-orange-400'
                            : 'text-emerald-400'
                        }
                      >
                        {log.direction}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300 whitespace-nowrap">
                      {log.protocol}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-200 whitespace-nowrap">
                      {log.label}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-300 break-all max-w-md">
                      {log.hex}
                    </td>
                    <td className="py-2.5 text-right font-mono text-slate-400 tabular-nums whitespace-nowrap">
                      {log.byteCount}
                    </td>
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCopy(log.id, log.hex)}
                        aria-label="Copy hex frame"
                        className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-white/8 transition-colors"
                      >
                        {copiedId === log.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
