"use server";

import { db, conn, ensureDatabaseSchema } from "@/db";
import { inventario, categoriasInventario, itemsProyecto } from "@/db/schema";
import { desc, asc, eq, inArray } from "drizzle-orm";
import { Inventario, CategoriaInventario } from "@/types/database";
import { revalidatePath } from "next/cache";
import { syncPreciosProyectosPendientes } from "@/app/actions/proyectos";
import { syncPreciosProyectosPendientesWithExecutor } from "@/lib/proyectos-sync";
import { sendPushNotificationToRoles } from "./webpush";
import { registrarAuditoria } from "./auditoria";
import { analizarDuplicadosInventario } from "@/utils/inventarioDuplicados";

export interface ProyectoVinculadoResumen {
  id: string;
  clienteNombre: string;
  estado: string;
}

export type InventarioActionResult =
  | {
      success: true;
      item?: Inventario;
      migradosCount?: number;
    }
  | {
      success: false;
      code:
        | "DUPLICATE_NAME"
        | "DUPLICATE_SKU"
        | "LINKED_TO_PROJECTS"
        | "VALIDATION_ERROR"
        | "SERVER_ERROR";
      error: string;
      itemExistente?: Inventario;
      proyectosVinculados?: ProyectoVinculadoResumen[];
    };

const DEFAULT_CATEGORIAS: Array<{ nombre: string; tipo_asociado: "Producto" | "Servicio" | "Ambos" }> = [
  // Productos (Fijos / Consumibles)
  { nombre: "Conectividad (Routers, Switchs, APs)", tipo_asociado: "Producto" },
  { nombre: "Cámaras HD & Seguridad", tipo_asociado: "Producto" },
  { nombre: "DVR & NVR Grabadores", tipo_asociado: "Producto" },
  { nombre: "Discos SSD & Almacenamiento", tipo_asociado: "Producto" },
  { nombre: "Cables (UTP, HDMI, Patch cords)", tipo_asociado: "Producto" },
  { nombre: "Accesorios (Balunes, Fichas, Cajas Estanco)", tipo_asociado: "Producto" },
  { nombre: "Energía & Fuentes", tipo_asociado: "Producto" },
  { nombre: "Alarmas & Sensores", tipo_asociado: "Producto" },
  { nombre: "Hardware & Gabinetes", tipo_asociado: "Producto" },
  { nombre: "Domótica & Electrónica", tipo_asociado: "Producto" },

  // Servicios
  { nombre: "Mano de Obra General", tipo_asociado: "Servicio" },
  { nombre: "Instalación & Recableado", tipo_asociado: "Servicio" },
  { nombre: "Mantenimiento / Abono Mensual", tipo_asociado: "Servicio" },
  { nombre: "Configuración IT & Redes", tipo_asociado: "Servicio" },
];

export async function getCategorias(): Promise<CategoriaInventario[]> {
  try {
    await ensureDatabaseSchema();
    let rows = await db
      .select()
      .from(categoriasInventario)
      .orderBy(asc(categoriasInventario.nombre));

    // Si la tabla está vacía, sembrar las categorías por defecto
    if (rows.length === 0) {
      await db.insert(categoriasInventario).values(DEFAULT_CATEGORIAS as any);
      rows = await db
        .select()
        .from(categoriasInventario)
        .orderBy(asc(categoriasInventario.nombre));
    }

    return rows.map((cat) => ({
      id: cat.id,
      nombre: cat.nombre,
      tipo_asociado: cat.tipo_asociado as "Producto" | "Servicio" | "Ambos",
      created_at: cat.created_at ? cat.created_at.toISOString() : undefined,
    }));
  } catch (error: any) {
    console.warn("Aviso al obtener categorías (fallback activo):", error);
    return [];
  }
}

export async function createCategoria(data: {
  nombre: string;
  tipo_asociado?: "Producto" | "Servicio" | "Ambos";
}) {
  try {
    await ensureDatabaseSchema();
    const nombreLimpio = data.nombre.trim();
    if (!nombreLimpio) throw new Error("El nombre de la categoría no puede estar vacío");

    const [created] = await db
      .insert(categoriasInventario)
      .values({
        nombre: nombreLimpio,
        tipo_asociado: data.tipo_asociado || "Producto",
      } as any)
      .returning();

    revalidatePath("/inventario");
    revalidatePath("/proyectos");

    return {
      id: created.id,
      nombre: created.nombre,
      tipo_asociado: created.tipo_asociado as "Producto" | "Servicio" | "Ambos",
      created_at: created.created_at ? created.created_at.toISOString() : undefined,
    } as CategoriaInventario;
  } catch (error: any) {
    console.error("Error al crear categoría:", error);
    throw new Error(error.message || "Error al crear categoría");
  }
}

export async function updateCategoria(
  id: string,
  data: {
    nombre: string;
    tipo_asociado?: "Producto" | "Servicio" | "Ambos";
  }
) {
  try {
    await ensureDatabaseSchema();
    const nombreLimpio = data.nombre.trim();
    if (!nombreLimpio) throw new Error("El nombre de la categoría no puede estar vacío");

    const existing = await db
      .select()
      .from(categoriasInventario)
      .where(eq(categoriasInventario.id, id))
      .limit(1);

    if (existing.length === 0) {
      throw new Error("Categoría no encontrada");
    }

    const oldNombre = existing[0].nombre;

    const [updated] = await db
      .update(categoriasInventario)
      .set({
        nombre: nombreLimpio,
        tipo_asociado: data.tipo_asociado || existing[0].tipo_asociado,
      } as any)
      .where(eq(categoriasInventario.id, id))
      .returning();

    // Si el nombre cambió, migrar ítems de inventario que tenían el nombre anterior
    if (oldNombre !== nombreLimpio) {
      await db
        .update(inventario)
        .set({ categoria: nombreLimpio })
        .where(eq(inventario.categoria, oldNombre));
    }

    revalidatePath("/inventario");
    revalidatePath("/proyectos");

    return {
      id: updated.id,
      nombre: updated.nombre,
      tipo_asociado: updated.tipo_asociado as "Producto" | "Servicio" | "Ambos",
      created_at: updated.created_at ? updated.created_at.toISOString() : undefined,
    } as CategoriaInventario;
  } catch (error: any) {
    console.error("Error al actualizar categoría:", error);
    throw new Error(error.message || "Error al actualizar categoría");
  }
}

export async function deleteCategoria(id: string) {
  try {
    await ensureDatabaseSchema();

    const existing = await db
      .select()
      .from(categoriasInventario)
      .where(eq(categoriasInventario.id, id))
      .limit(1);

    if (existing.length > 0) {
      const catNombre = existing[0].nombre;
      // Desvincular de los ítems existentes para que no queden huérfanos
      await db
        .update(inventario)
        .set({ categoria: null })
        .where(eq(inventario.categoria, catNombre));
    }

    await db.delete(categoriasInventario).where(eq(categoriasInventario.id, id));
    revalidatePath("/inventario");
    revalidatePath("/proyectos");
    return true;
  } catch (error: any) {
    console.error("Error al eliminar categoría:", error);
    throw new Error(error.message || "Error al eliminar categoría");
  }
}

export async function getInventario(): Promise<Inventario[]> {
  try {
    await ensureDatabaseSchema();
    const data = await db
      .select()
      .from(inventario)
      .orderBy(desc(inventario.created_at));

    return data.map((item) => ({
      ...item,
      categoria: item.categoria || null,
      precio_unitario: Number(item.precio_unitario),
      created_at: item.created_at ? item.created_at.toISOString() : undefined,
    })) as Inventario[];
  } catch (error: any) {
    console.warn("Aviso al obtener inventario con esquema completo, aplicando fallback:", error);
    try {
      // Fallback seguro en caso de que la columna 'categoria' aún no exista en PostgreSQL
      const fallbackData = await conn`
        SELECT id, sku, nombre, tipo, precio_unitario, stock_actual, stock_minimo, created_at
        FROM inventario
        ORDER BY created_at DESC
      `;

      return fallbackData.map((item: any) => ({
        id: item.id,
        sku: item.sku,
        nombre: item.nombre,
        tipo: item.tipo,
        categoria: null,
        precio_unitario: Number(item.precio_unitario),
        stock_actual: item.stock_actual,
        stock_minimo: item.stock_minimo,
        created_at: item.created_at ? new Date(item.created_at).toISOString() : undefined,
      })) as Inventario[];
    } catch (fallbackError) {
      console.error("Error crítico en fallback de inventario:", fallbackError);
      return [];
    }
  }
}

export async function createItemInventario(
  item: Omit<Inventario, "id" | "created_at">
): Promise<InventarioActionResult> {
  try {
    await ensureDatabaseSchema();
    const nombreLimpio = item.nombre?.trim() || "";
    const skuLimpio = item.sku?.trim() ? item.sku.trim() : null;

    if (!nombreLimpio) {
      return {
        success: false,
        code: "VALIDATION_ERROR",
        error: "El nombre del producto o servicio es obligatorio.",
      };
    }

    // Verificar duplicados exactos de nombre normalizado o SKU antes de insertar
    const existentesRaw = await db.select().from(inventario);
    const existentes: Inventario[] = existentesRaw.map((row) => ({
      ...row,
      sku: row.sku || undefined,
      categoria: row.categoria || null,
      precio_unitario: Number(row.precio_unitario),
      stock_actual: row.stock_actual ?? 0,
      stock_minimo: row.stock_minimo ?? 0,
      created_at: row.created_at ? row.created_at.toISOString() : undefined,
    }));

    const analisis = analizarDuplicadosInventario(nombreLimpio, skuLimpio, existentes);

    if (analisis.duplicadoExactoNombre) {
      return {
        success: false,
        code: "DUPLICATE_NAME",
        error: `El producto "${analisis.duplicadoExactoNombre.nombre}" ya está registrado en el catálogo. Edita su precio o stock directamente para no duplicarlo.`,
        itemExistente: analisis.duplicadoExactoNombre,
      };
    }

    if (analisis.duplicadoExactoSku) {
      return {
        success: false,
        code: "DUPLICATE_SKU",
        error: `El código SKU "${skuLimpio}" ya pertenece al ítem "${analisis.duplicadoExactoSku.nombre}".`,
        itemExistente: analisis.duplicadoExactoSku,
      };
    }

    const [created] = await db
      .insert(inventario)
      .values({
        ...item,
        nombre: nombreLimpio,
        sku: skuLimpio,
        categoria: item.categoria ? item.categoria.trim() : null,
        precio_unitario: item.precio_unitario.toString(),
      } as any)
      .returning();

    await registrarAuditoria({
      modulo: "Inventario",
      accion: "Crear Ítem",
      detalle: `Registró "${created.nombre}" (${created.tipo}) con precio unitario $${created.precio_unitario} ARS.`,
    });

    revalidatePath("/inventario");
    revalidatePath("/proyectos");

    return {
      success: true,
      item: {
        ...created,
        sku: created.sku || undefined,
        categoria: created.categoria || null,
        precio_unitario: Number(created.precio_unitario),
        created_at: created.created_at ? created.created_at.toISOString() : undefined,
      } as Inventario,
    };
  } catch (error: any) {
    console.error("Error al crear item de inventario:", error);
    return {
      success: false,
      code: "SERVER_ERROR",
      error: "No se pudo registrar el ítem en el catálogo. Verifica los datos e intenta nuevamente.",
    };
  }
}

export async function updateItemInventario(
  id: string,
  item: Partial<Omit<Inventario, "id" | "created_at">>
): Promise<InventarioActionResult> {
  try {
    await ensureDatabaseSchema();

    if (item.nombre !== undefined && !item.nombre.trim()) {
      return {
        success: false,
        code: "VALIDATION_ERROR",
        error: "El nombre del producto o servicio no puede quedar vacío.",
      };
    }

    // Validar que el nuevo nombre o SKU no colisione con otro ítem distinto del catálogo
    if (item.nombre !== undefined || item.sku !== undefined) {
      const existentesRaw = await db.select().from(inventario);
      const actual = existentesRaw.find((r) => r.id === id);
      if (!actual) {
        return {
          success: false,
          code: "VALIDATION_ERROR",
          error: "El ítem que intentas actualizar ya no existe en el catálogo.",
        };
      }

      const existentes: Inventario[] = existentesRaw.map((row) => ({
        ...row,
        sku: row.sku || undefined,
        categoria: row.categoria || null,
        precio_unitario: Number(row.precio_unitario),
        stock_actual: row.stock_actual ?? 0,
        stock_minimo: row.stock_minimo ?? 0,
        created_at: row.created_at ? row.created_at.toISOString() : undefined,
      }));

      const nombreEvaluar = item.nombre !== undefined ? item.nombre.trim() : actual.nombre;
      const skuEvaluar =
        item.sku !== undefined ? (item.sku?.trim() || null) : actual.sku;

      const analisis = analizarDuplicadosInventario(
        nombreEvaluar,
        skuEvaluar,
        existentes,
        id
      );

      if (analisis.duplicadoExactoNombre) {
        return {
          success: false,
          code: "DUPLICATE_NAME",
          error: `Ya existe otro producto con el nombre "${analisis.duplicadoExactoNombre.nombre}".`,
          itemExistente: analisis.duplicadoExactoNombre,
        };
      }

      if (analisis.duplicadoExactoSku) {
        return {
          success: false,
          code: "DUPLICATE_SKU",
          error: `El código SKU "${skuEvaluar}" ya está asignado a "${analisis.duplicadoExactoSku.nombre}".`,
          itemExistente: analisis.duplicadoExactoSku,
        };
      }
    }

    const valuesToUpdate: any = { ...item };
    if (item.nombre !== undefined) {
      valuesToUpdate.nombre = item.nombre.trim();
    }
    if (item.sku !== undefined) {
      valuesToUpdate.sku = item.sku?.trim() ? item.sku.trim() : null;
    }
    if (item.precio_unitario !== undefined) {
      valuesToUpdate.precio_unitario = item.precio_unitario.toString();
    }
    if (item.categoria !== undefined) {
      valuesToUpdate.categoria = item.categoria ? item.categoria.trim() : null;
    }

    const [updated] = await db
      .update(inventario)
      .set(valuesToUpdate)
      .where(eq(inventario.id, id))
      .returning();

    // Si el precio unitario del catálogo se modificó, sincronizar automáticamente
    // todos los presupuestos que todavía se encuentren en estado pendiente de aprobación.
    if (item.precio_unitario !== undefined) {
      await syncPreciosProyectosPendientes(id, valuesToUpdate.precio_unitario);
      revalidatePath("/proyectos");
      revalidatePath("/");
    }

    // Si el stock físico cayó por debajo del mínimo, disparar alerta Web Push a Administradores
    if (
      updated.tipo !== "Servicio" &&
      item.stock_actual !== undefined &&
      (updated.stock_actual ?? 0) <= (updated.stock_minimo ?? 0)
    ) {
      sendPushNotificationToRoles(["SuperAdmin", "Admin"], {
        title: "⚠️ Alerta de Stock Crítico",
        body: `"${updated.nombre}" ha alcanzado nivel crítico (${updated.stock_actual} restantes, mín: ${updated.stock_minimo}).`,
        url: "/inventario",
        tag: `stock-critico-${updated.id}`,
      }).catch(() => {});
    }

    await registrarAuditoria({
      modulo: "Inventario",
      accion: "Actualizar Ítem",
      detalle: `Actualizó "${updated.nombre}" — Precio: $${updated.precio_unitario} ARS, Stock: ${updated.stock_actual ?? 0}.`,
    });

    revalidatePath("/inventario");

    return {
      success: true,
      item: {
        ...updated,
        sku: updated.sku || undefined,
        categoria: updated.categoria || null,
        precio_unitario: Number(updated.precio_unitario),
        created_at: updated.created_at ? updated.created_at.toISOString() : undefined,
      } as Inventario,
    };
  } catch (error: any) {
    console.error("Error al actualizar item de inventario:", error);
    return {
      success: false,
      code: "SERVER_ERROR",
      error: "No se pudo actualizar el ítem en el catálogo.",
    };
  }
}

export async function deleteItemInventario(id: string): Promise<InventarioActionResult> {
  try {
    await ensureDatabaseSchema();

    const existing = await db
      .select()
      .from(inventario)
      .where(eq(inventario.id, id))
      .limit(1);

    if (existing.length === 0) {
      return { success: true };
    }

    // Verificar previamente si el ítem está referenciado en proyectos (evita excepción FK y React #441 en producción)
    const usos = await db.query.itemsProyecto.findMany({
      where: eq(itemsProyecto.inventario_id, id),
      with: {
        proyecto: {
          with: {
            cliente: true,
          },
        },
      },
    });

    if (usos.length > 0) {
      const mapaProyectos = new Map<string, ProyectoVinculadoResumen>();
      for (const uso of usos) {
        const pId = uso.proyecto_id;
        if (!mapaProyectos.has(pId)) {
          mapaProyectos.set(pId, {
            id: pId,
            clienteNombre:
              uso.proyecto?.cliente?.nombre_razon_social ||
              `Proyecto #${pId.substring(0, 8)}`,
            estado: uso.proyecto?.estado || "En_Ejecucion",
          });
        }
      }
      const proyectosVinculados = Array.from(mapaProyectos.values());
      const nombresPreview = proyectosVinculados
        .slice(0, 3)
        .map((p) => p.clienteNombre)
        .join(", ");

      return {
        success: false,
        code: "LINKED_TO_PROJECTS",
        error: `Este producto está utilizado en ${proyectosVinculados.length} ${
          proyectosVinculados.length === 1 ? "proyecto" : "proyectos"
        } (${nombresPreview}${proyectosVinculados.length > 3 ? "..." : ""}), por lo que no puede borrarse en forma aislada. Si está repetido en el catálogo, unifícalo abajo con el producto que deseas conservar.`,
        proyectosVinculados,
      };
    }

    await db.delete(inventario).where(eq(inventario.id, id));

    await registrarAuditoria({
      modulo: "Inventario",
      accion: "Eliminar Ítem",
      detalle: `Eliminó del catálogo el ítem "${existing[0].nombre}" ($${existing[0].precio_unitario} ARS).`,
    });

    revalidatePath("/inventario");
    revalidatePath("/proyectos");
    revalidatePath("/");
    return { success: true };
  } catch (error: any) {
    console.error("Error al eliminar item de inventario:", error);
    return {
      success: false,
      code: "SERVER_ERROR",
      error:
        "No es posible eliminar este producto porque se encuentra asociado a presupuestos u obras registradas.",
    };
  }
}

/**
 * Unifica un producto duplicado (`origenId`) dentro del producto principal (`destinoId`):
 * - Reasigna los registros de `items_proyecto` hacia `destinoId` SIN tocar `precio_congelado`
 *   de obras aprobadas/cerradas (protegiendo el historial contable al 100%).
 * - Sincroniza únicamente presupuestos aún pendientes con el precio vigente de `destinoId`.
 * - Permite conservar el stock del destino o sumar ambos stocks físicos.
 * - Elimina el registro duplicado (`origenId`).
 */
export async function unificarItemInventario(params: {
  origenId: string;
  destinoId: string;
  sumarStock: boolean;
}): Promise<InventarioActionResult> {
  try {
    await ensureDatabaseSchema();

    if (!params.origenId || !params.destinoId || params.origenId === params.destinoId) {
      return {
        success: false,
        code: "VALIDATION_ERROR",
        error: "Debes seleccionar un producto destino distinto al que vas a eliminar.",
      };
    }

    const txOutcome = await db.transaction(async (tx) => {
      // Bloquear ambas filas en orden determinístico de UUID para evitar deadlocks y doble ejecución
      const lockedRows = await tx
        .select()
        .from(inventario)
        .where(inArray(inventario.id, [params.origenId, params.destinoId]))
        .orderBy(asc(inventario.id))
        .for("update");

      const origen = lockedRows.find((r) => r.id === params.origenId);
      const destino = lockedRows.find((r) => r.id === params.destinoId);

      if (!origen || !destino) {
        return {
          ok: false as const,
          result: {
            success: false,
            code: "VALIDATION_ERROR",
            error: "Uno de los productos seleccionados ya no existe en el catálogo.",
          } satisfies InventarioActionResult,
        };
      }

      const esOrigenServicio = origen.tipo === "Servicio";
      const esDestinoServicio = destino.tipo === "Servicio";
      if (esOrigenServicio !== esDestinoServicio) {
        return {
          ok: false as const,
          result: {
            success: false,
            code: "VALIDATION_ERROR",
            error:
              "No se puede unificar un producto físico con un Servicio de mano de obra.",
          } satisfies InventarioActionResult,
        };
      }

      // 1. Transferir referencias en items_proyecto preservando precio_congelado intacto
      const migrados = await tx
        .update(itemsProyecto)
        .set({ inventario_id: params.destinoId })
        .where(eq(itemsProyecto.inventario_id, params.origenId))
        .returning({
          id: itemsProyecto.id,
          proyecto_id: itemsProyecto.proyecto_id,
        });

      // 2. Opcionalmente sumar el stock del duplicado al producto principal (en una sola tx atómica)
      if (params.sumarStock && !esDestinoServicio) {
        const stockCombinado = Math.max(
          0,
          (destino.stock_actual ?? 0) + (origen.stock_actual ?? 0)
        );
        await tx
          .update(inventario)
          .set({ stock_actual: stockCombinado })
          .where(eq(inventario.id, params.destinoId));
      }

      // 3. Sincronizar presupuestos todavía pendientes de aprobación con el precio del destino dentro de la misma tx
      await syncPreciosProyectosPendientesWithExecutor(
        tx,
        params.destinoId,
        String(destino.precio_unitario)
      );

      // 4. Eliminar el producto duplicado ya desvinculado
      const deleted = await tx
        .delete(inventario)
        .where(eq(inventario.id, params.origenId))
        .returning({ id: inventario.id });

      if (deleted.length === 0) {
        tx.rollback();
      }

      return {
        ok: true as const,
        origen,
        destino,
        migrados,
      };
    });

    if (!txOutcome.ok) {
      return txOutcome.result;
    }

    const { origen, destino, migrados } = txOutcome;

    await registrarAuditoria({
      modulo: "Inventario",
      accion: "Unificar Ítem Duplicado",
      detalle: `Unificó "${origen.nombre}" ($${origen.precio_unitario}) en "${destino.nombre}" ($${destino.precio_unitario}). Referencias migradas: ${migrados.length}. Stock ${params.sumarStock ? "sumado" : "conservado en destino"}.`,
    });

    revalidatePath("/inventario");
    revalidatePath("/proyectos");
    revalidatePath("/");
    const uniqueProjectIds = new Set(migrados.map((m) => m.proyecto_id));
    for (const pId of uniqueProjectIds) {
      revalidatePath(`/proyectos/${pId}`);
    }

    return {
      success: true,
      migradosCount: migrados.length,
    };
  } catch (error: any) {
    console.error("Error al unificar ítems de inventario:", error);
    return {
      success: false,
      code: "SERVER_ERROR",
      error: "Ocurrió un error al intentar unificar los productos.",
    };
  }
}

export async function ajustarStockInventario(id: string, delta: number) {
  try {
    const existing = await db
      .select()
      .from(inventario)
      .where(eq(inventario.id, id))
      .limit(1);

    if (existing.length === 0) {
      throw new Error("Ítem no encontrado");
    }

    const item = existing[0];
    if (item.tipo === "Servicio") {
      throw new Error("Los ítems de tipo Servicio no gestionan stock físico");
    }

    const stockActual = item.stock_actual ?? 0;
    const nuevoStock = Math.max(0, stockActual + delta);

    const [updated] = await db
      .update(inventario)
      .set({ stock_actual: nuevoStock })
      .where(eq(inventario.id, id))
      .returning();

    // Si el stock cae por debajo del mínimo o a 0 y fue un decremento, disparar push notification
    if (nuevoStock <= (item.stock_minimo ?? 0) && delta < 0) {
      sendPushNotificationToRoles(["SuperAdmin", "Admin"], {
        title: "⚠️ Alerta de Stock Crítico",
        body: `"${item.nombre}" quedó en ${nuevoStock} u. (Mínimo requerido: ${item.stock_minimo}).`,
        url: "/inventario",
        tag: `stock-critico-${item.id}`,
      }).catch(() => {});
    }

    revalidatePath("/inventario");
    revalidatePath("/");

    return {
      success: true,
      nuevoStock,
    };
  } catch (error: any) {
    console.error("Error al ajustar stock:", error);
    throw new Error(error.message || "Error al ajustar stock");
  }
}


