import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { env } from '$env/dynamic/private';

/**
 * Verschlüsselt Zugänge der Nutzer (Bring!-Tokens, KI-Schlüssel) vor dem Speichern: AES-256-GCM.
 * Der Schlüssel wird aus AUTH_SECRET abgeleitet. Wird AUTH_SECRET getauscht, müssen sich alle neu verbinden.
 * Nutzer und Zweck sind mitsigniert: ein kopierter Wert lässt sich bei einem anderen Konto nicht entschlüsseln.
 */
function schluessel(): Buffer {
	if (!env.AUTH_SECRET) throw new Error('AUTH_SECRET fehlt');
	return Buffer.from(hkdfSync('sha256', env.AUTH_SECRET, 'rezepte', 'verbindungen-v1', 32));
}

export function verschluesseln(userId: string, zweck: string, klartext: string): string {
	const iv = randomBytes(12);
	const c = createCipheriv('aes-256-gcm', schluessel(), iv, { authTagLength: 16 });
	c.setAAD(Buffer.from(`${userId}:${zweck}`));
	const daten = Buffer.concat([c.update(klartext, 'utf8'), c.final()]);
	return Buffer.concat([iv, c.getAuthTag(), daten]).toString('base64');
}

/** null, wenn der Wert nicht zu Nutzer, Zweck oder Schlüssel passt. */
export function entschluesseln(userId: string, zweck: string, wert: string): string | null {
	try {
		const b = Buffer.from(wert, 'base64');
		const d = createDecipheriv('aes-256-gcm', schluessel(), b.subarray(0, 12), { authTagLength: 16 });
		d.setAAD(Buffer.from(`${userId}:${zweck}`));
		d.setAuthTag(b.subarray(12, 28));
		return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
	} catch {
		return null;
	}
}
