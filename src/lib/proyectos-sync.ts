import { db } from "@/db";
import { itemsProyecto, proyectos } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";

export type DbExecutor =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Recalcula los totales estimado y final de un proyecto usando el ejecutor
 * (instancia principal o transacción activa) proporcionado.
 */
export async function recalculateProjectTotalsWithExecutor(
  executor: DbExecutor,
  proyecto_id: string
): Promise<void> {
  const items = await executor
    .select({
      precio_congelado: itemsProyecto.precio_congelado,
      cantidad_estimada: itemsProyecto.cantidad_estimada,
      cantidad_real: itemsProyecto.cantidad_real,
    })
    .from(itemsProyecto)
    .where(eq(itemsProyecto.proyecto_id, proyecto_id));

  let total_estimado = 0;
  let total_final = 0;

  items.forEach((item) => {
    const precio = Number(item.precio_congelado);
    const cantEst = Number(item.cantidad_estimada || 0);
    const cantReal =
      item.cantidad_real !== null ? Number(item.cantidad_real) : cantEst;

    total_estimado += precio * cantEst;
    total_final += precio * cantReal;
  });

  await executor
    .update(proyectos)
    .set({
      total_estimado: total_estimado.toFixed(2),
      total_final: total_final.toFixed(2),
    })
    .where(eq(proyectos.id, proyecto_id));
}

/**
 * Sincroniza los precios unitarios de los presupuestos aún pendientes de aprobación
 * utilizando el ejecutor indicado para mantener consistencia dentro de transacciones.
 */
export async function syncPreciosProyectosPendientesWithExecutor(
  executor: DbExecutor,
  inventarioId?: string,
  nuevoPrecio?: string
): Promise<void> {
  const proyectosPendientes = await executor.query.proyectos.findMany({
    where: inArray(proyectos.estado, [
      "Borrador_Bot",
      "Pendiente_Aprobacion_Cliente",
    ]),
    with: {
      items: {
        with: {
          inventario: true,
        },
      },
    },
  });

  for (const proj of proyectosPendientes) {
    let huboCambios = false;

    for (const it of proj.items) {
      if (inventarioId && it.inventario_id !== inventarioId) continue;
      if (!it.inventario) continue;

      const precioAUsar =
        inventarioId && nuevoPrecio !== undefined
          ? Number(nuevoPrecio)
          : Number(it.inventario.precio_unitario);

      if (Number(it.precio_congelado) !== precioAUsar) {
        await executor
          .update(itemsProyecto)
          .set({ precio_congelado: precioAUsar.toFixed(2) })
          .where(eq(itemsProyecto.id, it.id));
        huboCambios = true;
      }
    }

    if (huboCambios) {
      await recalculateProjectTotalsWithExecutor(executor, proj.id);
    }
  }
}
