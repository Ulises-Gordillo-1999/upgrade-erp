"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { sincronizarTodosProveedoresAction } from "@/app/actions/inventario";
import { useRouter } from "next/navigation";

interface Props {
  proyectoId: string;
  disabled?: boolean;
}

export function SincronizarProyectoProveedoresButton({
  proyectoId,
  disabled = false,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSync = async () => {
    if (loading || disabled) return;
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await sincronizarTodosProveedoresAction(proyectoId);
      if (!res.success) {
        setStatusMsg(res.error || "No se pudo actualizar desde Persaltum.");
        return;
      }
      setStatusMsg(
        res.actualizados > 0
          ? `Actualizado: ${res.actualizados} ${
              res.actualizados === 1 ? "ítem cambió" : "ítems cambiaron"
            }`
          : "Precios y stock al día"
      );
      router.refresh();
    } catch {
      setStatusMsg("Error de conexión con Persaltum.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <button
        type="button"
        onClick={handleSync}
        disabled={loading || disabled}
        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-violet-500/10 hover:bg-violet-500/20 disabled:opacity-50 text-violet-700 dark:text-violet-300 border border-violet-500/25 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
        title="Consultar precios y stock vigentes en Persaltum antes de enviar el presupuesto"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        <span>{loading ? "Consultando..." : "Actualizar desde Persaltum"}</span>
      </button>
      {statusMsg && (
        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
          {statusMsg}
        </span>
      )}
    </div>
  );
}
