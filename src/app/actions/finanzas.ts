"use server";

import { db, ensureDatabaseSchema } from "@/db";
import {
  transacciones,
  proyectos,
  categoriasFinanzas,
  repartosSocios,
  configuracionErp,
} from "@/db/schema";
import { desc, eq, gte, lte, and, asc, ilike } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { saveComprobanteFile } from "@/utils/finanzasStorage";
import { registrarAuditoria } from "./auditoria";
import { getPeriodoMesArgentina, parseArgentinaDate } from "@/utils/date";
import {
  DEFAULT_REPARTO_SOCIAS_CONFIG,
  RepartoSociosPorcentajes,
  calcularCajaDisponibleARS,
  calcularDistribucionSocios,
} from "@/utils/repartoSocios";
import {
  Transaccion,
  TipoTransaccion,
  CategoriaTransaccion,
  CategoriaFinanzas,
  Moneda,
  MetodoPago,
  EstadoPago,
  RentabilidadProyecto,
  RepartoSocios,
} from "@/types/database";

const CONFIG_KEY_REPARTO_SOCIOS = "reparto_socios_config";

export async function uploadComprobante(formData: FormData): Promise<string> {
  try {
    const file = formData.get("file") as File | null;
    if (!file || file.size === 0) {
      throw new Error("No se ha seleccionado ningún archivo de comprobante");
    }
    const url = await saveComprobanteFile(file);
    return url;
  } catch (error: any) {
    console.error("Error al subir comprobante:", error);
    throw new Error(error.message || "Error al subir comprobante");
  }
}

export async function getTransacciones() {
  try {
    await ensureDatabaseSchema();
    const list = await db.query.transacciones.findMany({
      with: {
        proyecto: {
          with: {
            cliente: true,
          },
        },
      },
      orderBy: [desc(transacciones.fecha_transaccion)],
    });

    return list.map((t) => ({
      ...t,
      monto: Number(t.monto),
      es_operativo: t.es_operativo ?? true,
      reparto_id: t.reparto_id || null,
      fecha_transaccion: t.fecha_transaccion ? t.fecha_transaccion.toISOString() : undefined,
      created_at: t.created_at ? t.created_at.toISOString() : undefined,
      proyectos: t.proyecto
        ? {
            clientes: t.proyecto.cliente
              ? { nombre_razon_social: t.proyecto.cliente.nombre_razon_social }
              : null,
          }
        : null,
    }));
  } catch (error: any) {
    console.error("Error al obtener transacciones:", error);
    throw new Error(error.message || "Error al obtener transacciones");
  }
}

export async function createTransaccion(data: {
  tipo: TipoTransaccion;
  categoria: CategoriaTransaccion;
  monto: number;
  moneda: Moneda;
  metodo_pago: MetodoPago;
  estado: EstadoPago;
  es_operativo?: boolean;
  descripcion?: string;
  proyecto_id?: string;
  fecha_transaccion?: string;
  comprobante_url?: string | null;
}) {
  try {
    await ensureDatabaseSchema();
    const payload: any = {
      tipo: data.tipo,
      categoria: data.categoria,
      monto: data.monto.toString(),
      moneda: data.moneda,
      metodo_pago: data.metodo_pago,
      estado: data.estado,
      es_operativo: data.es_operativo ?? true,
      descripcion: data.descripcion || null,
      proyecto_id: data.proyecto_id || null,
      comprobante_url: data.comprobante_url || null,
    };

    if (data.fecha_transaccion) {
      payload.fecha_transaccion = parseArgentinaDate(data.fecha_transaccion);
    }

    const [newRecord] = await db
      .insert(transacciones)
      .values(payload)
      .returning();

    await registrarAuditoria({
      modulo: "Finanzas",
      accion: "Crear Transacción",
      detalle: `Registró ${data.tipo} de $${data.monto} ${data.moneda} en categoría '${data.categoria}'${data.comprobante_url ? " (con comprobante adjunto)" : ""}${data.descripcion ? ` - ${data.descripcion}` : ""}`,
    });

    revalidatePath("/finanzas");
    revalidatePath("/proyectos");
    if (data.proyecto_id) {
      revalidatePath(`/proyectos/${data.proyecto_id}`);
    }
    revalidatePath("/");

    return {
      ...newRecord,
      monto: Number(newRecord.monto),
      fecha_transaccion: newRecord.fecha_transaccion ? newRecord.fecha_transaccion.toISOString() : undefined,
      created_at: newRecord.created_at ? newRecord.created_at.toISOString() : undefined,
    } as unknown as Transaccion;
  } catch (error: any) {
    console.error("Error al crear transacción:", error);
    throw new Error(error.message || "Error al crear transacción");
  }
}

export async function getBalanceMensual() {
  const balance = {
    ARS: { ingresos: 0, egresos: 0, neto: 0 },
    USDT: { ingresos: 0, egresos: 0, neto: 0 },
  };

  try {
    const { startOfMonth, endOfMonth } = getPeriodoMesArgentina();

    const rows = await db
      .select({
        tipo: transacciones.tipo,
        monto: transacciones.monto,
        moneda: transacciones.moneda,
      })
      .from(transacciones)
      .where(
        and(
          gte(transacciones.fecha_transaccion, startOfMonth),
          lte(transacciones.fecha_transaccion, endOfMonth),
          eq(transacciones.estado, "Pagado"),
          eq(transacciones.es_operativo, true)
        )
      );

    if (rows) {
      rows.forEach((t) => {
        if (t.moneda === "ARS" || t.moneda === "USDT") {
          const monto = Number(t.monto);
          const moneda = t.moneda as "ARS" | "USDT";
          if (t.tipo === "Ingreso") {
            balance[moneda].ingresos += monto;
          } else if (t.tipo === "Egreso") {
            balance[moneda].egresos += monto;
          }
        }
      });
    }

    balance.ARS.neto = balance.ARS.ingresos - balance.ARS.egresos;
    balance.USDT.neto = balance.USDT.ingresos - balance.USDT.egresos;

    return balance;
  } catch (err) {
    console.error("Error al calcular balance:", err);
    return balance;
  }
}

export async function updateTransaccion(
  id: string,
  data: Partial<{
    tipo: TipoTransaccion;
    categoria: CategoriaTransaccion;
    monto: number;
    moneda: Moneda;
    metodo_pago: MetodoPago;
    estado: EstadoPago;
    es_operativo: boolean;
    descripcion?: string;
    proyecto_id?: string | null;
    fecha_transaccion?: string;
    comprobante_url?: string | null;
  }>
) {
  try {
    const payload: any = { ...data };
    if (payload.monto !== undefined) payload.monto = payload.monto.toString();
    if (payload.descripcion === "") payload.descripcion = null;
    if (payload.proyecto_id === "") payload.proyecto_id = null;
    if (payload.fecha_transaccion) {
      payload.fecha_transaccion = parseArgentinaDate(payload.fecha_transaccion);
    }

    const [updatedRecord] = await db
      .update(transacciones)
      .set(payload)
      .where(eq(transacciones.id, id))
      .returning();

    await registrarAuditoria({
      modulo: "Finanzas",
      accion: "Modificar Transacción",
      detalle: `Actualizó transacción ID ${id} (${payload.tipo || ""} ${payload.monto ? `$${payload.monto}` : ""} ${payload.moneda || ""}${payload.categoria ? ` [${payload.categoria}]` : ""})`,
    });

    revalidatePath("/finanzas");
    revalidatePath("/proyectos");
    if (updatedRecord?.proyecto_id) {
      revalidatePath(`/proyectos/${updatedRecord.proyecto_id}`);
    }
    revalidatePath("/");

    return {
      ...updatedRecord,
      monto: Number(updatedRecord.monto),
      fecha_transaccion: updatedRecord.fecha_transaccion
        ? updatedRecord.fecha_transaccion.toISOString()
        : undefined,
      created_at: updatedRecord.created_at
        ? updatedRecord.created_at.toISOString()
        : undefined,
    } as unknown as Transaccion;
  } catch (error: any) {
    console.error("Error al actualizar transacción:", error);
    throw new Error(error.message || "Error al actualizar transacción");
  }
}

export async function deleteTransaccion(id: string) {
  try {
    const existing = await db.query.transacciones.findFirst({
      where: eq(transacciones.id, id),
    });

    await db.delete(transacciones).where(eq(transacciones.id, id));

    await registrarAuditoria({
      modulo: "Finanzas",
      accion: "Eliminar Transacción",
      detalle: `Eliminó transacción ID ${id}${existing ? ` (${existing.tipo} $${existing.monto} ${existing.moneda} - ${existing.categoria})` : ""}`,
    });

    revalidatePath("/finanzas");
    revalidatePath("/proyectos");
    if (existing?.proyecto_id) {
      revalidatePath(`/proyectos/${existing.proyecto_id}`);
    }
    revalidatePath("/");
    return true;
  } catch (error: any) {
    console.error("Error al eliminar transacción:", error);
    throw new Error(error.message || "Error al eliminar transacción");
  }
}

export async function getRentabilidadProyectos(): Promise<RentabilidadProyecto[]> {
  try {
    const list = await db.query.proyectos.findMany({
      with: {
        cliente: true,
        transacciones: true,
      },
      orderBy: [desc(proyectos.created_at)],
    });

    return list.map((p) => {
      let ingresosARS = 0;
      let egresosARS = 0;
      let ingresosUSDT = 0;
      let egresosUSDT = 0;

      if (p.transacciones && Array.isArray(p.transacciones)) {
        p.transacciones.forEach((t) => {
          const monto = Number(t.monto) || 0;
          if (t.moneda === "ARS") {
            if (t.tipo === "Ingreso") ingresosARS += monto;
            else if (t.tipo === "Egreso") egresosARS += monto;
          } else if (t.moneda === "USDT") {
            if (t.tipo === "Ingreso") ingresosUSDT += monto;
            else if (t.tipo === "Egreso") egresosUSDT += monto;
          }
        });
      }

      const netoARS = ingresosARS - egresosARS;
      const margenARS = ingresosARS > 0 ? (netoARS / ingresosARS) * 100 : 0;
      const netoUSDT = ingresosUSDT - egresosUSDT;

      return {
        id: p.id,
        clienteNombre: p.cliente?.nombre_razon_social || "Cliente sin nombre",
        estado: p.estado,
        totalEstimado: Number(p.total_estimado) || 0,
        totalFinal: Number(p.total_final) || 0,
        stockDescontado: Boolean(p.stock_descontado),
        fechaCreacion: p.created_at ? p.created_at.toISOString() : new Date().toISOString(),
        ingresosARS,
        egresosARS,
        netoARS,
        margenARS: Number(margenARS.toFixed(1)),
        ingresosUSDT,
        egresosUSDT,
        netoUSDT,
        totalMovimientos: p.transacciones ? p.transacciones.length : 0,
      };
    });
  } catch (error: any) {
    console.error("Error al calcular rentabilidad de proyectos:", error);
    throw new Error(error.message || "Error al calcular rentabilidad de proyectos");
  }
}

const DEFAULT_CATEGORIAS_FINANZAS = [
  { nombre: "Hardware / Materiales", tipo_asociado: "Ambos" as const },
  { nombre: "Servicios Cloud", tipo_asociado: "Egreso" as const },
  { nombre: "Movilidad / Viáticos", tipo_asociado: "Egreso" as const },
  { nombre: "Honorarios", tipo_asociado: "Ambos" as const },
  { nombre: "Abono Mensual", tipo_asociado: "Ingreso" as const },
  { nombre: "Instalaciones & Proyectos", tipo_asociado: "Ingreso" as const },
  { nombre: "Infraestructura & Herramientas", tipo_asociado: "Egreso" as const },
  { nombre: "Impuestos & Servicios", tipo_asociado: "Egreso" as const },
  { nombre: "Otros", tipo_asociado: "Ambos" as const },
];

export async function getCategoriasFinanzas(): Promise<CategoriaFinanzas[]> {
  try {
    await ensureDatabaseSchema();
    const data = await db
      .select()
      .from(categoriasFinanzas)
      .orderBy(asc(categoriasFinanzas.nombre));

    if (data.length === 0) {
      const seeded = await db
        .insert(categoriasFinanzas)
        .values(
          DEFAULT_CATEGORIAS_FINANZAS.map((c) => ({
            nombre: c.nombre,
            tipo_asociado: c.tipo_asociado,
          }))
        )
        .returning();

      return seeded.map((c) => ({
        id: c.id,
        nombre: c.nombre,
        tipo_asociado: c.tipo_asociado as "Ingreso" | "Egreso" | "Ambos",
        created_at: c.created_at ? c.created_at.toISOString() : undefined,
      }));
    }

    return data.map((c) => ({
      id: c.id,
      nombre: c.nombre,
      tipo_asociado: c.tipo_asociado as "Ingreso" | "Egreso" | "Ambos",
      created_at: c.created_at ? c.created_at.toISOString() : undefined,
    }));
  } catch (error: any) {
    console.error("Error al obtener categorías de finanzas:", error);
    return DEFAULT_CATEGORIAS_FINANZAS.map((c, index) => ({
      id: `fallback-${index}`,
      nombre: c.nombre,
      tipo_asociado: c.tipo_asociado,
    }));
  }
}

export async function createCategoriaFinanzas(data: {
  nombre: string;
  tipo_asociado?: "Ingreso" | "Egreso" | "Ambos";
}) {
  try {
    await ensureDatabaseSchema();
    const nombreLimpio = data.nombre.trim();
    if (!nombreLimpio) throw new Error("El nombre de la categoría es obligatorio");

    // Verificar si ya existe una con el mismo nombre (case insensitive)
    const existing = await db
      .select()
      .from(categoriasFinanzas)
      .where(ilike(categoriasFinanzas.nombre, nombreLimpio))
      .limit(1);

    if (existing.length > 0) {
      throw new Error(`Ya existe una categoría llamada "${existing[0].nombre}"`);
    }

    const [nueva] = await db
      .insert(categoriasFinanzas)
      .values({
        nombre: nombreLimpio,
        tipo_asociado: data.tipo_asociado || "Ambos",
      })
      .returning();

    await registrarAuditoria({
      modulo: "Finanzas",
      accion: "Crear Categoría",
      detalle: `Creó la categoría de finanzas '${nombreLimpio}' (Tipo: ${data.tipo_asociado || "Ambos"})`,
    });

    revalidatePath("/finanzas");

    return {
      id: nueva.id,
      nombre: nueva.nombre,
      tipo_asociado: nueva.tipo_asociado as "Ingreso" | "Egreso" | "Ambos",
      created_at: nueva.created_at ? nueva.created_at.toISOString() : undefined,
    } as CategoriaFinanzas;
  } catch (error: any) {
    console.error("Error al crear categoría de finanzas:", error);
    throw new Error(error.message || "Error al crear la categoría");
  }
}

export async function updateCategoriaFinanzas(
  id: string,
  data: {
    nombre: string;
    tipo_asociado?: "Ingreso" | "Egreso" | "Ambos";
  }
) {
  try {
    await ensureDatabaseSchema();
    const nombreLimpio = data.nombre.trim();
    if (!nombreLimpio) throw new Error("El nombre de la categoría es obligatorio");

    const existing = await db
      .select()
      .from(categoriasFinanzas)
      .where(eq(categoriasFinanzas.id, id))
      .limit(1);

    if (existing.length === 0) {
      throw new Error("Categoría no encontrada");
    }

    const oldNombre = existing[0].nombre;

    // Verificar colisión con otra categoría
    const duplicate = await db
      .select()
      .from(categoriasFinanzas)
      .where(ilike(categoriasFinanzas.nombre, nombreLimpio))
      .limit(1);

    if (duplicate.length > 0 && duplicate[0].id !== id) {
      throw new Error(`Ya existe otra categoría llamada "${duplicate[0].nombre}"`);
    }

    const [updated] = await db
      .update(categoriasFinanzas)
      .set({
        nombre: nombreLimpio,
        tipo_asociado: data.tipo_asociado || existing[0].tipo_asociado,
      })
      .where(eq(categoriasFinanzas.id, id))
      .returning();

    // Si el nombre cambió, migrar todas las transacciones históricas que tenían el nombre anterior
    if (oldNombre !== nombreLimpio) {
      await db
        .update(transacciones)
        .set({ categoria: nombreLimpio })
        .where(eq(transacciones.categoria, oldNombre));
    }

    revalidatePath("/finanzas");

    return {
      id: updated.id,
      nombre: updated.nombre,
      tipo_asociado: updated.tipo_asociado as "Ingreso" | "Egreso" | "Ambos",
      created_at: updated.created_at ? updated.created_at.toISOString() : undefined,
    } as CategoriaFinanzas;
  } catch (error: any) {
    console.error("Error al actualizar categoría de finanzas:", error);
    throw new Error(error.message || "Error al actualizar la categoría");
  }
}

export async function deleteCategoriaFinanzas(id: string) {
  try {
    await ensureDatabaseSchema();

    const existing = await db
      .select()
      .from(categoriasFinanzas)
      .where(eq(categoriasFinanzas.id, id))
      .limit(1);

    if (existing.length === 0) {
      throw new Error("Categoría no encontrada");
    }

    const catNombre = existing[0].nombre;

    // Reclasificar transacciones asociadas a "Otros" para no perder información financiera ni romper balances
    await db
      .update(transacciones)
      .set({ categoria: "Otros" })
      .where(eq(transacciones.categoria, catNombre));

    await db.delete(categoriasFinanzas).where(eq(categoriasFinanzas.id, id));

    await registrarAuditoria({
      modulo: "Finanzas",
      accion: "Eliminar Categoría",
      detalle: `Eliminó categoría '${catNombre}'. Las transacciones asociadas fueron reclasificadas a 'Otros'.`,
    });

    revalidatePath("/finanzas");
    return true;
  } catch (error: any) {
    console.error("Error al eliminar categoría de finanzas:", error);
    throw new Error(error.message || "Error al eliminar la categoría");
  }
}

export async function getConfigRepartoSocios(): Promise<RepartoSociosPorcentajes> {
  try {
    await ensureDatabaseSchema();
    const [row] = await db
      .select()
      .from(configuracionErp)
      .where(eq(configuracionErp.clave, CONFIG_KEY_REPARTO_SOCIOS))
      .limit(1);

    if (!row?.valor) return DEFAULT_REPARTO_SOCIAS_CONFIG;
    const parsed = JSON.parse(row.valor);
    const s1 = Number(parsed?.socio1Pct);
    const s2 = Number(parsed?.socio2Pct);
    const res = Number(parsed?.reservaPct);
    if (
      !Number.isFinite(s1) ||
      !Number.isFinite(s2) ||
      !Number.isFinite(res) ||
      Math.abs(s1 + s2 + res - 100) > 0.05
    ) {
      return DEFAULT_REPARTO_SOCIAS_CONFIG;
    }

    return {
      socio1Nombre:
        typeof parsed.socio1Nombre === "string" && parsed.socio1Nombre.trim()
          ? parsed.socio1Nombre.trim()
          : DEFAULT_REPARTO_SOCIAS_CONFIG.socio1Nombre,
      socio1Pct: s1,
      socio2Nombre:
        typeof parsed.socio2Nombre === "string" && parsed.socio2Nombre.trim()
          ? parsed.socio2Nombre.trim()
          : DEFAULT_REPARTO_SOCIAS_CONFIG.socio2Nombre,
      socio2Pct: s2,
      reservaPct: res,
    };
  } catch {
    return DEFAULT_REPARTO_SOCIAS_CONFIG;
  }
}

export async function getRepartosSocios(): Promise<RepartoSocios[]> {
  try {
    await ensureDatabaseSchema();
    const list = await db.query.repartosSocios.findMany({
      with: {
        transacciones: true,
      },
      orderBy: [desc(repartosSocios.fecha_reparto)],
    });

    return list.map((r) => ({
      id: r.id,
      fecha_reparto: r.fecha_reparto
        ? r.fecha_reparto.toISOString()
        : new Date().toISOString(),
      moneda: r.moneda as Moneda,
      balance_caja_momento: Number(r.balance_caja_momento),
      monto_base_repartido: Number(r.monto_base_repartido),
      socio1_nombre: r.socio1_nombre,
      socio1_pct: Number(r.socio1_pct),
      socio1_monto: Number(r.socio1_monto),
      socio2_nombre: r.socio2_nombre,
      socio2_pct: Number(r.socio2_pct),
      socio2_monto: Number(r.socio2_monto),
      reserva_pct: Number(r.reserva_pct),
      reserva_monto: Number(r.reserva_monto),
      notas: r.notas || null,
      created_at: r.created_at ? r.created_at.toISOString() : undefined,
      transacciones: (r.transacciones || []).map((t) => ({
        id: t.id,
        descripcion: t.descripcion || null,
        monto: Number(t.monto),
        metodo_pago: t.metodo_pago as MetodoPago,
        comprobante_url: t.comprobante_url || null,
      })),
    }));
  } catch (error) {
    console.error("Error al obtener historial de repartos:", error);
    return [];
  }
}

export async function ejecutarRepartoSociosAction(params: {
  montoBase: number;
  socio1Nombre: string;
  socio1Pct: number;
  socio2Nombre: string;
  socio2Pct: number;
  reservaPct: number;
  metodoPago: MetodoPago;
  fechaReparto?: string;
  notas?: string;
  socio1ComprobanteUrl?: string | null;
  socio2ComprobanteUrl?: string | null;
}): Promise<{
  success: boolean;
  repartoId?: string;
  socio1Monto?: number;
  socio2Monto?: number;
  reservaMonto?: number;
  nuevoSaldoCaja?: number;
  error?: string;
}> {
  try {
    await ensureDatabaseSchema();

    const socio1Nombre = params.socio1Nombre?.trim() || "Socio 1";
    const socio2Nombre = params.socio2Nombre?.trim() || "Socio 2";
    const fechaObj = params.fechaReparto
      ? parseArgentinaDate(params.fechaReparto)
      : new Date();

    const txResult = await db.transaction(async (tx) => {
      // 1. Calcular el Balance Neto real disponible en caja (ARS Pagado) al instante actual
      const rowsARS = await tx
        .select({
          tipo: transacciones.tipo,
          monto: transacciones.monto,
          moneda: transacciones.moneda,
          estado: transacciones.estado,
        })
        .from(transacciones)
        .where(eq(transacciones.moneda, "ARS"));

      const caja = calcularCajaDisponibleARS(rowsARS);

      const dist = calcularDistribucionSocios({
        montoBase: params.montoBase,
        socio1Pct: params.socio1Pct,
        socio2Pct: params.socio2Pct,
        reservaPct: params.reservaPct,
        cajaDisponibleARS: caja.cajaDisponibleARS,
      });

      if (!dist.valido) {
        return { ok: false as const, error: dist.error || "Datos inválidos." };
      }

      if (dist.montoBase > caja.cajaDisponibleARS + 0.01) {
        return {
          ok: false as const,
          error: `El monto a repartir ($${dist.montoBase.toLocaleString(
            "es-AR"
          )}) supera la caja real disponible hoy ($${caja.cajaDisponibleARS.toLocaleString(
            "es-AR"
          )}).`,
        };
      }

      // 2. Registrar cabecera del reparto
      const [reparto] = await tx
        .insert(repartosSocios)
        .values({
          fecha_reparto: fechaObj,
          moneda: "ARS",
          balance_caja_momento: caja.cajaDisponibleARS.toFixed(2),
          monto_base_repartido: dist.montoBase.toFixed(2),
          socio1_nombre: socio1Nombre,
          socio1_pct: dist.socio1Pct.toFixed(2),
          socio1_monto: dist.socio1Monto.toFixed(2),
          socio2_nombre: socio2Nombre,
          socio2_pct: dist.socio2Pct.toFixed(2),
          socio2_monto: dist.socio2Monto.toFixed(2),
          reserva_pct: dist.reservaPct.toFixed(2),
          reserva_monto: dist.reservaMonto.toFixed(2),
          notas: params.notas?.trim() || null,
        } as any)
        .returning();

      // 3. Registrar egresos no operativos únicamente por los retiros de los socios
      //    (la Reserva % de UPGRADE queda dentro de la cuenta sin generar egreso)
      const retiros: Array<{
        nombre: string;
        pct: number;
        monto: number;
        comprobante: string | null;
      }> = [];

      if (dist.socio1Monto > 0) {
        retiros.push({
          nombre: socio1Nombre,
          pct: dist.socio1Pct,
          monto: dist.socio1Monto,
          comprobante: params.socio1ComprobanteUrl || null,
        });
      }
      if (dist.socio2Monto > 0) {
        retiros.push({
          nombre: socio2Nombre,
          pct: dist.socio2Pct,
          monto: dist.socio2Monto,
          comprobante: params.socio2ComprobanteUrl || null,
        });
      }

      for (const r of retiros) {
        await tx.insert(transacciones).values({
          reparto_id: reparto.id,
          tipo: "Egreso",
          categoria: "Honorarios",
          monto: r.monto.toFixed(2),
          moneda: "ARS",
          metodo_pago: params.metodoPago || "Transferencia",
          estado: "Pagado",
          es_operativo: false,
          descripcion: `Reparto Honorarios Socios - ${r.nombre} (${r.pct}%)${
            params.notas?.trim() ? ` • ${params.notas.trim()}` : ""
          }`,
          comprobante_url: r.comprobante,
          fecha_transaccion: fechaObj,
        } as any);
      }

      // 4. Guardar los porcentajes editados como esquema por defecto para el próximo reparto
      const configToSave: RepartoSociosPorcentajes = {
        socio1Nombre,
        socio1Pct: dist.socio1Pct,
        socio2Nombre,
        socio2Pct: dist.socio2Pct,
        reservaPct: dist.reservaPct,
      };
      await tx
        .insert(configuracionErp)
        .values({
          clave: CONFIG_KEY_REPARTO_SOCIOS,
          valor: JSON.stringify(configToSave),
          updated_at: new Date(),
        })
        .onConflictDoUpdate({
          target: configuracionErp.clave,
          set: {
            valor: JSON.stringify(configToSave),
            updated_at: new Date(),
          },
        });

      return { ok: true as const, reparto, dist };
    });

    if (!txResult.ok) {
      return { success: false, error: txResult.error };
    }

    const { reparto, dist } = txResult;

    await registrarAuditoria({
      modulo: "Finanzas",
      accion: "Reparto de Honorarios Socios",
      detalle: `Distribuyó base $${dist.montoBase.toFixed(
        2
      )} ARS: ${socio1Nombre} (${dist.socio1Pct}% = $${dist.socio1Monto.toFixed(
        2
      )}), ${socio2Nombre} (${dist.socio2Pct}% = $${dist.socio2Monto.toFixed(
        2
      )}), Reserva UPGRADE (${dist.reservaPct}% = $${dist.reservaMonto.toFixed(
        2
      )}). Saldo restante caja: $${dist.saldoRestanteEnCajaARS.toFixed(2)} ARS.`,
    });

    revalidatePath("/finanzas");
    revalidatePath("/");

    return {
      success: true,
      repartoId: reparto.id,
      socio1Monto: dist.socio1Monto,
      socio2Monto: dist.socio2Monto,
      reservaMonto: dist.reservaMonto,
      nuevoSaldoCaja: dist.saldoRestanteEnCajaARS,
    };
  } catch (error) {
    console.error("Error al ejecutar reparto de socios:", error);
    return {
      success: false,
      error: "No se pudo registrar el reparto de honorarios en la base de datos.",
    };
  }
}

export async function eliminarRepartoSociosAction(
  repartoId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await ensureDatabaseSchema();

    const deletedInfo = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(repartosSocios)
        .where(eq(repartosSocios.id, repartoId))
        .limit(1);

      if (!existing) return null;

      await tx
        .delete(transacciones)
        .where(eq(transacciones.reparto_id, repartoId));
      await tx
        .delete(repartosSocios)
        .where(eq(repartosSocios.id, repartoId));

      return existing;
    });

    if (!deletedInfo) {
      return { success: false, error: "El reparto seleccionado ya no existe." };
    }

    await registrarAuditoria({
      modulo: "Finanzas",
      accion: "Anular Reparto de Socios",
      detalle: `Anuló el reparto del ${new Date(
        deletedInfo.fecha_reparto
      ).toLocaleDateString("es-AR")} (Base: $${deletedInfo.monto_base_repartido} ARS) y revirtió los retiros vinculados.`,
    });

    revalidatePath("/finanzas");
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("Error al anular reparto de socios:", error);
    return {
      success: false,
      error: "No se pudo anular el reparto seleccionado.",
    };
  }
}

export async function adjuntarComprobanteTransaccionAction(
  transaccionId: string,
  comprobanteUrl: string | null
): Promise<{ success: boolean; error?: string }> {
  try {
    await ensureDatabaseSchema();
    await db
      .update(transacciones)
      .set({ comprobante_url: comprobanteUrl })
      .where(eq(transacciones.id, transaccionId));

    revalidatePath("/finanzas");
    return { success: true };
  } catch (error) {
    console.error("Error al adjuntar comprobante:", error);
    return {
      success: false,
      error: "No se pudo actualizar el comprobante del movimiento.",
    };
  }
}


