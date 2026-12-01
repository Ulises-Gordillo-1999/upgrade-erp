import { getArgentinaParts, getPeriodoMesArgentina } from "./date";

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

/**
 * Evalúa si una fecha de transacción pertenece al período contable seleccionado
 * respetando siempre la zona horaria de Argentina (UTC-3).
 */
export function matchesPeriodoFiltro(
  fechaTransaccion: string | Date | undefined | null,
  periodoFiltro: string,
  fechaDesde: string = "",
  fechaHasta: string = "",
  now: Date = new Date()
): boolean {
  if (!fechaTransaccion || periodoFiltro === "todos") {
    return true;
  }

  const fechaTx =
    typeof fechaTransaccion === "string"
      ? new Date(fechaTransaccion)
      : fechaTransaccion;

  if (isNaN(fechaTx.getTime())) {
    return false;
  }

  const pad = (n: number) => String(n).padStart(2, "0");

  if (periodoFiltro === "hoy") {
    const partsNow = getArgentinaParts(now);
    const partsTx = getArgentinaParts(fechaTx);
    return (
      partsTx.year === partsNow.year &&
      partsTx.month === partsNow.month &&
      partsTx.day === partsNow.day
    );
  }

  if (periodoFiltro === "ultimos_7") {
    const limit = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return fechaTx >= limit;
  }

  if (periodoFiltro === "este_mes") {
    const { startOfMonth, endOfMonth } = getPeriodoMesArgentina(now);
    return fechaTx >= startOfMonth && fechaTx <= endOfMonth;
  }

  if (periodoFiltro === "mes_anterior") {
    const parts = getArgentinaParts(now);
    const prevMonth = parts.month === 1 ? 12 : parts.month - 1;
    const prevYear = parts.month === 1 ? parts.year - 1 : parts.year;
    const start = new Date(`${prevYear}-${pad(prevMonth)}-01T00:00:00.000-03:00`);
    const lastDay = new Date(prevYear, prevMonth, 0).getDate();
    const end = new Date(
      `${prevYear}-${pad(prevMonth)}-${pad(lastDay)}T23:59:59.999-03:00`
    );
    return fechaTx >= start && fechaTx <= end;
  }

  if (periodoFiltro.startsWith("mes:")) {
    const [yStr, mStr] = periodoFiltro.replace("mes:", "").split("-");
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10);
    if (!isNaN(y) && !isNaN(m) && m >= 1 && m <= 12) {
      const start = new Date(`${y}-${pad(m)}-01T00:00:00.000-03:00`);
      const lastDay = new Date(y, m, 0).getDate();
      const end = new Date(`${y}-${pad(m)}-${pad(lastDay)}T23:59:59.999-03:00`);
      return fechaTx >= start && fechaTx <= end;
    }
    return true;
  }

  if (periodoFiltro === "ultimos_30") {
    const limit = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return fechaTx >= limit;
  }

  if (periodoFiltro === "ultimos_90") {
    const limit = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    return fechaTx >= limit;
  }

  if (periodoFiltro === "este_ano") {
    const partsNow = getArgentinaParts(now);
    const start = new Date(`${partsNow.year}-01-01T00:00:00.000-03:00`);
    const end = new Date(`${partsNow.year}-12-31T23:59:59.999-03:00`);
    return fechaTx >= start && fechaTx <= end;
  }

  if (periodoFiltro === "personalizado") {
    if (fechaDesde) {
      const start = new Date(`${fechaDesde}T00:00:00.000-03:00`);
      if (fechaTx < start) return false;
    }
    if (fechaHasta) {
      const end = new Date(`${fechaHasta}T23:59:59.999-03:00`);
      if (fechaTx > end) return false;
    }
    return true;
  }

  return true;
}

/**
 * Calcula el siguiente o anterior período mensual desde un período dado.
 */
export function stepPeriodoMensual(
  currentPeriodo: string,
  delta: number,
  now: Date = new Date()
): string {
  const nowParts = getArgentinaParts(now);

  let baseYear = nowParts.year;
  let baseMonth = nowParts.month;

  if (currentPeriodo === "mes_anterior") {
    baseMonth = nowParts.month === 1 ? 12 : nowParts.month - 1;
    baseYear = nowParts.month === 1 ? nowParts.year - 1 : nowParts.year;
  } else if (currentPeriodo.startsWith("mes:")) {
    const [yStr, mStr] = currentPeriodo.replace("mes:", "").split("-");
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10);
    if (!isNaN(y) && !isNaN(m) && m >= 1 && m <= 12) {
      baseYear = y;
      baseMonth = m;
    }
  }

  let newMonth = baseMonth + delta;
  let newYear = baseYear;

  while (newMonth < 1) {
    newMonth += 12;
    newYear -= 1;
  }
  while (newMonth > 12) {
    newMonth -= 12;
    newYear += 1;
  }

  if (newYear === nowParts.year && newMonth === nowParts.month) {
    return "este_mes";
  }

  const prevM = nowParts.month === 1 ? 12 : nowParts.month - 1;
  const prevY = nowParts.month === 1 ? nowParts.year - 1 : nowParts.year;
  if (newYear === prevY && newMonth === prevM) {
    return "mes_anterior";
  }

  return `mes:${newYear}-${String(newMonth).padStart(2, "0")}`;
}

/**
 * Etiqueta legible del período para encabezados de reportes PDF.
 */
export function getPeriodoLabel(
  periodoFiltro: string,
  fechaDesde: string = "",
  fechaHasta: string = ""
): string {
  switch (periodoFiltro) {
    case "hoy":
      return "Hoy";
    case "ultimos_7":
      return "Últimos 7 días";
    case "este_mes":
      return "Este Mes";
    case "mes_anterior":
      return "Mes Anterior";
    case "ultimos_30":
      return "Últimos 30 días";
    case "ultimos_90":
      return "Últimos 90 días";
    case "este_ano":
      return "Este Año";
    case "personalizado":
      return `Rango Personalizado: ${fechaDesde || "Inicio"} al ${fechaHasta || "Fin"}`;
    default:
      if (periodoFiltro.startsWith("mes:")) {
        const [yStr, mStr] = periodoFiltro.replace("mes:", "").split("-");
        const m = parseInt(mStr, 10);
        if (!isNaN(m) && m >= 1 && m <= 12) {
          return `${MESES_NOMBRES[m - 1]} ${yStr}`;
        }
      }
      return "Todo el Histórico";
  }
}
