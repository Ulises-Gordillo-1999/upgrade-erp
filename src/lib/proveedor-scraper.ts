import {
  DatosProductoProveedorExtraidos,
  extraerDatosProductoTiendanubeHtml,
  validarUrlProveedor,
} from "@/utils/proveedorPricing";

export type FetchProveedorResult =
  | {
      success: true;
      urlNormalizada: string;
      data: DatosProductoProveedorExtraidos;
    }
  | {
      success: false;
      error: string;
    };

/**
 * Descarga de forma segura la ficha pública de un producto del proveedor (Persaltum / Tiendanube)
 * validando dominio permitido antes y después de redirecciones.
 */
export async function fetchDatosProductoProveedor(
  urlInput: string
): Promise<FetchProveedorResult> {
  const validacion = validarUrlProveedor(urlInput);
  if (!validacion.ok) {
    return { success: false, error: validacion.error };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8500);

  try {
    const response = await fetch(validacion.url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; UPGRADE-ERP-CatalogSync/1.0; +https://upgrade-informatica.com)",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "es-AR,es;q=0.9",
      },
    });

    if (!response.ok) {
      return {
        success: false,
        error:
          response.status === 404
            ? "El producto ya no existe en la tienda del proveedor (Error 404)."
            : `La web del proveedor respondió con estado ${response.status}. Intenta nuevamente más tarde.`,
      };
    }

    // Revalidar dominio final si hubo redirección
    const finalCheck = validarUrlProveedor(response.url || validacion.url);
    if (!finalCheck.ok) {
      return {
        success: false,
        error: "La URL redirigió fuera del dominio autorizado del proveedor.",
      };
    }

    const html = await response.text();
    const parsed = extraerDatosProductoTiendanubeHtml(html);
    if (!parsed.ok) {
      return { success: false, error: parsed.error };
    }

    return {
      success: true,
      urlNormalizada: finalCheck.url,
      data: parsed.data,
    };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AbortError") {
      return {
        success: false,
        error:
          "La web del proveedor tardó demasiado en responder (timeout). Intenta nuevamente.",
      };
    }
    console.error("Error al consultar producto en proveedor:", error);
    return {
      success: false,
      error:
        "No se pudo conectar con persaltumsoluciones.com.ar en este momento.",
    };
  } finally {
    clearTimeout(timeout);
  }
}
