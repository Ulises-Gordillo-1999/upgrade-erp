"use client";

import { useState, useMemo } from "react";
import {
  Users,
  Wallet,
  Building2,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Paperclip,
  Receipt,
  Trash2,
  Calendar,
  FileCheck,
  PiggyBank,
  RefreshCw,
  X,
} from "lucide-react";
import {
  RepartoSocios,
  MetodoPago,
} from "@/types/database";
import {
  calcularCajaDisponibleARS,
  calcularDistribucionSocios,
  DEFAULT_REPARTO_SOCIAS_CONFIG,
  RepartoSociosPorcentajes,
  TransaccionCajaResumen,
} from "@/utils/repartoSocios";
import {
  ejecutarRepartoSociosAction,
  eliminarRepartoSociosAction,
  adjuntarComprobanteTransaccionAction,
  uploadComprobante,
} from "@/app/actions/finanzas";
import { toArgentinaDateTimeLocal, formatFechaHoraArgentina } from "@/utils/date";
import { ComprobanteViewerModal } from "./ComprobanteViewerModal";
import { useRouter } from "next/navigation";

interface Props {
  transacciones: TransaccionCajaResumen[];
  repartos: RepartoSocios[];
  configInicial: RepartoSociosPorcentajes;
}

export function RepartoSociosPanel({
  transacciones,
  repartos,
  configInicial,
}: Props) {
  const router = useRouter();

  const caja = useMemo(
    () => calcularCajaDisponibleARS(transacciones),
    [transacciones]
  );

  // Estado del formulario de reparto
  const [montoBaseManual, setMontoBaseManual] = useState<string | null>(null);
  const [socio1Nombre, setSocio1Nombre] = useState<string>(
    configInicial.socio1Nombre || DEFAULT_REPARTO_SOCIAS_CONFIG.socio1Nombre
  );
  const [socio1Pct, setSocio1Pct] = useState<string>(
    String(configInicial.socio1Pct ?? 40)
  );
  const [socio2Nombre, setSocio2Nombre] = useState<string>(
    configInicial.socio2Nombre || DEFAULT_REPARTO_SOCIAS_CONFIG.socio2Nombre
  );
  const [socio2Pct, setSocio2Pct] = useState<string>(
    String(configInicial.socio2Pct ?? 40)
  );
  const [reservaPct, setReservaPct] = useState<string>(
    String(configInicial.reservaPct ?? 20)
  );
  const [metodoPago, setMetodoPago] = useState<MetodoPago>("Transferencia");
  const [fechaReparto, setFechaReparto] = useState<string>(() =>
    toArgentinaDateTimeLocal(new Date())
  );
  const [notas, setNotas] = useState<string>("");

  // Comprobantes opcionales por socio
  const [socio1File, setSocio1File] = useState<File | null>(null);
  const [socio2File, setSocio2File] = useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Historial: anular o adjuntar comprobante posterior
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [uploadingTxId, setUploadingTxId] = useState<string | null>(null);

  const montoBaseEfectivo =
    montoBaseManual !== null
      ? parseFloat(montoBaseManual) || 0
      : Math.max(0, caja.cajaDisponibleARS);

  const inputMontoBaseValue =
    montoBaseManual !== null
      ? montoBaseManual
      : Math.max(0, caja.cajaDisponibleARS).toFixed(2);

  const distribucion = useMemo(
    () =>
      calcularDistribucionSocios({
        montoBase: montoBaseEfectivo,
        socio1Pct: parseFloat(socio1Pct) || 0,
        socio2Pct: parseFloat(socio2Pct) || 0,
        reservaPct: parseFloat(reservaPct) || 0,
        cajaDisponibleARS: caja.cajaDisponibleARS,
      }),
    [montoBaseEfectivo, socio1Pct, socio2Pct, reservaPct, caja.cajaDisponibleARS]
  );

  // Acumulados históricos de repartos anteriores
  const acumulados = useMemo(() => {
    let totalRetiradoSocios = 0;
    let totalReservaUpgrade = 0;
    for (const r of repartos) {
      totalRetiradoSocios += (r.socio1_monto || 0) + (r.socio2_monto || 0);
      totalReservaUpgrade += r.reserva_monto || 0;
    }
    return { totalRetiradoSocios, totalReservaUpgrade };
  }, [repartos]);

  const formatARS = (val: number) =>
    new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: "ARS",
    }).format(val || 0);

  const aplicarPreset404020 = () => {
    setSocio1Pct("40");
    setSocio2Pct("40");
    setReservaPct("20");
    setErrorMsg(null);
  };

  const handleEjecutarReparto = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!distribucion.valido) {
      setErrorMsg(distribucion.error || "Revisa los montos y porcentajes.");
      return;
    }
    if (distribucion.montoBase > caja.cajaDisponibleARS + 0.01) {
      setErrorMsg(
        `El monto base a repartir no puede superar el Balance Neto en Caja (${formatARS(
          caja.cajaDisponibleARS
        )}).`
      );
      return;
    }

    setLoading(true);
    try {
      let socio1ComprobanteUrl: string | null = null;
      let socio2ComprobanteUrl: string | null = null;

      if (socio1File) {
        const fd = new FormData();
        fd.append("file", socio1File);
        socio1ComprobanteUrl = await uploadComprobante(fd);
      }
      if (socio2File) {
        const fd = new FormData();
        fd.append("file", socio2File);
        socio2ComprobanteUrl = await uploadComprobante(fd);
      }

      const res = await ejecutarRepartoSociosAction({
        montoBase: distribucion.montoBase,
        socio1Nombre,
        socio1Pct: distribucion.socio1Pct,
        socio2Nombre,
        socio2Pct: distribucion.socio2Pct,
        reservaPct: distribucion.reservaPct,
        metodoPago,
        fechaReparto,
        notas,
        socio1ComprobanteUrl,
        socio2ComprobanteUrl,
      });

      if (!res.success) {
        setErrorMsg(res.error || "No se pudo registrar el reparto.");
        return;
      }

      setSuccessMsg(
        `Reparto registrado correctamente. Quedan ${formatARS(
          res.nuevoSaldoCaja ?? 0
        )} en la cuenta de UPGRADE.`
      );
      setMontoBaseManual(null);
      setNotas("");
      setSocio1File(null);
      setSocio2File(null);
      router.refresh();
    } catch (err) {
      console.error(err);
      setErrorMsg("Error inesperado al registrar el reparto de honorarios.");
    } finally {
      setLoading(false);
    }
  };

  const handleAnularReparto = async (id: string) => {
    setDeletingId(id);
    setErrorMsg(null);
    try {
      const res = await eliminarRepartoSociosAction(id);
      if (!res.success) {
        setErrorMsg(res.error || "No se pudo anular el reparto.");
        return;
      }
      setConfirmDeleteId(null);
      router.refresh();
    } catch {
      setErrorMsg("Ocurrió un error al anular el reparto.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleAdjuntarComprobanteLuego = async (
    txId: string,
    file: File | null
  ) => {
    if (!file) return;
    setUploadingTxId(txId);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const url = await uploadComprobante(fd);
      const res = await adjuntarComprobanteTransaccionAction(txId, url);
      if (!res.success) {
        setErrorMsg(res.error || "No se pudo guardar el comprobante.");
        return;
      }
      setSuccessMsg("Comprobante actualizado correctamente.");
      router.refresh();
    } catch {
      setErrorMsg("Error al subir el comprobante de transferencia.");
    } finally {
      setUploadingTxId(null);
    }
  };

  const handleQuitarComprobante = async (txId: string) => {
    setUploadingTxId(txId);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await adjuntarComprobanteTransaccionAction(txId, null);
      if (!res.success) {
        setErrorMsg(res.error || "No se pudo quitar el comprobante.");
        return;
      }
      setSuccessMsg("Comprobante eliminado. Puedes adjuntar el archivo correcto.");
      router.refresh();
    } catch {
      setErrorMsg("Error al quitar el comprobante.");
    } finally {
      setUploadingTxId(null);
    }
  };

  const superaCaja = distribucion.montoBase > caja.cajaDisponibleARS + 0.01;

  return (
    <div className="space-y-6">
      {/* 1. Métricas de Caja Actual y Acumulado de Socios */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="rounded-2xl border border-emerald-500/25 bg-white/80 dark:bg-zinc-900/60 p-4 sm:p-5 backdrop-blur-md shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Balance Neto en Caja Hoy (ARS)
            </span>
            <Wallet className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
            {formatARS(caja.cajaDisponibleARS)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Cobrados menos pagados{caja.porCobrarARS > 0 ? ` • Por cobrar: ${formatARS(caja.porCobrarARS)}` : ""}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/60 p-4 sm:p-5 backdrop-blur-md shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Retirado Histórico (Socios)
            </span>
            <Users className="w-4 h-4 text-cyan-500" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold font-mono text-slate-900 dark:text-white">
            {formatARS(acumulados.totalRetiradoSocios)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            En {repartos.length} {repartos.length === 1 ? "corte registrado" : "cortes registrados"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/60 p-4 sm:p-5 backdrop-blur-md shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Reserva Retenida UPGRADE
            </span>
            <PiggyBank className="w-4 h-4 text-violet-500" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold font-mono text-violet-600 dark:text-violet-400">
            {formatARS(acumulados.totalReservaUpgrade)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Capital reservado en la cuenta
          </p>
        </div>
      </div>

      {/* 2. Calculadora y Registro de Nuevo Reparto */}
      <form
        onSubmit={handleEjecutarReparto}
        className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/60 p-5 sm:p-6 backdrop-blur-md shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-600 dark:text-violet-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                Nuevo Reparto de Honorarios / Utilidades
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Calculado sobre el balance neto actual en caja. Los porcentajes quedan guardados si los editas.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={aplicarPreset404020}
            className="self-start sm:self-auto px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restablecer 40 / 40 / 20</span>
          </button>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Base a repartir + Fecha + Método */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                Base a Repartir (ARS) *
              </label>
              {montoBaseManual !== null && (
                <button
                  type="button"
                  onClick={() => setMontoBaseManual(null)}
                  className="text-[10px] font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                >
                  Usar 100% de Caja
                </button>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                $
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={inputMontoBaseValue}
                onChange={(e) => setMontoBaseManual(e.target.value)}
                className={`w-full min-h-[44px] bg-slate-50 dark:bg-zinc-950 border rounded-xl pl-8 pr-3 py-2 text-base sm:text-sm font-mono font-bold text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 ${
                  superaCaja
                    ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500"
                    : "border-slate-200 dark:border-zinc-800 focus:border-emerald-500 focus:ring-emerald-500"
                }`}
              />
            </div>
            {superaCaja && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                Supera el Balance Neto en caja ({formatARS(caja.cajaDisponibleARS)}).
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block">
              Método de Transferencia *
            </label>
            <select
              value={metodoPago}
              onChange={(e) => setMetodoPago(e.target.value as MetodoPago)}
              className="w-full min-h-[44px] bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2 text-base sm:text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500 [color-scheme:light] dark:[color-scheme:dark]"
            >
              <option value="Transferencia">Transferencia Bancaria</option>
              <option value="Efectivo">Efectivo</option>
              <option value="Tarjeta Virtual/Crypto">Tarjeta Virtual / Crypto</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block">
              Fecha del Reparto
            </label>
            <input
              type="datetime-local"
              value={fechaReparto}
              onChange={(e) => setFechaReparto(e.target.value)}
              required
              className="w-full min-h-[44px] bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2 text-base sm:text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Cards Editables: Socio 1 / Socio 2 / Cuenta UPGRADE */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">
              Esquema de Distribución Editable
            </span>
            <span
              className={`font-mono font-bold px-2 py-0.5 rounded-md border text-[11px] ${
                Math.abs(distribucion.sumaPorcentajes - 100) <= 0.01
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                  : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
              }`}
            >
              Suma: {distribucion.sumaPorcentajes}% / 100%
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
            {/* Socio 1 */}
            <div className="p-4 rounded-xl border border-cyan-500/25 bg-cyan-500/[0.04] dark:bg-cyan-950/20 space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={socio1Nombre}
                  onChange={(e) => setSocio1Nombre(e.target.value)}
                  placeholder="Socio 1"
                  className="flex-1 min-h-[38px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-lg px-2.5 py-1 text-base sm:text-xs font-bold text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-cyan-500"
                />
                <div className="relative w-24 shrink-0">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    value={socio1Pct}
                    onChange={(e) => setSocio1Pct(e.target.value)}
                    className="w-full min-h-[38px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-lg px-2.5 pr-6 py-1 text-base sm:text-xs font-mono font-bold text-cyan-700 dark:text-cyan-300 focus:outline-none focus:border-cyan-500"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">
                    %
                  </span>
                </div>
              </div>

              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-zinc-400 block">
                  Egreso a transferir
                </span>
                <span className="text-lg font-extrabold font-mono text-cyan-700 dark:text-cyan-300">
                  {formatARS(distribucion.socio1Monto)}
                </span>
              </div>

              <label className="block space-y-1 pt-1 border-t border-cyan-500/15">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                  <Paperclip className="w-3 h-3" />
                  Comprobante {socio1Nombre} (opcional)
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setSocio1File(e.target.files?.[0] || null)}
                  className="w-full text-[11px] text-slate-500 dark:text-zinc-400 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[11px] file:font-semibold file:bg-cyan-500/15 file:text-cyan-700 dark:file:text-cyan-300 cursor-pointer"
                />
              </label>
            </div>

            {/* Socio 2 */}
            <div className="p-4 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] dark:bg-emerald-950/20 space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={socio2Nombre}
                  onChange={(e) => setSocio2Nombre(e.target.value)}
                  placeholder="Socio 2"
                  className="flex-1 min-h-[38px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-lg px-2.5 py-1 text-base sm:text-xs font-bold text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500"
                />
                <div className="relative w-24 shrink-0">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    value={socio2Pct}
                    onChange={(e) => setSocio2Pct(e.target.value)}
                    className="w-full min-h-[38px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-lg px-2.5 pr-6 py-1 text-base sm:text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 focus:outline-none focus:border-emerald-500"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">
                    %
                  </span>
                </div>
              </div>

              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-zinc-400 block">
                  Egreso a transferir
                </span>
                <span className="text-lg font-extrabold font-mono text-emerald-700 dark:text-emerald-300">
                  {formatARS(distribucion.socio2Monto)}
                </span>
              </div>

              <label className="block space-y-1 pt-1 border-t border-emerald-500/15">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                  <Paperclip className="w-3 h-3" />
                  Comprobante {socio2Nombre} (opcional)
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setSocio2File(e.target.files?.[0] || null)}
                  className="w-full text-[11px] text-slate-500 dark:text-zinc-400 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[11px] file:font-semibold file:bg-emerald-500/15 file:text-emerald-700 dark:file:text-emerald-300 cursor-pointer"
                />
              </label>
            </div>

            {/* Cuenta UPGRADE (Reserva) */}
            <div className="p-4 rounded-xl border border-violet-500/25 bg-violet-500/[0.04] dark:bg-violet-950/20 space-y-3 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-violet-800 dark:text-violet-200">
                  <Building2 className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                  <span>Cuenta UPGRADE</span>
                </div>
                <div className="relative w-24 shrink-0">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    value={reservaPct}
                    onChange={(e) => setReservaPct(e.target.value)}
                    className="w-full min-h-[38px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-lg px-2.5 pr-6 py-1 text-base sm:text-xs font-mono font-bold text-violet-700 dark:text-violet-300 focus:outline-none focus:border-violet-500"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">
                    %
                  </span>
                </div>
              </div>

              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-zinc-400 block">
                  Permanece en la cuenta (sin egreso)
                </span>
                <span className="text-lg font-extrabold font-mono text-violet-700 dark:text-violet-300">
                  {formatARS(distribucion.reservaMonto)}
                </span>
              </div>

              <p className="text-[11px] text-slate-600 dark:text-zinc-400 pt-1 border-t border-violet-500/15">
                Saldo final en caja tras el reparto:{" "}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {formatARS(distribucion.saldoRestanteEnCajaARS)}
                </strong>
              </p>
            </div>
          </div>
        </div>

        {/* Notas + Botón de Confirmar */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-2 border-t border-slate-200 dark:border-zinc-800">
          <div className="flex-1 space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-zinc-400 block">
              Notas del cierre semestral / reparto (opcional)
            </label>
            <input
              type="text"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej: División acumulada Junio - Diciembre 2026"
              className="w-full min-h-[42px] bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !distribucion.valido || superaCaja}
            className="min-h-[44px] px-5 py-2.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-md flex items-center justify-center gap-2 transition-all active:scale-[0.98] shrink-0 cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              Registrar Reparto (-{formatARS(distribucion.totalARetirar)})
            </span>
          </button>
        </div>
      </form>

      {/* 3. Historial de Repartos */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/60 p-5 sm:p-6 backdrop-blur-md shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-violet-500" />
            Historial de Repartos Registrados ({repartos.length})
          </h3>
        </div>

        {repartos.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400">
            Todavía no hay repartos registrados en el sistema. Usa la calculadora superior para registrar la división de hoy y dejar el saldo exacto en caja.
          </div>
        ) : (
          <div className="space-y-3">
            {repartos.map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70 dark:border-zinc-800/70">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {formatFechaHoraArgentina(r.fecha_reparto)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20">
                        {r.socio1_pct}% / {r.socio2_pct}% / {r.reserva_pct}%
                      </span>
                    </div>
                    {r.notas && (
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                        {r.notas}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-slate-500 dark:text-zinc-400 font-mono">
                      Base repartida:{" "}
                      <strong className="text-slate-900 dark:text-zinc-100">
                        {formatARS(r.monto_base_repartido)}
                      </strong>
                    </span>

                    {confirmDeleteId === r.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAnularReparto(r.id)}
                          disabled={deletingId === r.id}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold flex items-center gap-1"
                        >
                          {deletingId === r.id && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          Confirmar anulación
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-800 dark:text-zinc-400"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(r.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                        title="Anular reparto y revertir retiros"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Desglose 3 columnas */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
                    <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
                      {r.socio1_nombre} ({r.socio1_pct}%)
                    </span>
                    <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300">
                      {formatARS(r.socio1_monto)}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
                    <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
                      {r.socio2_nombre} ({r.socio2_pct}%)
                    </span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                      {formatARS(r.socio2_monto)}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
                    <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
                      Reserva UPGRADE ({r.reserva_pct}%)
                    </span>
                    <span className="font-mono font-bold text-violet-700 dark:text-violet-300">
                      {formatARS(r.reserva_monto)}
                    </span>
                  </div>
                </div>

                {/* Comprobantes vinculados */}
                {r.transacciones && r.transacciones.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {r.transacciones.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-[11px]"
                      >
                        <span className="text-slate-600 dark:text-zinc-300 truncate max-w-[200px]">
                          {tx.descripcion || formatARS(tx.monto)}
                        </span>
                        {tx.comprobante_url ? (
                          <div className="flex items-center gap-2 flex-wrap">
                            <ComprobanteViewerModal
                              url={tx.comprobante_url}
                              descripcion={tx.descripcion || "Comprobante reparto"}
                              triggerButton={
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
                                  <FileCheck className="w-3.5 h-3.5" />
                                  <span>Ver</span>
                                </span>
                              }
                            />
                            <label
                              className="inline-flex items-center gap-1 font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                              title="Reemplazar por el comprobante correcto"
                            >
                              {uploadingTxId === tx.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3 h-3" />
                              )}
                              <span>Cambiar</span>
                              <input
                                type="file"
                                accept="image/*,application/pdf"
                                className="hidden"
                                disabled={uploadingTxId === tx.id}
                                onChange={(e) => {
                                  const file = e.target.files?.[0] || null;
                                  e.target.value = "";
                                  handleAdjuntarComprobanteLuego(tx.id, file);
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => handleQuitarComprobante(tx.id)}
                              disabled={uploadingTxId === tx.id}
                              className="inline-flex items-center gap-0.5 font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer disabled:opacity-50"
                              title="Quitar comprobante adjunto"
                            >
                              <X className="w-3 h-3" />
                              <span>Quitar</span>
                            </button>
                          </div>
                        ) : (
                          <label className="inline-flex items-center gap-1 font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer">
                            {uploadingTxId === tx.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Receipt className="w-3 h-3" />
                            )}
                            <span>Adjuntar comprobante</span>
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              className="hidden"
                              disabled={uploadingTxId === tx.id}
                              onChange={(e) => {
                                const file = e.target.files?.[0] || null;
                                e.target.value = "";
                                handleAdjuntarComprobanteLuego(tx.id, file);
                              }}
                            />
                          </label>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
