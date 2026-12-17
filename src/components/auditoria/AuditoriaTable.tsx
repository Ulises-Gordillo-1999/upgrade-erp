"use client";

import { useState, useMemo } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { LogAuditoria } from "@/types/database";
import { eliminarLogsAuditoria } from "@/app/actions/auditoria";
import {
  ShieldCheck,
  Search,
  DollarSign,
  ShieldAlert,
  FolderGit2,
  UserCog,
  Activity,
  Download,
  Trash2,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  X,
} from "lucide-react";

interface AuditoriaTableProps {
  logs: LogAuditoria[];
  canDeleteLogs?: boolean;
}

type ModuloFiltro = "Todos" | "Finanzas" | "Boveda" | "Proyectos" | "Usuarios";

export function AuditoriaTable({
  logs,
  canDeleteLogs = false,
}: AuditoriaTableProps) {
  const router = useRouter();
  const [moduloFiltro, setModuloFiltro] = useState<ModuloFiltro>("Todos");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(
    null
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const matchModulo =
        moduloFiltro === "Todos" ? true : log.modulo === moduloFiltro;

      if (!matchModulo) return false;

      if (!searchTerm.trim()) return true;

      const term = searchTerm.toLowerCase();
      const matchUser = (log.usuario_nombre || "").toLowerCase().includes(term);
      const matchRol = (log.usuario_rol || "").toLowerCase().includes(term);
      const matchAccion = (log.accion || "").toLowerCase().includes(term);
      const matchDetalle = (log.detalle || "").toLowerCase().includes(term);
      const matchModuloName = (log.modulo || "").toLowerCase().includes(term);

      return (
        matchUser || matchRol || matchAccion || matchDetalle || matchModuloName
      );
    });
  }, [logs, moduloFiltro, searchTerm]);

  const validLogIdSet = useMemo(() => new Set(logs.map((l) => l.id)), [logs]);
  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => validLogIdSet.has(id)),
    [selectedIds, validLogIdSet]
  );
  const activeSelectedSet = useMemo(
    () => new Set(activeSelectedIds),
    [activeSelectedIds]
  );

  const allVisibleSelected =
    canDeleteLogs &&
    filteredLogs.length > 0 &&
    filteredLogs.every((l) => activeSelectedSet.has(l.id));

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredLogs.map((l) => l.id);
    if (visibleIds.length === 0) return;

    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => {
        const merged = new Set(prev);
        for (const id of visibleIds) merged.add(id);
        return Array.from(merged);
      });
    }
  };

  const pendingDeleteLogs = useMemo(() => {
    if (!pendingDeleteIds || pendingDeleteIds.length === 0) return [];
    const targetSet = new Set(pendingDeleteIds);
    return logs.filter((l) => targetSet.has(l.id));
  }, [pendingDeleteIds, logs]);

  const handleConfirmDelete = async () => {
    if (!canDeleteLogs || !pendingDeleteIds || pendingDeleteIds.length === 0) {
      return;
    }
    setIsDeleting(true);
    setFeedback(null);
    try {
      const res = await eliminarLogsAuditoria(pendingDeleteIds);
      if (!res.success) {
        setFeedback({
          type: "error",
          message:
            res.error ||
            "No se pudieron eliminar los registros seleccionados.",
        });
        setPendingDeleteIds(null);
        return;
      }

      const deletedSet = new Set(pendingDeleteIds);
      setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      setPendingDeleteIds(null);
      const count = res.deletedCount ?? pendingDeleteIds.length;
      setFeedback({
        type: "success",
        message:
          count === 1
            ? "Se eliminó 1 registro de auditoría."
            : `Se eliminaron ${count} registros de auditoría.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "Ocurrió un error inesperado al eliminar de auditoría.",
      });
      setPendingDeleteIds(null);
    } finally {
      setIsDeleting(false);
    }
  };

  // Contadores rápidos
  const conteoModulos = useMemo(() => {
    const conteo = {
      Todos: logs.length,
      Finanzas: 0,
      Boveda: 0,
      Proyectos: 0,
      Usuarios: 0,
    };
    for (const l of logs) {
      if (l.modulo === "Finanzas") conteo.Finanzas++;
      else if (l.modulo === "Boveda") conteo.Boveda++;
      else if (l.modulo === "Proyectos") conteo.Proyectos++;
      else if (l.modulo === "Usuarios") conteo.Usuarios++;
    }
    return conteo;
  }, [logs]);

  const getModuloBadge = (modulo: string) => {
    switch (modulo) {
      case "Finanzas":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <DollarSign className="w-3.5 h-3.5" />
            Finanzas
          </span>
        );
      case "Boveda":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <ShieldAlert className="w-3.5 h-3.5" />
            Bóveda
          </span>
        );
      case "Proyectos":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
            <FolderGit2 className="w-3.5 h-3.5" />
            Proyectos
          </span>
        );
      case "Usuarios":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
            <UserCog className="w-3.5 h-3.5" />
            Usuarios
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20">
            <Activity className="w-3.5 h-3.5" />
            {modulo}
          </span>
        );
    }
  };

  const getRolBadge = (rol: string) => {
    switch (rol) {
      case "SuperAdmin":
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
            SuperAdmin
          </span>
        );
      case "Admin":
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
            Admin
          </span>
        );
      case "Tecnico":
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20">
            Técnico
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-zinc-500/10 text-zinc-600 dark:text-zinc-400">
            {rol}
          </span>
        );
    }
  };

  const formatFechaHora = (fechaStr?: string): { fecha: string; hora: string } => {
    if (!fechaStr) return { fecha: "-", hora: "-" };
    const d = new Date(fechaStr);
    return {
      fecha: d.toLocaleDateString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }),
      hora: d.toLocaleTimeString("es-AR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
    };
  };

  const exportarCSV = () => {
    const headers = [
      "Fecha y Hora",
      "Usuario",
      "Rol",
      "Módulo",
      "Acción",
      "Detalle",
    ];
    const rows = filteredLogs.map((l) => [
      l.created_at ? new Date(l.created_at).toLocaleString("es-AR") : "",
      `"${(l.usuario_nombre || "").replace(/"/g, '""')}"`,
      l.usuario_rol || "",
      l.modulo || "",
      `"${(l.accion || "").replace(/"/g, '""')}"`,
      `"${(l.detalle || "").replace(/"/g, '""')}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8,\uFEFF" +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `auditoria_upgrade_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Tarjetas resumen */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm flex items-center gap-3">
          <div className="p-3 bg-cyan-500/10 rounded-xl text-cyan-600 dark:text-cyan-400">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 font-medium">
              Total Registros
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
              {logs.length}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm flex items-center gap-3">
          <div className="p-3 bg-emerald-500/10 rounded-xl text-emerald-600 dark:text-emerald-400">
            <DollarSign className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 font-medium">
              Finanzas
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
              {conteoModulos.Finanzas}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm flex items-center gap-3">
          <div className="p-3 bg-amber-500/10 rounded-xl text-amber-600 dark:text-amber-400">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 font-medium">
              Bóveda Segura
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
              {conteoModulos.Boveda}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm flex items-center gap-3">
          <div className="p-3 bg-purple-500/10 rounded-xl text-purple-600 dark:text-purple-400">
            <UserCog className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 font-medium">
              Equipo y Proyectos
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
              {conteoModulos.Usuarios + conteoModulos.Proyectos}
            </p>
          </div>
        </div>
      </div>

      {/* Controles de Filtro y Búsqueda */}
      <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-3.5 sm:p-4 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row gap-3.5 sm:gap-4 justify-between items-stretch md:items-center">
          {/* Tabs por Módulo (Scroll horizontal táctil) */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0 -mx-1 px-1">
            {(
              ["Todos", "Finanzas", "Boveda", "Proyectos", "Usuarios"] as ModuloFiltro[]
            ).map((mod) => (
              <button
                key={mod}
                onClick={() => setModuloFiltro(mod)}
                className={`min-h-[38px] sm:min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                  moduloFiltro === mod
                    ? "bg-slate-900 text-white dark:bg-cyan-500 dark:text-zinc-950 shadow-sm"
                    : "bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 hover:bg-slate-200 dark:hover:bg-zinc-700"
                }`}
              >
                <span>
                  {mod === "Boveda"
                    ? "Bóveda"
                    : mod === "Usuarios"
                    ? "Equipo"
                    : mod}
                </span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    moduloFiltro === mod
                      ? "bg-white/20 text-white dark:bg-black/20 dark:text-zinc-950"
                      : "bg-slate-200 dark:bg-zinc-700 text-slate-500 dark:text-zinc-400"
                  }`}
                >
                  {conteoModulos[mod]}
                </span>
              </button>
            ))}
          </div>

          {/* Búsqueda y Exportación */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative flex-1 md:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar por usuario, acción o detalle..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full min-h-[44px] pl-9 pr-9 py-2 text-base sm:text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="min-h-[36px] min-w-[36px] absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-xs text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                  aria-label="Limpiar búsqueda"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={exportarCSV}
              disabled={filteredLogs.length === 0}
              className="min-h-[44px] px-3.5 sm:px-3 py-2 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 rounded-xl text-xs font-semibold sm:font-medium transition-colors flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
              title="Descargar auditoría en formato CSV"
            >
              <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Exportar CSV</span>
            </button>
          </div>
        </div>

        {/* Barra de feedback o acción por lotes (solo usuario autorizado) */}
        {feedback && (
          <div
            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs ${
              feedback.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300"
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Cerrar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {canDeleteLogs && activeSelectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
              {activeSelectedIds.length === 1
                ? "1 movimiento seleccionado para eliminar"
                : `${activeSelectedIds.length} movimientos seleccionados para eliminar`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Limpiar selección
              </button>
              <button
                type="button"
                onClick={() => setPendingDeleteIds(activeSelectedIds)}
                className="min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Eliminar seleccionados ({activeSelectedIds.length})</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Tabla Desktop */}
      <div className="hidden md:block bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/50 text-slate-500 dark:text-zinc-400 font-semibold text-xs uppercase tracking-wider">
                {canDeleteLogs && (
                  <th className="py-3 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="Seleccionar todos los registros visibles"
                      className="w-4 h-4 rounded border-slate-300 dark:border-zinc-700 text-rose-600 focus:ring-rose-500 cursor-pointer"
                    />
                  </th>
                )}
                <th className="py-3 px-4">Fecha y Hora</th>
                <th className="py-3 px-4">Usuario</th>
                <th className="py-3 px-4">Módulo</th>
                <th className="py-3 px-4">Acción Realizada</th>
                <th className="py-3 px-4">Detalle de Operación</th>
                {canDeleteLogs && (
                  <th className="py-3 px-4 text-right w-16">Acción</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/60">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={canDeleteLogs ? 7 : 5}
                    className="py-12 text-center text-slate-400 dark:text-zinc-500"
                  >
                    <ShieldCheck className="w-12 h-12 mx-auto mb-2 opacity-30" />
                    <p className="text-base font-semibold">
                      Sin registros de auditoría
                    </p>
                    <p className="text-xs">
                      No se encontraron eventos coincidentes con los filtros
                      aplicados.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const fh = formatFechaHora(log.created_at);
                  const isSelected = activeSelectedSet.has(log.id);
                  return (
                    <tr
                      key={log.id}
                      className={`transition-colors ${
                        isSelected
                          ? "bg-rose-500/[0.06] dark:bg-rose-950/20"
                          : "hover:bg-slate-50/80 dark:hover:bg-zinc-800/40"
                      }`}
                    >
                      {canDeleteLogs && (
                        <td className="py-3 pl-4 pr-2 align-middle">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(log.id)}
                            aria-label={`Seleccionar registro ${log.accion}`}
                            className="w-4 h-4 rounded border-slate-300 dark:border-zinc-700 text-rose-600 focus:ring-rose-500 cursor-pointer"
                          />
                        </td>
                      )}

                      {/* Fecha y Hora */}
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        <div className="font-medium text-slate-900 dark:text-zinc-200">
                          {fh.fecha}
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-zinc-500 font-mono">
                          {fh.hora}
                        </div>
                      </td>

                      {/* Usuario */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 flex items-center justify-center font-bold text-xs text-slate-700 dark:text-zinc-300">
                            {log.usuario_nombre.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-xs text-slate-900 dark:text-zinc-200">
                              {log.usuario_nombre}
                            </div>
                            <div className="mt-0.5">
                              {getRolBadge(log.usuario_rol)}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Módulo */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {getModuloBadge(log.modulo)}
                      </td>

                      {/* Acción */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-medium text-xs text-slate-800 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-zinc-700">
                          {log.accion}
                        </span>
                      </td>

                      {/* Detalle */}
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-zinc-300 max-w-md break-words">
                        {log.detalle}
                      </td>

                      {canDeleteLogs && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPendingDeleteIds([log.id])}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 dark:hover:text-rose-400 transition-colors cursor-pointer"
                            title="Eliminar este registro de auditoría"
                            aria-label={`Eliminar registro ${log.accion}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tarjetas Mobile */}
      <div className="md:hidden space-y-3">
        {canDeleteLogs && filteredLogs.length > 0 && (
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-zinc-300 min-h-[44px] cursor-pointer">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
                className="w-4 h-4 rounded border-slate-300 dark:border-zinc-700 text-rose-600 focus:ring-rose-500"
              />
              <span>Seleccionar visibles ({filteredLogs.length})</span>
            </label>
          </div>
        )}

        {filteredLogs.length === 0 ? (
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-8 text-center text-slate-400 dark:text-zinc-500">
            <ShieldCheck className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="font-semibold text-sm">Sin registros</p>
          </div>
        ) : (
          filteredLogs.map((log) => {
            const fh = formatFechaHora(log.created_at);
            const isSelected = activeSelectedSet.has(log.id);
            return (
              <div
                key={log.id}
                className={`bg-white dark:bg-zinc-900 border rounded-2xl p-4 shadow-sm space-y-3 ${
                  isSelected
                    ? "border-rose-500/50 bg-rose-500/[0.04]"
                    : "border-slate-200 dark:border-zinc-800"
                }`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800 pb-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    {canDeleteLogs && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectOne(log.id)}
                        aria-label={`Seleccionar registro ${log.accion}`}
                        className="w-4 h-4 rounded border-slate-300 dark:border-zinc-700 text-rose-600 focus:ring-rose-500 shrink-0"
                      />
                    )}
                    {getModuloBadge(log.modulo)}
                    <span className="font-semibold text-xs text-slate-800 dark:text-zinc-200 truncate">
                      {log.accion}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 dark:text-zinc-500 font-mono shrink-0">
                    {fh.fecha} {fh.hora}
                  </span>
                </div>

                <p className="text-xs text-slate-700 dark:text-zinc-300">
                  {log.detalle}
                </p>

                <div className="flex items-center justify-between text-xs pt-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-900 dark:text-zinc-200">
                      {log.usuario_nombre}
                    </span>
                    {getRolBadge(log.usuario_rol)}
                  </div>

                  {canDeleteLogs && (
                    <button
                      type="button"
                      onClick={() => setPendingDeleteIds([log.id])}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      aria-label={`Eliminar registro ${log.accion}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Portal de Confirmación de Borrado (solo usuario autorizado) */}
      {canDeleteLogs &&
        pendingDeleteLogs.length > 0 &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => !isDeleting && setPendingDeleteIds(null)}
          >
            <div
              className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {pendingDeleteLogs.length === 1
                        ? "Eliminar registro de auditoría"
                        : `Eliminar ${pendingDeleteLogs.length} registros de auditoría`}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Acción exclusiva habilitada para tu usuario
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setPendingDeleteIds(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 disabled:opacity-50"
                  aria-label="Cerrar confirmación"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3">
                <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                  Se eliminarán de forma permanente y silenciosa (sin dejar otro
                  registro en el historial). Esta operación no se puede deshacer.
                </p>

                <div className="max-h-44 overflow-y-auto space-y-1.5 p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800">
                  {pendingDeleteLogs.slice(0, 5).map((item) => (
                    <div
                      key={item.id}
                      className="text-[11px] text-slate-700 dark:text-zinc-300 border-b last:border-b-0 border-slate-200/70 dark:border-zinc-800/70 pb-1.5 last:pb-0"
                    >
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {item.modulo} • {item.accion}:
                      </span>{" "}
                      <span className="text-slate-500 dark:text-zinc-400 line-clamp-1">
                        {item.detalle}
                      </span>
                    </div>
                  ))}
                  {pendingDeleteLogs.length > 5 && (
                    <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 pt-1">
                      ...y {pendingDeleteLogs.length - 5} registros más.
                    </p>
                  )}
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50/70 dark:bg-zinc-950/60 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setPendingDeleteIds(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                  className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Eliminar definitivamente</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
