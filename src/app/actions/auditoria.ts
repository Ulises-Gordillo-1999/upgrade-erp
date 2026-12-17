"use server";

import { db, ensureDatabaseSchema } from "@/db";
import { auditoria, usuarios } from "@/db/schema";
import { desc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getSession } from "@/utils/auth";
import { canDeleteAuditLogs, filtrarUuidsValidos } from "@/utils/auditoriaPermisos";
import { LogAuditoria } from "@/types/database";

export async function registrarAuditoria(data: {
  accion: string;
  modulo: "Finanzas" | "Boveda" | "Proyectos" | "Inventario" | "Usuarios" | "Seguridad" | "General";
  detalle: string;
  ip_address?: string;
}) {
  try {
    await ensureDatabaseSchema();
    const session = await getSession();

    const usuario_id = session?.id || null;
    const usuario_nombre = session?.nombre || "Sistema / Automático";
    const usuario_rol = session?.rol || "Sistema";

    await db.insert(auditoria).values({
      usuario_id,
      usuario_nombre,
      usuario_rol,
      accion: data.accion,
      modulo: data.modulo,
      detalle: data.detalle,
      ip_address: data.ip_address || null,
    });
  } catch (error) {
    // La auditoría nunca debe romper la operación principal del usuario
    console.error("Error registrando log de auditoría:", error);
  }
}

export async function getLogsAuditoria(filtros?: {
  modulo?: string;
  limit?: number;
}): Promise<LogAuditoria[]> {
  try {
    await ensureDatabaseSchema();
    const maxLimit = filtros?.limit || 150;

    const query = db
      .select()
      .from(auditoria)
      .orderBy(desc(auditoria.created_at))
      .limit(maxLimit);

    const list = await query;

    return list.map((l) => ({
      id: l.id,
      usuario_id: l.usuario_id,
      usuario_nombre: l.usuario_nombre,
      usuario_rol: l.usuario_rol,
      accion: l.accion,
      modulo: l.modulo as LogAuditoria["modulo"],
      detalle: l.detalle,
      ip_address: l.ip_address,
      created_at: l.created_at ? l.created_at.toISOString() : undefined,
    }));
  } catch (error: unknown) {
    console.error("Error obteniendo logs de auditoría:", error);
    return [];
  }
}

async function getVerifiedAuditDeleteUser() {
  const session = await getSession();
  if (!session?.id) return null;

  const [dbUser] = await db
    .select({
      id: usuarios.id,
      email: usuarios.email,
      rol: usuarios.rol,
      activo: usuarios.activo,
    })
    .from(usuarios)
    .where(eq(usuarios.id, session.id))
    .limit(1);

  if (!dbUser || !dbUser.activo) return null;
  if (!canDeleteAuditLogs(dbUser, process.env.AUDIT_OWNER_EMAIL)) return null;
  return dbUser;
}

export async function canCurrentUserDeleteAuditLogs(): Promise<boolean> {
  try {
    await ensureDatabaseSchema();
    const owner = await getVerifiedAuditDeleteUser();
    return Boolean(owner);
  } catch {
    return false;
  }
}

export async function eliminarLogsAuditoria(
  ids: string[]
): Promise<{ success: boolean; deletedCount?: number; error?: string }> {
  try {
    await ensureDatabaseSchema();
    const owner = await getVerifiedAuditDeleteUser();

    if (!owner) {
      return {
        success: false,
        error:
          "Acceso denegado. Únicamente el usuario propietario autorizado puede eliminar registros de auditoría.",
      };
    }

    const validIds = filtrarUuidsValidos(ids);
    if (validIds.length === 0) {
      return {
        success: false,
        error: "No se seleccionaron registros de auditoría válidos.",
      };
    }

    if (validIds.length > 200) {
      return {
        success: false,
        error: "Por seguridad, puedes eliminar hasta 200 registros por lote.",
      };
    }

    const deleted = await db
      .delete(auditoria)
      .where(inArray(auditoria.id, validIds))
      .returning({ id: auditoria.id });

    // Borrado silencioso intencional (sin generar nuevo log en auditoría)
    revalidatePath("/auditoria");

    return {
      success: true,
      deletedCount: deleted.length,
    };
  } catch (error) {
    console.error("Error al eliminar registros de auditoría:", error);
    return {
      success: false,
      error: "No se pudieron eliminar los registros de auditoría seleccionados.",
    };
  }
}
