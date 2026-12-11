"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Plus,
  Loader2,
  DollarSign,
  Pencil,
  Tag,
  CreditCard,
  CheckCircle,
  Briefcase,
  FileText,
  Calendar,
  Layers,
  Settings,
  AlertCircle,
  Paperclip,
  FileCheck,
  Eye,
  Trash2,
} from "lucide-react";
import {
  createTransaccion,
  updateTransaccion,
  getCategoriasFinanzas,
  uploadComprobante,
} from "@/app/actions/finanzas";
import { getProyectos } from "@/app/actions/proyectos";
import { toArgentinaDateTimeLocal } from "@/utils/date";
import {
  Transaccion,
  TipoTransaccion,
  CategoriaTransaccion,
  CategoriaFinanzas,
  Moneda,
  MetodoPago,
  EstadoPago,
} from "@/types/database";
import { useRouter } from "next/navigation";
import { GestionarCategoriasFinanzasModal } from "./GestionarCategoriasFinanzasModal";
import { ProyectoCombobox } from "@/components/proyectos/ProyectoCombobox";
import { calcularCuentaCorrienteProyecto } from "@/utils/proyectoCuentaCorriente";

interface Props {
  transaccionInicial?: Transaccion;
  isEdit?: boolean;
  categorias?: CategoriaFinanzas[];
  triggerButton?: React.ReactNode;
}

export function TransaccionFormModal({
  transaccionInicial,
  isEdit = false,
  categorias = [],
  triggerButton,
}: Props) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [proyectos, setProyectos] = useState<any[]>([]);
  const [monto, setMonto] = useState<string>(transaccionInicial?.monto?.toString() || "");
  const [proyectoId, setProyectoId] = useState<string>(transaccionInicial?.proyecto_id || "");
  const [tipoMovimiento, setTipoMovimiento] = useState<TipoTransaccion>(
    transaccionInicial?.tipo || "Ingreso"
  );
  const [categoriasList, setCategoriasList] = useState<CategoriaFinanzas[]>(categorias);
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState<string>(
    transaccionInicial?.categoria || ""
  );
  const [comprobanteUrl, setComprobanteUrl] = useState<string | null>(
    transaccionInicial?.comprobante_url || null
  );
  const [comprobanteFile, setComprobanteFile] = useState<File | null>(null);
  const [esOperativo, setEsOperativo] = useState<boolean>(
    transaccionInicial?.es_operativo ?? true
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (categorias && categorias.length > 0) {
      setCategoriasList(categorias);
    }
  }, [categorias]);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setComprobanteUrl(transaccionInicial?.comprobante_url || null);
      setComprobanteFile(null);
      setEsOperativo(transaccionInicial?.es_operativo ?? true);
      getProyectos()
        .then((data) => setProyectos(data))
        .catch(console.error);

      getCategoriasFinanzas()
        .then((cats) => {
          if (cats && cats.length > 0) {
            setCategoriasList(cats);
            if (!transaccionInicial && !categoriaSeleccionada) {
              setCategoriaSeleccionada(cats[0].nombre);
            }
          }
        })
        .catch(console.error);
    }
  }, [isOpen]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    const formData = new FormData(e.currentTarget);

    try {
      let finalComprobanteUrl = comprobanteUrl;

      // Si el usuario seleccionó un nuevo comprobante, subirlo primero
      if (comprobanteFile) {
        const uploadData = new FormData();
        uploadData.append("file", comprobanteFile);
        finalComprobanteUrl = await uploadComprobante(uploadData);
      }

      const payload = {
        tipo: (formData.get("tipo") as TipoTransaccion) || tipoMovimiento,
        categoria: (formData.get("categoria") as CategoriaTransaccion) || categoriaSeleccionada || "Otros",
        monto: parseFloat(monto),
        moneda: formData.get("moneda") as Moneda,
        metodo_pago: formData.get("metodo_pago") as MetodoPago,
        estado: formData.get("estado") as EstadoPago,
        es_operativo: esOperativo,
        descripcion: (formData.get("descripcion") as string) || undefined,
        proyecto_id: proyectoId || undefined,
        fecha_transaccion: (formData.get("fecha_transaccion") as string) || undefined,
        comprobante_url: finalComprobanteUrl || null,
      };

      if (isEdit && transaccionInicial) {
        await updateTransaccion(transaccionInicial.id, payload);
      } else {
        await createTransaccion(payload);
      }

      setIsOpen(false);
      router.refresh();
    } catch (error: any) {
      console.error(error);
      setErrorMsg(error.message || "Error al registrar la transacción.");
    } finally {
      setLoading(false);
    }
  }

  const defaultFecha = toArgentinaDateTimeLocal(
    transaccionInicial?.fecha_transaccion || new Date()
  );

  return (
    <>
      {!isEdit ? (
        triggerButton ? (
          <div onClick={() => setIsOpen(true)} className="cursor-pointer">
            {triggerButton}
          </div>
        ) : (
          <button
            onClick={() => setIsOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl transition-all text-sm font-medium shadow-lg shadow-emerald-950/20 dark:shadow-emerald-950/40"
          >
            <Plus className="w-4 h-4" />
            Nueva Transacción
          </button>
        )
      ) : (
        <button
          onClick={() => setIsOpen(true)}
          className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-emerald-600 dark:text-zinc-400 dark:hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg transition-colors"
          title="Editar movimiento"
        >
          <Pencil className="w-4 h-4" />
        </button>
      )}

      {isOpen && mounted && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-xl rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/95 p-6 sm:p-7 shadow-2xl backdrop-blur-xl space-y-6 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            {/* Header del Modal */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                    {isEdit ? "Editar Transacción" : "Registrar Transacción"}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Control de ingresos, egresos y flujo de caja corporativo.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800/60 transition-colors"
                type="button"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Error Alert */}
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Formulario */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                    Tipo de Movimiento *
                  </label>
                  <select
                    name="tipo"
                    value={tipoMovimiento}
                    onChange={(e) => {
                      const newTipo = e.target.value as TipoTransaccion;
                      setTipoMovimiento(newTipo);
                      // Si la categoría actual no es compatible con el nuevo tipo, auto-seleccionar la primera válida
                      const validas = categoriasList.filter((c) =>
                        newTipo === "Ingreso"
                          ? c.tipo_asociado === "Ingreso" || c.tipo_asociado === "Ambos"
                          : c.tipo_asociado === "Egreso" || c.tipo_asociado === "Ambos"
                      );
                      if (validas.length > 0 && !validas.some((c) => c.nombre === categoriaSeleccionada)) {
                        setCategoriaSeleccionada(validas[0].nombre);
                      }
                    }}
                    required
                    className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="Ingreso">Ingreso (+)</option>
                    <option value="Egreso">Egreso (-)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                      Categoría *
                    </label>
                    <GestionarCategoriasFinanzasModal
                      categorias={categoriasList}
                      triggerButton={
                        <span className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 font-medium cursor-pointer">
                          <Settings className="w-3 h-3 text-slate-400" />
                          Gestionar
                        </span>
                      }
                    />
                  </div>
                  <select
                    name="categoria"
                    value={categoriaSeleccionada}
                    onChange={(e) => setCategoriaSeleccionada(e.target.value)}
                    required
                    className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                  >
                    {categoriasList
                      .filter((c) =>
                        tipoMovimiento === "Ingreso"
                          ? c.tipo_asociado === "Ingreso" || c.tipo_asociado === "Ambos"
                          : c.tipo_asociado === "Egreso" || c.tipo_asociado === "Ambos"
                      )
                      .map((c) => (
                        <option key={c.id} value={c.nombre}>
                          {c.nombre}
                        </option>
                      ))}
                    {categoriaSeleccionada &&
                      !categoriasList.some((c) => c.nombre === categoriaSeleccionada) && (
                        <option value={categoriaSeleccionada}>
                          {categoriaSeleccionada}
                        </option>
                      )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                    Monto *
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      name="monto"
                      value={monto}
                      onChange={(e) => setMonto(e.target.value)}
                      placeholder="0.00"
                      required
                      className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 font-semibold focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                    Moneda *
                  </label>
                  <select
                    name="moneda"
                    defaultValue={transaccionInicial?.moneda || "ARS"}
                    required
                    className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="ARS">Pesos Argentinos (ARS)</option>
                    <option value="USDT">Crypto Tether (USDT)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                    Método de Pago *
                  </label>
                  <select
                    name="metodo_pago"
                    defaultValue={transaccionInicial?.metodo_pago || "Transferencia"}
                    required
                    className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="Transferencia">Transferencia Bancaria</option>
                    <option value="Efectivo">Efectivo</option>
                    <option value="Tarjeta Virtual/Crypto">Tarjeta Virtual / Crypto</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                    Estado de Pago *
                  </label>
                  <select
                    name="estado"
                    defaultValue={transaccionInicial?.estado || "Pagado"}
                    required
                    className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="Pagado">Pagado / Cobrado</option>
                    <option value="Pendiente">Pendiente</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                    Vincular a Proyecto (Opcional)
                  </label>
                  {proyectoId && (
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Vinculado
                    </span>
                  )}
                </div>

                <ProyectoCombobox
                  proyectos={proyectos}
                  value={proyectoId}
                  onChange={(id) => {
                    setProyectoId(id);
                    // NUNCA sobreescribir el monto ingresado por el usuario
                  }}
                  name="proyecto_id"
                  placeholder="Ninguno (Gasto / Ingreso general)"
                />

                {/* Feedback contextual de vinculación */}
                {proyectoId && (() => {
                  const selected = proyectos.find((p) => p.id === proyectoId);
                  if (!selected) return null;
                  const clienteNombre =
                    selected.clientes?.nombre_razon_social ||
                    selected.cliente?.nombre_razon_social ||
                    "Proyecto";
                  const total =
                    Number(selected.total_final) ||
                    Number(selected.total_estimado) ||
                    0;
                  const cuenta = calcularCuentaCorrienteProyecto(
                    selected.transacciones_resumen || [],
                    total,
                    isEdit ? transaccionInicial?.id : undefined
                  );
                  const tieneCobrosPrevios = cuenta.totalIngresosRegistradosARS > 0;
                  const montoSugerido = tieneCobrosPrevios
                    ? cuenta.saldoPendienteActualARS
                    : total;

                  return (
                    <div className="mt-2 p-2.5 rounded-xl bg-slate-100/90 dark:bg-zinc-900/90 border border-slate-200 dark:border-zinc-800 flex items-center justify-between text-xs gap-2">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-[11px] text-slate-600 dark:text-zinc-300 truncate">
                          {tipoMovimiento === "Egreso" ? (
                            <span>
                              Gasto imputado a:{" "}
                              <strong className="text-slate-900 dark:text-zinc-100">
                                {clienteNombre}
                              </strong>{" "}
                              (el monto ingresado se mantiene intacto)
                            </span>
                          ) : (
                            <span>
                              Ingreso vinculado a:{" "}
                              <strong className="text-slate-900 dark:text-zinc-100">
                                {clienteNombre}
                              </strong>
                            </span>
                          )}
                        </p>
                        {total > 0 && (
                          <p className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                            {tipoMovimiento === "Ingreso" && tieneCobrosPrevios ? (
                              <span>
                                Total: ${total.toLocaleString("es-AR")} • Ya reg.:{" "}
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                  ${cuenta.totalIngresosRegistradosARS.toLocaleString("es-AR")}
                                </span>{" "}
                                • Saldo:{" "}
                                <span
                                  className={
                                    cuenta.saldoPendienteActualARS > 0
                                      ? "text-amber-600 dark:text-amber-400 font-bold"
                                      : "text-emerald-600 dark:text-emerald-400 font-bold"
                                  }
                                >
                                  ${cuenta.saldoPendienteActualARS.toLocaleString("es-AR")}
                                </span>
                              </span>
                            ) : (
                              <span>
                                Presupuesto total del proyecto: $
                                {total.toLocaleString("es-AR")}
                              </span>
                            )}
                          </p>
                        )}
                      </div>

                      {/* Botón opcional solo para Ingresos: rellenar con Saldo Restante o Total */}
                      {tipoMovimiento === "Ingreso" && montoSugerido > 0 && (
                        <button
                          type="button"
                          onClick={() => setMonto(montoSugerido.toString())}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 shrink-0 transition-colors cursor-pointer"
                          title={
                            tieneCobrosPrevios
                              ? "Copiar el saldo pendiente del proyecto al campo de monto"
                              : "Copiar el total del presupuesto al campo de monto"
                          }
                        >
                          {tieneCobrosPrevios ? "Usar Saldo" : "Usar Total"}
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                  Descripción o Concepto
                </label>
                <input
                  type="text"
                  name="descripcion"
                  defaultValue={transaccionInicial?.descripcion || ""}
                  placeholder="Ej: Pago parcial materiales obra rack o abono mensual"
                  className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                  Fecha de Transacción
                </label>
                <input
                  type="datetime-local"
                  name="fecha_transaccion"
                  defaultValue={defaultFecha}
                  required
                  className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              {/* Indicador de movimiento operativo vs capital / retiro */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950/60 border border-slate-200 dark:border-zinc-800/80">
                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={!esOperativo}
                    onChange={(e) => setEsOperativo(!e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-zinc-700 text-violet-600 focus:ring-violet-500"
                  />
                  <span>
                    <strong className="text-slate-900 dark:text-zinc-100">
                      Movimiento no operativo (Patrimonio Inicial / Retiro de Socios)
                    </strong>
                    <span className="block text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      Sigue contando en la Caja Real Disponible, pero no altera el resultado operativo del mes en Dashboard ni en Evolución Mensual.
                    </span>
                  </span>
                </label>
              </div>

              {/* Comprobante de Pago / Factura (Opcional) */}
              <div className="space-y-2 p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950/60 border border-slate-200 dark:border-zinc-800/80">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Comprobante de Pago / Factura (Opcional)
                  </label>
                  <span className="text-[10px] text-slate-400 dark:text-zinc-500">
                    PDF o Imagen (Máx 15MB)
                  </span>
                </div>

                {comprobanteUrl ? (
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs">
                    <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 min-w-0">
                      <FileCheck className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span className="truncate font-medium">Comprobante adjunto cargado</span>
                      <a
                        href={comprobanteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] underline text-cyan-600 dark:text-cyan-400 ml-1 inline-flex items-center gap-0.5"
                      >
                        <Eye className="w-3 h-3" />
                        Ver
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setComprobanteUrl(null);
                        setComprobanteFile(null);
                      }}
                      className="text-xs text-rose-500 hover:text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 font-medium ml-2 shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remover
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setComprobanteFile(file);
                      }}
                      className="w-full text-xs text-slate-500 dark:text-zinc-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-500/10 file:text-emerald-700 dark:file:text-emerald-400 hover:file:bg-emerald-500/20 cursor-pointer"
                    />
                    {comprobanteFile && (
                      <button
                        type="button"
                        onClick={() => setComprobanteFile(null)}
                        className="p-1 text-slate-400 hover:text-rose-500 rounded"
                        title="Quitar archivo"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Botones de acción */}
              <div className="pt-3 flex justify-end gap-3 border-t border-slate-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-4 py-2.5 text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white rounded-xl text-sm font-medium shadow-lg shadow-emerald-950/20 dark:shadow-emerald-950/40 transition-all"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {isEdit ? "Actualizar Movimiento" : "Guardar Movimiento"}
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
