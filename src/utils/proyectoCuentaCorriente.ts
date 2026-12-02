export interface TransaccionProyectoResumen {
  id?: string;
  tipo: "Ingreso" | "Egreso" | string;
  monto: number | string;
  moneda: "ARS" | "USDT" | string;
  estado?: "Pagado" | "Pendiente" | string;
  descripcion?: string | null;
  fecha_transaccion?: string | Date | null;
}

export interface CuentaCorrienteProyecto {
  /** Suma de Ingresos (ARS) previos (señas, anticipos, pagos parciales), excluyendo el asiento automático de Liquidación Cierre de Obra */
  ingresosPreviosARS: number;
  /** Cantidad de pagos previos (señas/anticipos) en ARS */
  cantidadPagosPrevios: number;
  /** Monto del asiento automático de Liquidación Cierre de Obra si ya existía */
  liquidacionCierreARS: number;
  /** Suma total de todos los Ingresos en ARS registrados en el proyecto (Pagados + Pendientes) */
  totalIngresosRegistradosARS: number;
  /** Suma de Ingresos en ARS efectivamente en estado Pagado */
  totalCobradoPagadoARS: number;
  /** Suma de Ingresos en ARS en estado Pendiente */
  totalPendienteCobroARS: number;
  /** Suma de Egresos (costos/materiales) en ARS vinculados al proyecto (NO afecta el saldo del cliente) */
  egresosARS: number;
  /** Saldo restante sugerido a cobrar en el Cierre de Obra = max(0, totalProyectoARS - ingresosPreviosARS) */
  saldoSugeridoCierreARS: number;
  /** Excedente si las señas previas superan el total final liquidado */
  excedentePrevioARS: number;
  /** Saldo pendiente actual del proyecto considerando TODOS los ingresos ya registrados */
  saldoPendienteActualARS: number;
}

export function roundCurrency(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

/**
 * Identifica si una transacción corresponde al asiento generado por el Cierre de Obra.
 * Soporta variantes con y sin tilde para máxima resiliencia.
 */
export function esTransaccionLiquidacionCierre(descripcion?: string | null): boolean {
  if (!descripcion) return false;
  const normalized = descripcion
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  return normalized.startsWith("liquidacion cierre de obra");
}

/**
 * Calcula la cuenta corriente completa de un proyecto frente al cliente.
 * - Los Egresos (compras de materiales/insumos) NUNCA descuentan ni suman a lo que debe pagar el cliente.
 * - Separa las señas/anticipos previos del asiento de Cierre de Obra para garantizar idempotencia total.
 */
export function calcularCuentaCorrienteProyecto(
  transacciones: TransaccionProyectoResumen[] = [],
  totalProyectoARS: number = 0,
  excludeTransaccionId?: string
): CuentaCorrienteProyecto {
  let ingresosPreviosARS = 0;
  let cantidadPagosPrevios = 0;
  let liquidacionCierreARS = 0;
  let totalCobradoPagadoARS = 0;
  let totalPendienteCobroARS = 0;
  let egresosARS = 0;

  for (const tx of transacciones) {
    if (excludeTransaccionId && tx.id === excludeTransaccionId) {
      continue;
    }

    const monto = Number(tx.monto) || 0;
    if (monto <= 0) continue;

    if (tx.moneda === "ARS") {
      if (tx.tipo === "Ingreso") {
        if (esTransaccionLiquidacionCierre(tx.descripcion)) {
          liquidacionCierreARS += monto;
        } else {
          ingresosPreviosARS += monto;
          cantidadPagosPrevios += 1;
        }

        if (tx.estado === "Pendiente") {
          totalPendienteCobroARS += monto;
        } else {
          totalCobradoPagadoARS += monto;
        }
      } else if (tx.tipo === "Egreso") {
        egresosARS += monto;
      }
    }
  }

  ingresosPreviosARS = roundCurrency(ingresosPreviosARS);
  liquidacionCierreARS = roundCurrency(liquidacionCierreARS);
  totalCobradoPagadoARS = roundCurrency(totalCobradoPagadoARS);
  totalPendienteCobroARS = roundCurrency(totalPendienteCobroARS);
  egresosARS = roundCurrency(egresosARS);

  const totalIngresosRegistradosARS = roundCurrency(
    ingresosPreviosARS + liquidacionCierreARS
  );
  const totalRef = roundCurrency(Math.max(0, Number(totalProyectoARS) || 0));

  const saldoSugeridoCierreARS = roundCurrency(
    Math.max(0, totalRef - ingresosPreviosARS)
  );
  const excedentePrevioARS = roundCurrency(
    Math.max(0, ingresosPreviosARS - totalRef)
  );
  const saldoPendienteActualARS = roundCurrency(
    Math.max(0, totalRef - totalIngresosRegistradosARS)
  );

  return {
    ingresosPreviosARS,
    cantidadPagosPrevios,
    liquidacionCierreARS,
    totalIngresosRegistradosARS,
    totalCobradoPagadoARS,
    totalPendienteCobroARS,
    egresosARS,
    saldoSugeridoCierreARS,
    excedentePrevioARS,
    saldoPendienteActualARS,
  };
}

/**
 * Construye la descripción estandarizada del asiento de liquidación preservando siempre
 * el prefijo "Liquidación Cierre de Obra" para garantizar idempotencia en futuras ediciones.
 */
export function generarDescripcionLiquidacion(
  clienteNombre: string,
  montoARegistrar: number,
  saldoSugeridoARS: number,
  ingresosPreviosARS: number
): string {
  const cliente = clienteNombre?.trim() || "N/A";
  const monto = roundCurrency(montoARegistrar);
  const sugerido = roundCurrency(saldoSugeridoARS);

  if (ingresosPreviosARS > 0) {
    if (monto < sugerido) {
      return `Liquidación Cierre de Obra (Pago Parcial) - Cliente: ${cliente}`;
    }
    return `Liquidación Cierre de Obra (Saldo Restante) - Cliente: ${cliente}`;
  }

  if (monto < sugerido) {
    return `Liquidación Cierre de Obra (Pago Parcial) - Cliente: ${cliente}`;
  }

  return `Liquidación Cierre de Obra - Cliente: ${cliente}`;
}
