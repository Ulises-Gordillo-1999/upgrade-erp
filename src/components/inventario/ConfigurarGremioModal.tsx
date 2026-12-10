"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Percent, X, Loader2, CheckCircle2, Info } from "lucide-react";
import { updateConfigDescuentoGremio } from "@/app/actions/inventario";
import { useRouter } from "next/navigation";

interface Props {
  descuentoActualPct: number;
}

export function ConfigurarGremioModal({ descuentoActualPct }: Props) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [pct, setPct] = useState<string>(String(descuentoActualPct ?? 0));
  const [recalcularExistentes, setRecalcularExistentes] = useState(true);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const openModal = () => {
    setPct(String(descuentoActualPct ?? 0));
    setRecalcularExistentes(true);
    setFeedback(null);
    setErrorMsg(null);
    setIsOpen(true);
  };

  const closeModal = () => {
    if (loading) return;
    setIsOpen(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setFeedback(null);

    try {
      const val = parseFloat(pct);
      const cleanVal = isNaN(val) ? 0 : Math.max(0, Math.min(99, val));
      const res = await updateConfigDescuentoGremio({
        descuentoPct: cleanVal,
        recalcularExistentes,
      });

      if (!res.success) {
        setErrorMsg(res.error || "No se pudo actualizar el porcentaje gremio.");
        return;
      }

      setFeedback(
        recalcularExistentes
          ? `Guardado (${cleanVal}%). Se recalcularon ${res.actualizadosCount ?? 0} productos de Persaltum.`
          : `Descuento gremio por defecto guardado (${cleanVal}%).`
      );
      router.refresh();
      setTimeout(() => setIsOpen(false), 900);
    } catch {
      setErrorMsg("Error inesperado al guardar la configuración.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
        title="Configurar descuento gremio aplicado por Persaltum"
      >
        <Percent className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
        <span>Gremio ({descuentoActualPct}%)</span>
      </button>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 dark:bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
            <div className="relative w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/95 p-5 sm:p-6 shadow-2xl backdrop-blur-xl space-y-4 animate-in zoom-in-95 duration-200">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-zinc-800">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                    <Percent className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                      Descuento Gremio Persaltum
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Porcentaje de instalador sobre el precio web publicado.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={loading}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-xs text-cyan-800 dark:text-cyan-200 flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-cyan-600 dark:text-cyan-400" />
                <span>
                  Cuando suba el precio en la web de Persaltum, el{" "}
                  <strong>Costo Gremio UPGRADE</strong> se ajustará automáticamente aplicando este porcentaje. No afecta el precio que ve el cliente.
                </span>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs">
                  {errorMsg}
                </div>
              )}

              {feedback && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{feedback}</span>
                </div>
              )}

              <form onSubmit={handleSave} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block">
                    Descuento Gremio aplicado en el local (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="99"
                      value={pct}
                      onChange={(e) => setPct(e.target.value)}
                      required
                      className="w-full min-h-[44px] bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 pr-9 py-2 text-base sm:text-sm font-mono font-bold text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      %
                    </span>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={recalcularExistentes}
                    onChange={(e) => setRecalcularExistentes(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-zinc-700 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    Aplicar y recalcular el <strong>Costo Gremio</strong> de todos los productos ya vinculados a Persaltum
                  </span>
                </label>

                <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end pt-2 border-t border-slate-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={loading}
                    className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white rounded-xl border border-slate-200 dark:border-zinc-800 sm:border-0"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="min-h-[44px] flex items-center justify-center gap-1.5 px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-semibold shadow-md disabled:opacity-50"
                  >
                    {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Guardar Porcentaje</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
