"use client";

import { useState, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Plus,
  Loader2,
  Pencil,
  Package,
  Barcode,
  Layers,
  DollarSign,
  Boxes,
  ShieldAlert,
  Info,
  FolderTree,
  Check,
  Settings,
  AlertTriangle,
  ArrowRightLeft,
  Globe,
  RefreshCw,
  ExternalLink,
  TrendingUp,
} from "lucide-react";
import {
  createItemInventario,
  updateItemInventario,
  createCategoria,
  previewProductoProveedorAction,
} from "@/app/actions/inventario";
import { GestionarCategoriasModal } from "./GestionarCategoriasModal";
import {
  TipoItem,
  Inventario,
  CategoriaInventario,
  OrigenStock,
} from "@/types/database";
import { analizarDuplicadosInventario } from "@/utils/inventarioDuplicados";
import { calcularPreciosProveedor } from "@/utils/proveedorPricing";
import { useRouter } from "next/navigation";

interface Props {
  itemInicial?: Inventario;
  isEdit?: boolean;
  categorias?: CategoriaInventario[];
  inventarioExistente?: Inventario[];
  defaultDescuentoGremioPct?: number;
}

export function InventarioFormModal({
  itemInicial,
  isEdit = false,
  categorias = [],
  inventarioExistente = [],
  defaultDescuentoGremioPct = 0,
}: Props) {
  const router = useRouter();
  const precioInputRef = useRef<HTMLInputElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  // Permite pasar de "Nuevo Ítem" a "Editar Ítem Existente" en caliente si el producto ya estaba cargado
  const [editingTarget, setEditingTarget] = useState<Inventario | null>(
    isEdit && itemInicial ? itemInicial : null
  );
  const isEffectiveEdit = Boolean(editingTarget);

  // Campos controlados principales
  const [nombre, setNombre] = useState<string>(itemInicial?.nombre || "");
  const [sku, setSku] = useState<string>(itemInicial?.sku || "");
  const [tipoItem, setTipoItem] = useState<string>(itemInicial?.tipo || "Fijo");
  const [selectedCategoria, setSelectedCategoria] = useState<string>(
    itemInicial?.categoria || ""
  );
  const [precioUnitario, setPrecioUnitario] = useState<string>(
    itemInicial?.precio_unitario !== undefined
      ? String(itemInicial.precio_unitario)
      : ""
  );
  const [stockActual, setStockActual] = useState<string>(
    String(itemInicial?.stock_actual ?? 0)
  );
  const [stockMinimo, setStockMinimo] = useState<string>(
    String(itemInicial?.stock_minimo ?? 0)
  );

  // Campos de Proveedor Externo & Precio Gremio
  const [origenStock, setOrigenStock] = useState<OrigenStock>(
    itemInicial?.origen_stock === "Proveedor" ? "Proveedor" : "Propio"
  );
  const [proveedorUrl, setProveedorUrl] = useState<string>(
    itemInicial?.proveedor_url || ""
  );
  const [precioProveedorLista, setPrecioProveedorLista] = useState<string>(
    itemInicial?.precio_proveedor_lista !== null &&
      itemInicial?.precio_proveedor_lista !== undefined
      ? String(itemInicial.precio_proveedor_lista)
      : ""
  );
  const [recargoVentaPct, setRecargoVentaPct] = useState<string>(
    String(itemInicial?.recargo_venta_pct ?? 0)
  );
  const [descuentoGremioPct, setDescuentoGremioPct] = useState<string>(
    String(
      itemInicial?.descuento_gremio_pct !== null &&
        itemInicial?.descuento_gremio_pct !== undefined
        ? itemInicial.descuento_gremio_pct
        : defaultDescuentoGremioPct
    )
  );
  const [stockProveedor, setStockProveedor] = useState<number | null>(
    itemInicial?.stock_proveedor ?? null
  );
  const [proveedorDisponible, setProveedorDisponible] = useState<boolean>(
    itemInicial?.proveedor_disponible ?? true
  );
  const [precioTransferenciaRef, setPrecioTransferenciaRef] = useState<
    number | null
  >(null);
  const [fetchingProveedor, setFetchingProveedor] = useState(false);
  const [syncOkMsg, setSyncOkMsg] = useState<string | null>(null);

  const [categoriasExtra, setCategoriasExtra] = useState<CategoriaInventario[]>([]);
  const [confirmarVarianteDistinta, setConfirmarVarianteDistinta] = useState(false);
  const [switchedBanner, setSwitchedBanner] = useState(false);

  // Estado para creación rápida de categoría inline
  const [showNewCatInput, setShowNewCatInput] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const categoriasCombinadas = useMemo(() => {
    const map = new Map<string, CategoriaInventario>();
    categorias.forEach((c) => map.set(c.nombre, c));
    categoriasExtra.forEach((c) => map.set(c.nombre, c));
    return Array.from(map.values());
  }, [categorias, categoriasExtra]);

  const hydrateFromItem = (baseItem: Inventario | null) => {
    setNombre(baseItem?.nombre || "");
    setSku(baseItem?.sku || "");
    setTipoItem(baseItem?.tipo || "Fijo");
    setSelectedCategoria(baseItem?.categoria || "");
    setPrecioUnitario(
      baseItem?.precio_unitario !== undefined ? String(baseItem.precio_unitario) : ""
    );
    setStockActual(String(baseItem?.stock_actual ?? 0));
    setStockMinimo(String(baseItem?.stock_minimo ?? 0));

    setOrigenStock(
      baseItem?.origen_stock === "Proveedor" ? "Proveedor" : "Propio"
    );
    setProveedorUrl(baseItem?.proveedor_url || "");
    setPrecioProveedorLista(
      baseItem?.precio_proveedor_lista !== null &&
        baseItem?.precio_proveedor_lista !== undefined
        ? String(baseItem.precio_proveedor_lista)
        : ""
    );
    setRecargoVentaPct(String(baseItem?.recargo_venta_pct ?? 0));
    setDescuentoGremioPct(
      String(
        baseItem?.descuento_gremio_pct !== null &&
          baseItem?.descuento_gremio_pct !== undefined
          ? baseItem.descuento_gremio_pct
          : defaultDescuentoGremioPct
      )
    );
    setStockProveedor(baseItem?.stock_proveedor ?? null);
    setProveedorDisponible(baseItem?.proveedor_disponible ?? true);
    setPrecioTransferenciaRef(null);
    setSyncOkMsg(null);
  };

  const openModal = () => {
    const baseItem = isEdit && itemInicial ? itemInicial : null;
    setEditingTarget(baseItem);
    hydrateFromItem(baseItem);
    setConfirmarVarianteDistinta(false);
    setSwitchedBanner(false);
    setShowNewCatInput(false);
    setNewCatName("");
    setErrorMsg(null);
    setIsOpen(true);
  };

  const closeModal = () => setIsOpen(false);

  const cargarItemParaEdicion = (item: Inventario) => {
    setEditingTarget(item);
    hydrateFromItem(item);
    setConfirmarVarianteDistinta(false);
    setErrorMsg(null);
    setSwitchedBanner(true);

    setTimeout(() => {
      precioInputRef.current?.focus();
      precioInputRef.current?.select();
    }, 60);
  };

  // Cálculo en vivo de Precio Venta Cliente, Costo Gremio y Margen
  const calculoProveedor = useMemo(() => {
    const lista = parseFloat(precioProveedorLista);
    if (!Number.isFinite(lista) || lista <= 0) return null;
    return calcularPreciosProveedor({
      precioLista: lista,
      recargoVentaPct: parseFloat(recargoVentaPct) || 0,
      descuentoGremioPct: parseFloat(descuentoGremioPct) || 0,
    });
  }, [precioProveedorLista, recargoVentaPct, descuentoGremioPct]);

  const recalcularPrecioVentaDesdeWeb = (
    nuevoListaStr: string,
    nuevoRecargoStr: string
  ) => {
    const lista = parseFloat(nuevoListaStr);
    if (!Number.isFinite(lista) || lista <= 0) return;
    const calc = calcularPreciosProveedor({
      precioLista: lista,
      recargoVentaPct: parseFloat(nuevoRecargoStr) || 0,
      descuentoGremioPct: parseFloat(descuentoGremioPct) || 0,
    });
    setPrecioUnitario(String(calc.precioVentaCliente));
  };

  const handleTraerDesdeProveedor = async () => {
    if (!proveedorUrl.trim()) {
      setErrorMsg("Pega primero el enlace del producto de persaltumsoluciones.com.ar.");
      return;
    }

    setFetchingProveedor(true);
    setErrorMsg(null);
    setSyncOkMsg(null);

    try {
      const res = await previewProductoProveedorAction(proveedorUrl);
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }

      const d = res.data;
      setOrigenStock("Proveedor");
      setProveedorUrl(res.urlNormalizada);
      if (!nombre.trim() || !isEffectiveEdit) {
        setNombre(d.nombre);
      }
      if (d.sku && (!sku.trim() || !isEffectiveEdit)) {
        setSku(d.sku);
      }

      const listaStr = String(d.precioLista);
      setPrecioProveedorLista(listaStr);
      setStockProveedor(d.stock);
      setProveedorDisponible(d.disponible);
      setPrecioTransferenciaRef(d.precioTransferencia);
      recalcularPrecioVentaDesdeWeb(listaStr, recargoVentaPct);

      setSyncOkMsg(
        `Datos traídos de Persaltum • Lista: ${formatARS(d.precioLista)}${
          d.stock !== null ? ` • Stock web: ${d.stock} u.` : ""
        }`
      );
    } catch {
      setErrorMsg("No se pudo obtener la información desde el enlace del proveedor.");
    } finally {
      setFetchingProveedor(false);
    }
  };

  // Análisis en vivo de duplicados por nombre y SKU
  const analisisDuplicados = useMemo(
    () =>
      analizarDuplicadosInventario(
        nombre,
        sku,
        inventarioExistente,
        editingTarget?.id
      ),
    [nombre, sku, inventarioExistente, editingTarget?.id]
  );

  const itemChoqueExacto =
    analisisDuplicados.duplicadoExactoNombre || analisisDuplicados.duplicadoExactoSku;

  const tieneAltaSimilitudSinConfirmar =
    !isEffectiveEdit &&
    !itemChoqueExacto &&
    analisisDuplicados.similares.some((s) => s.altaSimilitud) &&
    !confirmarVarianteDistinta;

  // Filtrar categorías según tipo de ítem
  const categoriasFiltradas = categoriasCombinadas.filter((cat) => {
    if (tipoItem === "Servicio") {
      return cat.tipo_asociado === "Servicio" || cat.tipo_asociado === "Ambos";
    }
    return cat.tipo_asociado === "Producto" || cat.tipo_asociado === "Ambos";
  });

  const formatARS = (val: number) =>
    new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: "ARS",
    }).format(val);

  async function handleCreateNewCategory() {
    if (!newCatName.trim()) return;
    setCreatingCat(true);
    setErrorMsg(null);
    try {
      const tipoAsociado = tipoItem === "Servicio" ? "Servicio" : "Producto";
      const created = await createCategoria({
        nombre: newCatName.trim(),
        tipo_asociado: tipoAsociado,
      });
      setCategoriasExtra((prev) => [...prev, created]);
      setSelectedCategoria(created.nombre);
      setNewCatName("");
      setShowNewCatInput(false);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Error al crear la categoría"
      );
    } finally {
      setCreatingCat(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    if (itemChoqueExacto) {
      setErrorMsg(
        analisisDuplicados.duplicadoExactoNombre
          ? `Este producto ya existe como "${itemChoqueExacto.nombre}". Usa el botón de abajo para actualizar su precio.`
          : `El SKU ingresado ya pertenece a "${itemChoqueExacto.nombre}".`
      );
      return;
    }

    if (tieneAltaSimilitudSinConfirmar) {
      setErrorMsg(
        "Detectamos un producto casi idéntico ya cargado. Haz clic en 'Actualizar precio' sobre ese producto o confirma que se trata de una variante distinta."
      );
      return;
    }

    setLoading(true);

    try {
      const tipo = tipoItem as TipoItem;
      const categoriaVal = selectedCategoria.trim() !== "" ? selectedCategoria.trim() : null;
      const esProveedor = tipo !== "Servicio" && origenStock === "Proveedor";

      const listaNum = parseFloat(precioProveedorLista);
      const hasLista = esProveedor && Number.isFinite(listaNum) && listaNum > 0;
      const recargoNum = esProveedor ? parseFloat(recargoVentaPct) || 0 : 0;
      const gremioNum = esProveedor ? parseFloat(descuentoGremioPct) || 0 : 0;

      const precioGremioFinal = hasLista
        ? calcularPreciosProveedor({
            precioLista: listaNum,
            recargoVentaPct: recargoNum,
            descuentoGremioPct: gremioNum,
          }).precioGremio
        : null;

      const payload: Omit<Inventario, "id" | "created_at"> = {
        nombre: nombre.trim(),
        sku: sku.trim() !== "" ? sku.trim() : undefined,
        tipo,
        categoria: categoriaVal,
        precio_unitario: parseFloat(precioUnitario) || 0,
        stock_actual:
          tipo === "Servicio" || esProveedor
            ? 0
            : parseInt(stockActual, 10) || 0,
        stock_minimo:
          tipo === "Servicio" || esProveedor
            ? 0
            : parseInt(stockMinimo, 10) || 0,
        origen_stock: esProveedor ? "Proveedor" : "Propio",
        proveedor_nombre: esProveedor ? "Persaltum" : null,
        proveedor_url: esProveedor && proveedorUrl.trim() ? proveedorUrl.trim() : null,
        precio_proveedor_lista: hasLista ? listaNum : null,
        recargo_venta_pct: esProveedor ? recargoNum : 0,
        descuento_gremio_pct: esProveedor ? gremioNum : 0,
        precio_gremio: esProveedor ? precioGremioFinal : null,
        stock_proveedor: esProveedor ? stockProveedor : null,
        proveedor_disponible: esProveedor ? proveedorDisponible : true,
        ultima_sincronizacion_at:
          esProveedor && hasLista ? new Date().toISOString() : null,
      };

      const res =
        isEffectiveEdit && editingTarget
          ? await updateItemInventario(editingTarget.id, payload)
          : await createItemInventario(payload);

      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }

      closeModal();
      router.refresh();
    } catch (error) {
      console.error(error);
      setErrorMsg("Ocurrió un error inesperado al guardar el ítem.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {!isEdit ? (
        <button
          onClick={openModal}
          className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl transition-all text-xs sm:text-sm font-semibold shadow-md shadow-cyan-950/20 active:scale-[0.98]"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo Ítem</span>
        </button>
      ) : (
        <button
          onClick={openModal}
          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center p-2 text-slate-400 hover:text-cyan-600 dark:text-zinc-400 dark:hover:text-cyan-400 hover:bg-cyan-500/10 rounded-lg transition-colors"
          title="Editar ítem"
        >
          <Pencil className="w-4 h-4" />
        </button>
      )}

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 dark:bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
            <div className="relative w-full max-w-xl rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/95 p-5 sm:p-7 shadow-2xl backdrop-blur-xl space-y-5 animate-in zoom-in-95 duration-200 max-h-[90dvh] overflow-y-auto">
              {/* Header */}
              <div className="flex items-center justify-between pb-3.5 sm:pb-4 border-b border-slate-200 dark:border-zinc-800">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-600 dark:text-cyan-400">
                    <Package className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                      {isEffectiveEdit
                        ? "Editar Ítem del Catálogo"
                        : "Registrar Nuevo Ítem"}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {isEffectiveEdit
                        ? "Actualiza el precio vigente, enlace de proveedor o stock."
                        : "Equipos en depósito, productos bajo pedido (Persaltum) o servicios."}
                    </p>
                  </div>
                </div>

                <button
                  onClick={closeModal}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800/60 transition-colors"
                  type="button"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {switchedBanner && editingTarget && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs rounded-xl flex items-center gap-2.5 animate-in fade-in">
                  <ArrowRightLeft className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Se cargó el producto existente{" "}
                    <strong>&ldquo;{editingTarget.nombre}&rdquo;</strong>. Modifica su{" "}
                    <strong>Precio Unitario</strong> o enlace y guarda los cambios.
                  </span>
                </div>
              )}

              {errorMsg && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs rounded-xl flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Selector de Origen de Stock (solo productos físicos) */}
                {tipoItem !== "Servicio" && (
                  <div className="p-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setOrigenStock("Propio")}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        origenStock === "Propio"
                          ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-sm"
                          : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200"
                      }`}
                    >
                      <Boxes className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                      <span>Stock Propio (Depósito)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrigenStock("Proveedor")}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        origenStock === "Proveedor"
                          ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-sm"
                          : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200"
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                      <span>Bajo Pedido (Persaltum)</span>
                    </button>
                  </div>
                )}

                {/* Panel de vinculación directa con Persaltum */}
                {tipoItem !== "Servicio" && origenStock === "Proveedor" && (
                  <div className="p-3.5 rounded-xl bg-violet-500/[0.06] dark:bg-violet-950/25 border border-violet-500/25 space-y-2.5 animate-in fade-in duration-150">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-violet-900 dark:text-violet-200 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                        Link del producto en Persaltum
                      </label>
                      {proveedorUrl.trim() && (
                        <a
                          href={proveedorUrl.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:underline inline-flex items-center gap-1"
                        >
                          <span>Abrir ficha</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        value={proveedorUrl}
                        onChange={(e) => {
                          setProveedorUrl(e.target.value);
                          setSyncOkMsg(null);
                        }}
                        placeholder="https://www.persaltumsoluciones.com.ar/productos/..."
                        className="flex-1 min-h-[42px] bg-white dark:bg-zinc-900 border border-violet-500/30 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-zinc-100 placeholder-slate-400 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleTraerDesdeProveedor}
                        disabled={fetchingProveedor || !proveedorUrl.trim()}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all shrink-0 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            fetchingProveedor ? "animate-spin" : ""
                          }`}
                        />
                        <span>
                          {fetchingProveedor ? "Consultando..." : "Traer datos del link"}
                        </span>
                      </button>
                    </div>

                    {syncOkMsg && (
                      <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2 flex-wrap">
                        <span>{syncOkMsg}</span>
                        {precioTransferenciaRef && (
                          <span className="font-mono text-[10px] opacity-90">
                            Transf. web: {formatARS(precioTransferenciaRef)}
                          </span>
                        )}
                      </div>
                    )}

                    {stockProveedor !== null && (
                      <div className="flex items-center justify-between text-[11px] pt-0.5">
                        <span className="text-slate-600 dark:text-zinc-400">
                          Stock en Persaltum:
                        </span>
                        <span
                          className={`font-mono font-bold px-2 py-0.5 rounded-md ${
                            proveedorDisponible && stockProveedor > 0
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20"
                              : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20"
                          }`}
                        >
                          {proveedorDisponible && stockProveedor > 0
                            ? `${stockProveedor} u. disponibles`
                            : "Sin stock en web (0 u.)"}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                    Nombre del Ítem o Servicio *
                  </label>
                  <input
                    type="text"
                    name="nombre"
                    value={nombre}
                    onChange={(e) => {
                      setNombre(e.target.value);
                      setConfirmarVarianteDistinta(false);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    required
                    placeholder="Ej: Router MikroTik hEX S / Cable UTP Cat6 / Instalación"
                    className={`w-full min-h-[44px] bg-slate-50 dark:bg-zinc-950 border rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:ring-1 transition-all ${
                      analisisDuplicados.duplicadoExactoNombre
                        ? "border-rose-500/60 focus:border-rose-500 focus:ring-rose-500"
                        : "border-slate-200 dark:border-zinc-800 focus:border-cyan-500 focus:ring-cyan-500"
                    }`}
                  />

                  {/* BLOQUEO EXACTO: Nombre o SKU ya registrado */}
                  {itemChoqueExacto && (
                    <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 space-y-2.5 text-xs animate-in fade-in duration-150">
                      <div className="flex items-start gap-2 text-rose-700 dark:text-rose-300">
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                        <div className="space-y-0.5">
                          <p className="font-bold">
                            {analisisDuplicados.duplicadoExactoNombre
                              ? "Este producto ya existe en el catálogo"
                              : "Este código SKU ya pertenece a otro producto"}
                          </p>
                          <p className="text-[11px] text-rose-700/90 dark:text-rose-300/90">
                            <strong>{itemChoqueExacto.nombre}</strong> — Precio actual:{" "}
                            <span className="font-mono font-bold">
                              {formatARS(itemChoqueExacto.precio_unitario)}
                            </span>
                            {itemChoqueExacto.tipo !== "Servicio" &&
                              itemChoqueExacto.origen_stock !== "Proveedor" && (
                                <span>
                                  {" "}
                                  • Stock: {itemChoqueExacto.stock_actual ?? 0} u.
                                </span>
                              )}
                          </p>
                        </div>
                      </div>

                      {!isEdit && (
                        <button
                          type="button"
                          onClick={() => cargarItemParaEdicion(itemChoqueExacto)}
                          className="w-full min-h-[38px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>
                            Editar este producto (vincular link o actualizar precio)
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* ALERTA EN VIVO: Productos muy similares ya cargados */}
                  {!isEffectiveEdit &&
                    !itemChoqueExacto &&
                    analisisDuplicados.similares.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-amber-500/[0.08] dark:bg-amber-950/30 border border-amber-500/25 space-y-2.5 text-xs animate-in fade-in duration-150">
                        <div className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                          <div>
                            <p className="font-bold">
                              ¿Buscabas actualizar un producto que ya está en el catálogo?
                            </p>
                            <p className="text-[11px] text-amber-700/90 dark:text-amber-300/80">
                              Para evitar duplicados, puedes abrir el existente y vincularle el link o cambiarle el precio:
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          {analisisDuplicados.similares.map(({ item }) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white/80 dark:bg-zinc-900/80 border border-amber-500/20"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-slate-900 dark:text-zinc-100 text-[11px] truncate">
                                  {item.nombre}
                                </p>
                                <p className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                                  Precio actual:{" "}
                                  <strong className="text-cyan-600 dark:text-cyan-400">
                                    {formatARS(item.precio_unitario)}
                                  </strong>
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => cargarItemParaEdicion(item)}
                                className="shrink-0 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                Actualizar precio
                              </button>
                            </div>
                          ))}
                        </div>

                        {analisisDuplicados.similares.some((s) => s.altaSimilitud) && (
                          <label className="flex items-center gap-2 pt-1 cursor-pointer text-[11px] text-amber-800 dark:text-amber-200 font-medium">
                            <input
                              type="checkbox"
                              checked={confirmarVarianteDistinta}
                              onChange={(e) => {
                                setConfirmarVarianteDistinta(e.target.checked);
                                if (e.target.checked && errorMsg) setErrorMsg(null);
                              }}
                              className="w-4 h-4 rounded border-amber-500/40 bg-white dark:bg-zinc-900 text-cyan-600 focus:ring-cyan-500"
                            />
                            <span>
                              Confirmo que es un modelo/variante diferente y no una actualización de precio
                            </span>
                          </label>
                        )}
                      </div>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <Barcode className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                      SKU / Código Interno
                    </label>
                    <input
                      type="text"
                      name="sku"
                      value={sku}
                      onChange={(e) => {
                        setSku(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="Ej: RT-MIK-HEX"
                      className={`w-full min-h-[44px] bg-slate-50 dark:bg-zinc-950 border rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:ring-1 transition-all font-mono ${
                        analisisDuplicados.duplicadoExactoSku
                          ? "border-rose-500/60 focus:border-rose-500 focus:ring-rose-500"
                          : "border-slate-200 dark:border-zinc-800 focus:border-cyan-500 focus:ring-cyan-500"
                      }`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                      Tipo de Ítem *
                    </label>
                    <select
                      name="tipo"
                      value={tipoItem}
                      onChange={(e) => setTipoItem(e.target.value)}
                      required
                      className="w-full min-h-[44px] bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-all cursor-pointer [color-scheme:light] dark:[color-scheme:dark]"
                    >
                      <option value="Fijo">
                        Fijo (Equipamiento: Routers, Switches, DVR)
                      </option>
                      <option value="Consumible">
                        Consumible (Cables, Fichas, Insumos)
                      </option>
                      <option value="Servicio">
                        Servicio (Mano de Obra, Mantenimiento)
                      </option>
                    </select>
                  </div>
                </div>

                {/* Subcategoría / Categoría */}
                <div className="space-y-1.5 p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950/60 border border-slate-200 dark:border-zinc-800/80">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <FolderTree className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                      {tipoItem === "Servicio"
                        ? "Categoría de Servicio"
                        : "Subcategoría de Producto"}
                    </label>
                    {!showNewCatInput && (
                      <div className="flex items-center gap-3">
                        <GestionarCategoriasModal
                          categorias={categoriasCombinadas}
                          triggerButton={
                            <span className="text-xs text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 flex items-center gap-1 font-medium cursor-pointer">
                              <Settings className="w-3 h-3 text-slate-400" />
                              Gestionar
                            </span>
                          }
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewCatInput(true)}
                          className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline flex items-center gap-1 font-medium"
                        >
                          <Plus className="w-3 h-3" />
                          Nueva
                        </button>
                      </div>
                    )}
                  </div>

                  {showNewCatInput ? (
                    <div className="flex items-center gap-2 pt-1 animate-in fade-in duration-150">
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="Nombre de nueva categoría..."
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleCreateNewCategory();
                          }
                        }}
                        className="flex-1 min-h-[38px] bg-white dark:bg-zinc-900 border border-cyan-500/50 rounded-lg px-3 py-1.5 text-base sm:text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                      />
                      <button
                        type="button"
                        onClick={handleCreateNewCategory}
                        disabled={creatingCat || !newCatName.trim()}
                        className="min-h-[38px] px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-sm transition-all"
                      >
                        {creatingCat ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Check className="w-3 h-3" />
                        )}
                        <span>Guardar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewCatInput(false);
                          setNewCatName("");
                        }}
                        className="min-h-[38px] px-3 py-1.5 text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 text-xs font-medium"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <select
                      name="categoria"
                      value={selectedCategoria}
                      onChange={(e) => setSelectedCategoria(e.target.value)}
                      className="w-full min-h-[44px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2 text-base sm:text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-all cursor-pointer [color-scheme:light] dark:[color-scheme:dark]"
                    >
                      <option value="">
                        {tipoItem === "Servicio"
                          ? "-- Sin categoría (Servicio General) --"
                          : "-- Sin subcategoría (Producto General) --"}
                      </option>
                      {categoriasFiltradas.map((cat) => (
                        <option key={cat.id} value={cat.nombre}>
                          {cat.nombre}
                        </option>
                      ))}
                      {selectedCategoria &&
                        !categoriasFiltradas.some(
                          (c) => c.nombre === selectedCategoria
                        ) && (
                          <option value={selectedCategoria}>
                            {selectedCategoria}
                          </option>
                        )}
                    </select>
                  )}
                </div>

                {/* Calculadora de Precios Proveedor (Web + Recargo + Gremio) */}
                {tipoItem !== "Servicio" && origenStock === "Proveedor" && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950/70 border border-slate-200 dark:border-zinc-800 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 block">
                          Precio Web Persaltum
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-semibold">
                            $
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={precioProveedorLista}
                            onChange={(e) => {
                              setPrecioProveedorLista(e.target.value);
                              recalcularPrecioVentaDesdeWeb(
                                e.target.value,
                                recargoVentaPct
                              );
                            }}
                            placeholder="0.00"
                            className="w-full min-h-[42px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl pl-7 pr-2.5 py-2 text-base sm:text-xs font-mono font-semibold text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 block">
                          Recargo s/ web (opc.)
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="500"
                            value={recargoVentaPct}
                            onChange={(e) => {
                              setRecargoVentaPct(e.target.value);
                              recalcularPrecioVentaDesdeWeb(
                                precioProveedorLista,
                                e.target.value
                              );
                            }}
                            placeholder="0"
                            className="w-full min-h-[42px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl px-3 pr-7 py-2 text-base sm:text-xs font-mono font-semibold text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-cyan-500"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-bold">
                            %
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 block">
                          Descuento Gremio
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="99"
                            value={descuentoGremioPct}
                            onChange={(e) => setDescuentoGremioPct(e.target.value)}
                            placeholder="0"
                            className="w-full min-h-[42px] bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl px-3 pr-7 py-2 text-base sm:text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300 focus:outline-none focus:border-emerald-500"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-bold">
                            %
                          </span>
                        </div>
                      </div>
                    </div>

                    {calculoProveedor && (
                      <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-slate-200/70 dark:border-zinc-800/80 text-[11px]">
                        <div>
                          <span className="text-slate-500 dark:text-zinc-400">
                            Costo Gremio UPGRADE:{" "}
                          </span>
                          <strong className="font-mono text-slate-800 dark:text-zinc-100">
                            {formatARS(calculoProveedor.precioGremio)}
                          </strong>
                        </div>
                        <div className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold font-mono">
                          <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Margen est.: +{formatARS(
                              Math.round(
                                ((parseFloat(precioUnitario) ||
                                  calculoProveedor.precioVentaCliente) -
                                  calculoProveedor.precioGremio) *
                                  100
                              ) / 100
                            )}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <DollarSign className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                      {tipoItem !== "Servicio" && origenStock === "Proveedor"
                        ? "Precio Unitario para Presupuestos ($) *"
                        : "Precio Unitario ($) *"}
                    </span>
                    {tipoItem !== "Servicio" &&
                      origenStock === "Proveedor" &&
                      Number(recargoVentaPct) > 0 && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20">
                          Web +{recargoVentaPct}% incluido
                        </span>
                      )}
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 text-sm font-semibold">
                      $
                    </span>
                    <input
                      ref={precioInputRef}
                      type="number"
                      step="0.01"
                      min="0"
                      name="precio_unitario"
                      value={precioUnitario}
                      onChange={(e) => setPrecioUnitario(e.target.value)}
                      required
                      placeholder="0.00"
                      className="w-full min-h-[44px] bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl pl-8 pr-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-all font-mono font-semibold"
                    />
                  </div>
                </div>

                {tipoItem !== "Servicio" && origenStock === "Propio" ? (
                  <div className="space-y-4 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                          <Boxes className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                          Stock Actual
                        </label>
                        <input
                          type="number"
                          name="stock_actual"
                          value={stockActual}
                          onChange={(e) => setStockActual(e.target.value)}
                          min="0"
                          className="w-full min-h-[44px] bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-all font-mono"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                          <ShieldAlert className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                          Stock Mínimo (Alerta)
                        </label>
                        <input
                          type="number"
                          name="stock_minimo"
                          value={stockMinimo}
                          onChange={(e) => setStockMinimo(e.target.value)}
                          min="0"
                          className="w-full min-h-[44px] bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-all font-mono"
                        />
                      </div>
                    </div>

                    {tipoItem === "Consumible" && (
                      <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300/90 text-xs">
                        <Info className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          <strong>Ítem Consumible:</strong> La cantidad exacta se ajusta
                          al finalizar la obra (ej. metros reales de cable UTP) sin trabar el
                          presupuesto inicial.
                        </span>
                      </div>
                    )}
                  </div>
                ) : tipoItem !== "Servicio" && origenStock === "Proveedor" ? (
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-800 dark:text-violet-200 text-xs">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-violet-600 dark:text-violet-400" />
                    <span>
                      <strong>Producto Bajo Pedido:</strong> No ocupa stock físico en depósito, no genera alertas de stock crítico ni queda negativo al liquidar la obra.
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-700 dark:text-cyan-300/90 text-xs">
                    <Info className="w-4 h-4 shrink-0" />
                    <span>
                      Los <strong>Servicios</strong> no requieren control de inventario
                      físico ni stock mínimo.
                    </span>
                  </div>
                )}

                {/* Botones */}
                <div className="pt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end border-t border-slate-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="min-h-[44px] flex items-center justify-center px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition-colors rounded-xl border border-slate-200 dark:border-zinc-800 sm:border-0"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={loading || Boolean(itemChoqueExacto)}
                    className="min-h-[44px] flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-md shadow-cyan-950/20 active:scale-[0.98] transition-all"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {isEffectiveEdit ? "Guardar Cambios" : "Guardar en Catálogo"}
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
