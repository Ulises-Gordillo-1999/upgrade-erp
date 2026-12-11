import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL || "postgresql://postgres:postgrespassword@127.0.0.1:5432/upgrade_db";

const globalForDb = globalThis as unknown as {
  conn: postgres.Sql | undefined;
  schemaChecked?: boolean;
};

export const conn = globalForDb.conn ?? postgres(connectionString, { max: 10 });
if (process.env.NODE_ENV !== "production") globalForDb.conn = conn;

export const db = drizzle(conn, { schema });

/**
 * Auto-migración idempotente y resiliente:
 * Asegura que las tablas y columnas añadidas en nuevas versiones existan en la base de datos de producción
 * sin necesidad de ejecutar comandos DDL manuales por SSH o arriesgar caídas por falta de migraciones.
 */
export async function ensureDatabaseSchema() {
  if (globalForDb.schemaChecked) return;

  const queries = [
    `CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`,
    `CREATE TABLE IF NOT EXISTS categorias_inventario (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      nombre TEXT NOT NULL UNIQUE,
      tipo_asociado TEXT NOT NULL DEFAULT 'Producto',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );`,
    `ALTER TABLE inventario ADD COLUMN IF NOT EXISTS categoria TEXT;`,
    `ALTER TABLE inventario ADD COLUMN IF NOT EXISTS origen_stock TEXT NOT NULL DEFAULT 'Propio';`,
    `ALTER TABLE inventario ADD COLUMN IF NOT EXISTS proveedor_nombre TEXT;`,
    `ALTER TABLE inventario ADD COLUMN IF NOT EXISTS proveedor_url TEXT;`,
    `ALTER TABLE inventario ADD COLUMN IF NOT EXISTS precio_proveedor_lista NUMERIC(12,2);`,
    `ALTER TABLE inventario ADD COLUMN IF NOT EXISTS recargo_venta_pct NUMERIC(5,2) DEFAULT 0.00;`,
    `ALTER TABLE inventario ADD COLUMN IF NOT EXISTS descuento_gremio_pct NUMERIC(5,2) DEFAULT 0.00;`,
    `ALTER TABLE inventario ADD COLUMN IF NOT EXISTS precio_gremio NUMERIC(12,2);`,
    `ALTER TABLE inventario ADD COLUMN IF NOT EXISTS stock_proveedor INTEGER;`,
    `ALTER TABLE inventario ADD COLUMN IF NOT EXISTS proveedor_disponible BOOLEAN DEFAULT true;`,
    `ALTER TABLE inventario ADD COLUMN IF NOT EXISTS ultima_sincronizacion_at TIMESTAMPTZ;`,
    `CREATE TABLE IF NOT EXISTS configuracion_erp (
      clave TEXT PRIMARY KEY,
      valor TEXT NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_inventario_nombre_lower_trim ON inventario (LOWER(BTRIM(nombre)));`,
    `ALTER TABLE boveda_seguridad ALTER COLUMN tipo_dato TYPE TEXT;`,
    `CREATE TABLE IF NOT EXISTS tipos_credencial_boveda (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      nombre TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );`,
    `ALTER TABLE transacciones ALTER COLUMN categoria TYPE TEXT;`,
    `ALTER TABLE transacciones ADD COLUMN IF NOT EXISTS comprobante_url TEXT;`,
    `CREATE TABLE IF NOT EXISTS repartos_socios (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      fecha_reparto TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      moneda moneda_enum NOT NULL DEFAULT 'ARS',
      balance_caja_momento NUMERIC(12,2) NOT NULL,
      monto_base_repartido NUMERIC(12,2) NOT NULL,
      socio1_nombre TEXT NOT NULL,
      socio1_pct NUMERIC(5,2) NOT NULL,
      socio1_monto NUMERIC(12,2) NOT NULL,
      socio2_nombre TEXT NOT NULL,
      socio2_pct NUMERIC(5,2) NOT NULL,
      socio2_monto NUMERIC(12,2) NOT NULL,
      reserva_pct NUMERIC(5,2) NOT NULL,
      reserva_monto NUMERIC(12,2) NOT NULL,
      notas TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );`,
    `ALTER TABLE transacciones ADD COLUMN IF NOT EXISTS es_operativo BOOLEAN NOT NULL DEFAULT true;`,
    `ALTER TABLE transacciones ADD COLUMN IF NOT EXISTS reparto_id UUID REFERENCES repartos_socios(id) ON DELETE CASCADE;`,
    `CREATE TABLE IF NOT EXISTS categorias_finanzas (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      nombre TEXT NOT NULL UNIQUE,
      tipo_asociado TEXT NOT NULL DEFAULT 'Ambos',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );`,
    `UPDATE transacciones SET categoria = 'Hardware / Materiales' WHERE categoria = 'Hardware';`,
    `UPDATE transacciones SET categoria = 'Servicios Cloud' WHERE categoria = 'Cloud';`,
    `UPDATE transacciones SET categoria = 'Movilidad / Viáticos' WHERE categoria = 'Movilidad';`,
    `UPDATE transacciones SET categoria = 'Abono Mensual' WHERE categoria = 'Abono';`,
    `CREATE TABLE IF NOT EXISTS auditoria (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      usuario_id UUID REFERENCES usuarios(id) ON DELETE SET NULL,
      usuario_nombre TEXT NOT NULL,
      usuario_rol TEXT NOT NULL,
      accion TEXT NOT NULL,
      modulo TEXT NOT NULL,
      detalle TEXT NOT NULL,
      ip_address TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );`,
    `CREATE TABLE IF NOT EXISTS autenticadores_biometricos (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      credential_id TEXT NOT NULL UNIQUE,
      public_key TEXT NOT NULL,
      counter INTEGER NOT NULL DEFAULT 0,
      device_type TEXT NOT NULL DEFAULT 'singleDevice',
      backed_up BOOLEAN NOT NULL DEFAULT false,
      transports TEXT,
      nombre_dispositivo TEXT NOT NULL DEFAULT 'Dispositivo Biométrico',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      last_used_at TIMESTAMPTZ
    );`,
    `CREATE TABLE IF NOT EXISTS suscripciones_push (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT,
      nombre_dispositivo TEXT DEFAULT 'Navegador Web',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      last_used_at TIMESTAMPTZ
    );`,
  ];

  for (const q of queries) {
    try {
      await conn.unsafe(q);
    } catch (err) {
      // Ignorar si ya está aplicada
    }
  }

  globalForDb.schemaChecked = true;
}

// Ejecución no bloqueante al inicio del runtime en el servidor
if (typeof window === "undefined" && process.env.NEXT_PHASE !== "phase-production-build") {
  ensureDatabaseSchema().catch(() => {});
}


