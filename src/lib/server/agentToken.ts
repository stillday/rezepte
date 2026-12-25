/**
 * Mira-Zugang: ein persönlicher API-Schlüssel, mit dem Mira (Jans Assistentin) im Namen von Jans Konto
 * Rezepte lesen, anlegen und bewerten, den Wochenplan pflegen und Zutaten an Bring! schicken kann.
 *
 * Konfiguration (beides nötig, sonst ist der Zugang aus):
 *   MIRA_TOKEN_SHA256  SHA-256 des Schlüssels als Hex (der Schlüssel selbst liegt nur bei Mira, Datei mit Rechten 600)
 *   MIRA_USER_EMAIL    E-Mail des Kontos, in dessen Namen Mira handelt
 *
 * Bewusst eng: nur die Routen und Methoden in ERLAUBT. Nichts löschen, keine Haushalts-Einladungen,
 * kein Vorrat ersetzen oder löschen, kein Instagram-/Foto-Import, keine Kochbücher löschen.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Session } from '@auth/sveltekit';
import { env } from '$env/dynamic/private';
import clientPromise from '$lib/server/mongoClient';

const OBJECT_ID = '[0-9a-fA-F]{24}';

export const ERLAUBT: { methode: string; pfad: RegExp }[] = [
	{ methode: 'GET', pfad: /^\/api\/recipes$/ },
	{ methode: 'POST', pfad: /^\/api\/recipes$/ },
	{ methode: 'GET', pfad: new RegExp(`^/api/recipes/${OBJECT_ID}$`) },
	{ methode: 'PUT', pfad: new RegExp(`^/api/recipes/${OBJECT_ID}$`) },
	// Bewertung: Favorit und „wem schmeckt's“ setzen; Personenliste nur lesen (Ändern könnte Bewertungen löschen)
	{ methode: 'PUT', pfad: new RegExp(`^/api/recipes/${OBJECT_ID}/bewertung$`) },
	{ methode: 'GET', pfad: /^\/api\/household\/personen$/ },
	{ methode: 'GET', pfad: /^\/api\/planner$/ },
	{ methode: 'PUT', pfad: /^\/api\/planner$/ },
	{ methode: 'POST', pfad: /^\/api\/planner\/erledigt$/ },
	{ methode: 'POST', pfad: /^\/api\/planner\/shopping-list$/ },
	{ methode: 'POST', pfad: /^\/api\/bring$/ },
	// Vorrat: lesen und Artikel anlegen/ändern (Füllstand); nicht ersetzen (PUT) und nicht löschen
	{ methode: 'GET', pfad: /^\/api\/pantry$/ },
	{ methode: 'POST', pfad: /^\/api\/pantry$/ },
	// Shops und Bezugsquellen: lesen, anlegen, ändern; löschen nicht
	{ methode: 'GET', pfad: /^\/api\/stores$/ },
	{ methode: 'POST', pfad: /^\/api\/stores$/ },
	{ methode: 'PUT', pfad: new RegExp(`^/api/stores/${OBJECT_ID}$`) },
	{ methode: 'GET', pfad: /^\/api\/sources$/ },
	{ methode: 'POST', pfad: /^\/api\/sources$/ },
	{ methode: 'PUT', pfad: new RegExp(`^/api/sources/${OBJECT_ID}$`) },
	{ methode: 'POST', pfad: /^\/api\/import\/url$/ },
	// Preisverlauf: Kassabons einspielen und die Übersicht lesen; löschen nicht
	{ methode: 'GET', pfad: /^\/api\/prices$/ },
	{ methode: 'POST', pfad: /^\/api\/prices\/import$/ },
	// Kochbücher: lesen, anlegen, ändern (Inhaltsverzeichnis pflegen); löschen nicht
	{ methode: 'GET', pfad: /^\/api\/cookbooks$/ },
	{ methode: 'POST', pfad: /^\/api\/cookbooks$/ },
	{ methode: 'GET', pfad: new RegExp(`^/api/cookbooks/${OBJECT_ID}$`) },
	{ methode: 'PUT', pfad: new RegExp(`^/api/cookbooks/${OBJECT_ID}$`) }
];

export function istErlaubt(methode: string, pfad: string): boolean {
	return ERLAUBT.some((e) => e.methode === methode && e.pfad.test(pfad));
}

/** Prüft den Schlüssel in konstanter Zeit gegen den gespeicherten Hash. */
export function schluesselPasst(schluessel: string, hashHex: string | undefined): boolean {
	if (!hashHex || !/^[0-9a-f]{64}$/i.test(hashHex) || schluessel.length < 32 || schluessel.length > 256) return false;
	const ist = createHash('sha256').update(schluessel, 'utf8').digest();
	const soll = Buffer.from(hashHex, 'hex');
	return ist.length === soll.length && timingSafeEqual(ist, soll);
}

/** Liest „Authorization: Bearer …“. null = kein Bearer-Kopf (dann gilt die normale Anmeldung). */
export function bearerAus(kopf: string | null): string | null {
	if (!kopf) return null;
	const m = /^Bearer\s+(\S+)$/.exec(kopf.trim());
	return m ? m[1] : '';
}

let cache: { email: string; session: Session; bis: number } | null = null;

/** Sitzung für das in MIRA_USER_EMAIL hinterlegte Konto (5 Minuten zwischengespeichert). null = Konto unbekannt. */
export async function miraSitzung(): Promise<Session | null> {
	const email = env.MIRA_USER_EMAIL?.trim().toLowerCase();
	if (!email) return null;
	if (cache && cache.email === email && cache.bis > Date.now()) return cache.session;
	const db = (await clientPromise).db();
	const nutzer = await db.collection('users').findOne({ email });
	if (!nutzer) return null;
	const session = {
		user: { id: String(nutzer._id), name: (nutzer.name as string | undefined) ?? 'Mira', email },
		expires: new Date(Date.now() + 5 * 60_000).toISOString()
	} as Session;
	cache = { email, session, bis: Date.now() + 5 * 60_000 };
	return session;
}

export const miraKonfiguriert = () => Boolean(env.MIRA_TOKEN_SHA256 && env.MIRA_USER_EMAIL);
