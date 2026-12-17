import { env } from '$env/dynamic/private';

/**
 * Betreiber der App (Jan). Nur für dieses Konto gelten die Zugänge aus der Server-Konfiguration:
 * Bring!-Konto, Gemini-Schlüssel und Instagram-Login. Alle anderen nutzen ausschließlich eigene Zugänge.
 * OWNER_EMAIL ist optional; ohne sie gilt das Konto aus MIRA_USER_EMAIL. Ist beides leer, gibt es keinen Betreiber.
 */
export function istBesitzer(email: string | null | undefined): boolean {
	const besitzer = (env.OWNER_EMAIL || env.MIRA_USER_EMAIL || '').trim().toLowerCase();
	return besitzer !== '' && (email ?? '').trim().toLowerCase() === besitzer;
}

export interface Nutzer {
	id: string;
	email?: string | null;
}
