export interface TransaccionCajaResumen {
  id?: string;
  tipo: "Ingreso" | "Egreso" | string;
  monto: number | string;
  moneda: "ARS" | "USDT" | string;
  estado?: "Pagado" | "Pendiente" | string;
  es_operativo?: boolean | null;
}

export interface ResumenCajaDisponible {
  ingresosCobradosARS: number;
  egresosPagadosARS: number;
  cajaDisponibleARS: number;
  porCobrarARS: number;
  porPagarARS: number;
  ingresosHistoricosTotalesARS: number;
  egresosHistoricosTotalesARS: number;
  balanceNetoHistoricoARS: number;
}

export interface RepartoSociosPorcentajes {
  socio1Nombre: string;
  socio1Pct: number;
  socio2Nombre: string;
  socio2Pct: number;
  reservaPct: number;
}

export interface ResultadoDistribucionSocios {
  valido: boolean;
  error?: string;
  montoBase: number;
  socio1Pct: number;
  socio1Monto: number;
  socio2Pct: number;
  socio2Monto: number;
  reservaPct: number;
  reservaMonto: number;
  totalARetirar: number;
  saldoRestanteEnCajaARS: number;
  sumaPorcentajes: number;
}

export const DEFAULT_REPARTO_SOCIAS_CONFIG: RepartoSociosPorcentajes = {
  socio1Nombre: "Ulises",
  socio1Pct: 40,
  socio2Nombre: "Gabriel",
  socio2Pct: 40,
  reservaPct: 20,
};

export function roundMoneda2(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

/**
 * Calcula el Balance Neto real disponible en caja (ARS) al día actual:
 * - Caja Disponible = Ingresos Pagados (ARS) - Egresos Pagados (ARS)
 * - Separa ingresos/egresos aún en estado "Pendiente" para no repartir plata aún no cobrada.
 */
export function calcularCajaDisponibleARS(
  transacciones: TransaccionCajaResumen[] = []
): ResumenCajaDisponible {
  let ingresosCobradosARS = 0;
  let egresosPagadosARS = 0;
  let porCobrarARS = 0;
  let porPagarARS = 0;

  for (const tx of transacciones) {
    if (tx.moneda !== "ARS") continue;
    const monto = Number(tx.monto) || 0;
    if (monto <= 0) continue;

    const esPagado = tx.estado !== "Pendiente";
    if (tx.tipo === "Ingreso") {
      if (esPagado) ingresosCobradosARS += monto;
      else porCobrarARS += monto;
    } else if (tx.tipo === "Egreso") {
      if (esPagado) egresosPagadosARS += monto;
      else porPagarARS += monto;
    }
  }

  ingresosCobradosARS = roundMoneda2(ingresosCobradosARS);
  egresosPagadosARS = roundMoneda2(egresosPagadosARS);
  porCobrarARS = roundMoneda2(porCobrarARS);
  porPagarARS = roundMoneda2(porPagarARS);

  const cajaDisponibleARS = roundMoneda2(
    ingresosCobradosARS - egresosPagadosARS
  );
  const ingresosHistoricosTotalesARS = roundMoneda2(
    ingresosCobradosARS + porCobrarARS
  );
  const egresosHistoricosTotalesARS = roundMoneda2(
    egresosPagadosARS + porPagarARS
  );
  const balanceNetoHistoricoARS = roundMoneda2(
    ingresosHistoricosTotalesARS - egresosHistoricosTotalesARS
  );

  return {
    ingresosCobradosARS,
    egresosPagadosARS,
    cajaDisponibleARS,
    porCobrarARS,
    porPagarARS,
    ingresosHistoricosTotalesARS,
    egresosHistoricosTotalesARS,
    balanceNetoHistoricoARS,
  };
}

/**
 * Calcula el reparto entre Socio 1, Socio 2 y Reserva UPGRADE reconciliando
 * al centavo para que `socio1Monto + socio2Monto + reservaMonto === montoBase`.
 */
export function calcularDistribucionSocios(params: {
  montoBase: number;
  socio1Pct: number;
  socio2Pct: number;
  reservaPct: number;
  cajaDisponibleARS?: number;
}): ResultadoDistribucionSocios {
  const montoBase = roundMoneda2(Math.max(0, Number(params.montoBase) || 0));
  const socio1Pct = roundMoneda2(Number(params.socio1Pct) || 0);
  const socio2Pct = roundMoneda2(Number(params.socio2Pct) || 0);
  const reservaPct = roundMoneda2(Number(params.reservaPct) || 0);
  const sumaPorcentajes = roundMoneda2(socio1Pct + socio2Pct + reservaPct);

  const cajaRef =
    params.cajaDisponibleARS !== undefined
      ? roundMoneda2(params.cajaDisponibleARS)
      : montoBase;

  if (socio1Pct < 0 || socio2Pct < 0 || reservaPct < 0) {
    return {
      valido: false,
      error: "Los porcentajes no pueden ser negativos.",
      montoBase,
      socio1Pct,
      socio1Monto: 0,
      socio2Pct,
      socio2Monto: 0,
      reservaPct,
      reservaMonto: 0,
      totalARetirar: 0,
      saldoRestanteEnCajaARS: cajaRef,
      sumaPorcentajes,
    };
  }

  if (Math.abs(sumaPorcentajes - 100) > 0.01) {
    return {
      valido: false,
      error: `La suma de porcentajes debe dar 100% (actual: ${sumaPorcentajes}%).`,
      montoBase,
      socio1Pct,
      socio1Monto: 0,
      socio2Pct,
      socio2Monto: 0,
      reservaPct,
      reservaMonto: 0,
      totalARetirar: 0,
      saldoRestanteEnCajaARS: cajaRef,
      sumaPorcentajes,
    };
  }

  if (montoBase <= 0) {
    return {
      valido: false,
      error: "El monto base a repartir debe ser mayor a $0.",
      montoBase,
      socio1Pct,
      socio1Monto: 0,
      socio2Pct,
      socio2Monto: 0,
      reservaPct,
      reservaMonto: 0,
      totalARetirar: 0,
      saldoRestanteEnCajaARS: cajaRef,
      sumaPorcentajes,
    };
  }

  const socio1Monto = roundMoneda2(montoBase * (socio1Pct / 100));
  const socio2Monto = roundMoneda2(montoBase * (socio2Pct / 100));
  // La reserva absorbe el redondeo de centavos para garantizar suma exacta
  const reservaMonto = roundMoneda2(montoBase - socio1Monto - socio2Monto);
  const totalARetirar = roundMoneda2(socio1Monto + socio2Monto);
  const saldoRestanteEnCajaARS = roundMoneda2(cajaRef - totalARetirar);

  return {
    valido: true,
    montoBase,
    socio1Pct,
    socio1Monto,
    socio2Pct,
    socio2Monto,
    reservaPct,
    reservaMonto,
    totalARetirar,
    saldoRestanteEnCajaARS,
    sumaPorcentajes,
  };
}
