const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AuditPermissionSession {
  id?: string | null;
  email?: string | null;
  rol?: string | null;
}

function normalizeEmail(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "";
  return raw.trim().replace(/^["']|["']$/g, "").trim().toLowerCase();
}

/**
 * Valida en modo fail-closed si la sesión pertenece exclusivamente al
 * usuario propietario habilitado mediante la variable privada AUDIT_OWNER_EMAIL.
 */
export function canDeleteAuditLogs(
  session: AuditPermissionSession | null | undefined,
  allowedEmailEnv: string | null | undefined
): boolean {
  if (!session || session.rol !== "SuperAdmin") {
    return false;
  }

  const sessionEmail = normalizeEmail(session.email);
  const ownerEmail = normalizeEmail(allowedEmailEnv);

  if (!sessionEmail || !ownerEmail || !ownerEmail.includes("@")) {
    return false;
  }

  return sessionEmail === ownerEmail;
}

/**
 * Filtra y deduplica IDs UUID válidos para borrado seguro en lotes.
 */
export function filtrarUuidsValidos(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];

  const seen = new Set<string>();
  for (const item of ids) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (UUID_REGEX.test(trimmed)) {
      seen.add(trimmed.toLowerCase());
    }
  }
  return Array.from(seen);
}
