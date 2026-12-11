import { pgTable, text, timestamp, uuid, numeric, integer, pgEnum, boolean } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// 1. Enums
export const condicionIvaEnum = pgEnum("condicion_iva_enum", [
  "Responsable Inscripto",
  "Monotributo",
  "Consumidor Final",
  "Exento"
]);

export const tipoItemEnum = pgEnum("tipo_item_enum", [
  "Fijo",
  "Consumible",
  "Servicio"
]);

export const estadoProyectoEnum = pgEnum("estado_proyecto_enum", [
  "Borrador_Bot",
  "Pendiente_Aprobacion_Cliente",
  "Aprobado",
  "En_Ejecucion",
  "Finalizado",
  "Cancelado"
]);

export const tipoDatoBovedaEnum = pgEnum("tipo_dato_boveda_enum", [
  "Password",
  "IP_Publica",
  "AnyDesk_ID",
  "Config_Router",
  "Otro"
]);

export const tipoTransaccionEnum = pgEnum("tipo_transaccion_enum", [
  "Ingreso",
  "Egreso"
]);

export const categoriaTransaccionEnum = pgEnum("categoria_transaccion_enum", [
  "Hardware",
  "Cloud",
  "Movilidad",
  "Honorarios",
  "Abono",
  "Otros"
]);

export const monedaEnum = pgEnum("moneda_enum", [
  "ARS",
  "USDT"
]);

export const metodoPagoEnum = pgEnum("metodo_pago_enum", [
  "Efectivo",
  "Transferencia",
  "Tarjeta Virtual/Crypto"
]);

export const estadoPagoEnum = pgEnum("estado_pago_enum", [
  "Pagado",
  "Pendiente"
]);

export const rolEnum = pgEnum("rol_enum", [
  "SuperAdmin",
  "Admin",
  "Tecnico"
]);

// 2. Tablas
export const usuarios = pgTable("usuarios", {
  id: uuid("id").primaryKey().defaultRandom(),
  nombre: text("nombre").notNull(),
  email: text("email").notNull().unique(),
  password_hash: text("password_hash").notNull(),
  rol: rolEnum("rol").default("Tecnico").notNull(),
  telefono: text("telefono"),
  especialidad: text("especialidad"),
  activo: boolean("activo").default(true).notNull(),
  last_login_at: timestamp("last_login_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
export const clientes = pgTable("clientes", {
  id: uuid("id").primaryKey().defaultRandom(),
  nombre_razon_social: text("nombre_razon_social").notNull(),
  telefono: text("telefono").unique(),
  cuit_cuil: text("cuit_cuil"),
  condicion_iva: condicionIvaEnum("condicion_iva"),
  direccion: text("direccion"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const categoriasInventario = pgTable("categorias_inventario", {
  id: uuid("id").primaryKey().defaultRandom(),
  nombre: text("nombre").notNull().unique(),
  tipo_asociado: text("tipo_asociado").notNull().default("Producto"), // "Producto" | "Servicio" | "Ambos"
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const inventario = pgTable("inventario", {
  id: uuid("id").primaryKey().defaultRandom(),
  sku: text("sku").unique(),
  nombre: text("nombre").notNull(),
  tipo: tipoItemEnum("tipo").notNull(),
  categoria: text("categoria"),
  precio_unitario: numeric("precio_unitario", { precision: 10, scale: 2 }).notNull().default("0.00"),
  stock_actual: integer("stock_actual").default(0),
  stock_minimo: integer("stock_minimo").default(0),
  origen_stock: text("origen_stock").notNull().default("Propio"), // "Propio" | "Proveedor"
  proveedor_nombre: text("proveedor_nombre"),
  proveedor_url: text("proveedor_url"),
  precio_proveedor_lista: numeric("precio_proveedor_lista", { precision: 12, scale: 2 }),
  recargo_venta_pct: numeric("recargo_venta_pct", { precision: 5, scale: 2 }).default("0.00"),
  descuento_gremio_pct: numeric("descuento_gremio_pct", { precision: 5, scale: 2 }).default("0.00"),
  precio_gremio: numeric("precio_gremio", { precision: 12, scale: 2 }),
  stock_proveedor: integer("stock_proveedor"),
  proveedor_disponible: boolean("proveedor_disponible").default(true),
  ultima_sincronizacion_at: timestamp("ultima_sincronizacion_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const configuracionErp = pgTable("configuracion_erp", {
  clave: text("clave").primaryKey(),
  valor: text("valor").notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const proyectos = pgTable("proyectos", {
  id: uuid("id").primaryKey().defaultRandom(),
  cliente_id: uuid("cliente_id").references(() => clientes.id, { onDelete: "restrict" }).notNull(),
  estado: estadoProyectoEnum("estado").default("Borrador_Bot").notNull(),
  notas_tecnicas: text("notas_tecnicas"),
  total_estimado: numeric("total_estimado", { precision: 12, scale: 2 }).default("0.00"),
  total_final: numeric("total_final", { precision: 12, scale: 2 }).default("0.00"),
  stock_descontado: boolean("stock_descontado").default(false).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const itemsProyecto = pgTable("items_proyecto", {
  id: uuid("id").primaryKey().defaultRandom(),
  proyecto_id: uuid("proyecto_id").references(() => proyectos.id, { onDelete: "cascade" }).notNull(),
  inventario_id: uuid("inventario_id").references(() => inventario.id, { onDelete: "restrict" }).notNull(),
  precio_congelado: numeric("precio_congelado", { precision: 10, scale: 2 }).notNull(),
  cantidad_estimada: numeric("cantidad_estimada", { precision: 10, scale: 2 }).notNull().default("1.00"),
  cantidad_real: numeric("cantidad_real", { precision: 10, scale: 2 }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const tiposCredencialBoveda = pgTable("tipos_credencial_boveda", {
  id: uuid("id").primaryKey().defaultRandom(),
  nombre: text("nombre").notNull().unique(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const bovedaSeguridad = pgTable("boveda_seguridad", {
  id: uuid("id").primaryKey().defaultRandom(),
  proyecto_id: uuid("proyecto_id").references(() => proyectos.id, { onDelete: "cascade" }).notNull(),
  tipo_dato: text("tipo_dato").notNull(),
  descripcion: text("descripcion").notNull(),
  valor_encriptado: text("valor_encriptado"),
  archivo_url: text("archivo_url"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const categoriasFinanzas = pgTable("categorias_finanzas", {
  id: uuid("id").primaryKey().defaultRandom(),
  nombre: text("nombre").notNull().unique(),
  tipo_asociado: text("tipo_asociado").notNull().default("Ambos"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const repartosSocios = pgTable("repartos_socios", {
  id: uuid("id").primaryKey().defaultRandom(),
  fecha_reparto: timestamp("fecha_reparto", { withTimezone: true }).notNull().defaultNow(),
  moneda: monedaEnum("moneda").notNull().default("ARS"),
  balance_caja_momento: numeric("balance_caja_momento", { precision: 12, scale: 2 }).notNull(),
  monto_base_repartido: numeric("monto_base_repartido", { precision: 12, scale: 2 }).notNull(),
  socio1_nombre: text("socio1_nombre").notNull(),
  socio1_pct: numeric("socio1_pct", { precision: 5, scale: 2 }).notNull(),
  socio1_monto: numeric("socio1_monto", { precision: 12, scale: 2 }).notNull(),
  socio2_nombre: text("socio2_nombre").notNull(),
  socio2_pct: numeric("socio2_pct", { precision: 5, scale: 2 }).notNull(),
  socio2_monto: numeric("socio2_monto", { precision: 12, scale: 2 }).notNull(),
  reserva_pct: numeric("reserva_pct", { precision: 5, scale: 2 }).notNull(),
  reserva_monto: numeric("reserva_monto", { precision: 12, scale: 2 }).notNull(),
  notas: text("notas"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const transacciones = pgTable("transacciones", {
  id: uuid("id").primaryKey().defaultRandom(),
  proyecto_id: uuid("proyecto_id").references(() => proyectos.id, { onDelete: "set null" }),
  reparto_id: uuid("reparto_id").references(() => repartosSocios.id, { onDelete: "cascade" }),
  tipo: tipoTransaccionEnum("tipo").notNull(),
  categoria: text("categoria").notNull(),
  monto: numeric("monto", { precision: 12, scale: 2 }).notNull(),
  moneda: monedaEnum("moneda").notNull().default("ARS"),
  metodo_pago: metodoPagoEnum("metodo_pago").notNull().default("Transferencia"),
  estado: estadoPagoEnum("estado").notNull().default("Pagado"),
  es_operativo: boolean("es_operativo").notNull().default(true),
  descripcion: text("descripcion"),
  comprobante_url: text("comprobante_url"),
  fecha_transaccion: timestamp("fecha_transaccion", { withTimezone: true }).defaultNow(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const auditoria = pgTable("auditoria", {
  id: uuid("id").primaryKey().defaultRandom(),
  usuario_id: uuid("usuario_id").references(() => usuarios.id, { onDelete: "set null" }),
  usuario_nombre: text("usuario_nombre").notNull(),
  usuario_rol: text("usuario_rol").notNull(),
  accion: text("accion").notNull(),
  modulo: text("modulo").notNull(),
  detalle: text("detalle").notNull(),
  ip_address: text("ip_address"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const autenticadoresBiometricos = pgTable("autenticadores_biometricos", {
  id: uuid("id").primaryKey().defaultRandom(),
  usuario_id: uuid("usuario_id")
    .notNull()
    .references(() => usuarios.id, { onDelete: "cascade" }),
  credential_id: text("credential_id").notNull().unique(),
  public_key: text("public_key").notNull(),
  counter: integer("counter").notNull().default(0),
  device_type: text("device_type").notNull().default("singleDevice"),
  backed_up: boolean("backed_up").notNull().default(false),
  transports: text("transports"),
  nombre_dispositivo: text("nombre_dispositivo").notNull().default("Dispositivo Biométrico"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  last_used_at: timestamp("last_used_at", { withTimezone: true }),
});

export const suscripcionesPush = pgTable("suscripciones_push", {
  id: uuid("id").primaryKey().defaultRandom(),
  usuario_id: uuid("usuario_id")
    .notNull()
    .references(() => usuarios.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  user_agent: text("user_agent"),
  nombre_dispositivo: text("nombre_dispositivo").default("Navegador Web"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  last_used_at: timestamp("last_used_at", { withTimezone: true }),
});

// 3. Relaciones (Drizzle Relations)
export const usuariosRelations = relations(usuarios, ({ many }) => ({
  autenticadores: many(autenticadoresBiometricos),
  suscripcionesPush: many(suscripcionesPush),
}));

export const suscripcionesPushRelations = relations(suscripcionesPush, ({ one }) => ({
  usuario: one(usuarios, {
    fields: [suscripcionesPush.usuario_id],
    references: [usuarios.id],
  }),
}));

export const autenticadoresBiometricosRelations = relations(autenticadoresBiometricos, ({ one }) => ({
  usuario: one(usuarios, {
    fields: [autenticadoresBiometricos.usuario_id],
    references: [usuarios.id],
  }),
}));
export const clientesRelations = relations(clientes, ({ many }) => ({
  proyectos: many(proyectos),
}));

export const proyectosRelations = relations(proyectos, ({ one, many }) => ({
  cliente: one(clientes, {
    fields: [proyectos.cliente_id],
    references: [clientes.id],
  }),
  items: many(itemsProyecto),
  boveda: many(bovedaSeguridad),
  transacciones: many(transacciones),
}));

export const inventarioRelations = relations(inventario, ({ many }) => ({
  itemsProyecto: many(itemsProyecto),
}));

export const itemsProyectoRelations = relations(itemsProyecto, ({ one }) => ({
  proyecto: one(proyectos, {
    fields: [itemsProyecto.proyecto_id],
    references: [proyectos.id],
  }),
  inventario: one(inventario, {
    fields: [itemsProyecto.inventario_id],
    references: [inventario.id],
  }),
}));

export const bovedaSeguridadRelations = relations(bovedaSeguridad, ({ one }) => ({
  proyecto: one(proyectos, {
    fields: [bovedaSeguridad.proyecto_id],
    references: [proyectos.id],
  }),
}));

export const repartosSociosRelations = relations(repartosSocios, ({ many }) => ({
  transacciones: many(transacciones),
}));

export const transaccionesRelations = relations(transacciones, ({ one }) => ({
  proyecto: one(proyectos, {
    fields: [transacciones.proyecto_id],
    references: [proyectos.id],
  }),
  reparto: one(repartosSocios, {
    fields: [transacciones.reparto_id],
    references: [repartosSocios.id],
  }),
}));
