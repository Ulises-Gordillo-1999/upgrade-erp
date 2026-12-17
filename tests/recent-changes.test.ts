import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  matchesPeriodoFiltro,
  stepPeriodoMensual,
  getPeriodoLabel,
} from "../src/utils/finanzasPeriodo";
import {
  generateBudgetMessage,
  sanitizeWhatsAppPhone,
} from "../src/utils/whatsapp";
import {
  calcularCuentaCorrienteProyecto,
  esTransaccionLiquidacionCierre,
  generarDescripcionLiquidacion,
} from "../src/utils/proyectoCuentaCorriente";
import {
  normalizarNombreInventario,
  analizarDuplicadosInventario,
  detectarIdsPosiblesDuplicadosEnCatalogo,
  clasificarCandidatosUnificacion,
  coincideBusquedaRelacionalInventario,
  esProductoComboOKit,
} from "../src/utils/inventarioDuplicados";
import {
  validarUrlProveedor,
  calcularPreciosProveedor,
  parsearMonedaArgentinaTexto,
  extraerDatosProductoTiendanubeHtml,
} from "../src/utils/proveedorPricing";
import {
  calcularCajaDisponibleARS,
  calcularDistribucionSocios,
} from "../src/utils/repartoSocios";
import {
  canDeleteAuditLogs,
  filtrarUuidsValidos,
} from "../src/utils/auditoriaPermisos";

const ROOT = process.cwd();

// ============================================================================
// 1. PRUEBAS UNITARIAS: Filtro de Período Contable (Argentina UTC-3)
// ============================================================================
test("finanzasPeriodo: 'este_mes' filtra correctamente límites exactos de UTC-3", () => {
  // Referencia: Martes 1 de Diciembre 2026, 16:00 ART
  const now = new Date("2026-12-01T16:00:00.000-03:00");

  // 30 Nov 23:59:59 ART (02:59:59 UTC del 1 Dic) -> NO es Diciembre en Argentina
  assert.equal(
    matchesPeriodoFiltro("2026-12-01T02:59:59.000Z", "este_mes", "", "", now),
    false
  );
  // 1 Dic 00:00:00 ART (03:00:00 UTC del 1 Dic) -> SÍ es Diciembre en Argentina
  assert.equal(
    matchesPeriodoFiltro("2026-12-01T03:00:00.000Z", "este_mes", "", "", now),
    true
  );
  // 31 Dic 23:59:59 ART (02:59:59 UTC del 1 Ene 2027) -> SÍ es Diciembre 2026
  assert.equal(
    matchesPeriodoFiltro("2027-01-01T02:59:59.000Z", "este_mes", "", "", now),
    true
  );
  // 1 Ene 2027 00:00:00 ART (03:00:00 UTC) -> NO es Diciembre 2026
  assert.equal(
    matchesPeriodoFiltro("2027-01-01T03:00:00.000Z", "este_mes", "", "", now),
    false
  );
});

test("finanzasPeriodo: 'mes_anterior' cruza cambio de año (Enero -> Diciembre año anterior)", () => {
  const now = new Date("2027-01-05T10:00:00.000-03:00");

  assert.equal(
    matchesPeriodoFiltro("2026-12-15T15:00:00.000-03:00", "mes_anterior", "", "", now),
    true
  );
  assert.equal(
    matchesPeriodoFiltro("2027-01-01T10:00:00.000-03:00", "mes_anterior", "", "", now),
    false
  );
  assert.equal(
    matchesPeriodoFiltro("2026-11-30T23:59:59.000-03:00", "mes_anterior", "", "", now),
    false
  );
});

test("finanzasPeriodo: 'mes:YYYY-MM' respeta febrero bisiesto y no bisiesto", () => {
  const now = new Date("2026-12-01T16:00:00.000-03:00");

  // 2024 fue bisiesto (29 días)
  assert.equal(
    matchesPeriodoFiltro("2024-02-29T18:00:00.000-03:00", "mes:2024-02", "", "", now),
    true
  );
  assert.equal(
    matchesPeriodoFiltro("2024-03-01T00:00:00.000-03:00", "mes:2024-02", "", "", now),
    false
  );
  // 2026 noviembre (30 días)
  assert.equal(
    matchesPeriodoFiltro("2026-11-29T16:05:00.000-03:00", "mes:2026-11", "", "", now),
    true
  );
  assert.equal(
    matchesPeriodoFiltro("2026-12-01T00:00:00.000-03:00", "mes:2026-11", "", "", now),
    false
  );
});

test("finanzasPeriodo: 'hoy', 'ultimos_7', 'este_ano' y 'personalizado'", () => {
  const now = new Date("2026-12-01T16:00:00.000-03:00");

  assert.equal(
    matchesPeriodoFiltro("2026-12-01T00:01:00.000-03:00", "hoy", "", "", now),
    true
  );
  assert.equal(
    matchesPeriodoFiltro("2026-11-30T23:59:00.000-03:00", "hoy", "", "", now),
    false
  );
  assert.equal(
    matchesPeriodoFiltro("2026-11-26T10:00:00.000-03:00", "ultimos_7", "", "", now),
    true
  );
  assert.equal(
    matchesPeriodoFiltro("2026-11-20T10:00:00.000-03:00", "ultimos_7", "", "", now),
    false
  );
  assert.equal(
    matchesPeriodoFiltro("2026-01-01T00:00:00.000-03:00", "este_ano", "", "", now),
    true
  );
  assert.equal(
    matchesPeriodoFiltro("2025-12-31T23:59:59.000-03:00", "este_ano", "", "", now),
    false
  );
  assert.equal(
    matchesPeriodoFiltro(
      "2026-11-18T11:06:00.000-03:00",
      "personalizado",
      "2026-11-10",
      "2026-11-20",
      now
    ),
    true
  );
  assert.equal(
    matchesPeriodoFiltro(
      "2026-11-21T00:00:01.000-03:00",
      "personalizado",
      "2026-11-10",
      "2026-11-20",
      now
    ),
    false
  );
});

test("stepPeriodoMensual navega mes a mes y cruza de año correctamente", () => {
  const now = new Date("2026-12-01T16:00:00.000-03:00");

  assert.equal(stepPeriodoMensual("este_mes", -1, now), "mes_anterior");
  assert.equal(stepPeriodoMensual("mes_anterior", -1, now), "mes:2026-10");
  assert.equal(stepPeriodoMensual("mes:2026-10", 1, now), "mes_anterior");
  assert.equal(stepPeriodoMensual("mes_anterior", 1, now), "este_mes");
  assert.equal(stepPeriodoMensual("este_mes", 1, now), "mes:2027-01");
  assert.equal(stepPeriodoMensual("mes:2026-01", -1, now), "mes:2025-12");

  assert.equal(getPeriodoLabel("mes:2026-10"), "Octubre 2026");
  assert.equal(getPeriodoLabel("hoy"), "Hoy");
  assert.equal(getPeriodoLabel("todos"), "Todo el Histórico");
});

// ============================================================================
// 2. PRUEBAS UNITARIAS: Coherencia de Presupuesto en WhatsApp (v1.26.2)
// ============================================================================
test("whatsapp: generateBudgetMessage usa la suma real de ítems aunque totalEstimado difiera", () => {
  const msg = generateBudgetMessage({
    proyectoId: "0f89fd9e-1234-5678-90ab-cdef12345678",
    clienteNombre: "Zahira Saleme",
    estado: "Pendiente_Aprobacion_Cliente",
    totalEstimado: 476208.04,
    totalFinal: 556389.04,
    items: [
      { cantidad: 1, nombre: "Combo Cámara", tipo: "Fijo", precioUnitario: 248774, subtotal: 248774 },
      { cantidad: 3, nombre: "Instalación", tipo: "Servicio", precioUnitario: 75000, subtotal: 225000 },
      { cantidad: 3, nombre: "Caja Estanca", tipo: "Fijo", precioUnitario: 5181, subtotal: 15543 },
      { cantidad: 1, nombre: "Cable UTP", tipo: "Consumible", precioUnitario: 2153.04, subtotal: 2153.04 },
      { cantidad: 1, nombre: "Cámara Interior", tipo: "Fijo", precioUnitario: 64919, subtotal: 64919 },
    ],
  });

  // 248774 + 225000 + 15543 + 2153.04 + 64919 = 556389.04 -> redondeado sin decimales $556.389
  assert.match(msg, /556\.389/);
  assert.doesNotMatch(msg, /476\.208/);
});

test("whatsapp: sanitizeWhatsAppPhone normaliza teléfonos argentinos", () => {
  assert.equal(sanitizeWhatsAppPhone("3834018898"), "5493834018898");
  assert.equal(sanitizeWhatsAppPhone("0383-401-8898"), "5493834018898");
  assert.equal(sanitizeWhatsAppPhone("+54 9 3834 018898"), "5493834018898");
});

// ============================================================================
// 3. PRUEBAS DE REGRESIÓN ARQUITECTURAL (Cambios v1.26.0 -> v1.28.1)
// ============================================================================
test("regresión v1.28.1: PeriodoFilterDropdown, ClienteCombobox y ProyectoCombobox usan createPortal con z-[9999]", () => {
  const files = [
    "src/components/finanzas/PeriodoFilterDropdown.tsx",
    "src/components/clientes/ClienteCombobox.tsx",
    "src/components/proyectos/ProyectoCombobox.tsx",
  ];

  for (const relPath of files) {
    const src = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    assert.match(src, /createPortal\(/, `${relPath} debe usar createPortal`);
    assert.match(src, /document\.body/, `${relPath} debe montarse en document.body`);
    assert.match(src, /z-\[9999\]/, `${relPath} debe usar z-[9999] para superar backdrop-blur`);
    assert.match(src, /getBoundingClientRect\(/, `${relPath} debe calcular posición viewport-aware`);
  }
});

test("regresión v1.28.0: updateEstadoProyecto('Finalizado') NO descuenta stock automáticamente", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/app/actions/proyectos.ts"), "utf8");
  const startIdx = src.indexOf("export async function updateEstadoProyecto");
  const endIdx = src.indexOf("export async function addItemToProyecto");
  assert.ok(startIdx !== -1 && endIdx > startIdx);

  const fnBody = src.slice(startIdx, endIdx);
  assert.doesNotMatch(
    fnBody,
    /stock_descontado:\s*true/,
    "updateEstadoProyecto no debe marcar stock_descontado: true al pasar a Finalizado"
  );
  assert.doesNotMatch(
    fnBody,
    /estado === "Finalizado" && !proyectoData\.stock_descontado/,
    "updateEstadoProyecto no debe descontar stock automáticamente"
  );
});

test("regresión v1.27.1: cerrarProyectoConLiquidacion solo busca Ingresos de Liquidación (nunca pisa Egresos)", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/app/actions/proyectos.ts"), "utf8");
  const startIdx = src.indexOf("export async function cerrarProyectoConLiquidacion");
  const endIdx = src.indexOf("export async function removeItemFromProyecto");
  assert.ok(startIdx !== -1 && endIdx > startIdx);

  const fnBody = src.slice(startIdx, endIdx);
  assert.match(fnBody, /eq\(transacciones\.tipo,\s*"Ingreso"\)/);
  assert.match(fnBody, /ilike\(transacciones\.descripcion,\s*"Liquidación Cierre de Obra%"\)/);
  assert.match(fnBody, /if \(!proyecto\.stock_descontado\)/);
});

test("regresión v1.26.1: TransaccionFormModal nunca sobreescribe el monto al seleccionar un proyecto", () => {
  const src = fs.readFileSync(
    path.join(ROOT, "src/components/finanzas/TransaccionFormModal.tsx"),
    "utf8"
  );
  // Solo debe aparecer setMonto dentro del input onChange y del botón voluntario "Usar Total"
  assert.doesNotMatch(
    src,
    /onChange=\{.*setProyectoId[\s\S]*?setMonto\(/,
    "ProyectoCombobox onChange no debe invocar setMonto automáticamente"
  );
});

test("regresión v1.26.2: ExportarPDFButton calcula el total a partir de subtotalMateriales + subtotalServicios", () => {
  const src = fs.readFileSync(
    path.join(ROOT, "src/components/proyectos/ExportarPDFButton.tsx"),
    "utf8"
  );
  assert.match(src, /const totalCalculado = subtotalMateriales \+ subtotalServicios/);
});

test("regresión v1.28.0: proyectos/[id]/page.tsx desacopla isFinalizado de isLiquidado", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/app/proyectos/[id]/page.tsx"), "utf8");
  assert.match(src, /const isLiquidado = Boolean\(proyecto\.stock_descontado\)/);
  assert.match(src, /Pendiente de Liquidar/);

  // Las DOS instancias de <CerrarObraModal> (header desktop y dock móvil) deben usar isLiquidado.
  // Un solo match no alcanza: antes la barra móvil podía quedar con isFinalizado={isFinalizado}
  // y mostrar "Obra Liquidada" sin haber liquidado.
  const usos = src.match(/isFinalizado=\{isLiquidado\}/g) || [];
  assert.equal(usos.length, 2, "Ambas instancias de CerrarObraModal deben recibir isFinalizado={isLiquidado}");
  assert.doesNotMatch(src, /isFinalizado=\{isFinalizado\}/);
});

test("regresión v1.28.2: FinanzasTable usa botón PDF compacto sin texto y tooltip accesible WCAG", () => {
  const src = fs.readFileSync(
    path.join(ROOT, "src/components/finanzas/FinanzasTable.tsx"),
    "utf8"
  );
  assert.match(src, /role="tooltip"/);
  assert.match(src, /aria-describedby=/);
  assert.match(src, /aria-label="Exportar informe en PDF"/);
  assert.match(src, /sm:w-\[42px\] h-\[42px\]/);
});

// ============================================================================
// 4. PRUEBAS UNITARIAS Y REGRESIÓN: Cuenta Corriente y Señas de Proyecto (v1.29.0)
// ============================================================================
test("cuentaCorriente (CAT Estructuras): descuenta seña del 50% ($300k sobre $600k) evitando duplicar cobros", () => {
  const cuenta = calcularCuentaCorrienteProyecto(
    [
      {
        id: "tx-sena-1",
        tipo: "Ingreso",
        monto: "300000.00",
        moneda: "ARS",
        estado: "Pagado",
        descripcion: "Seña - CAT Estructuras",
      },
    ],
    600000
  );

  assert.equal(cuenta.ingresosPreviosARS, 300000);
  assert.equal(cuenta.cantidadPagosPrevios, 1);
  assert.equal(cuenta.saldoSugeridoCierreARS, 300000);
  assert.equal(cuenta.saldoPendienteActualARS, 300000);
  assert.equal(cuenta.excedentePrevioARS, 0);
});

test("cuentaCorriente: ajusta saldo restante dinámicamente cuando sube el consumo real de cable", () => {
  // Presupuesto $600k, seña $300k, pero en obra se usó más cable y la liquidación final sube a $650k
  const cuenta = calcularCuentaCorrienteProyecto(
    [
      {
        id: "tx-sena-1",
        tipo: "Ingreso",
        monto: 300000,
        moneda: "ARS",
        estado: "Pagado",
        descripcion: "Anticipo 50%",
      },
    ],
    650000
  );

  assert.equal(cuenta.saldoSugeridoCierreARS, 350000);
});

test("cuentaCorriente: Egresos de materiales NUNCA alteran lo que debe abonar el cliente", () => {
  const cuenta = calcularCuentaCorrienteProyecto(
    [
      {
        id: "tx-sena-1",
        tipo: "Ingreso",
        monto: 300000,
        moneda: "ARS",
        estado: "Pagado",
        descripcion: "Seña - CAT Estructuras",
      },
      {
        id: "tx-gasto-1",
        tipo: "Egreso",
        monto: 193776.56,
        moneda: "ARS",
        estado: "Pagado",
        descripcion: "Compra kit videoportero Hikvision",
      },
    ],
    600000
  );

  assert.equal(cuenta.egresosARS, 193776.56);
  assert.equal(cuenta.saldoSugeridoCierreARS, 300000);
  assert.equal(cuenta.saldoPendienteActualARS, 300000);
});

test("cuentaCorriente: idempotencia total al re-liquidar una obra que ya tiene asiento de Cierre de Obra", () => {
  const txs = [
    {
      id: "tx-sena-1",
      tipo: "Ingreso",
      monto: 300000,
      moneda: "ARS",
      estado: "Pagado",
      descripcion: "Seña - CAT Estructuras",
    },
    {
      id: "tx-cierre-1",
      tipo: "Ingreso",
      monto: 300000,
      moneda: "ARS",
      estado: "Pagado",
      descripcion: "Liquidación Cierre de Obra (Saldo Restante) - Cliente: CAT Estructuras",
    },
  ];

  assert.equal(
    esTransaccionLiquidacionCierre(
      "Liquidación Cierre de Obra (Saldo Restante) - Cliente: CAT Estructuras"
    ),
    true
  );
  assert.equal(
    esTransaccionLiquidacionCierre(
      "Liquidación Cierre de Obra (Pago Parcial) - Cliente: CAT Estructuras"
    ),
    true
  );
  assert.equal(esTransaccionLiquidacionCierre("Seña - CAT Estructuras"), false);

  const cuenta = calcularCuentaCorrienteProyecto(txs, 600000);
  // Al reabrir el modal de cierre, el saldo sugerido del asiento de cierre sigue siendo $300k (no $0)
  assert.equal(cuenta.ingresosPreviosARS, 300000);
  assert.equal(cuenta.liquidacionCierreARS, 300000);
  assert.equal(cuenta.saldoSugeridoCierreARS, 300000);
  // Pero en la vista general del proyecto, ya está 100% saldado ($300k + $300k = $600k -> pendiente $0)
  assert.equal(cuenta.totalIngresosRegistradosARS, 600000);
  assert.equal(cuenta.saldoPendienteActualARS, 0);
});

test("cuentaCorriente: pago anticipado del 100% y detección de excedente + exclusión al editar transacción", () => {
  const cubierto100 = calcularCuentaCorrienteProyecto(
    [{ id: "tx-1", tipo: "Ingreso", monto: 600000, moneda: "ARS", descripcion: "Pago total anticipado" }],
    600000
  );
  assert.equal(cubierto100.saldoSugeridoCierreARS, 0);
  assert.equal(cubierto100.excedentePrevioARS, 0);

  // Al editar tx-1 en TransaccionFormModal, se excluye a sí misma para no duplicarse
  const editandoTx1 = calcularCuentaCorrienteProyecto(
    [{ id: "tx-1", tipo: "Ingreso", monto: 600000, moneda: "ARS", descripcion: "Pago total anticipado" }],
    600000,
    "tx-1"
  );
  assert.equal(editandoTx1.saldoPendienteActualARS, 600000);

  // Si en obra se consumió menos cable y el total bajó a $550k habiendo cobrado $600k
  const conExcedente = calcularCuentaCorrienteProyecto(
    [{ id: "tx-1", tipo: "Ingreso", monto: 600000, moneda: "ARS", descripcion: "Anticipo" }],
    550000
  );
  assert.equal(conExcedente.saldoSugeridoCierreARS, 0);
  assert.equal(conExcedente.excedentePrevioARS, 50000);
});

test("generarDescripcionLiquidacion: preserva siempre prefijo idempotente y distingue Saldo Restante vs Pago Parcial", () => {
  assert.equal(
    generarDescripcionLiquidacion("CAT Estructuras", 300000, 300000, 300000),
    "Liquidación Cierre de Obra (Saldo Restante) - Cliente: CAT Estructuras"
  );
  assert.equal(
    generarDescripcionLiquidacion("CAT Estructuras", 150000, 300000, 300000),
    "Liquidación Cierre de Obra (Pago Parcial) - Cliente: CAT Estructuras"
  );
  assert.equal(
    generarDescripcionLiquidacion("Brahim Saleme", 600000, 600000, 0),
    "Liquidación Cierre de Obra - Cliente: Brahim Saleme"
  );
});

test("regresión v1.29.0: CerrarObraModal permite editar manualmente el monto a cobrar y lo envía a cerrarProyectoConLiquidacion", () => {
  const modalSrc = fs.readFileSync(
    path.join(ROOT, "src/components/proyectos/CerrarObraModal.tsx"),
    "utf8"
  );
  assert.match(modalSrc, /id="monto-liquidacion-input"/);
  assert.match(modalSrc, /transaccion_monto:\s*montoEfectivo/);
  assert.match(modalSrc, /calcularCuentaCorrienteProyecto/);

  const actionSrc = fs.readFileSync(
    path.join(ROOT, "src/app/actions/proyectos.ts"),
    "utf8"
  );
  assert.match(actionSrc, /transaccion_monto\?:\s*number/);
  assert.match(actionSrc, /calcularCuentaCorrienteProyecto\(txsPrevias,\s*totalFinalProyecto\)/);
});

// ============================================================================
// 5. PRUEBAS UNITARIAS Y REGRESIÓN: Anti-Duplicados de Inventario y Error #441 (v1.30.0)
// ============================================================================
test("inventarioDuplicados: normaliza tildes, signos y espacios pero distingue capacidades distintas", () => {
  assert.equal(
    normalizarNombreInventario("  Combo Cámara Ezviz IP-Wifi  "),
    normalizarNombreInventario("combo camara ezviz ip wifi")
  );
  assert.notEqual(
    normalizarNombreInventario("Memoria SD Hiksemi Neo 32Gb"),
    normalizarNombreInventario("Memoria SD Hiksemi Neo 64Gb")
  );
});

test("inventarioDuplicados: detecta el caso real Combo Camara Ezviz (+ 2 Memorias vs + 2 Memorias SD)", () => {
  const catalogo = [
    {
      id: "e0a7ef91",
      nombre: "Combo Camara Ezviz Ip Wifi Exterior H3c 2mp 2.8mm - X2u + 2 Memorias",
      sku: null,
      tipo: "Fijo",
      precio_unitario: 248774,
      stock_actual: 9,
    },
    {
      id: "mem-32",
      nombre: "Memoria SD Hiksemi Neo 32Gb",
      sku: "SD-32",
      tipo: "Fijo",
      precio_unitario: 31623,
      stock_actual: 12,
    },
  ];

  // 1. Duplicado exacto (con tildes/mayúsculas distintas) -> bloqueo directo
  const exacto = analizarDuplicadosInventario(
    "Combo Cámara Ezviz IP Wifi Exterior H3c 2mp 2.8mm - X2u + 2 Memorias",
    null,
    catalogo
  );
  assert.equal(exacto.duplicadoExactoNombre?.id, "e0a7ef91");

  // 2. Casi idéntico ("... + 2 Memorias SD") -> altaSimilitud: true para ofrecer actualizar precio
  const casiIdentico = analizarDuplicadosInventario(
    "Combo Camara Ezviz Ip Wifi Exterior H3c 2mp 2.8mm - X2u + 2 Memorias SD",
    null,
    catalogo
  );
  assert.equal(casiIdentico.duplicadoExactoNombre, null);
  assert.ok(casiIdentico.similares.length > 0);
  assert.equal(casiIdentico.similares[0].item.id, "e0a7ef91");
  assert.equal(casiIdentico.similares[0].altaSimilitud, true);

  // 3. SKU repetido case-insensitive -> bloqueo directo
  const skuRepetido = analizarDuplicadosInventario(
    "Otro Producto",
    "sd-32",
    catalogo
  );
  assert.equal(skuRepetido.duplicadoExactoSku?.id, "mem-32");

  // 4. Capacidad distinta ("64Gb" vs "32Gb") -> NO marca altaSimilitud bloqueante
  const otraCapacidad = analizarDuplicadosInventario(
    "Memoria SD Hiksemi Neo 64Gb",
    null,
    catalogo
  );
  assert.equal(otraCapacidad.duplicadoExactoNombre, null);
  assert.equal(
    otraCapacidad.similares.some((s) => s.altaSimilitud),
    false
  );
});

test("inventarioDuplicados: detectarIdsPosiblesDuplicadosEnCatalogo identifica ambos combos repetidos", () => {
  const ids = detectarIdsPosiblesDuplicadosEnCatalogo([
    {
      id: "6ebe9e18",
      nombre: "Combo Camara Ezviz Ip Wifi Exterior H3c 2mp 2.8mm - X2u + 2 Memorias SD",
      tipo: "Fijo",
      precio_unitario: 260000,
    },
    {
      id: "e0a7ef91",
      nombre: "Combo Camara Ezviz Ip Wifi Exterior H3c 2mp 2.8mm - X2u + 2 Memorias",
      tipo: "Fijo",
      precio_unitario: 248774,
    },
    {
      id: "mem-32",
      nombre: "Memoria SD Hiksemi Neo 32Gb",
      tipo: "Fijo",
      precio_unitario: 31623,
    },
  ]);

  assert.equal(ids.has("6ebe9e18"), true);
  assert.equal(ids.has("e0a7ef91"), true);
  assert.equal(ids.has("mem-32"), false);
});

test("regresión v1.30.0: create/update/delete/unificar en inventario.ts devuelven objetos estructurados (sin throw Error / React #441)", () => {
  const src = fs.readFileSync(
    path.join(ROOT, "src/app/actions/inventario.ts"),
    "utf8"
  );
  const startIdx = src.indexOf("export async function createItemInventario");
  const endIdx = src.indexOf("export async function ajustarStockInventario");
  assert.ok(startIdx !== -1 && endIdx > startIdx);

  const actionsBody = src.slice(startIdx, endIdx);
  assert.doesNotMatch(
    actionsBody,
    /throw new Error\(/,
    "Las Server Actions de ítems de inventario no deben hacer throw new Error (provoca Minified React error #441 en producción)"
  );
  assert.match(actionsBody, /code:\s*"LINKED_TO_PROJECTS"/);
  assert.match(actionsBody, /code:\s*"DUPLICATE_NAME"/);
  assert.match(actionsBody, /export async function unificarItemInventario/);
});

// ============================================================================
// 6. PRUEBAS: Buscador Relacional de Unificación (v1.31.0)
// ============================================================================
const CATALOGO_UNIFICACION = [
  {
    id: "6ebe9e18",
    nombre: "Combo Camara Ezviz Ip Wifi Exterior H3c 2mp 2.8mm - X2u + 2 Memorias SD",
    tipo: "Fijo",
    categoria: "Cámaras HD & Seguridad",
    precio_unitario: 260000,
    stock_actual: 5,
  },
  {
    id: "bc2d4bed",
    nombre: "Camara Ezviz Ip Wifi Exterior H3C 2Mp 2.8Mm",
    tipo: "Fijo",
    categoria: "Cámaras HD & Seguridad",
    precio_unitario: 107301,
    stock_actual: 10,
  },
  {
    id: "combo-h8c",
    nombre: "Combo Camara Ezviz IP Wifi Exterior H8C 2MP 4MM - X2U + 2 Memorias SD",
    tipo: "Fijo",
    categoria: "Cámaras HD & Seguridad",
    precio_unitario: 290000,
    stock_actual: 5,
  },
  {
    id: "fuente-1",
    nombre: "Fuente 12V 3A Metal Ventilada Etheos",
    tipo: "Fijo",
    categoria: "Energía & Fuentes",
    precio_unitario: 15930,
    stock_actual: 1,
  },
  {
    id: "prensacable",
    nombre: "Prensacable 7/8",
    tipo: "Fijo",
    categoria: "Accesorios",
    precio_unitario: 1400,
    stock_actual: 15,
  },
];

const ORIGEN_COMBO_VIEJO = {
  id: "e0a7ef91",
  nombre: "Combo Camara Ezviz Ip Wifi Exterior H3c 2mp 2.8mm - X2u + 2 Memorias",
  categoria: "Cámaras HD & Seguridad",
  precio_unitario: 248774,
};

test("inventarioDuplicados: esProductoComboOKit distingue Combo/Kit/X2u de unidad individual", () => {
  assert.equal(esProductoComboOKit("Combo Camara Ezviz H3c - X2u + 2 Memorias"), true);
  assert.equal(esProductoComboOKit("Kit Videoportero Hikvision"), true);
  assert.equal(esProductoComboOKit("Camara Ezviz Ip Wifi Exterior H3C 2Mp 2.8Mm"), false);
});

test("inventarioDuplicados: la cámara individual NO se marca como repetida del Combo", () => {
  const ids = detectarIdsPosiblesDuplicadosEnCatalogo(
    CATALOGO_UNIFICACION.filter((i) => i.id !== "combo-h8c")
  );
  assert.equal(ids.has("bc2d4bed"), false);
});

test("clasificarCandidatosUnificacion: el Combo H3c viejo recomienda primero el Combo H3c y deja la cámara suelta y las fuentes abajo", () => {
  const res = clasificarCandidatosUnificacion(ORIGEN_COMBO_VIEJO, CATALOGO_UNIFICACION);

  assert.equal(res.recomendados[0].item.id, "6ebe9e18");
  assert.ok(res.recomendados[0].porcentajeSimilitud >= 80);
  assert.equal(res.recomendados[0].diferenciaPrecio, 260000 - 248774);

  // Rubros sin relación no aparecen entre recomendados
  const idsRecomendados = res.recomendados.map((r) => r.item.id);
  assert.equal(idsRecomendados.includes("fuente-1"), false);
  assert.equal(idsRecomendados.includes("prensacable"), false);

  // Los productos de otras categorías caen en "otros"
  const idsOtros = res.otros.map((o) => o.item.id);
  assert.ok(idsOtros.includes("fuente-1"));
  assert.ok(idsOtros.includes("prensacable"));

  // El origen nunca se ofrece como destino
  const todos = [...res.recomendados, ...res.mismaCategoria, ...res.otros];
  assert.equal(todos.some((t) => t.item.id === ORIGEN_COMBO_VIEJO.id), false);
});

test("coincideBusquedaRelacionalInventario: busca palabras sueltas en cualquier orden, sin tildes", () => {
  const combo = CATALOGO_UNIFICACION[0];
  assert.equal(coincideBusquedaRelacionalInventario(combo, "h3c combo"), true);
  assert.equal(coincideBusquedaRelacionalInventario(combo, "camaras seguridad"), true);
  assert.equal(coincideBusquedaRelacionalInventario(combo, "260000"), true);
  assert.equal(coincideBusquedaRelacionalInventario(combo, "fuente etheos"), false);

  const filtrado = clasificarCandidatosUnificacion(
    ORIGEN_COMBO_VIEJO,
    CATALOGO_UNIFICACION,
    "fuente 3a"
  );
  assert.equal(filtrado.totalCoincidencias, 1);
  assert.equal(filtrado.otros[0].item.id, "fuente-1");
});

test("regresión v1.31.0: DeleteInventarioButton usa el combobox relacional (sin <select> nativo de destino)", () => {
  const src = fs.readFileSync(
    path.join(ROOT, "src/components/inventario/DeleteInventarioButton.tsx"),
    "utf8"
  );
  assert.match(src, /InventarioUnificarCombobox/);
  assert.doesNotMatch(src, /<select/);

  const combo = fs.readFileSync(
    path.join(ROOT, "src/components/inventario/InventarioUnificarCombobox.tsx"),
    "utf8"
  );
  assert.match(combo, /createPortal\(/);
  assert.match(combo, /z-\[9999\]/);
  assert.match(combo, /clasificarCandidatosUnificacion/);
});

test("regresión v1.31.1: unificarItemInventario es atómico (db.transaction + FOR UPDATE + sync en tx)", () => {
  const src = fs.readFileSync(
    path.join(ROOT, "src/app/actions/inventario.ts"),
    "utf8"
  );
  const startIdx = src.indexOf("export async function unificarItemInventario");
  const endIdx = src.indexOf("export async function ajustarStockInventario");
  assert.ok(startIdx !== -1 && endIdx > startIdx);

  const fnBody = src.slice(startIdx, endIdx);
  assert.match(fnBody, /db\.transaction\(async \(tx\)/);
  assert.match(fnBody, /\.for\("update"\)/);
  assert.match(fnBody, /syncPreciosProyectosPendientesWithExecutor\(\s*tx,/);
  assert.doesNotMatch(
    fnBody,
    /\bawait db\.(select|update|delete|insert)\b/,
    "Todas las escrituras/lecturas dentro de unificarItemInventario deben pasar por tx"
  );
});

// ============================================================================
// 7. PRUEBAS UNITARIAS Y REGRESIÓN: Proveedor Externo Persaltum & Gremio (v1.32.0)
// ============================================================================
test("proveedorPricing: validarUrlProveedor acepta dominios Persaltum y bloquea URLs externas o SSRF", () => {
  const okMain = validarUrlProveedor(
    "https://www.persaltumsoluciones.com.ar/productos/CS-H8C-R100-1K2WKFL-X2/"
  );
  assert.equal(okMain.ok, true);
  if (okMain.ok) {
    assert.equal(okMain.proveedorNombre, "Persaltum");
  }

  const okSub = validarUrlProveedor(
    "gremio.persaltumsoluciones.com.ar/productos/kit-alarma/"
  );
  assert.equal(okSub.ok, true);
  if (okSub.ok) {
    assert.match(okSub.url, /^https:\/\//);
  }

  assert.equal(validarUrlProveedor("http://127.0.0.1/productos/x").ok, false);
  assert.equal(
    validarUrlProveedor("https://persaltum.evil.com/productos/x").ok,
    false
  );
  assert.equal(
    validarUrlProveedor("https://www.persaltumsoluciones.com.ar/").ok,
    false
  );
});

test("proveedorPricing: calcularPreciosProveedor aplica recargo sobre web y descuento gremio dinámicamente", () => {
  const sinRecargo = calcularPreciosProveedor({
    precioLista: 290578.6,
    recargoVentaPct: 0,
    descuentoGremioPct: 15,
  });
  assert.equal(sinRecargo.precioVentaCliente, 290578.6);
  assert.equal(sinRecargo.precioGremio, 246991.81);
  assert.equal(sinRecargo.margenGananciaARS, 43586.79);

  const conRecargo10 = calcularPreciosProveedor({
    precioLista: 290578.6,
    recargoVentaPct: 10,
    descuentoGremioPct: 15,
  });
  assert.equal(conRecargo10.precioVentaCliente, 319636.46);
  assert.equal(conRecargo10.precioGremio, 246991.81);
  assert.equal(conRecargo10.margenGananciaARS, 72644.65);
});

test("proveedorPricing: parsearMonedaArgentinaTexto e HTML Tiendanube extraen ficha Persaltum con stock y precio", () => {
  assert.equal(parsearMonedaArgentinaTexto("$261.520,74"), 261520.74);
  assert.equal(parsearMonedaArgentinaTexto("$290.578,60 ARS"), 290578.6);

  const sampleHtml = `
    <html>
      <head>
        <meta property="og:title" content="Combo Camara Ezviz IP Wifi Exterior H8C 2MP 4MM - X2U + 2 Memorias" />
        <meta property="tiendanube:stock" content="13" />
        <script type="application/ld+json">{"@type":"Product","name":"Combo Camara Ezviz IP Wifi Exterior H8C 2MP 4MM - X2U + 2 Memorias","sku":"CS-H8C-R100-1K2WKFL-X2","offers":{"price":"290578.6","availability":"https://schema.org/InStock"}}</script>
      </head>
      <body>
        <h1 id="product-name" data-store="product-name-300614667">Combo Camara Ezviz IP Wifi Exterior H8C 2MP 4MM - X2U + 2 Memorias</h1>
        <script>
          LS.variants = [{"product_id":300614667,"price_number":290578.6,"price_with_payment_discount_short":"$261.520,74","stock":13,"sku":"CS-H8C-R100-1K2WKFL-X2","available":true}];
        </script>
      </body>
    </html>
  `;

  const parsed = extraerDatosProductoTiendanubeHtml(sampleHtml);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(
      parsed.data.nombre,
      "Combo Camara Ezviz IP Wifi Exterior H8C 2MP 4MM - X2U + 2 Memorias"
    );
    assert.equal(parsed.data.sku, "CS-H8C-R100-1K2WKFL-X2");
    assert.equal(parsed.data.precioLista, 290578.6);
    assert.equal(parsed.data.precioTransferencia, 261520.74);
    assert.equal(parsed.data.stock, 13);
    assert.equal(parsed.data.disponible, true);
  }

  const outOfStockHtml = sampleHtml
    .replace('"stock":13', '"stock":0')
    .replace('"available":true', '"available":false')
    .replace('content="13"', 'content="0"');
  const parsedOut = extraerDatosProductoTiendanubeHtml(outOfStockHtml);
  assert.equal(parsedOut.ok, true);
  if (parsedOut.ok) {
    assert.equal(parsedOut.data.stock, 0);
    assert.equal(parsedOut.data.disponible, false);
  }
});

test("regresión v1.32.0: ítems de Proveedor no disparan stock crítico local ni quedan con stock negativo al liquidar", () => {
  const dashSrc = fs.readFileSync(
    path.join(ROOT, "src/app/actions/dashboard.ts"),
    "utf8"
  );
  assert.match(dashSrc, /ne\(inventario\.origen_stock,\s*"Proveedor"\)/);

  const notifSrc = fs.readFileSync(
    path.join(ROOT, "src/app/actions/notificaciones.ts"),
    "utf8"
  );
  assert.match(notifSrc, /ne\(inventario\.origen_stock,\s*"Proveedor"\)/);

  const projSrc = fs.readFileSync(
    path.join(ROOT, "src/app/actions/proyectos.ts"),
    "utf8"
  );
  const proveedorChecks = projSrc.match(/origen_stock === "Proveedor"/g) || [];
  assert.ok(
    proveedorChecks.length >= 2,
    "proyectos.ts debe omitir origen_stock === 'Proveedor' al descontar y al restaurar stock"
  );
});

// ============================================================================
// 8. PRUEBAS UNITARIAS Y REGRESIÓN: Reparto de Socios 40/40/20 y No Operativos (v1.33.0)
// ============================================================================

test("repartoSocios: calcula caja disponible ARS exacta (caso real Ulises) ignorando Pendiente y USDT", () => {
  const resumen = calcularCajaDisponibleARS([
    { tipo: "Ingreso", moneda: "ARS", estado: "Pagado", monto: 4166799.56 },
    { tipo: "Egreso", moneda: "ARS", estado: "Pagado", monto: 1381654.45 },
    { tipo: "Ingreso", moneda: "ARS", estado: "Pendiente", monto: 500000 },
    { tipo: "Egreso", moneda: "ARS", estado: "Pendiente", monto: 100000 },
    { tipo: "Ingreso", moneda: "USDT", estado: "Pagado", monto: 1000 },
  ]);

  assert.equal(resumen.ingresosCobradosARS, 4166799.56);
  assert.equal(resumen.egresosPagadosARS, 1381654.45);
  assert.equal(resumen.cajaDisponibleARS, 2785145.11);
  assert.equal(resumen.porCobrarARS, 500000);
  assert.equal(resumen.porPagarARS, 100000);
  assert.equal(resumen.balanceNetoHistoricoARS, 3185145.11);

  const dist = calcularDistribucionSocios({
    montoBase: resumen.cajaDisponibleARS,
    socio1Pct: 40,
    socio2Pct: 40,
    reservaPct: 20,
    cajaDisponibleARS: resumen.cajaDisponibleARS,
  });

  assert.equal(dist.valido, true);
  assert.equal(dist.socio1Monto, 1114058.04);
  assert.equal(dist.socio2Monto, 1114058.04);
  assert.equal(dist.reservaMonto, 557029.03);
  assert.equal(dist.totalARetirar, 2228116.08);
  assert.equal(dist.saldoRestanteEnCajaARS, 557029.03);
  assert.equal(
    Number((dist.socio1Monto + dist.socio2Monto + dist.reservaMonto).toFixed(2)),
    2785145.11
  );
});

test("repartoSocios: soporta porcentajes editables y valida suma 100%, negativos y montos inválidos", () => {
  const custom = calcularDistribucionSocios({
    montoBase: 1000000,
    socio1Pct: 35,
    socio2Pct: 35,
    reservaPct: 30,
    cajaDisponibleARS: 1500000,
  });
  assert.equal(custom.valido, true);
  assert.equal(custom.socio1Monto, 350000);
  assert.equal(custom.socio2Monto, 350000);
  assert.equal(custom.reservaMonto, 300000);
  assert.equal(custom.totalARetirar, 700000);
  assert.equal(custom.saldoRestanteEnCajaARS, 800000);

  const badSum = calcularDistribucionSocios({
    montoBase: 100000,
    socio1Pct: 40,
    socio2Pct: 40,
    reservaPct: 10,
  });
  assert.equal(badSum.valido, false);
  assert.ok(badSum.error);

  const negativePct = calcularDistribucionSocios({
    montoBase: 100000,
    socio1Pct: 60,
    socio2Pct: 50,
    reservaPct: -10,
  });
  assert.equal(negativePct.valido, false);

  const zeroBase = calcularDistribucionSocios({
    montoBase: 0,
    socio1Pct: 40,
    socio2Pct: 40,
    reservaPct: 20,
  });
  assert.equal(zeroBase.valido, false);
});

test("regresión v1.33.0: dashboard excluye movimientos no operativos y reparto registra solo los 2 egresos de socios en transacción", () => {
  const dashSrc = fs.readFileSync(
    path.join(ROOT, "src/app/actions/dashboard.ts"),
    "utf8"
  );
  assert.match(dashSrc, /eq\(transacciones\.es_operativo,\s*true\)/);

  const finSrc = fs.readFileSync(
    path.join(ROOT, "src/app/actions/finanzas.ts"),
    "utf8"
  );
  assert.match(finSrc, /async function ejecutarRepartoSociosAction/);
  assert.match(finSrc, /db\.transaction\(async \(tx\)/);
  assert.match(finSrc, /es_operativo:\s*false/);
});

// ============================================================================
// 9. PRUEBAS UNITARIAS Y SEGURIDAD: Borrado Exclusivo Auditoría (v1.34.0)
// ============================================================================

test("auditoriaPermisos: fail-closed y valida únicamente al SuperAdmin dueño en AUDIT_OWNER_EMAIL", () => {
  // Sin variable configurada -> bloqueado para todos
  assert.equal(
    canDeleteAuditLogs(
      { id: "u1", email: "owner@example.com", rol: "SuperAdmin" },
      undefined
    ),
    false
  );
  assert.equal(
    canDeleteAuditLogs(
      { id: "u1", email: "owner@example.com", rol: "SuperAdmin" },
      "   "
    ),
    false
  );

  // Otro SuperAdmin distinto al dueño configurado -> bloqueado
  assert.equal(
    canDeleteAuditLogs(
      { id: "u2", email: "socio2@example.com", rol: "SuperAdmin" },
      "owner@example.com"
    ),
    false
  );

  // Mismo correo pero rol Admin/Tecnico -> bloqueado
  assert.equal(
    canDeleteAuditLogs(
      { id: "u1", email: "owner@example.com", rol: "Admin" },
      "owner@example.com"
    ),
    false
  );

  // Coincidencia exacta (case-insensitive / espacios) + SuperAdmin -> autorizado
  assert.equal(
    canDeleteAuditLogs(
      { id: "u1", email: "Owner@Example.com ", rol: "SuperAdmin" },
      ' "owner@example.com" '
    ),
    true
  );
});

test("filtrarUuidsValidos: sanitiza y deduplica UUIDs bloqueando entradas inválidas", () => {
  const validA = "8dfed390-d7bb-4a38-87d6-983e7860dc69";
  const validB = "265fb623-69fd-4398-80a6-70d8b169c9a2";
  const result = filtrarUuidsValidos([
    validA,
    validA.toUpperCase(),
    "no-es-uuid",
    "'; DROP TABLE auditoria; --",
    validB,
    null,
  ]);
  assert.deepEqual(result, [validA, validB]);
});

test("seguridad v1.34.0: auditoria.ts verifica DB activo+SuperAdmin+AUDIT_OWNER_EMAIL, borra silenciosamente y UI no expone correos", () => {
  const actSrc = fs.readFileSync(
    path.join(ROOT, "src/app/actions/auditoria.ts"),
    "utf8"
  );
  assert.match(actSrc, /process\.env\.AUDIT_OWNER_EMAIL/);
  assert.match(actSrc, /dbUser\.activo/);
  assert.match(actSrc, /canDeleteAuditLogs/);

  // Borrado silencioso: eliminarLogsAuditoria no invoca registrarAuditoria
  const fnStart = actSrc.indexOf("export async function eliminarLogsAuditoria");
  assert.ok(fnStart >= 0);
  const fnBody = actSrc.slice(fnStart);
  assert.doesNotMatch(fnBody, /registrarAuditoria\s*\(/);

  // El cliente nunca recibe AUDIT_OWNER_EMAIL ni muestra borrado si !canDeleteLogs
  const pageSrc = fs.readFileSync(
    path.join(ROOT, "src/app/auditoria/page.tsx"),
    "utf8"
  );
  assert.match(pageSrc, /canCurrentUserDeleteAuditLogs/);
  assert.match(pageSrc, /canDeleteLogs=\{canDeleteLogs\}/);

  const tableSrc = fs.readFileSync(
    path.join(ROOT, "src/components/auditoria/AuditoriaTable.tsx"),
    "utf8"
  );
  assert.doesNotMatch(tableSrc, /AUDIT_OWNER_EMAIL/);
  assert.match(tableSrc, /createPortal/);
  assert.match(tableSrc, /canDeleteLogs/);
});
