export type CondicionIva = 'Responsable Inscripto' | 'Monotributo' | 'Consumidor Final' | 'Exento';
export type TipoItem = 'Fijo' | 'Consumible' | 'Servicio';
export type OrigenStock = 'Propio' | 'Proveedor';
export type EstadoProyecto = 'Borrador_Bot' | 'Pendiente_Aprobacion_Cliente' | 'Aprobado' | 'En_Ejecucion' | 'Finalizado' | 'Cancelado';
export type TipoDatoBoveda = string;
export type TipoTransaccion = 'Ingreso' | 'Egreso';

export interface TipoCredencialBoveda {
  id: string; // UUID
  nombre: string;
  created_at?: string;
}

export interface Cliente {
  id: string; // UUID
  nombre_razon_social: string;
  telefono?: string;
  cuit_cuil?: string;
  condicion_iva?: CondicionIva;
  direccion?: string;
  created_at?: string;
  total_proyectos?: number;
  proyectos_activos?: number;
}

export interface CategoriaInventario {
  id: string; // UUID
  nombre: string;
  tipo_asociado: 'Producto' | 'Servicio' | 'Ambos';
  created_at?: string;
}

export interface Inventario {
  id: string; // UUID
  sku?: string;
  nombre: string;
  tipo: TipoItem;
  categoria?: string | null;
  precio_unitario: number;
  stock_actual?: number;
  stock_minimo?: number;
  origen_stock?: OrigenStock;
  proveedor_nombre?: string | null;
  proveedor_url?: string | null;
  precio_proveedor_lista?: number | null;
  recargo_venta_pct?: number | null;
  descuento_gremio_pct?: number | null;
  precio_gremio?: number | null;
  stock_proveedor?: number | null;
  proveedor_disponible?: boolean | null;
  ultima_sincronizacion_at?: string | null;
  created_at?: string;
}

export interface Proyecto {
  id: string; // UUID
  cliente_id: string; // UUID
  estado?: EstadoProyecto;
  notas_tecnicas?: string;
  total_estimado?: number;
  total_final?: number;
  stock_descontado?: boolean;
  created_at?: string;
}

export interface ItemProyecto {
  id: string; // UUID
  proyecto_id: string; // UUID
  inventario_id: string; // UUID
  precio_congelado: number;
  cantidad_estimada?: number;
  cantidad_real?: number | null;
  created_at?: string;
}

export interface BovedaSeguridad {
  id: string; // UUID
  proyecto_id: string; // UUID
  tipo_dato: TipoDatoBoveda;
  descripcion: string;
  valor_encriptado?: string;
  archivo_url?: string;
  created_at?: string;
}

export type CategoriaTransaccion = string;
export type Moneda = 'ARS' | 'USDT';
export type MetodoPago = 'Efectivo' | 'Transferencia' | 'Tarjeta Virtual/Crypto';
export type EstadoPago = 'Pagado' | 'Pendiente';

export interface CategoriaFinanzas {
  id: string;
  nombre: string;
  tipo_asociado: 'Ingreso' | 'Egreso' | 'Ambos';
  created_at?: string;
}

export interface Transaccion {
  id: string; // UUID
  proyecto_id?: string; // UUID
  reparto_id?: string | null; // UUID
  tipo: TipoTransaccion;
  categoria: CategoriaTransaccion;
  monto: number;
  moneda: Moneda;
  metodo_pago: MetodoPago;
  estado: EstadoPago;
  es_operativo?: boolean;
  descripcion?: string;
  comprobante_url?: string | null;
  fecha_transaccion?: string;
  created_at?: string;
}

export interface RepartoTransaccionLink {
  id: string;
  descripcion?: string | null;
  monto: number;
  metodo_pago: MetodoPago;
  comprobante_url?: string | null;
}

export interface RepartoSocios {
  id: string;
  fecha_reparto: string;
  moneda: Moneda;
  balance_caja_momento: number;
  monto_base_repartido: number;
  socio1_nombre: string;
  socio1_pct: number;
  socio1_monto: number;
  socio2_nombre: string;
  socio2_pct: number;
  socio2_monto: number;
  reserva_pct: number;
  reserva_monto: number;
  notas?: string | null;
  created_at?: string;
  transacciones?: RepartoTransaccionLink[];
}

export type Rol = 'SuperAdmin' | 'Admin' | 'Tecnico';

export interface Usuario {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
  telefono?: string | null;
  especialidad?: string | null;
  activo: boolean;
  last_login_at?: string | null;
  created_at?: string;
}

export interface RentabilidadProyecto {
  id: string;
  clienteNombre: string;
  estado: string;
  totalEstimado: number;
  totalFinal: number;
  stockDescontado: boolean;
  fechaCreacion: string;
  ingresosARS: number;
  egresosARS: number;
  netoARS: number;
  margenARS: number;
  ingresosUSDT: number;
  egresosUSDT: number;
  netoUSDT: number;
  totalMovimientos: number;
}

export interface LogAuditoria {
  id: string;
  usuario_id?: string | null;
  usuario_nombre: string;
  usuario_rol: string;
  accion: string;
  modulo: "Finanzas" | "Boveda" | "Proyectos" | "Inventario" | "Usuarios" | "Seguridad" | "General";
  detalle: string;
  ip_address?: string | null;
  created_at?: string;
}

export interface SuscripcionPush {
  id: string; // UUID
  usuario_id: string; // UUID
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent?: string | null;
  nombre_dispositivo?: string | null;
  created_at?: string;
  last_used_at?: string | null;
}



