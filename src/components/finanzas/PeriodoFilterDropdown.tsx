"use client";

import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Calendar,
  History,
  Clock,
} from "lucide-react";
import { getArgentinaParts } from "@/utils/date";

const MESES_NOMBRES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const MESES_CORTOS = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

interface Props {
  value: string;
  onChange: (newPeriodo: string) => void;
  fechaDesde: string;
  fechaHasta: string;
  onChangeFechas: (desde: string, hasta: string) => void;
  fechasTransacciones?: (string | undefined)[];
}

interface PopoverPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function PeriodoFilterDropdown({
  value,
  onChange,
  fechaDesde,
  fechaHasta,
  onChangeFechas,
  fechasTransacciones = [],
}: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<PopoverPosition | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const nowParts = useMemo(() => getArgentinaParts(new Date()), []);
  const [pickerYear, setPickerYear] = useState<number>(nowParts.year);

  // Detectar qué meses tienen movimientos registrados para mostrar indicador visual
  const mesesConMovimientos = useMemo(() => {
    const set = new Set<string>();
    fechasTransacciones.forEach((f) => {
      if (!f) return;
      const d = new Date(f);
      if (isNaN(d.getTime())) return;
      const parts = getArgentinaParts(d);
      const key = `${parts.year}-${String(parts.month).padStart(2, "0")}`;
      set.add(key);
    });
    return set;
  }, [fechasTransacciones]);

  // Calcular coordenadas del popover anclado al botón con ajuste automático de bordes del viewport
  const updatePosition = useCallback(() => {
    if (!containerRef.current || typeof window === "undefined") return;
    const rect = containerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 12;

    const desiredWidth = Math.min(viewportW < 640 ? 330 : 356, viewportW - margin * 2);
    let left = rect.left;
    if (left + desiredWidth > viewportW - margin) {
      left = Math.max(margin, viewportW - desiredWidth - margin);
    }
    if (left < margin) {
      left = margin;
    }

    const spaceBelow = viewportH - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const estimatedHeight = 430;

    if (spaceBelow >= estimatedHeight || spaceBelow >= spaceAbove) {
      setPosition({
        top: rect.bottom + 8,
        left,
        width: desiredWidth,
        maxHeight: Math.max(220, spaceBelow - 8),
      });
    } else {
      setPosition({
        bottom: viewportH - rect.top + 8,
        left,
        width: desiredWidth,
        maxHeight: Math.max(220, spaceAbove - 8),
      });
    }
  }, []);

  // Recalcular posición al abrir, redimensionar o hacer scroll en contenedores
  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleScrollOrResize = () => updatePosition();
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);

    return () => {
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [isOpen, updatePosition]);

  // Cerrar al hacer clic fuera (evaluando tanto el disparador como el portal) o al pulsar Escape
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      const inTrigger = containerRef.current?.contains(target);
      const inPopover = popoverRef.current?.contains(target);
      if (!inTrigger && !inPopover) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  // Obtener el año y mes actualmente enfocado (si es este_mes, mes_anterior o mes:YYYY-MM)
  const currentMonthYear = useMemo(() => {
    if (value === "este_mes") {
      return { year: nowParts.year, month: nowParts.month };
    }
    if (value === "mes_anterior") {
      const m = nowParts.month === 1 ? 12 : nowParts.month - 1;
      const y = nowParts.month === 1 ? nowParts.year - 1 : nowParts.year;
      return { year: y, month: m };
    }
    if (value.startsWith("mes:")) {
      const [yStr, mStr] = value.replace("mes:", "").split("-");
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10);
      if (!isNaN(y) && !isNaN(m)) {
        return { year: y, month: m };
      }
    }
    return null;
  }, [value, nowParts]);

  // Navegar mes a mes con las flechas ◀ ▶
  const stepMonth = (delta: number) => {
    const base = currentMonthYear || { year: nowParts.year, month: nowParts.month };
    let newMonth = base.month + delta;
    let newYear = base.year;

    if (newMonth < 1) {
      newMonth = 12;
      newYear -= 1;
    } else if (newMonth > 12) {
      newMonth = 1;
      newYear += 1;
    }

    setPickerYear(newYear);

    if (newYear === nowParts.year && newMonth === nowParts.month) {
      onChange("este_mes");
    } else {
      const prevM = nowParts.month === 1 ? 12 : nowParts.month - 1;
      const prevY = nowParts.month === 1 ? nowParts.year - 1 : nowParts.year;
      if (newYear === prevY && newMonth === prevM) {
        onChange("mes_anterior");
      } else {
        onChange(`mes:${newYear}-${String(newMonth).padStart(2, "0")}`);
      }
    }
  };

  const selectSpecificMonth = (year: number, month: number) => {
    if (year === nowParts.year && month === nowParts.month) {
      onChange("este_mes");
    } else {
      const prevM = nowParts.month === 1 ? 12 : nowParts.month - 1;
      const prevY = nowParts.month === 1 ? nowParts.year - 1 : nowParts.year;
      if (year === prevY && month === prevM) {
        onChange("mes_anterior");
      } else {
        onChange(`mes:${year}-${String(month).padStart(2, "0")}`);
      }
    }
    setIsOpen(false);
  };

  // Etiqueta legible del botón principal
  const displayLabel = useMemo(() => {
    const mesActualNombre = MESES_CORTOS[nowParts.month - 1];
    const prevM = nowParts.month === 1 ? 12 : nowParts.month - 1;
    const mesAnteriorNombre = MESES_CORTOS[prevM - 1];

    switch (value) {
      case "hoy":
        return "Hoy";
      case "ultimos_7":
        return "Últimos 7 días";
      case "este_mes":
        return `Este Mes (${mesActualNombre} ${nowParts.year})`;
      case "mes_anterior":
        return `Mes Anterior (${mesAnteriorNombre})`;
      case "ultimos_30":
        return "Últimos 30 días";
      case "ultimos_90":
        return "Últimos 90 días";
      case "este_ano":
        return `Este Año (${nowParts.year})`;
      case "todos":
        return "Todo el Histórico";
      case "personalizado":
        if (fechaDesde && fechaHasta) {
          return `${fechaDesde.split("-").reverse().slice(0, 2).join("/")} al ${fechaHasta.split("-").reverse().slice(0, 2).join("/")}`;
        }
        return "Rango Personalizado";
      default:
        if (value.startsWith("mes:")) {
          const [yStr, mStr] = value.replace("mes:", "").split("-");
          const m = parseInt(mStr, 10);
          if (!isNaN(m) && m >= 1 && m <= 12) {
            return `${MESES_NOMBRES[m - 1]} ${yStr}`;
          }
        }
        return "Este Mes";
    }
  }, [value, nowParts, fechaDesde, fechaHasta]);

  const quickPresets = [
    { id: "hoy", label: "Hoy" },
    { id: "ultimos_7", label: "Últimos 7 días" },
    {
      id: "este_mes",
      label: `Este Mes (${MESES_CORTOS[nowParts.month - 1]})`,
    },
    {
      id: "mes_anterior",
      label: `Mes Anterior (${MESES_CORTOS[(nowParts.month === 1 ? 12 : nowParts.month - 1) - 1]})`,
    },
    { id: "ultimos_30", label: "Últimos 30 días" },
    { id: "ultimos_90", label: "Últimos 90 días" },
    { id: "este_ano", label: `Este Año (${nowParts.year})` },
    { id: "todos", label: "Todo el Histórico" },
  ];

  const popoverPanel =
    isOpen && typeof document !== "undefined" && position
      ? createPortal(
          <div
            ref={popoverRef}
            data-testid="periodo-dropdown-panel"
            style={{
              position: "fixed",
              top: position.top !== undefined ? `${position.top}px` : undefined,
              bottom: position.bottom !== undefined ? `${position.bottom}px` : undefined,
              left: `${position.left}px`,
              width: `${position.width}px`,
              maxHeight: `${position.maxHeight}px`,
            }}
            className="z-[9999] overflow-y-auto rounded-2xl border border-slate-200 dark:border-zinc-700/90 bg-white dark:bg-[#0c101b]/98 shadow-2xl shadow-black/50 backdrop-blur-xl p-3.5 space-y-3.5 animate-in fade-in zoom-in-95 duration-150"
          >
            {/* 1. Accesos Rápidos en Grilla 2 Columnas */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 flex items-center gap-1 px-1">
                <Clock className="w-3 h-3 text-cyan-500" />
                Períodos Rápidos
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {quickPresets.map((preset) => {
                  const isSelected = value === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onChange(preset.id);
                        setIsOpen(false);
                      }}
                      className={`px-2.5 py-2 rounded-xl text-left text-xs font-medium flex items-center justify-between gap-1.5 transition-all cursor-pointer border ${
                        isSelected
                          ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-700 dark:text-cyan-300 font-bold shadow-sm"
                          : "bg-slate-50/70 dark:bg-zinc-900/70 border-slate-200/60 dark:border-zinc-800/80 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <span className="truncate">{preset.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-cyan-500 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Selector Directo por Mes y Año */}
            <div className="pt-2.5 border-t border-slate-200 dark:border-zinc-800/80 space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-emerald-500" />
                  Elegir Mes Contable
                </span>
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-zinc-900 rounded-lg px-1.5 py-0.5 border border-slate-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y - 1)}
                    className="p-0.5 text-slate-500 hover:text-cyan-500 cursor-pointer"
                    aria-label="Año anterior"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-mono font-bold text-slate-800 dark:text-zinc-200 px-1">
                    {pickerYear}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y + 1)}
                    className="p-0.5 text-slate-500 hover:text-cyan-500 cursor-pointer"
                    aria-label="Año siguiente"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {MESES_CORTOS.map((mesLabel, idx) => {
                  const monthNum = idx + 1;
                  const key = `${pickerYear}-${String(monthNum).padStart(2, "0")}`;
                  const hasTx = mesesConMovimientos.has(key);
                  const isActiveMonth =
                    currentMonthYear?.year === pickerYear &&
                    currentMonthYear?.month === monthNum;

                  return (
                    <button
                      key={mesLabel}
                      type="button"
                      onClick={() => selectSpecificMonth(pickerYear, monthNum)}
                      className={`relative py-1.5 px-2 rounded-lg text-xs font-medium transition-all cursor-pointer border flex flex-col items-center justify-center ${
                        isActiveMonth
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-bold"
                          : "bg-slate-50/50 dark:bg-zinc-900/50 border-slate-200/50 dark:border-zinc-800/60 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <span>{mesLabel}</span>
                      {hasTx && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                            isActiveMonth ? "bg-emerald-400" : "bg-cyan-500"
                          }`}
                          title="Mes con movimientos registrados"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Rango de Fechas Personalizado */}
            <div className="pt-2.5 border-t border-slate-200 dark:border-zinc-800/80 space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 flex items-center gap-1 px-1">
                <History className="w-3 h-3 text-amber-500" />
                Rango Personalizado
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400 dark:text-zinc-500 block mb-0.5">
                    Desde:
                  </label>
                  <input
                    type="date"
                    value={fechaDesde}
                    onChange={(e) => {
                      onChangeFechas(e.target.value, fechaHasta);
                      onChange("personalizado");
                    }}
                    className="w-full bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-[11px] text-slate-800 dark:text-zinc-200 focus:outline-none focus:border-cyan-500 [color-scheme:light] dark:[color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 dark:text-zinc-500 block mb-0.5">
                    Hasta:
                  </label>
                  <input
                    type="date"
                    value={fechaHasta}
                    onChange={(e) => {
                      onChangeFechas(fechaDesde, e.target.value);
                      onChange("personalizado");
                    }}
                    className="w-full bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-[11px] text-slate-800 dark:text-zinc-200 focus:outline-none focus:border-cyan-500 [color-scheme:light] dark:[color-scheme:dark]"
                  />
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className="relative col-span-2 sm:col-auto">
      {/* Barra unificada: Flecha Mes Anterior + Selector Principal + Flecha Mes Siguiente */}
      <div className="flex items-center bg-slate-50 dark:bg-zinc-950/90 border border-slate-200 dark:border-zinc-800 hover:border-cyan-500/40 rounded-xl min-h-[42px] p-0.5 transition-all shadow-sm">
        <button
          type="button"
          onClick={() => stepMonth(-1)}
          className="h-9 w-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-cyan-600 dark:text-zinc-400 dark:hover:text-cyan-400 hover:bg-slate-200/60 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer shrink-0"
          title="Ir al mes anterior"
          aria-label="Ir al mes anterior"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="flex-1 flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200 hover:text-cyan-600 dark:hover:text-cyan-400 transition-colors cursor-pointer min-w-[155px]"
        >
          <div className="flex items-center gap-1.5 truncate">
            <CalendarDays className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span className="truncate">{displayLabel}</span>
          </div>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 transition-transform duration-200 shrink-0 ${
              isOpen ? "rotate-180 text-cyan-500" : ""
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => stepMonth(1)}
          className="h-9 w-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-cyan-600 dark:text-zinc-400 dark:hover:text-cyan-400 hover:bg-slate-200/60 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer shrink-0"
          title="Ir al mes siguiente"
          aria-label="Ir al mes siguiente"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Popover renderizado en Portal sobre document.body para evitar recortes por backdrop-blur */}
      {popoverPanel}
    </div>
  );
}
