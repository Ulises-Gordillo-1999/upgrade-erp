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
 * Calcula similitud entre dos nombres normalizados combinando coincidencia de tokens
 * significativos (Dice + Overlap) y contención de prefijo/subcadena.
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

  // Si ambos tienen números/especificaciones técnicas clave (ej. "2mp" vs "4mp", "32gb" vs "64gb")
  // penalizar ligeramente cuando difieren para no marcar como "casi idéntico" otra capacidad distinta,
  // pero manteniendo visibilidad como sugerencia si comparten casi todo el nombre.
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

  // Bonificación si uno de los nombres contiene completamente al otro (ej. "... + 2 Memorias" vs "... + 2 Memorias SD")
  if (
    (normA.length >= 10 && normB.length >= 10) &&
    (normA.includes(normB) || normB.includes(normA))
  ) {
    score = Math.max(score, 0.88);
  }

  if (conflictoNumerico) {
    score = Math.min(score * 0.75, 0.72);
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
