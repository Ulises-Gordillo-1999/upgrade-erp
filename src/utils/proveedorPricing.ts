export interface CalculoPreciosProveedorInput {
  precioLista: number;
  recargoVentaPct?: number | null;
  descuentoGremioPct?: number | null;
}

export interface CalculoPreciosProveedorResultado {
  precioLista: number;
  recargoVentaPct: number;
  descuentoGremioPct: number;
  precioVentaCliente: number;
  precioGremio: number;
  margenGananciaARS: number;
  margenGananciaPct: number;
}

export interface DatosProductoProveedorExtraidos {
  proveedorNombre: string;
  nombre: string;
  sku: string | null;
  precioLista: number;
  precioTransferencia: number | null;
  stock: number | null;
  disponible: boolean;
  moneda: "ARS";
}

export function roundCurrency2(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

/**
 * Valida y normaliza una URL de proveedor externo para prevenir SSRF.
 * Actualmente restringe a dominios oficiales de Persaltum Soluciones.
 */
export function validarUrlProveedor(
  urlInput?: string | null
):
  | { ok: true; url: string; proveedorNombre: string }
  | { ok: false; error: string } {
  const raw = (urlInput || "").trim();
  if (!raw) {
    return { ok: false, error: "Ingresa el enlace del producto en el proveedor." };
  }

  const normalizedCandidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

  let parsed: URL;
  try {
    parsed = new URL(normalizedCandidate);
  } catch {
    return {
      ok: false,
      error: "El enlace ingresado no tiene un formato de URL válido.",
    };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return {
      ok: false,
      error: "Solo se permiten enlaces HTTP/HTTPS de tiendas válidas.",
    };
  }

  // Forzar HTTPS hacia el proveedor
  parsed.protocol = "https:";

  const host = parsed.hostname.toLowerCase();
  const esPersaltum =
    host === "persaltumsoluciones.com.ar" ||
    host.endsWith(".persaltumsoluciones.com.ar");

  if (!esPersaltum) {
    return {
      ok: false,
      error:
        "Por seguridad, actualmente solo se admiten enlaces de persaltumsoluciones.com.ar.",
    };
  }

  if (!parsed.pathname || parsed.pathname === "/") {
    return {
      ok: false,
      error:
        "Pega el enlace directo a la ficha del producto (no solo la portada de la tienda).",
    };
  }

  return {
    ok: true,
    url: parsed.toString(),
    proveedorNombre: "Persaltum",
  };
}

/**
 * Calcula en forma determinística:
 * - Precio de venta al cliente (Precio Lista Web + % Recargo opcional)
 * - Costo Gremio estimado para UPGRADE (Precio Lista Web - % Descuento Gremio)
 * - Margen neto sobre equipamiento
 */
export function calcularPreciosProveedor(
  input: CalculoPreciosProveedorInput
): CalculoPreciosProveedorResultado {
  const precioLista = Math.max(0, roundCurrency2(Number(input.precioLista) || 0));
  const recargoVentaPct = Math.max(
    0,
    Math.min(500, roundCurrency2(Number(input.recargoVentaPct) || 0))
  );
  const descuentoGremioPct = Math.max(
    0,
    Math.min(99, roundCurrency2(Number(input.descuentoGremioPct) || 0))
  );

  const precioVentaCliente = roundCurrency2(
    precioLista * (1 + recargoVentaPct / 100)
  );
  const precioGremio = roundCurrency2(
    precioLista * (1 - descuentoGremioPct / 100)
  );
  const margenGananciaARS = roundCurrency2(precioVentaCliente - precioGremio);
  const margenGananciaPct =
    precioGremio > 0
      ? roundCurrency2(((precioVentaCliente - precioGremio) / precioGremio) * 100)
      : 0;

  return {
    precioLista,
    recargoVentaPct,
    descuentoGremioPct,
    precioVentaCliente,
    precioGremio,
    margenGananciaARS,
    margenGananciaPct,
  };
}

/**
 * Convierte textos de moneda argentina como "$261.520,74" o "$ 290.578,60 ARS" a número.
 */
export function parsearMonedaArgentinaTexto(texto?: string | null): number | null {
  if (!texto) return null;
  const clean = texto
    .replace(/[^\d.,]/g, "")
    .trim();
  if (!clean) return null;

  // Si tiene coma decimal (formato AR: 261.520,74)
  if (clean.includes(",")) {
    const normalized = clean.replace(/\./g, "").replace(",", ".");
    const num = Number(normalized);
    return Number.isFinite(num) && num > 0 ? roundCurrency2(num) : null;
  }

  // Si solo tiene puntos de miles o decimal inglés
  const dotParts = clean.split(".");
  if (dotParts.length > 1 && dotParts[dotParts.length - 1].length === 3) {
    const num = Number(clean.replace(/\./g, ""));
    return Number.isFinite(num) && num > 0 ? roundCurrency2(num) : null;
  }

  const num = Number(clean);
  return Number.isFinite(num) && num > 0 ? roundCurrency2(num) : null;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function extractBalancedJson(
  source: string,
  startIdx: number,
  openChar: "[" | "{",
  closeChar: "]" | "}"
): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIdx; i < source.length; i++) {
    const ch = source[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      if (inString) escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) {
        return source.slice(startIdx, i + 1);
      }
    }
  }
  return null;
}

/**
 * Extrae título, SKU, precio público, precio transferencia y stock desde HTML de Tiendanube (Persaltum).
 */
export function extraerDatosProductoTiendanubeHtml(
  html: string
):
  | { ok: true; data: DatosProductoProveedorExtraidos }
  | { ok: false; error: string } {
  if (!html || html.length < 100) {
    return {
      ok: false,
      error: "La página del proveedor devolvió contenido vacío.",
    };
  }

  // 1. Extraer LS.variants = [...]
  let variantData: {
    price_number?: number;
    promotional_price_number?: number | null;
    price_with_payment_discount_short?: string;
    stock?: number | null;
    sku?: string | null;
    available?: boolean;
  } | null = null;

  const lsVariantsMatch = /LS\.variants\s*=\s*\[/.exec(html);
  if (lsVariantsMatch) {
    const arrayStart = html.indexOf("[", lsVariantsMatch.index);
    const jsonStr = extractBalancedJson(html, arrayStart, "[", "]");
    if (jsonStr) {
      try {
        const parsed = JSON.parse(jsonStr);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Priorizar variante disponible si existen múltiples variantes
          variantData =
            parsed.find((v) => v && (v.available !== false || (v.stock ?? 0) > 0)) ||
            parsed[0];
        }
      } catch {
        // Fallback a JSON-LD / meta tags
      }
    }
  }

  // 2. Extraer título del producto principal (<h1 id="product-name">, og:title y JSON-LD)
  const h1NameMatch =
    /<h1[^>]*(?:id=["']product-name["']|data-store=["']product-name-\d+["'])[^>]*>([\s\S]*?)<\/h1>/i.exec(
      html
    );
  const h1Name = h1NameMatch
    ? decodeHtmlEntities(h1NameMatch[1].replace(/<[^>]+>/g, ""))
    : null;

  // 3. Extraer <meta property="og:title"> y <meta property="tiendanube:stock">
  const ogTitleMatch =
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(
      html
    ) ||
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i.exec(
      html
    );
  const ogTitle = ogTitleMatch ? decodeHtmlEntities(ogTitleMatch[1]) : null;

  const metaStockMatch =
    /<meta[^>]+property=["']tiendanube:stock["'][^>]+content=["'](\d+)["']/i.exec(
      html
    ) ||
    /<meta[^>]+content=["'](\d+)["'][^>]+property=["']tiendanube:stock["']/i.exec(
      html
    );
  const metaStock = metaStockMatch ? parseInt(metaStockMatch[1], 10) : null;

  // 4. Extraer bloque JSON-LD de producto principal
  let ldName: string | null = null;
  let ldSku: string | null = null;
  let ldPrice: number | null = null;
  let ldInStock: boolean | null = null;

  const ldRegex =
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch: RegExpExecArray | null;
  while ((ldMatch = ldRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(ldMatch[1].trim());
      const obj = Array.isArray(parsed)
        ? parsed.find((x) => x?.["@type"] === "Product")
        : parsed?.["@type"] === "Product"
        ? parsed
        : null;
      if (obj) {
        if (typeof obj.name === "string" && !ldName) ldName = decodeHtmlEntities(obj.name);
        if (typeof obj.sku === "string" && !ldSku) ldSku = obj.sku.trim();
        const offer = Array.isArray(obj.offers) ? obj.offers[0] : obj.offers;
        if (offer) {
          const p = Number(offer.price);
          if (Number.isFinite(p) && p > 0 && ldPrice === null) {
            ldPrice = roundCurrency2(p);
          }
          if (typeof offer.availability === "string" && ldInStock === null) {
            ldInStock = offer.availability.toLowerCase().includes("instock");
          }
        }
        break;
      }
    } catch {
      // Continuar con el siguiente script ld+json
    }
  }

  // 5. Fallback para SKU visible en ficha (`.product-sku`)
  let htmlSku: string | null = null;
  const skuHtmlMatch = /class=["'][^"']*product-sku[^"']*["'][^>]*>\s*(?:SKU:\s*)?([A-Za-z0-9._-]+)/i.exec(
    html
  ) || /SKU:\s*<\/?[^>]*>\s*([A-Za-z0-9._-]{3,})/i.exec(html);
  if (skuHtmlMatch) {
    htmlSku = skuHtmlMatch[1].trim();
  }

  // Consolidar valores finales con orden de autoridad
  const nombre = (h1Name || ldName || ogTitle || "").trim();

  const variantPriceRaw =
    variantData?.promotional_price_number &&
    Number(variantData.promotional_price_number) > 0
      ? Number(variantData.promotional_price_number)
      : Number(variantData?.price_number);

  const precioLista =
    Number.isFinite(variantPriceRaw) && variantPriceRaw > 0
      ? roundCurrency2(variantPriceRaw)
      : ldPrice;

  if (!nombre || !precioLista || precioLista <= 0) {
    return {
      ok: false,
      error:
        "No pudimos leer el nombre o precio público desde ese enlace. Verifica que sea la ficha directa de un producto en Persaltum.",
    };
  }

  const precioTransferencia = parsearMonedaArgentinaTexto(
    variantData?.price_with_payment_discount_short
  );

  const stock =
    typeof variantData?.stock === "number" && Number.isFinite(variantData.stock)
      ? Math.max(0, Math.floor(variantData.stock))
      : metaStock !== null && Number.isFinite(metaStock)
      ? Math.max(0, metaStock)
      : null;

  let disponible = true;
  if (stock !== null) {
    disponible = stock > 0;
  } else if (typeof variantData?.available === "boolean") {
    disponible = variantData.available;
  } else if (ldInStock !== null) {
    disponible = ldInStock;
  }

  const sku =
    (variantData?.sku && String(variantData.sku).trim()) ||
    ldSku ||
    htmlSku ||
    null;

  return {
    ok: true,
    data: {
      proveedorNombre: "Persaltum",
      nombre,
      sku: sku && sku.length > 0 ? sku : null,
      precioLista,
      precioTransferencia,
      stock,
      disponible,
      moneda: "ARS",
    },
  };
}
