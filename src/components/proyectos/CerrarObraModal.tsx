"use client";

import { useState, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  X,
  CheckCircle2,
  Loader2,
  Wrench,
  AlertTriangle,
  TrendingDown,
  TrendingUp,
  Receipt,
  Wallet,
  RotateCcw,
} from "lucide-react";
import { cerrarProyectoConLiquidacion } from "@/app/actions/proyectos";
import {
  ItemProyecto,
  MetodoPago,
  Moneda,
  EstadoPago,
} from "@/types/database";
import {
  calcularCuentaCorrienteProyecto,
  roundCurrency,
  TransaccionProyectoResumen,
} from "@/utils/proyectoCuentaCorriente";
import { useRouter } from "next/navigation";

interface InventarioItemResumen {
  nombre?: string | null;
  sku?: string | null;
  tipo?: string | null;
}

interface Props {
  proyectoId: string;
  clienteNombre: string;
  items: (ItemProyecto & { inventario?: InventarioItemResumen | null })[];
  isFinalizado: boolean;
  totalEstimado: number;
  totalFinal: number;
  transaccionesProyecto?: TransaccionProyectoResumen[];
}

export function CerrarObraModal({
  proyectoId,
  clienteNombre,
  items,
  isFinalizado,
  totalEstimado,
  transaccionesProyecto = [],
}: Props) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  // Estado para los valores editables de cantidad real de cada ítem
  const [cantidades, setCantidades] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    items.forEach((item) => {
      initial[item.id] =
        item.cantidad_real !== null && item.cantidad_real !== undefined
          ? item.cantidad_real
          : item.cantidad_estimada || 0;
    });
    return initial;
  });

  // Opciones de finanzas (null = sincronizado automáticamente con el saldo restante)
  const [registrarFinanzasManual, setRegistrarFinanzasManual] = useState<boolean | null>(null);
  const [montoManual, setMontoManual] = useState<string | null>(null);
  const [metodoPago, setMetodoPago] = useState<MetodoPago>("Transferencia");
  const [moneda, setMoneda] = useState<Moneda>("ARS");
  const [estadoPago, setEstadoPago] = useState<EstadoPago>("Pagado");

  const openModal = () => {
    // Sincronizar cantidades y resetear overrides manuales al abrir
    const updated: Record<string, number> = {};
    items.forEach((item) => {
      updated[item.id] =
        item.cantidad_real !== null && item.cantidad_real !== undefined
          ? item.cantidad_real
          : item.cantidad_estimada || 0;
    });
    setCantidades(updated);
    setMontoManual(null);
    setRegistrarFinanzasManual(null);
    setIsOpen(true);
  };

  const closeModal = () => setIsOpen(false);

  const handleCantidadChange = (itemId: string, value: string) => {
    const val = parseFloat(value);
    setCantidades((prev) => ({
      ...prev,
      [itemId]: isNaN(val) || val < 0 ? 0 : val,
    }));
  };

  // Cálculo en vivo de totales y diferencias
  const { totalLiquidado, deltaTotal, hayConsumibles } = useMemo(() => {
    let sumReal = 0;
    let tieneConsumibles = false;

    items.forEach((item) => {
      const precio = item.precio_congelado || 0;
      const cantReal = cantidades[item.id] ?? (item.cantidad_estimada || 0);
      sumReal += precio * cantReal;

      if (item.inventario?.tipo === "Consumible") {
        tieneConsumibles = true;
      }
    });

    return {
      totalLiquidado: roundCurrency(sumReal),
      deltaTotal: roundCurrency(sumReal - totalEstimado),
      hayConsumibles: tieneConsumibles,
    };
  }, [items, cantidades, totalEstimado]);

  // Cuenta corriente del proyecto frente al cliente (descontando señas/anticipos previos)
  const cuenta = useMemo(
    () => calcularCuentaCorrienteProyecto(transaccionesProyecto, totalLiquidado),
    [transaccionesProyecto, totalLiquidado]
  );

  // Si ya está cubierto al 100% por señas previas, se desactiva por defecto salvo que el usuario lo active
  const registrarFinanzas =
    registrarFinanzasManual !== null
      ? registrarFinanzasManual
      : cuenta.saldoSugeridoCierreARS > 0 ||
        (cuenta.ingresosPreviosARS === 0 && totalLiquidado > 0);

  const montoEfectivo = useMemo(() => {
    if (montoManual === null) return cuenta.saldoSugeridoCierreARS;
    const parsed = parseFloat(montoManual);
    return isNaN(parsed) || parsed < 0 ? 0 : roundCurrency(parsed);
  }, [montoManual, cuenta.saldoSugeridoCierreARS]);

  const inputMontoValue =
    montoManual !== null ? montoManual : cuenta.saldoSugeridoCierreARS.toString();

  const tieneMontoPersonalizado =
    montoManual !== null &&
    Math.abs(montoEfectivo - cuenta.saldoSugeridoCierreARS) >= 0.01;

  const diferenciaContraSaldo = roundCurrency(
    montoEfectivo - cuenta.saldoSugeridoCierreARS
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const itemsAjustados = items.map((item) => ({
        item_id: item.id,
        cantidad_real: cantidades[item.id] ?? (item.cantidad_estimada || 0),
      }));

      await cerrarProyectoConLiquidacion({
        proyecto_id: proyectoId,
        items_ajustados: itemsAjustados,
        registrar_transaccion: registrarFinanzas,
        transaccion_monto: montoEfectivo,
        transaccion_metodo_pago: metodoPago,
        transaccion_moneda: moneda,
        transaccion_estado: estadoPago,
      });

      closeModal();
      router.refresh();
    } catch (error) {
      console.error(error);
      alert("Ocurrió un error al liquidar la obra.");
    } finally {
      setLoading(false);
    }
  }

  const formatMoneda = (val: number) =>
    new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: "ARS",
    }).format(val);

  return (
    <>
      {!isFinalizado ? (
        <button
          onClick={openModal}
          className="min-h-[44px] w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl shadow-lg shadow-emerald-950/20 dark:shadow-emerald-950/40 text-xs sm:text-sm font-semibold transition-all active:scale-[0.98]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Cierre de Obra / Liquidar</span>
        </button>
      ) : (
        <button
          onClick={openModal}
          className="min-h-[44px] w-full sm:w-auto flex items-center justify-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 rounded-xl text-xs font-semibold transition-colors active:scale-[0.98]"
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Obra Liquidada</span>
        </button>
      )}

      {isOpen && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 dark:bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/95 p-5 sm:p-7 shadow-2xl backdrop-blur-xl space-y-6 animate-in zoom-in-95 duration-200 max-h-[90dvh] overflow-y-auto">
            {/* Header del Modal */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                    Liquidación de Obra
                    <span className="text-xs font-normal px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      Problema del Cable
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Cliente: <strong className="text-slate-800 dark:text-zinc-200">{clienteNombre}</strong>.
                    Define las cantidades reales utilizadas para cerrar el costo y descontar stock.
                  </p>
                </div>
              </div>

              <button
                onClick={closeModal}
                className="text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800/60 transition-colors"
                type="button"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Banner explicativo del Problema del Cable */}
            {hayConsumibles && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300/90 text-xs flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                <div>
                  <strong className="block text-amber-900 dark:text-amber-200 mb-0.5 font-semibold">
                    Ajuste dinámico de Consumibles (Cables, Fichas, Insumos):
                  </strong>
                  Los metros de cable presupuestados fueron estimados. Introduce los metros o unidades reales consumidos a continuación. El stock físico se descontará con exactitud y el total final se recalculará automáticamente con el precio unitario congelado.
                </div>
              </div>
            )}

            {/* Tabla / Tarjetas de ítems a liquidar (Híbrido Mobile / Desktop) */}
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Vista Móvil: Tarjetas de Ítems (< md) */}
              <div className="md:hidden space-y-3">
                {items.map((item) => {
                  const cantEstimada = item.cantidad_estimada || 0;
                  const cantReal = cantidades[item.id] ?? cantEstimada;
                  const delta = cantReal - cantEstimada;
                  const precio = item.precio_congelado || 0;
                  const subtotalReal = precio * cantReal;
                  const esConsumible = item.inventario?.tipo === "Consumible";
                  const esServicio = item.inventario?.tipo === "Servicio";

                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-2xl border space-y-2.5 transition-all ${
                        esConsumible
                          ? "border-amber-500/30 bg-amber-500/[0.04] dark:bg-amber-950/20"
                          : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <span className="font-bold text-slate-900 dark:text-zinc-100 text-xs block leading-tight">
                            {item.inventario?.nombre || "Ítem"}
                          </span>
                          {item.inventario?.sku && (
                            <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-mono">
                              #{item.inventario.sku}
                            </span>
                          )}
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold tracking-wider shrink-0 ${
                            esConsumible
                              ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20"
                              : esServicio
                              ? "bg-purple-500/10 text-purple-700 dark:text-purple-400 border border-purple-500/20"
                              : "bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20"
                          }`}
                        >
                          {item.inventario?.tipo || "Fijo"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px] p-2 rounded-xl bg-slate-50 dark:bg-zinc-950/50 border border-slate-100 dark:border-zinc-800/60">
                        <div>
                          <span className="text-[10px] text-slate-400 dark:text-zinc-500 uppercase font-semibold block">
                            Precio Congelado
                          </span>
                          <span className="font-mono font-bold text-slate-800 dark:text-zinc-200">
                            {formatMoneda(precio)} ❄️
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 dark:text-zinc-500 uppercase font-semibold block">
                            Cant. Estimada
                          </span>
                          <span className="font-mono font-bold text-slate-800 dark:text-zinc-200">
                            {cantEstimada} {esConsumible ? "m" : "u."}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-zinc-800/60">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                            Cant. Real:
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleCantidadChange(
                                  item.id,
                                  Math.max(0, Math.round((cantReal - (esConsumible ? 5 : 1)) * 10) / 10).toString()
                                )
                              }
                              className="h-8 w-8 flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 text-xs font-bold"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.1"
                              min="0"
                              value={cantReal}
                              onChange={(e) => handleCantidadChange(item.id, e.target.value)}
                              className="w-16 h-8 text-center bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-lg text-base sm:text-xs font-mono font-bold text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-cyan-500"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleCantidadChange(
                                  item.id,
                                  (Math.round((cantReal + (esConsumible ? 5 : 1)) * 10) / 10).toString()
                                )
                              }
                              className="h-8 w-8 flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 text-xs font-bold"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 dark:text-zinc-500 uppercase font-semibold block">
                            Subtotal Real
                          </span>
                          <span className="font-mono text-xs font-extrabold text-cyan-600 dark:text-cyan-400">
                            {formatMoneda(subtotalReal)}
                          </span>
                        </div>
                      </div>

                      {delta !== 0 && (
                        <div className="text-[10px] text-right font-bold">
                          <span
                            className={
                              delta > 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }
                          >
                            {delta > 0 ? "+" : ""}
                            {delta.toFixed(1)} {esConsumible ? "m" : "u."} vs estimado
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Vista Desktop & Tablet: Tabla Completa (>= md) */}
              <div className="hidden md:block rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/70 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400 bg-slate-100/90 dark:bg-zinc-900/90 border-b border-slate-200 dark:border-zinc-800">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Material / Servicio</th>
                        <th className="px-4 py-3 font-semibold text-center">Tipo</th>
                        <th className="px-4 py-3 font-semibold text-center">Cant. Estimada</th>
                        <th className="px-4 py-3 font-semibold text-center">
                          Cant. Real (Obra) *
                        </th>
                        <th className="px-4 py-3 font-semibold text-right">Precio Cong.</th>
                        <th className="px-4 py-3 font-semibold text-right">Subtotal Real</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-zinc-800/60">
                      {items.map((item) => {
                        const cantEstimada = item.cantidad_estimada || 0;
                        const cantReal = cantidades[item.id] ?? cantEstimada;
                        const delta = cantReal - cantEstimada;
                        const precio = item.precio_congelado || 0;
                        const subtotalReal = precio * cantReal;
                        const esConsumible = item.inventario?.tipo === "Consumible";
                        const esServicio = item.inventario?.tipo === "Servicio";

                        return (
                          <tr
                            key={item.id}
                            className={`transition-colors ${
                              esConsumible
                                ? "bg-amber-500/[0.04] dark:bg-amber-500/[0.02] hover:bg-amber-500/[0.08] dark:hover:bg-amber-500/[0.05]"
                                : "hover:bg-slate-100/50 dark:hover:bg-zinc-900/50"
                            }`}
                          >
                            <td className="px-4 py-3">
                              <span className="font-medium text-slate-800 dark:text-zinc-200 block">
                                {item.inventario?.nombre || "Ítem"}
                              </span>
                              {item.inventario?.sku && (
                                <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-mono">
                                  {item.inventario.sku}
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3 text-center">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold tracking-wider ${
                                  esConsumible
                                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20"
                                    : esServicio
                                    ? "bg-purple-500/10 text-purple-700 dark:text-purple-400 border border-purple-500/20"
                                    : "bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20"
                                }`}
                              >
                                {item.inventario?.tipo || "Fijo"}
                              </span>
                            </td>

                            <td className="px-4 py-3 text-center text-slate-500 dark:text-zinc-400 font-medium">
                              {cantEstimada}
                            </td>

                            <td className="px-4 py-3 text-center">
                              <div className="flex flex-col items-center gap-1">
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  step="0.1"
                                  min="0"
                                  value={cantReal}
                                  onChange={(e) =>
                                    handleCantidadChange(item.id, e.target.value)
                                  }
                                  className={`w-24 min-h-[38px] text-center bg-white dark:bg-zinc-900 border rounded-lg px-2.5 py-1.5 text-base sm:text-xs font-mono font-semibold focus:outline-none transition-all ${
                                    esConsumible
                                      ? "border-amber-500/40 text-amber-800 dark:text-amber-200 focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                                      : "border-slate-300 dark:border-zinc-700 text-slate-900 dark:text-zinc-100 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
                                  }`}
                                />
                                {delta !== 0 && (
                                  <span
                                    className={`text-[10px] font-medium flex items-center gap-0.5 ${
                                      delta > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                    }`}
                                  >
                                    {delta > 0 ? "+" : ""}
                                    {delta.toFixed(1)} u/m
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="px-4 py-3 text-right text-slate-500 dark:text-zinc-400">
                              {formatMoneda(precio)}
                            </td>

                            <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-zinc-100">
                              {formatMoneda(subtotalReal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Resumen Comparativo de Costos */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800">
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-500 uppercase tracking-wider block">
                    Presupuesto Inicial
                  </span>
                  <span className="text-base font-bold text-slate-700 dark:text-zinc-400">
                    {formatMoneda(totalEstimado)}
                  </span>
                </div>

                <div className="space-y-1 border-y sm:border-y-0 sm:border-x border-slate-200 dark:border-zinc-800/80 py-2 sm:py-0 sm:px-4">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-500 uppercase tracking-wider block">
                    Liquidación Final
                  </span>
                  <span className="text-base font-extrabold text-cyan-600 dark:text-cyan-400">
                    {formatMoneda(totalLiquidado)}
                  </span>
                </div>

                <div className="space-y-1 sm:pl-2">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-500 uppercase tracking-wider block">
                    Variación
                  </span>
                  <div className="flex items-center gap-1.5">
                    {deltaTotal > 0 ? (
                      <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : deltaTotal < 0 ? (
                      <TrendingDown className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    ) : (
                      <span className="text-xs text-slate-400 dark:text-zinc-500 font-semibold">=</span>
                    )}
                    <span
                      className={`text-sm font-bold ${
                        deltaTotal > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : deltaTotal < 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-slate-500 dark:text-zinc-400"
                      }`}
                    >
                      {deltaTotal > 0 ? "+" : ""}
                      {formatMoneda(deltaTotal)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Integración con Finanzas y Cuenta Corriente del Proyecto */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/50 space-y-3.5">
                {/* Desglose de señas / anticipos previos si existen */}
                {(cuenta.ingresosPreviosARS > 0 || cuenta.liquidacionCierreARS > 0) && (
                  <div className="p-3.5 rounded-xl bg-emerald-500/[0.06] dark:bg-emerald-950/30 border border-emerald-500/20 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-emerald-500/15">
                      <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5 shrink-0" />
                        Estado de Cuenta del Proyecto
                      </span>
                      <span className="text-[10px] font-medium text-emerald-700/80 dark:text-emerald-400/80">
                        Señas previas protegidas
                      </span>
                    </div>

                    <div className="space-y-1 text-[11px]">
                      <div className="flex items-center justify-between text-slate-600 dark:text-zinc-400">
                        <span>Liquidación final de obra:</span>
                        <span className="font-mono font-semibold text-slate-800 dark:text-zinc-200">
                          {formatMoneda(totalLiquidado)}
                        </span>
                      </div>

                      {cuenta.ingresosPreviosARS > 0 && (
                        <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                          <span>
                            Menos señas / anticipos previos ({cuenta.cantidadPagosPrevios}):
                          </span>
                          <span className="font-mono font-bold">
                            -{formatMoneda(cuenta.ingresosPreviosARS)}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1.5 border-t border-emerald-500/15 font-bold text-slate-900 dark:text-white text-xs">
                        <span>Saldo restante a cobrar:</span>
                        <span className="font-mono text-sm text-cyan-600 dark:text-cyan-400">
                          {formatMoneda(cuenta.saldoSugeridoCierreARS)}
                        </span>
                      </div>
                    </div>

                    {cuenta.excedentePrevioARS > 0 ? (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium pt-0.5">
                        Atención: los anticipos registrados superan el total final liquidado por{" "}
                        <strong className="font-mono">
                          {formatMoneda(cuenta.excedentePrevioARS)}
                        </strong>
                        .
                      </p>
                    ) : (
                      cuenta.saldoSugeridoCierreARS === 0 &&
                      cuenta.ingresosPreviosARS > 0 && (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium pt-0.5">
                          El 100% de la obra ya fue cubierto mediante anticipos previos. Al confirmar solo se descontará stock sin duplicar ingresos.
                        </p>
                      )
                    )}

                    {cuenta.liquidacionCierreARS > 0 && (
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400 pt-0.5">
                        Nota: ya existe un asiento de liquidación previo ({formatMoneda(cuenta.liquidacionCierreARS)}); se actualizará automáticamente sin duplicarse.
                      </p>
                    )}
                  </div>
                )}

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={registrarFinanzas}
                    onChange={(e) => setRegistrarFinanzasManual(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-emerald-600 focus:ring-emerald-500 focus:ring-offset-white dark:focus:ring-offset-zinc-950"
                  />
                  <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Registrar movimiento de cobro en Finanzas
                  </span>
                </label>

                {registrarFinanzas && (
                  <div className="space-y-3 pt-1 pl-0 sm:pl-6 animate-in fade-in duration-150">
                    {/* Campo de Monto a Cobrar Editable */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="monto-liquidacion-input"
                          className="text-[10px] uppercase font-semibold text-slate-500 dark:text-zinc-400"
                        >
                          Monto a Cobrar / Registrar ({moneda}) *
                        </label>
                        {tieneMontoPersonalizado && (
                          <button
                            type="button"
                            onClick={() => setMontoManual(null)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25 text-[10px] font-semibold transition-colors"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            Usar saldo restante ({formatMoneda(cuenta.saldoSugeridoCierreARS)})
                          </button>
                        )}
                      </div>

                      <div className="relative">
                        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {moneda === "USDT" ? "USDT" : "$"}
                        </span>
                        <input
                          id="monto-liquidacion-input"
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          value={inputMontoValue}
                          onChange={(e) => setMontoManual(e.target.value)}
                          placeholder="0.00"
                          className={`w-full min-h-[44px] bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-xl py-2 pr-3 text-base sm:text-sm font-mono font-bold text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all ${
                            moneda === "USDT" ? "pl-14" : "pl-8"
                          }`}
                        />
                      </div>

                      {moneda === "ARS" && (
                        <p
                          className={`text-[11px] font-medium ${
                            montoEfectivo <= 0
                              ? "text-amber-600 dark:text-amber-400"
                              : Math.abs(diferenciaContraSaldo) < 0.01
                              ? "text-emerald-600 dark:text-emerald-400"
                              : diferenciaContraSaldo < 0
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {montoEfectivo <= 0
                            ? "Con monto $0 no se generará un nuevo movimiento de ingreso en Finanzas."
                            : Math.abs(diferenciaContraSaldo) < 0.01
                            ? cuenta.ingresosPreviosARS > 0
                              ? `Cancela el 100% del saldo restante (Total acumulado proyecto: ${formatMoneda(
                                  cuenta.ingresosPreviosARS + montoEfectivo
                                )}).`
                              : "Cancela el 100% del total liquidado de la obra."
                            : diferenciaContraSaldo < 0
                            ? `Pago parcial: quedará un saldo pendiente por cobrar de ${formatMoneda(
                                Math.abs(diferenciaContraSaldo)
                              )}.`
                            : `Atención: este monto supera el saldo restante del proyecto por +${formatMoneda(
                                diferenciaContraSaldo
                              )}.`}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-semibold text-slate-500 dark:text-zinc-400">
                          Método de Pago
                        </label>
                        <select
                          value={metodoPago}
                          onChange={(e) => setMetodoPago(e.target.value as MetodoPago)}
                          className="w-full min-h-[44px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-zinc-200 focus:outline-none focus:border-emerald-500 [color-scheme:light] dark:[color-scheme:dark]"
                        >
                          <option value="Transferencia">Transferencia</option>
                          <option value="Efectivo">Efectivo</option>
                          <option value="Tarjeta Virtual/Crypto">Crypto / USDT</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-semibold text-slate-500 dark:text-zinc-400">
                          Moneda
                        </label>
                        <select
                          value={moneda}
                          onChange={(e) => setMoneda(e.target.value as Moneda)}
                          className="w-full min-h-[44px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-zinc-200 focus:outline-none focus:border-emerald-500 [color-scheme:light] dark:[color-scheme:dark]"
                        >
                          <option value="ARS">Pesos (ARS)</option>
                          <option value="USDT">Crypto (USDT)</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-semibold text-slate-500 dark:text-zinc-400">
                          Estado del Cobro
                        </label>
                        <select
                          value={estadoPago}
                          onChange={(e) => setEstadoPago(e.target.value as EstadoPago)}
                          className="w-full min-h-[44px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-zinc-200 focus:outline-none focus:border-emerald-500 [color-scheme:light] dark:[color-scheme:dark]"
                        >
                          <option value="Pagado">Cobrado / Pagado</option>
                          <option value="Pendiente">Pendiente de Cobro</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Botones de acción */}
              <div className="pt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end border-t border-slate-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={closeModal}
                  className="min-h-[44px] flex items-center justify-center px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition-colors rounded-xl border border-slate-200 dark:border-zinc-800 sm:border-0"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] col-span-2 sm:col-auto flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-lg shadow-emerald-950/20 dark:shadow-emerald-950/40 active:scale-[0.98] transition-all"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {isFinalizado
                      ? "Actualizar Liquidación y Registrar Cobro"
                      : "Confirmar Liquidación y Descontar Stock"}
                  </span>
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
