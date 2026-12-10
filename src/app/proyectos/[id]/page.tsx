import { getProyectoById, updateEstadoProyecto } from "@/app/actions/proyectos";
import { getInventario } from "@/app/actions/inventario";
import { getBovedaData, getTiposCredencial } from "@/app/actions/boveda";
import { getClientes } from "@/app/actions/clientes";
import { AddItemModal } from "@/components/proyectos/AddItemModal";
import { EditarProyectoModal } from "@/components/proyectos/EditarProyectoModal";
import { DeleteItemButton } from "@/components/proyectos/DeleteItemButton";
import { CerrarObraModal } from "@/components/proyectos/CerrarObraModal";
import { ItemCantidadRealInput } from "@/components/proyectos/ItemCantidadRealInput";
import { ItemCantidadEstimadaInput } from "@/components/proyectos/ItemCantidadEstimadaInput";
import { BovedaFormModal } from "@/components/boveda/BovedaFormModal";
import { DeleteBovedaButton } from "@/components/boveda/DeleteBovedaButton";
import { MaskedValue } from "@/components/boveda/MaskedValue";
import { BovedaImageModal } from "@/components/boveda/BovedaImageModal";
import { ExportarPDFButton } from "@/components/proyectos/ExportarPDFButton";
import { CompartirWhatsAppModal } from "@/components/proyectos/CompartirWhatsAppModal";
import { DeleteProyectoButton } from "@/components/proyectos/DeleteProyectoButton";
import { SincronizarProyectoProveedoresButton } from "@/components/proyectos/SincronizarProyectoProveedoresButton";
import {
  FolderGit2,
  ArrowLeft,
  ReceiptText,
  Calendar,
  ShieldAlert,
  CheckCircle2,
  Info,
  Clock,
  Globe,
  ShoppingCart,
  ExternalLink,
} from "lucide-react";
import Link from "next/link";
import { EstadoProyecto } from "@/types/database";
import { revalidatePath } from "next/cache";
import { getSession } from "@/utils/auth";
import { calcularCuentaCorrienteProyecto } from "@/utils/proyectoCuentaCorriente";

export const dynamic = "force-dynamic";

export default async function ProyectoDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [{ proyecto, items, transaccionesProyecto }, inventario, credenciales, clientes, session, tiposCredencial] =
    await Promise.all([
      getProyectoById(id),
      getInventario(),
      getBovedaData(id),
      getClientes(),
      getSession(),
      getTiposCredencial(),
    ]);

  const isSuperAdmin = session?.rol === "SuperAdmin";

  // Server action to update status directly from the page
  async function handleUpdateEstado(formData: FormData) {
    "use server";
    try {
      const nuevoEstado = formData.get("estado") as EstadoProyecto;
      await updateEstadoProyecto(id, nuevoEstado);
      revalidatePath(`/proyectos/${id}`);
      revalidatePath(`/proyectos`);
    } catch (error) {
      console.error("Failed to update project status:", error);
      throw error;
    }
  }

  const isFinalizado = proyecto.estado === "Finalizado";
  const isLiquidado = Boolean(proyecto.stock_descontado);
  const isPendiente =
    proyecto.estado === "Pendiente_Aprobacion_Cliente" ||
    proyecto.estado === "Borrador_Bot";
  const hayConsumibles = items.some((i) => i.inventario?.tipo === "Consumible");
  const itemsProveedor = items.filter(
    (i) => i.inventario?.origen_stock === "Proveedor"
  );
  const hayItemsProveedor = itemsProveedor.length > 0;
  const requiereCompraProveedor =
    hayItemsProveedor &&
    (proyecto.estado === "Aprobado" || proyecto.estado === "En_Ejecucion");

  const totalReferenciaCuenta =
    proyecto.total_final && proyecto.total_final > 0
      ? proyecto.total_final
      : proyecto.total_estimado || 0;
  const cuentaProyecto = calcularCuentaCorrienteProyecto(
    transaccionesProyecto,
    totalReferenciaCuenta
  );
  const formatARS = (val: number) =>
    new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: "ARS",
    }).format(val);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-24 sm:pb-12">
      {/* Barra superior de navegación y acciones */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/proyectos"
          className="inline-flex items-center text-sm text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Volver a Proyectos
        </Link>
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
          <div className="col-span-1 sm:col-auto">
            <CompartirWhatsAppModal proyecto={proyecto} items={items} />
          </div>
          <div className="col-span-1 sm:col-auto">
            <ExportarPDFButton proyecto={proyecto} items={items} />
          </div>
          <div className="col-span-2 sm:col-auto">
            <CerrarObraModal
              proyectoId={id}
              clienteNombre={
                proyecto.clientes?.nombre_razon_social || "Cliente General"
              }
              items={items}
              isFinalizado={isLiquidado}
              totalEstimado={proyecto.total_estimado || 0}
              totalFinal={proyecto.total_final || 0}
              transaccionesProyecto={transaccionesProyecto}
            />
          </div>
          {isSuperAdmin && (
            <div className="col-span-2 sm:col-auto">
              <DeleteProyectoButton
                id={id}
                nombreCliente={
                  proyecto.clientes?.nombre_razon_social || "este proyecto"
                }
                isLiquidado={isLiquidado}
                redirectToProyectos={true}
                variant="button"
              />
            </div>
          )}
        </div>
      </div>

      {/* Header Project Info */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/50 backdrop-blur-md p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center">
            <div className="h-12 w-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center mr-3.5 sm:mr-4 text-cyan-600 dark:text-cyan-400 shrink-0">
              <FolderGit2 className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                  {proyecto.clientes?.nombre_razon_social}
                  <EditarProyectoModal
                    proyecto={proyecto as any}
                    clientes={clientes}
                  />
                </h2>
                {isFinalizado && (
                  <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Obra Finalizada
                  </span>
                )}
                {isFinalizado && !isLiquidado && (
                  <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    <Clock className="w-3.5 h-3.5" />
                    Pendiente de Liquidar
                  </span>
                )}
              </div>
              <div className="flex items-center text-xs text-slate-500 dark:text-zinc-400 mt-1 space-x-3 sm:space-x-4 flex-wrap gap-y-1">
                <span className="flex items-center">
                  <Calendar className="w-3.5 h-3.5 mr-1.5 opacity-70" />
                  {new Date(proyecto.created_at!).toLocaleDateString("es-AR")}
                </span>
                <span className="flex items-center">
                  <ReceiptText className="w-3.5 h-3.5 mr-1.5 opacity-70" />
                  CUIT: {proyecto.clientes?.cuit_cuil || "N/A"}
                </span>
              </div>
            </div>
          </div>

          <form
            action={handleUpdateEstado}
            className="flex items-center justify-between space-x-2 bg-slate-100 dark:bg-zinc-950 p-2 rounded-xl border border-slate-200 dark:border-zinc-800 w-full sm:w-auto"
          >
            <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 pl-1 flex items-center gap-1 shrink-0">
              <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
              Estado:
            </label>
            <select
              key={proyecto.estado}
              name="estado"
              defaultValue={proyecto.estado || "Borrador_Bot"}
              className="min-h-[38px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-900 dark:text-zinc-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-cyan-500 cursor-pointer flex-1 sm:flex-initial"
            >
              <option value="Borrador_Bot">Borrador (Bot)</option>
              <option value="Pendiente_Aprobacion_Cliente">
                Pendiente Aprobación
              </option>
              <option value="Aprobado">Aprobado</option>
              <option value="En_Ejecucion">En Ejecución</option>
              <option value="Finalizado">Finalizado</option>
              <option value="Cancelado">Cancelado</option>
            </select>
            <button
              type="submit"
              className="min-h-[38px] px-3 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-semibold rounded-lg border border-slate-300 dark:border-zinc-700 transition-colors active:scale-95"
            >
              Guardar
            </button>
          </form>
        </div>

        {proyecto.notas_tecnicas && (
          <div className="mt-5 pt-5 border-t border-slate-200/80 dark:border-zinc-800/80">
            <h4 className="text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-2">
              Notas Técnicas:
            </h4>
            <p className="text-xs text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-zinc-950 p-3 rounded-xl border border-slate-200/60 dark:border-zinc-800/60 leading-relaxed">
              {proyecto.notas_tecnicas}
            </p>
          </div>
        )}
      </div>

      {/* Budget / Items Table */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              Presupuesto y Materiales
              {hayConsumibles && (
                <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                  Consumibles Activos
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Desglose de equipamiento fijo, servicios y consumibles (cable UTP, fichas, etc.).
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {isPendiente && hayItemsProveedor && (
              <SincronizarProyectoProveedoresButton proyectoId={id} />
            )}
            {!isLiquidado && (
              <AddItemModal proyectoId={id} inventarioDisponible={inventario} />
            )}
          </div>
        </div>

        {/* Tip explicativo */}
        <div className="space-y-2">
          {requiereCompraProveedor && (
            <div className="p-3.5 rounded-xl bg-violet-500/10 border border-violet-500/25 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-violet-900 dark:text-violet-200 flex items-center gap-1.5">
                  <ShoppingCart className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                  Equipos Bajo Pedido a comprar en Persaltum ({itemsProveedor.length})
                </span>
                <span className="text-[11px] text-violet-700 dark:text-violet-300 font-medium">
                  Uso interno • No descuenta stock del depósito
                </span>
              </div>
              <div className="space-y-1.5">
                {itemsProveedor.map((it) => {
                  const cant = Number(it.cantidad_estimada || 0);
                  const costoGremio = it.inventario?.precio_gremio
                    ? Number(it.inventario.precio_gremio) * cant
                    : null;
                  const sinStockWeb =
                    it.inventario?.proveedor_disponible === false ||
                    it.inventario?.stock_proveedor === 0;

                  return (
                    <div
                      key={it.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 p-2 rounded-lg bg-white/80 dark:bg-zinc-900/70 border border-violet-500/20"
                    >
                      <div className="min-w-0 flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-violet-700 dark:text-violet-300">
                          {cant}x
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {it.inventario?.nombre}
                        </span>
                        {sinStockWeb && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                            Sin stock web
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0 text-[11px]">
                        {costoGremio !== null && (
                          <span className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                            Est. Gremio: {formatARS(costoGremio)}
                          </span>
                        )}
                        {it.inventario?.proveedor_url && (
                          <a
                            href={it.inventario.proveedor_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-300 hover:underline"
                          >
                            <Globe className="w-3 h-3" />
                            <span>Ver en Persaltum</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {hayConsumibles && !isLiquidado && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300/90 text-xs flex items-center gap-2.5">
              <Info className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Problema del Cable:</strong> Puedes ajustar los metros reales
                utilizados directamente en la columna &quot;Cant. Real&quot; o presionar{" "}
                <strong>&quot;Cierre de Obra / Liquidar&quot;</strong> al finalizar la instalación.
              </span>
            </div>
          )}

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900/80 border border-slate-200 dark:border-zinc-800 text-xs flex items-center gap-2.5">
            <Info className="w-4 h-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
            <span className="text-slate-700 dark:text-zinc-300">
              {isPendiente ? (
                <>
                  <strong>Presupuesto Pendiente de Aprobación:</strong> Los precios unitarios se mantienen sincronizados con el catálogo del inventario. Al cambiar el estado a <strong>Aprobado</strong>, los precios quedarán formalmente <strong>congelados ❄️</strong>.
                </>
              ) : (
                <>
                  <strong>Presupuesto Aprobado:</strong> Los precios unitarios de esta obra están <strong>congelados ❄️</strong> y no se verán afectados por incrementos futuros en el catálogo.
                </>
              )}
            </span>
          </div>
        </div>

        {/* VISTA MOBILE: Tarjetas Ergonómicas de Ítems (Patrón Híbrido block md:hidden) */}
        <div className="block md:hidden space-y-3">
          {items.length === 0 ? (
            <div className="p-8 text-center text-slate-400 dark:text-zinc-500 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-xs">
              No hay ítems en este proyecto. Agrega materiales o servicios.
            </div>
          ) : (
            <>
              {items.map((item) => {
                const cant_final =
                  item.cantidad_real !== null && item.cantidad_real !== undefined
                    ? item.cantidad_real
                    : item.cantidad_estimada;
                const subtotal = item.precio_congelado * (cant_final || 0);
                const esConsumible = item.inventario?.tipo === "Consumible";

                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-2xl border transition-all space-y-3 ${esConsumible
                      ? "border-amber-500/30 bg-amber-500/[0.03] dark:bg-amber-950/10"
                      : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 shadow-sm"
                      }`}
                  >
                    {/* Card Header: Nombre, SKU, Tipo y Eliminar */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h4 className="font-semibold text-slate-800 dark:text-zinc-100 text-sm leading-tight break-words">
                          {item.inventario?.nombre}
                        </h4>
                        {item.inventario?.sku && (
                          <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-mono block mt-0.5">
                            SKU: {item.inventario.sku}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold tracking-wider ${esConsumible
                            ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20"
                            : item.inventario?.tipo === "Servicio"
                              ? "bg-purple-500/10 text-purple-700 dark:text-purple-400 border border-purple-500/20"
                              : "bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20"
                            }`}
                        >
                          {item.inventario?.tipo}
                        </span>
                        {!isLiquidado && (
                          <DeleteItemButton id={item.id} proyecto_id={id} />
                        )}
                      </div>
                    </div>

                    {/* Grid 2x2: Precios y Estimados */}
                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950/50 border border-slate-100 dark:border-zinc-800/60">
                      <div>
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500 uppercase tracking-wider block font-semibold">
                          {isPendiente ? "Precio Catálogo" : "Precio Congelado"}
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-700 dark:text-zinc-300">
                          {new Intl.NumberFormat("es-AR", {
                            style: "currency",
                            currency: "ARS",
                          }).format(item.precio_congelado)}
                          {!isPendiente && " ❄️"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500 uppercase tracking-wider block font-semibold mb-1">
                          Cant. Estimada
                        </span>
                        <ItemCantidadEstimadaInput
                          itemId={item.id}
                          proyectoId={id}
                          cantidadEstimadaInicial={item.cantidad_estimada || 1}
                          tipoItem={item.inventario?.tipo}
                          isEditable={isPendiente}
                        />
                      </div>
                    </div>

                    {/* Fila Inferior: Medición Cant. Real (Cable) y Subtotal */}
                    <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-zinc-800/60">
                      <div>
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500 uppercase font-semibold block mb-1">
                          Cant. Real (Obra):
                        </span>
                        <ItemCantidadRealInput
                          itemId={item.id}
                          proyectoId={id}
                          cantidadEstimada={item.cantidad_estimada || 0}
                          cantidadRealInicial={item.cantidad_real}
                          tipoItem={item.inventario?.tipo}
                          isProyectoFinalizado={isLiquidado}
                        />
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500 uppercase font-semibold block">
                          Subtotal Final
                        </span>
                        <span className="font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                          {new Intl.NumberFormat("es-AR", {
                            style: "currency",
                            currency: "ARS",
                          }).format(subtotal)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Tarjeta Resumen Total en Mobile */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 shadow-sm space-y-2.5">
                <div className="flex justify-between items-center text-xs text-slate-500 dark:text-zinc-400">
                  <span className="font-medium">Costo Estimado (Presupuesto):</span>
                  <span className="font-mono font-semibold text-slate-700 dark:text-zinc-300">
                    {formatARS(proyecto.total_estimado || 0)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-sm font-bold pt-2 border-t border-slate-100 dark:border-zinc-800">
                  <span className="text-slate-900 dark:text-white">Total Final Liquidado:</span>
                  <span className="font-mono text-cyan-600 dark:text-cyan-400 text-base font-extrabold">
                    {formatARS(proyecto.total_final || 0)}
                  </span>
                </div>
                {cuentaProyecto.totalIngresosRegistradosARS > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-1.5">
                    <div className="flex justify-between items-center text-xs text-emerald-700 dark:text-emerald-400">
                      <span className="font-medium">
                        Señas / Cobros Registrados:
                        {cuentaProyecto.totalPendienteCobroARS > 0 && (
                          <span className="ml-1 text-[10px] text-amber-600 dark:text-amber-400">
                            (incl. pend.)
                          </span>
                        )}
                      </span>
                      <span className="font-mono font-bold">
                        {formatARS(cuentaProyecto.totalIngresosRegistradosARS)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs font-bold">
                      <span className="text-slate-700 dark:text-zinc-300">
                        Saldo Pendiente por Cobrar:
                      </span>
                      <span
                        className={`font-mono ${cuentaProyecto.saldoPendienteActualARS > 0
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-600 dark:text-emerald-400"
                          }`}
                      >
                        {formatARS(cuentaProyecto.saldoPendienteActualARS)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* VISTA DESKTOP: Tabla Tradicional de 7 Columnas (hidden md:block) */}
        <div className="hidden md:block rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/50 backdrop-blur-md overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] text-slate-500 dark:text-zinc-400 uppercase tracking-wider bg-slate-50 dark:bg-zinc-950/80 border-b border-slate-200 dark:border-zinc-800">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Concepto / Ítem</th>
                  <th className="px-5 py-3.5 font-semibold text-center">Tipo</th>
                  <th className="px-5 py-3.5 font-semibold text-right">
                    {isPendiente ? "Precio Catálogo" : "Precio Congelado"}
                  </th>
                  <th className="px-5 py-3.5 font-semibold text-center">
                    Cant. Estimada
                  </th>
                  <th className="px-5 py-3.5 font-semibold text-center">
                    Cant. Real (Obra)
                  </th>
                  <th className="px-5 py-3.5 font-semibold text-right">
                    Subtotal Final
                  </th>
                  <th className="px-4 py-3.5 font-semibold text-right w-14"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-zinc-800/60">
                {items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-12 text-center text-slate-400 dark:text-zinc-500 text-xs"
                    >
                      No hay ítems en este proyecto. Agrega materiales o servicios.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const cant_final =
                      item.cantidad_real !== null && item.cantidad_real !== undefined
                        ? item.cantidad_real
                        : item.cantidad_estimada;
                    const subtotal = item.precio_congelado * (cant_final || 0);
                    const esConsumible = item.inventario?.tipo === "Consumible";

                    return (
                      <tr
                        key={item.id}
                        className={`transition-colors ${esConsumible
                          ? "bg-amber-500/[0.04] dark:bg-amber-500/[0.02] hover:bg-amber-500/[0.08] dark:hover:bg-amber-500/[0.05]"
                          : "hover:bg-slate-100/50 dark:hover:bg-zinc-800/40"
                          }`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex flex-col space-y-0.5">
                            <span className="font-semibold text-slate-800 dark:text-zinc-100">
                              {item.inventario?.nombre}
                            </span>
                            {item.inventario?.sku && (
                              <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-mono">
                                {item.inventario.sku}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-5 py-3.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold tracking-wider ${esConsumible
                              ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20"
                              : item.inventario?.tipo === "Servicio"
                                ? "bg-purple-500/10 text-purple-700 dark:text-purple-400 border border-purple-500/20"
                                : "bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20"
                              }`}
                          >
                            {item.inventario?.tipo}
                          </span>
                        </td>

                        <td className="px-5 py-3.5 text-right text-slate-600 dark:text-zinc-300">
                          <div className="flex items-center justify-end gap-1.5">
                            <span>
                              {new Intl.NumberFormat("es-AR", {
                                style: "currency",
                                currency: "ARS",
                              }).format(item.precio_congelado)}
                            </span>
                            {!isPendiente ? (
                              <span
                                title="Precio congelado tras aprobación de la obra"
                                className="text-xs"
                              >
                                ❄️
                              </span>
                            ) : (
                              <span
                                title="Sincronizado con inventario mientras el proyecto esté pendiente"
                                className="text-[10px] text-amber-600 dark:text-amber-400/80 font-normal"
                              >
                                (Catálogo)
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-5 py-3.5 text-center text-slate-500 dark:text-zinc-400 font-medium">
                          <div className="flex justify-center">
                            <ItemCantidadEstimadaInput
                              itemId={item.id}
                              proyectoId={id}
                              cantidadEstimadaInicial={item.cantidad_estimada || 1}
                              tipoItem={item.inventario?.tipo}
                              isEditable={isPendiente}
                            />
                          </div>
                        </td>

                        <td className="px-5 py-3.5 text-center">
                          <div className="flex justify-center">
                            <ItemCantidadRealInput
                              itemId={item.id}
                              proyectoId={id}
                              cantidadEstimada={item.cantidad_estimada || 0}
                              cantidadRealInicial={item.cantidad_real}
                              tipoItem={item.inventario?.tipo}
                              isProyectoFinalizado={isLiquidado}
                            />
                          </div>
                        </td>

                        <td className="px-5 py-3.5 text-right font-bold text-slate-900 dark:text-zinc-100">
                          {new Intl.NumberFormat("es-AR", {
                            style: "currency",
                            currency: "ARS",
                          }).format(subtotal)}
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          {!isLiquidado && (
                            <DeleteItemButton id={item.id} proyecto_id={id} />
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {items.length > 0 && (
                <tfoot className="bg-slate-50 dark:bg-zinc-950/80 border-t border-slate-200 dark:border-zinc-800">
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-3 text-right font-medium text-slate-500 dark:text-zinc-400 uppercase text-[11px] tracking-wider"
                    >
                      Costo Estimado (Presupuesto)
                    </td>
                    <td className="px-5 py-3 text-right text-slate-700 dark:text-zinc-300 font-semibold">
                      {formatARS(proyecto.total_estimado || 0)}
                    </td>
                    <td></td>
                  </tr>
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-3.5 text-right font-bold text-slate-900 dark:text-white uppercase text-[11px] tracking-wider"
                    >
                      Total Final Liquidado
                    </td>
                    <td className="px-5 py-3.5 text-right font-extrabold text-cyan-600 dark:text-cyan-400 text-base">
                      {formatARS(proyecto.total_final || 0)}
                    </td>
                    <td></td>
                  </tr>
                  {cuentaProyecto.totalIngresosRegistradosARS > 0 && (
                    <>
                      <tr className="border-t border-slate-200/70 dark:border-zinc-800/70">
                        <td
                          colSpan={5}
                          className="px-5 py-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-400 uppercase text-[11px] tracking-wider"
                        >
                          Señas / Cobros Registrados
                          {cuentaProyecto.totalPendienteCobroARS > 0 && (
                            <span className="ml-1.5 normal-case text-[10px] font-normal text-amber-600 dark:text-amber-400">
                              (incluye {formatARS(cuentaProyecto.totalPendienteCobroARS)} pendiente)
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {formatARS(cuentaProyecto.totalIngresosRegistradosARS)}
                        </td>
                        <td></td>
                      </tr>
                      <tr>
                        <td
                          colSpan={5}
                          className="px-5 py-3 text-right font-bold text-slate-800 dark:text-zinc-200 uppercase text-[11px] tracking-wider"
                        >
                          Saldo Pendiente por Cobrar
                        </td>
                        <td
                          className={`px-5 py-3 text-right font-mono font-extrabold text-sm ${cuentaProyecto.saldoPendienteActualARS > 0
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-emerald-600 dark:text-emerald-400"
                            }`}
                        >
                          {formatARS(cuentaProyecto.saldoPendienteActualARS)}
                        </td>
                        <td></td>
                      </tr>
                    </>
                  )}
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>

      {/* Credenciales y Accesos (Bóveda Segura) */}
      <div className="space-y-4 pt-6 mt-6 border-t border-slate-200 dark:border-zinc-800/60">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center">
              <ShieldAlert className="w-5 h-5 mr-2 text-rose-500 shrink-0" />
              Credenciales y Accesos (Bóveda Segura)
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Información sensible cifrada con AES-256 en reposo.
            </p>
          </div>
          <BovedaFormModal proyectoId={id} tiposCredencial={tiposCredencial} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {credenciales.length === 0 ? (
            <div className="col-span-full p-8 text-center text-slate-400 dark:text-zinc-500 bg-slate-50 dark:bg-zinc-950/40 border border-slate-200 dark:border-zinc-800 rounded-2xl border-dashed text-xs">
              No hay credenciales registradas para este proyecto.
            </div>
          ) : (
            credenciales.map((cred) => (
              <div
                key={cred.id}
                className="bg-white/70 dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-col justify-between shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-lg border border-rose-500/20">
                      {cred.tipo_dato.replace(/_/g, " ")}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-400 dark:text-zinc-500 flex items-center">
                        <Calendar className="w-3 h-3 mr-1" />
                        {new Date(cred.created_at!).toLocaleDateString("es-AR")}
                      </span>
                      <div className="flex items-center gap-1 border-l border-slate-200 dark:border-zinc-800 pl-2 ml-1">
                        <BovedaFormModal
                          credencialInicial={cred as any}
                          tiposCredencial={tiposCredencial}
                          isEdit={true}
                        />
                        <DeleteBovedaButton id={cred.id} />
                      </div>
                    </div>
                  </div>
                  <h4 className="font-semibold text-slate-800 dark:text-zinc-200 text-xs mb-3">
                    {cred.descripcion}
                  </h4>
                </div>
                <div>
                  <MaskedValue
                    value={cred.valor_desencriptado || ""}
                    recordId={cred.id}
                    descripcion={cred.descripcion}
                    tipoDato={cred.tipo_dato}
                  />
                  {cred.archivo_url && (
                    <BovedaImageModal path={cred.archivo_url} />
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Barra de Acciones Flotante / Sticky para Móvil (Ergonomía en Terreno) */}
      <div className="sm:hidden fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] inset-x-3 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl border border-slate-200/90 dark:border-zinc-800/90 p-2 rounded-2xl shadow-2xl flex items-center justify-between gap-2 animate-in slide-in-from-bottom-5 duration-300">
        <div className="flex-1 min-w-0">
          <CerrarObraModal
            proyectoId={id}
            clienteNombre={
              proyecto.clientes?.nombre_razon_social || "Cliente General"
            }
            items={items}
            isFinalizado={isLiquidado}
            totalEstimado={proyecto.total_estimado || 0}
            totalFinal={proyecto.total_final || 0}
            transaccionesProyecto={transaccionesProyecto}
          />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <CompartirWhatsAppModal proyecto={proyecto} items={items} variant="icon" />
        </div>
      </div>
    </div>
  );
}
