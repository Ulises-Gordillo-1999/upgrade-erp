"use client";

import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  ChevronsUpDown,
  Check,
  X,
  Sparkles,
  FolderTree,
  Boxes,
  ChevronDown,
  ChevronUp,
  Package,
} from "lucide-react";
import { Inventario } from "@/types/database";
import {
  clasificarCandidatosUnificacion,
  CandidatoRelacionalUnificacion,
} from "@/utils/inventarioDuplicados";

interface OrigenUnificacionInfo {
  id: string;
  nombre: string;
  categoria?: string | null;
  precio_unitario: number;
}

interface Props {
  origen: OrigenUnificacionInfo;
  candidatos: Inventario[];
  value: string;
  onChange: (destinoId: string) => void;
  disabled?: boolean;
}

interface DropdownPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxListHeight: number;
}

export function InventarioUnificarCombobox({
  origen,
  candidatos,
  value,
  onChange,
  disabled = false,
}: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [mostrarOtros, setMostrarOtros] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [position, setPosition] = useState<DropdownPosition | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const formatARS = (val: number) =>
    new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: "ARS",
    }).format(val);

  // Clasificación relacional completa (sin filtro de texto) para conocer el metadato del seleccionado
  const clasificacionBase = useMemo(
    () => clasificarCandidatosUnificacion(origen, candidatos, ""),
    [origen, candidatos]
  );

  const mapaMetaPorId = useMemo(() => {
    const map = new Map<string, CandidatoRelacionalUnificacion<Inventario>>();
    [
      ...clasificacionBase.recomendados,
      ...clasificacionBase.mismaCategoria,
      ...clasificacionBase.otros,
    ].forEach((entry) => map.set(entry.item.id, entry));
    return map;
  }, [clasificacionBase]);

  const selectedEntry = value ? mapaMetaPorId.get(value) || null : null;

  // Clasificación filtrada por búsqueda multi-palabra
  const clasificacionFiltrada = useMemo(
    () => clasificarCandidatosUnificacion(origen, candidatos, search),
    [origen, candidatos, search]
  );

  const hayBusquedaActiva = search.trim().length > 0;
  const sinRelacionados =
    clasificacionFiltrada.recomendados.length === 0 &&
    clasificacionFiltrada.mismaCategoria.length === 0;

  // Mostrar "otros" solo si el usuario busca por texto, expandió manualmente, o no hay ningún relacionado
  const verGrupoOtros = hayBusquedaActiva || mostrarOtros || sinRelacionados;

  const itemsNavegables = useMemo(() => {
    const list: CandidatoRelacionalUnificacion<Inventario>[] = [
      ...clasificacionFiltrada.recomendados,
      ...clasificacionFiltrada.mismaCategoria,
    ];
    if (verGrupoOtros) {
      list.push(...clasificacionFiltrada.otros);
    }
    return list;
  }, [clasificacionFiltrada, verGrupoOtros]);

  const updatePosition = useCallback(() => {
    if (!containerRef.current || typeof window === "undefined") return;
    const rect = containerRef.current.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const margin = 12;
    const headerAllowance = 96;
    const spaceBelow = viewportH - rect.bottom - margin;
    const spaceAbove = rect.top - margin;

    const desiredWidth = Math.min(Math.max(rect.width, 320), viewportW - margin * 2);
    const clampedLeft = Math.max(
      margin,
      Math.min(rect.left, viewportW - desiredWidth - margin)
    );

    if (spaceBelow >= 250 || spaceBelow >= spaceAbove) {
      setPosition({
        top: rect.bottom + 6,
        left: clampedLeft,
        width: desiredWidth,
        maxListHeight: Math.min(320, Math.max(150, spaceBelow - headerAllowance)),
      });
    } else {
      setPosition({
        bottom: viewportH - rect.top + 6,
        left: clampedLeft,
        width: desiredWidth,
        maxListHeight: Math.min(320, Math.max(150, spaceAbove - headerAllowance)),
      });
    }
  }, []);

  const closeDropdown = useCallback(() => {
    setIsOpen(false);
    setSearch("");
  }, []);

  const toggleDropdown = () => {
    if (disabled) return;
    if (isOpen) {
      closeDropdown();
    } else {
      setSearch("");
      setMostrarOtros(false);
      setActiveIndex(0);
      updatePosition();
      setIsOpen(true);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleReposition = () => updatePosition();
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        !containerRef.current?.contains(target) &&
        !dropdownRef.current?.contains(target)
      ) {
        closeDropdown();
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeDropdown();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, closeDropdown]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);
    return () => clearTimeout(timer);
  }, [isOpen]);

  const handleSelect = (id: string) => {
    onChange(id);
    closeDropdown();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeDropdown();
      return;
    }
    if (itemsNavegables.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % itemsNavegables.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev <= 0 ? itemsNavegables.length - 1 : prev - 1
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = itemsNavegables[activeIndex] || itemsNavegables[0];
      if (target) {
        handleSelect(target.item.id);
      }
    }
  };

  const renderOptionRow = (
    entry: CandidatoRelacionalUnificacion<Inventario>,
    flatIdx: number
  ) => {
    const { item, porcentajeSimilitud, diferenciaPrecio } = entry;
    const isSelected = item.id === value;
    const isFocused = flatIdx === activeIndex;
    const esServicio = item.tipo === "Servicio";

    return (
      <button
        key={item.id}
        type="button"
        onMouseEnter={() => setActiveIndex(flatIdx)}
        onClick={() => handleSelect(item.id)}
        className={`w-full px-3 py-2.5 rounded-xl text-left flex items-start justify-between gap-2.5 transition-all cursor-pointer border ${
          isSelected
            ? "bg-cyan-500/15 border-cyan-500/40 text-slate-900 dark:text-white shadow-sm"
            : isFocused
            ? "bg-slate-100 dark:bg-zinc-800/90 border-slate-200 dark:border-zinc-700 text-slate-900 dark:text-zinc-100"
            : "hover:bg-slate-50 dark:hover:bg-zinc-900/70 border-transparent text-slate-800 dark:text-zinc-200"
        }`}
      >
        <div className="min-w-0 flex-1 space-y-1">
          {/* Nombre completo + Badge de similitud */}
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold leading-snug text-slate-900 dark:text-zinc-100 break-words">
              {item.nombre}
            </span>
            {porcentajeSimilitud >= 45 && (
              <span
                className={`shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-bold font-mono border ${
                  porcentajeSimilitud >= 80
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                    : "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/25"
                }`}
              >
                {porcentajeSimilitud}% similar
              </span>
            )}
          </div>

          {/* Metadatos comparativos: Precio, Diferencia vs Duplicado, Stock y Categoría */}
          <div className="flex items-center gap-2 flex-wrap text-[11px]">
            <span className="font-mono font-extrabold text-cyan-700 dark:text-cyan-400">
              {formatARS(item.precio_unitario)}
            </span>

            {origen.precio_unitario > 0 && Math.abs(diferenciaPrecio) >= 1 && (
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                  diferenciaPrecio > 0
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                }`}
              >
                {diferenciaPrecio > 0 ? "+" : ""}
                {formatARS(diferenciaPrecio)} vs actual
              </span>
            )}

            {!esServicio && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 dark:text-zinc-300 bg-slate-200/70 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                <Boxes className="w-2.5 h-2.5 opacity-70" />
                Stock: {item.stock_actual ?? 0} u.
              </span>
            )}

            {item.categoria && (
              <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-zinc-400 truncate max-w-[170px]">
                <FolderTree className="w-2.5 h-2.5 opacity-60 shrink-0" />
                <span className="truncate">{item.categoria}</span>
              </span>
            )}

            {item.sku && (
              <span className="font-mono text-[10px] text-slate-400 dark:text-zinc-500">
                #{item.sku}
              </span>
            )}
          </div>
        </div>

        {isSelected && (
          <Check className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
        )}
      </button>
    );
  };

  // Offsets de navegación por teclado (sin mutar variables durante el render)
  const offsetMismaCategoria = clasificacionFiltrada.recomendados.length;
  const offsetOtros =
    clasificacionFiltrada.recomendados.length +
    clasificacionFiltrada.mismaCategoria.length;

  const dropdownPortal =
    isOpen && typeof document !== "undefined" && position
      ? createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: "fixed",
              top: position.top !== undefined ? `${position.top}px` : undefined,
              bottom:
                position.bottom !== undefined ? `${position.bottom}px` : undefined,
              left: `${position.left}px`,
              width: `${position.width}px`,
            }}
            className="z-[9999] rounded-2xl border border-slate-200 dark:border-zinc-700/90 bg-white dark:bg-[#0c101b] shadow-2xl shadow-black/60 backdrop-blur-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Buscador relacional multi-palabra */}
            <div className="p-2.5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/80 space-y-1.5">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 absolute left-3 text-slate-400 dark:text-zinc-500 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Buscar por palabras sueltas (ej: combo h3c, fuente 3a)..."
                  className="w-full bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl pl-9 pr-8 py-2 text-base sm:text-xs text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-all"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setActiveIndex(0);
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300"
                    title="Limpiar búsqueda"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between px-1 text-[10px] text-slate-500 dark:text-zinc-400">
                <span>
                  {clasificacionFiltrada.recomendados.length > 0 ? (
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {clasificacionFiltrada.recomendados.length}{" "}
                      {clasificacionFiltrada.recomendados.length === 1
                        ? "coincidencia directa"
                        : "coincidencias directas"}
                    </strong>
                  ) : (
                    <span>Ordenado por relación con este producto</span>
                  )}
                </span>
                {!hayBusquedaActiva && clasificacionFiltrada.otros.length > 0 && !verGrupoOtros && (
                  <span>
                    Ocultando {clasificacionFiltrada.otros.length} de otros rubros
                  </span>
                )}
              </div>
            </div>

            {/* Lista agrupada por relevancia relacional */}
            <div
              style={{ maxHeight: `${position.maxListHeight}px` }}
              className="overflow-y-auto p-1.5 space-y-2"
            >
              {clasificacionFiltrada.totalCoincidencias === 0 ? (
                <div className="py-6 px-4 text-center space-y-1">
                  <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    No se encontraron productos
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-500">
                    Prueba con menos palabras o verifica el nombre para &ldquo;{search}&rdquo;.
                  </p>
                </div>
              ) : (
                <>
                  {/* GRUPO 1: Coincidencias Recomendadas */}
                  {clasificacionFiltrada.recomendados.length > 0 && (
                    <div className="space-y-1">
                      <div className="px-2.5 pt-1 pb-0.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        <Sparkles className="w-3 h-3 shrink-0" />
                        <span>
                          Coincidencias recomendadas (
                          {clasificacionFiltrada.recomendados.length})
                        </span>
                      </div>
                      {clasificacionFiltrada.recomendados.map((entry, idx) =>
                        renderOptionRow(entry, idx)
                      )}
                    </div>
                  )}

                  {/* GRUPO 2: Misma Categoría */}
                  {clasificacionFiltrada.mismaCategoria.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <div className="px-2.5 pt-1 pb-0.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                        <FolderTree className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          Misma categoría: {origen.categoria} (
                          {clasificacionFiltrada.mismaCategoria.length})
                        </span>
                      </div>
                      {clasificacionFiltrada.mismaCategoria.map((entry, idx) =>
                        renderOptionRow(entry, offsetMismaCategoria + idx)
                      )}
                    </div>
                  )}

                  {/* GRUPO 3: Otras Categorías (colapsadas por defecto para eliminar ruido) */}
                  {clasificacionFiltrada.otros.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-slate-100 dark:border-zinc-800/80">
                      {!hayBusquedaActiva && !sinRelacionados && (
                        <button
                          type="button"
                          onClick={() => setMostrarOtros((prev) => !prev)}
                          className="w-full px-2.5 py-2 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-900 flex items-center justify-between transition-colors cursor-pointer"
                        >
                          <span>
                            {mostrarOtros
                              ? "Ocultar productos de otras categorías"
                              : `Mostrar otras categorías (${clasificacionFiltrada.otros.length} productos no relacionados)`}
                          </span>
                          {mostrarOtros ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}

                      {verGrupoOtros && (
                        <>
                          {(hayBusquedaActiva || sinRelacionados) && (
                            <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                              Otras categorías ({clasificacionFiltrada.otros.length})
                            </div>
                          )}
                          {clasificacionFiltrada.otros.map((entry, idx) =>
                            renderOptionRow(entry, offsetOtros + idx)
                          )}
                        </>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={toggleDropdown}
        aria-expanded={isOpen}
        className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
          isOpen
            ? "border-cyan-500 ring-2 ring-cyan-500/20 bg-white dark:bg-zinc-950"
            : "border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-cyan-500/60 dark:hover:border-zinc-600"
        } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        {selectedEntry ? (
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-zinc-100 leading-snug line-clamp-2">
                {selectedEntry.item.nombre}
              </span>
              {selectedEntry.porcentajeSimilitud >= 45 && (
                <span
                  className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold font-mono border ${
                    selectedEntry.porcentajeSimilitud >= 80
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                      : "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/25"
                  }`}
                >
                  {selectedEntry.porcentajeSimilitud}% similar
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap text-[11px]">
              <span className="font-mono font-bold text-cyan-700 dark:text-cyan-400">
                {formatARS(selectedEntry.item.precio_unitario)}
              </span>
              {selectedEntry.item.tipo !== "Servicio" && (
                <span className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                  • Stock: {selectedEntry.item.stock_actual ?? 0} u.
                </span>
              )}
              {selectedEntry.item.categoria && (
                <span className="text-[10px] text-slate-400 dark:text-zinc-500 truncate">
                  • {selectedEntry.item.categoria}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-slate-500 dark:text-zinc-400 text-xs">
            <Package className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span>Buscar y seleccionar producto a conservar...</span>
          </div>
        )}

        <ChevronsUpDown className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0" />
      </button>

      {dropdownPortal}
    </div>
  );
}
