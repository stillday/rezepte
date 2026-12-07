/**
 * Prüft und kürzt Eingaben für Kochbücher (auch von Mira, deren Daten teils aus dem Web stammen).
 * Nur bekannte Felder, nur Text bzw. ganze Zahlen, feste Höchstlängen. Unbekanntes wird verworfen.
 */
export const GRENZEN = { text: 200, notiz: 2000, eintraege: 2000, seite: 5000 } as const;

export type IndexEintrag = { title: string; page?: number; chapter?: string };
export type KochbuchEingabe = Partial<{
	title: string;
	author: string;
	publisher: string;
	category: string;
	notes: string;
	index: IndexEintrag[];
}>;

// eslint-disable-next-line no-control-regex
const STEUER = /[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g;

export function text(v: unknown, max: number = GRENZEN.text): string | undefined {
	if (typeof v !== 'string') return undefined;
	return v.replace(STEUER, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function seite(v: unknown): number | undefined {
	const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
	return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= GRENZEN.seite ? n : undefined;
}

function eintrag(v: unknown): IndexEintrag | null {
	if (!v || typeof v !== 'object') return null;
	const o = v as Record<string, unknown>;
	const title = text(o.title);
	if (!title) return null;
	const e: IndexEintrag = { title };
	const p = seite(o.page);
	if (p) e.page = p;
	const c = text(o.chapter);
	if (c) e.chapter = c;
	return e;
}

/** `neu` = Anlegen: Titel ist Pflicht. Sonst nur die mitgeschickten Felder. null = ungültig. */
export function pruefeKochbuch(body: unknown, neu: boolean): KochbuchEingabe | null {
	if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
	const b = body as Record<string, unknown>;
	const aus: KochbuchEingabe = {};
	if ('title' in b) {
		const t = text(b.title);
		if (!t) return null;
		aus.title = t;
	} else if (neu) return null;
	for (const k of ['author', 'publisher', 'category'] as const) {
		if (k in b) aus[k] = text(b[k]) ?? '';
	}
	if ('notes' in b) aus.notes = text(b.notes, GRENZEN.notiz) ?? '';
	if ('index' in b) {
		if (!Array.isArray(b.index) || b.index.length > GRENZEN.eintraege) return null;
		aus.index = b.index.map(eintrag).filter((e): e is IndexEintrag => e !== null);
	}
	return aus;
}
