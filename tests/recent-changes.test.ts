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
  assert.match(src, /isFinalizado=\{isLiquidado\}/);
  assert.match(src, /Pendiente de Liquidar/);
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
