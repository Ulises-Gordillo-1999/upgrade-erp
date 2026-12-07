export interface ItemInventarioResumen {
  id: string;
  nombre: string;
  sku?: string | null;
  tipo?: string | null;
  categoria?: string | null;
  precio_unitario: number;
  stock_actual?: number | null;
  stock_minimo?: number | null;
}

export interface ItemSimilarDetectado<T extends ItemInventarioResumen = ItemInventarioResumen> {
  item: T;
  score: number;
  altaSimilitud: boolean;
}

export interface ResultadoAnalisisDuplicados<T extends ItemInventarioResumen = ItemInventarioResumen> {
  duplicadoExactoNombre: T | null;
  duplicadoExactoSku: T | null;
  similares: ItemSimilarDetectado<T>[];
}

export type GrupoRelacionalUnificacion =
  | "recomendados"
  | "misma_categoria"
  | "otros";

export interface CandidatoRelacionalUnificacion<
  T extends ItemInventarioResumen = ItemInventarioResumen
> {
  item: T;
  similitud: number;
  porcentajeSimilitud: number;
  mismaCategoria: boolean;
  diferenciaPrecio: number;
  puntajeRelacional: number;
  grupo: GrupoRelacionalUnificacion;
}

export interface ResultadoClasificacionUnificacion<
  T extends ItemInventarioResumen = ItemInventarioResumen
> {
  recomendados: CandidatoRelacionalUnificacion<T>[];
  mismaCategoria: CandidatoRelacionalUnificacion<T>[];
  otros: CandidatoRelacionalUnificacion<T>[];
  totalCoincidencias: number;
}

const STOPWORDS = new Set([
  "de",
  "del",
  "la",
  "las",
  "el",
  "los",
  "en",
  "con",
  "sin",
  "por",
  "para",
  "y",
  "o",
  "a",
  "un",
  "una",
]);

const BUNDLE_KEYWORDS = new Set([
  "combo",
  "combos",
  "kit",
  "kits",
  "pack",
  "packs",
]);

/**
 * Normaliza un nombre de producto para comparación exacta resiliente:
 * - Convierte a minúsculas
 * - Elimina tildes/diacríticos ("Cámara" -> "camara")
 * - Reemplaza signos de puntuación/separadores (-, +, /, ., paréntesis) por espacios
 * - Colapsa espacios múltiples
 * Nota: Conserva todos los números y unidades ("2mp" != "4mp", "32gb" != "64gb").
 */
export function normalizarNombreInventario(nombre?: string | null): string {
  if (!nombre) return "";
  return nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normaliza un código SKU para comparación case-insensitive sin espacios laterales.
 */
export function normalizarSkuInventario(sku?: string | null): string {
  if (!sku) return "";
  return sku.trim().toUpperCase();
}

function extraerTokensSignificativos(nombreNormalizado: string): string[] {
  if (!nombreNormalizado) return [];
  return nombreNormalizado
    .split(" ")
    .filter((t) => t.length > 0 && !STOPWORDS.has(t));
}

/**
 * Determina si un nombre corresponde a un Combo / Kit / Pack multi-unidad (ej. "Combo ...", "Kit ...", "X2u", "X4u")
 * para no confundirlo con una unidad individual suelta del mismo equipo.
 */
export function esProductoComboOKit(nombre?: string | null): boolean {
  const norm = normalizarNombreInventario(nombre);
  if (!norm) return false;
  const tokens = norm.split(" ");
  for (const tk of tokens) {
    if (BUNDLE_KEYWORDS.has(tk)) return true;
    // Detecta multiplicadores de pack como "x2", "x2u", "x4u", "x10u" (excluyendo x1)
    if (/^x([2-9]|\d{2,})u?$/.test(tk)) return true;
  }
  return false;
}

/**
 * Calcula similitud entre dos nombres normalizados combinando coincidencia de tokens
 * significativos (Dice + Overlap), contención de subcadena, validación numérica
 * y distinción entre Combo/Kit vs Unidad individual.
 */
export function calcularSimilitudNombres(nombreA: string, nombreB: string): number {
  const normA = normalizarNombreInventario(nombreA);
  const normB = normalizarNombreInventario(nombreB);

  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const tokensA = extraerTokensSignificativos(normA);
  const tokensB = extraerTokensSignificativos(normB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);

  let interseccion = 0;
  for (const tk of setA) {
    if (setB.has(tk)) interseccion++;
  }

  if (interseccion === 0) return 0;

  const conflictoComboUnidad =
    esProductoComboOKit(normA) !== esProductoComboOKit(normB);

  // Detectar si difieren especificaciones alfanuméricas (ej. "h3c" vs "h8c", "2mp" vs "4mp", "32gb" vs "64gb")
  const specsA = Array.from(setA).filter((t) => /\d/.test(t));
  const specsB = Array.from(setB).filter((t) => /\d/.test(t));
  let conflictoNumerico = false;
  if (specsA.length > 0 && specsB.length > 0) {
    const setSpecsB = new Set(specsB);
    const setSpecsA = new Set(specsA);
    const diffA = specsA.some((s) => !setSpecsB.has(s));
    const diffB = specsB.some((s) => !setSpecsA.has(s));
    if (diffA && diffB) {
      conflictoNumerico = true;
    }
  }

  const dice = (2 * interseccion) / (setA.size + setB.size);
  const minSize = Math.min(setA.size, setB.size);
  const overlap = minSize >= 2 ? interseccion / minSize : dice;

  let score = dice * 0.65 + overlap * 0.35;

  // Bonificación por subcadena completa SOLO cuando ambos son Combo o ambos son Unidad individual
  // (ej. "Combo ... + 2 Memorias" vs "Combo ... + 2 Memorias SD", sin mezclar "Camara H3C" suelta con "Combo Camara H3c")
  if (
    !conflictoComboUnidad &&
    normA.length >= 10 &&
    normB.length >= 10 &&
    (normA.includes(normB) || normB.includes(normA))
  ) {
    score = Math.max(score, 0.88);
  }

  if (conflictoNumerico) {
    score = Math.min(score * 0.75, 0.72);
  }

  if (conflictoComboUnidad) {
    // Nunca considerar repetido un Combo/Kit frente a la unidad suelta
    score = Math.min(score * 0.65, 0.58);
  }

  return Math.round(Math.min(0.99, score) * 100) / 100;
}

/**
 * Analiza un nombre y SKU contra el catálogo actual para detectar:
 * 1) Duplicado exacto por nombre normalizado (bloqueante)
 * 2) Duplicado exacto por SKU (bloqueante)
 * 3) Productos muy similares ya cargados (para sugerir actualizar precio en vez de duplicar)
 */
export function analizarDuplicadosInventario<T extends ItemInventarioResumen>(
  nombreInput: string,
  skuInput: string | null | undefined,
  catalogo: T[],
  excludeId?: string
): ResultadoAnalisisDuplicados<T> {
  const normNombre = normalizarNombreInventario(nombreInput);
  const normSku = normalizarSkuInventario(skuInput);

  let duplicadoExactoNombre: T | null = null;
  let duplicadoExactoSku: T | null = null;
  const similares: ItemSimilarDetectado<T>[] = [];

  for (const item of catalogo) {
    if (excludeId && item.id === excludeId) continue;

    if (normSku && normalizarSkuInventario(item.sku) === normSku) {
      duplicadoExactoSku = item;
    }

    const itemNormNombre = normalizarNombreInventario(item.nombre);
    if (normNombre && itemNormNombre === normNombre) {
      duplicadoExactoNombre = item;
      continue;
    }

    if (normNombre.length >= 4) {
      const score = calcularSimilitudNombres(nombreInput, item.nombre);
      if (score >= 0.6) {
        similares.push({
          item,
          score,
          altaSimilitud: score >= 0.8,
        });
      }
    }
  }

  similares.sort((a, b) => b.score - a.score);

  return {
    duplicadoExactoNombre,
    duplicadoExactoSku,
    similares: similares.slice(0, 4),
  };
}

/**
 * Verifica si un ítem coincide con una búsqueda multi-palabra en cualquier orden
 * (evaluando nombre, SKU, categoría y precio sin importar tildes o mayúsculas).
 */
export function coincideBusquedaRelacionalInventario(
  item: ItemInventarioResumen,
  query: string
): boolean {
  const normQuery = normalizarNombreInventario(query);
  if (!normQuery) return true;

  const queryTokens = normQuery.split(" ").filter(Boolean);
  if (queryTokens.length === 0) return true;

  const precioTexto = String(Math.round(Number(item.precio_unitario) || 0));
  const searchableBlob = [
    normalizarNombreInventario(item.nombre),
    normalizarNombreInventario(item.sku || ""),
    normalizarNombreInventario(item.categoria || ""),
    precioTexto,
  ].join(" ");

  return queryTokens.every((tk) => searchableBlob.includes(tk));
}

/**
 * Clasifica y ordena relacionalmente los productos candidatos para unificar un ítem duplicado:
 * 1) `recomendados`: alta relación semántica/técnica con el producto origen (similitud >= 0.45)
 * 2) `mismaCategoria`: otros productos de la misma categoría (sin ruido de otros rubros)
 * 3) `otros`: resto del catálogo (ocultos por defecto salvo que el usuario expanda o busque)
 */
export function clasificarCandidatosUnificacion<T extends ItemInventarioResumen>(
  origen: Pick<
    ItemInventarioResumen,
    "id" | "nombre" | "categoria" | "precio_unitario"
  >,
  candidatos: T[],
  busqueda: string = ""
): ResultadoClasificacionUnificacion<T> {
  const catOrigenNorm = (origen.categoria || "").trim().toLowerCase();
  const precioOrigen = Number(origen.precio_unitario) || 0;

  const recomendados: CandidatoRelacionalUnificacion<T>[] = [];
  const mismaCategoria: CandidatoRelacionalUnificacion<T>[] = [];
  const otros: CandidatoRelacionalUnificacion<T>[] = [];

  for (const item of candidatos) {
    if (item.id === origen.id) continue;
    if (busqueda.trim() && !coincideBusquedaRelacionalInventario(item, busqueda)) {
      continue;
    }

    const similitud = calcularSimilitudNombres(origen.nombre, item.nombre);
    const porcentajeSimilitud = Math.round(similitud * 100);
    const catItemNorm = (item.categoria || "").trim().toLowerCase();
    const esMismaCat = Boolean(catOrigenNorm && catOrigenNorm === catItemNorm);

    const precioItem = Number(item.precio_unitario) || 0;
    const diferenciaPrecio = Math.round((precioItem - precioOrigen) * 100) / 100;
    const proximidadPrecio =
      precioOrigen > 0 && precioItem > 0
        ? Math.min(precioOrigen, precioItem) / Math.max(precioOrigen, precioItem)
        : 0;

    const puntajeRelacional =
      Math.round(
        (similitud * 100 + (esMismaCat ? 12 : 0) + proximidadPrecio * 8) * 100
      ) / 100;

    const grupo: GrupoRelacionalUnificacion =
      similitud >= 0.45
        ? "recomendados"
        : esMismaCat
        ? "misma_categoria"
        : "otros";

    const entry: CandidatoRelacionalUnificacion<T> = {
      item,
      similitud,
      porcentajeSimilitud,
      mismaCategoria: esMismaCat,
      diferenciaPrecio,
      puntajeRelacional,
      grupo,
    };

    if (grupo === "recomendados") {
      recomendados.push(entry);
    } else if (grupo === "misma_categoria") {
      mismaCategoria.push(entry);
    } else {
      otros.push(entry);
    }
  }

  const sortByScoreThenName = (
    a: CandidatoRelacionalUnificacion<T>,
    b: CandidatoRelacionalUnificacion<T>
  ) => {
    if (b.puntajeRelacional !== a.puntajeRelacional) {
      return b.puntajeRelacional - a.puntajeRelacional;
    }
    return a.item.nombre.localeCompare(b.item.nombre, "es");
  };

  recomendados.sort(sortByScoreThenName);
  mismaCategoria.sort(sortByScoreThenName);
  otros.sort(sortByScoreThenName);

  return {
    recomendados,
    mismaCategoria,
    otros,
    totalCoincidencias:
      recomendados.length + mismaCategoria.length + otros.length,
  };
}

/**
 * Detecta pares/grupos de posibles productos duplicados ya existentes en el catálogo
 * (coincidencia exacta normalizada o similitud >= 0.80) para facilitar su limpieza.
 */
export function detectarIdsPosiblesDuplicadosEnCatalogo<T extends ItemInventarioResumen>(
  catalogo: T[]
): Set<string> {
  const ids = new Set<string>();
  for (let i = 0; i < catalogo.length; i++) {
    for (let j = i + 1; j < catalogo.length; j++) {
      const a = catalogo[i];
      const b = catalogo[j];
      if (a.tipo && b.tipo && a.tipo !== b.tipo) continue;
      const sim = calcularSimilitudNombres(a.nombre, b.nombre);
      if (sim >= 0.8) {
        ids.add(a.id);
        ids.add(b.id);
      }
    }
  }
  return ids;
}
