"use client";

import { useState, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  Trash2,
  AlertTriangle,
  Loader2,
  X,
  PackageX,
  GitMerge,
  Search,
  FolderGit2,
} from "lucide-react";
import {
  deleteItemInventario,
  unificarItemInventario,
  ProyectoVinculadoResumen,
} from "@/app/actions/inventario";
import { Inventario, TipoItem } from "@/types/database";
import { analizarDuplicadosInventario } from "@/utils/inventarioDuplicados";
import { useRouter } from "next/navigation";

interface Props {
  id: string;
  nombreItem?: string;
  tipoItem?: TipoItem;
  stockItem?: number;
  inventarioExistente?: Inventario[];
}

export function DeleteInventarioButton({
  id,
  nombreItem = "este ítem",
  tipoItem = "Fijo",
  stockItem = 0,
  inventarioExistente = [],
}: Props) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [proyectosVinculados, setProyectosVinculados] = useState<
    ProyectoVinculadoResumen[]
  >([]);

  // Modo de unificación de producto repetido
  const [modoUnificar, setModoUnificar] = useState(false);
  const [destinoId, setDestinoId] = useState<string>("");
  const [sumarStock, setSumarStock] = useState<boolean>(false);
  const [busquedaDestino, setBusquedaDestino] = useState<string>("");

  // Candidatos compatibles del catálogo (mismo grupo físico vs Servicio, excluyendo el actual)
  const candidatosCompatibles = useMemo(() => {
    const esServicio = tipoItem === "Servicio";
    return inventarioExistente.filter(
      (i) => i.id !== id && (i.tipo === "Servicio") === esServicio
    );
  }, [inventarioExistente, id, tipoItem]);

  // Sugerencia automática del gemelo más parecido en el catálogo (ej. el de $260.000 frente al de $248.774)
  const mejorSugerenciaId = useMemo(() => {
    const analisis = analizarDuplicadosInventario(
      nombreItem,
      null,
      candidatosCompatibles,
      id
    );
    if (analisis.duplicadoExactoNombre) return analisis.duplicadoExactoNombre.id;
    if (analisis.similares.length > 0) return analisis.similares[0].item.id;
    return "";
  }, [nombreItem, candidatosCompatibles, id]);

  const candidatosFiltrados = useMemo(() => {
    const q = busquedaDestino.trim().toLowerCase();
    if (!q) return candidatosCompatibles;
    return candidatosCompatibles.filter(
      (i) =>
        i.nombre.toLowerCase().includes(q) ||
        (i.sku || "").toLowerCase().includes(q) ||
        i.id === destinoId
    );
  }, [candidatosCompatibles, busquedaDestino, destinoId]);

  const destinoSeleccionado = useMemo(
    () => candidatosCompatibles.find((i) => i.id === destinoId) || null,
    [candidatosCompatibles, destinoId]
  );

  const formatARS = (val: number) =>
    new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: "ARS",
    }).format(val);

  const handleOpen = () => {
    setErrorMsg(null);
    setProyectosVinculados([]);
    setModoUnificar(false);
    setDestinoId(mejorSugerenciaId);
    setSumarStock(false);
    setBusquedaDestino("");
    setIsOpen(true);
  };

  const handleClose = () => {
    if (loading) return;
    setIsOpen(false);
    setErrorMsg(null);
  };

  const handleDelete = async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await deleteItemInventario(id);
      if (!res.success) {
        setErrorMsg(res.error);
        if (res.code === "LINKED_TO_PROJECTS") {
          setProyectosVinculados(res.proyectosVinculados || []);
          if (candidatosCompatibles.length > 0) {
            setModoUnificar(true);
            if (!destinoId && mejorSugerenciaId) {
              setDestinoId(mejorSugerenciaId);
            }
          }
        }
        return;
      }

      setIsOpen(false);
      router.refresh();
    } catch (err) {
      console.error(err);
      setErrorMsg("Error inesperado al intentar eliminar el ítem.");
    } finally {
      setLoading(false);
    }
  };

  const handleUnificar = async () => {
    if (!destinoId) {
      setErrorMsg("Selecciona el producto principal con el que deseas unificar este ítem.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await unificarItemInventario({
        origenId: id,
        destinoId,
        sumarStock,
      });

      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }

      setIsOpen(false);
      router.refresh();
    } catch (err) {
      console.error(err);
      setErrorMsg("Ocurrió un error inesperado al unificar los productos.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center p-2 text-slate-400 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-all"
        title={`Eliminar ${nombreItem}`}
      >
        <Trash2 className="w-4 h-4" />
      </button>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 dark:bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
            <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/95 p-5 sm:p-6 shadow-2xl backdrop-blur-xl space-y-4 animate-in zoom-in-95 duration-200 max-h-[90dvh] overflow-y-auto">
              {/* Header del Modal */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`p-2.5 rounded-xl border shrink-0 ${
                      modoUnificar
                        ? "bg-cyan-500/10 border-cyan-500/20 text-cyan-600 dark:text-cyan-400"
                        : "bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {modoUnificar ? (
                      <GitMerge className="w-5 h-5" />
                    ) : (
                      <PackageX className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                      {modoUnificar
                        ? "Unificar y Eliminar Duplicado"
                        : "¿Eliminar del inventario?"}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                      Ítem:{" "}
                      <span className="text-slate-800 dark:text-zinc-200 font-semibold">
                        {nombreItem}
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={loading}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800/60 transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mensaje descriptivo cuando aún no está en modo unificación */}
              {!modoUnificar && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950/80 border border-slate-200 dark:border-zinc-800/80 text-xs text-slate-700 dark:text-zinc-300 space-y-2 leading-relaxed">
                  <p>
                    Esta acción removerá el ítem y su stock del catálogo general.
                  </p>
                  <div className="flex items-start gap-2 text-amber-700 dark:text-amber-400/90 font-medium pt-0.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                    <span>
                      Si el ítem está presupuestado en proyectos existentes, podrás unificarlo con otro producto sin alterar los precios históricos congelados.
                    </span>
                  </div>

                  {candidatosCompatibles.length > 0 && (
                    <div className="pt-1 border-t border-slate-200/70 dark:border-zinc-800/70">
                      <button
                        type="button"
                        onClick={() => {
                          setModoUnificar(true);
                          setErrorMsg(null);
                          if (!destinoId && mejorSugerenciaId) {
                            setDestinoId(mejorSugerenciaId);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 text-cyan-600 dark:text-cyan-400 hover:underline font-semibold text-xs cursor-pointer"
                      >
                        <GitMerge className="w-3.5 h-3.5" />
                        <span>¿Es un producto repetido? Unificar con otro ítem</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Aviso de error o vínculo con proyectos */}
              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs space-y-2 animate-in fade-in">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>

                  {proyectosVinculados.length > 0 && (
                    <div className="pl-6 flex flex-wrap gap-1.5 pt-0.5">
                      {proyectosVinculados.map((p) => (
                        <span
                          key={p.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/10 border border-rose-500/20 text-[11px] font-semibold"
                        >
                          <FolderGit2 className="w-3 h-3 shrink-0" />
                          {p.clienteNombre}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Panel de Unificación de Duplicados */}
              {modoUnificar && candidatosCompatibles.length > 0 && (
                <div className="p-4 rounded-xl bg-cyan-500/[0.06] dark:bg-cyan-950/25 border border-cyan-500/25 space-y-3.5 text-xs animate-in fade-in duration-150">
                  <div className="space-y-1">
                    <p className="font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <GitMerge className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                      Selecciona el producto principal que deseas conservar:
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                      Los proyectos donde figuraba este duplicado apuntarán al producto elegido,{" "}
                      <strong>conservando intactos sus precios congelados históricos</strong>.
                    </p>
                  </div>

                  {candidatosCompatibles.length > 6 && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      <input
                        type="text"
                        value={busquedaDestino}
                        onChange={(e) => setBusquedaDestino(e.target.value)}
                        placeholder="Filtrar producto destino..."
                        className="w-full min-h-[38px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg pl-8 pr-3 py-1.5 text-base sm:text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                  )}

                  <select
                    value={destinoId}
                    onChange={(e) => setDestinoId(e.target.value)}
                    className="w-full min-h-[44px] bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-cyan-500 [color-scheme:light] dark:[color-scheme:dark]"
                  >
                    <option value="">-- Seleccionar producto a conservar --</option>
                    {candidatosFiltrados.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.nombre} — {formatARS(item.precio_unitario)}
                        {item.tipo !== "Servicio"
                          ? ` (Stock: ${item.stock_actual ?? 0} u.)`
                          : ""}
                      </option>
                    ))}
                  </select>

                  {destinoSeleccionado && tipoItem !== "Servicio" && (
                    <div className="space-y-2 pt-1 border-t border-cyan-500/15">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-zinc-400 block">
                        ¿Cómo deseas manejar el stock físico?
                      </span>
                      <label className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-700 dark:text-zinc-200">
                        <input
                          type="radio"
                          name={`modo-stock-${id}`}
                          checked={!sumarStock}
                          onChange={() => setSumarStock(false)}
                          className="text-cyan-600 focus:ring-cyan-500"
                        />
                        <span>
                          Conservar solo el stock del producto principal (
                          <strong>{destinoSeleccionado.stock_actual ?? 0} u.</strong>)
                        </span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-700 dark:text-zinc-200">
                        <input
                          type="radio"
                          name={`modo-stock-${id}`}
                          checked={sumarStock}
                          onChange={() => setSumarStock(true)}
                          className="text-cyan-600 focus:ring-cyan-500"
                        />
                        <span>
                          Sumar ambos stocks ({destinoSeleccionado.stock_actual ?? 0} +{" "}
                          {stockItem} ={" "}
                          <strong>
                            {(destinoSeleccionado.stock_actual ?? 0) + stockItem} u.
                          </strong>
                          )
                        </span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Botones de acción */}
              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-end pt-2 border-t border-slate-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={loading}
                  className="min-h-[44px] flex items-center justify-center px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition-colors rounded-xl border border-slate-200 dark:border-zinc-800 sm:border-0"
                >
                  Cancelar
                </button>

                {modoUnificar ? (
                  <button
                    type="button"
                    onClick={handleUnificar}
                    disabled={loading || !destinoId}
                    className="min-h-[44px] flex items-center justify-center gap-1.5 px-4 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-cyan-950/20 transition-all active:scale-[0.98] disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Unificando...</span>
                      </>
                    ) : (
                      <>
                        <GitMerge className="w-3.5 h-3.5" />
                        <span>Unificar y Eliminar</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={loading}
                    className="min-h-[44px] flex items-center justify-center gap-1.5 px-4 py-2 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-rose-950/20 dark:shadow-rose-950/40 transition-all active:scale-[0.98] disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Eliminando...</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
