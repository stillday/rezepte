/**
 * Reine Vorrats-Logik (läuft im Browser und auf dem Server, auch in Skripten): Füllstände,
 * Namensschlüssel und Preisformat. Bewusst nur löschbare TypeScript-Syntax, damit Node-Skripte
 * die Datei direkt laden können.
 */
export const LEVELS = ['voll', 'halb', 'wenig', 'leer'] as const;
export type Level = (typeof LEVELS)[number];

export const CATEGORIES = ['spice', 'oil', 'basic', 'sauce', 'baking', 'drink', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

export const STORE_TYPES = ['markt', 'lieferdienst', 'versand'] as const;
export type StoreType = (typeof STORE_TYPES)[number];

/** Diese Füllstände gelten als „nicht mehr vorrätig“: die Zutat darf auf die Einkaufsliste. */
export const NICHT_VORRAETIG: readonly Level[] = ['leer', 'wenig'];

/** Nach so vielen Tagen ohne Prüfung weist die Vorratsseite darauf hin. */
export const GEPRUEFT_NACH_TAGEN = 30;

/** Altdaten ohne `level` zählen als voll. */
export function levelVon(item: { level?: string }): Level {
	return (LEVELS as readonly string[]).includes(item.level ?? '') ? (item.level as Level) : 'voll';
}

export function istVorraetig(item: { level?: string }): boolean {
	return !NICHT_VORRAETIG.includes(levelVon(item));
}

/**
 * Vergleichsschlüssel für Artikelnamen: klein, Umlaute und ß gefaltet, Satzzeichen weg,
 * Wörter sortiert. „Paprika geräuchert“ und „geräuchert, Paprika“ ergeben denselben Schlüssel.
 */
export function normalisiereName(name: string): string {
	return name
		.toLowerCase()
		.replace(/ä/g, 'a')
		.replace(/ö/g, 'o')
		.replace(/ü/g, 'u')
		.replace(/ß/g, 'ss')
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim()
		.split(' ')
		.filter(Boolean)
		.sort()
		.join(' ');
}

/** Tage seit der letzten Prüfung; null = nie geprüft. */
export function tageSeitPruefung(checkedAt: Date | string | null | undefined, jetzt: Date = new Date()): number | null {
	if (!checkedAt) return null;
	const t = new Date(checkedAt).getTime();
	if (Number.isNaN(t)) return null;
	return Math.max(0, Math.floor((jetzt.getTime() - t) / 86_400_000));
}

export function langeNichtGeprueft(checkedAt: Date | string | null | undefined, jetzt: Date = new Date()): boolean {
	const tage = tageSeitPruefung(checkedAt, jetzt);
	return tage === null || tage > GEPRUEFT_NACH_TAGEN;
}

/** 299 -> „2,99 €“ (Cent als ganze Zahl). */
export function formatPreis(cent: number): string {
	return `${(cent / 100).toFixed(2).replace('.', ',')} €`;
}

/** „11.12.“ bzw. mit Jahr, wenn es nicht das laufende Jahr ist. */
export function formatDatum(d: Date | string, jetzt: Date = new Date()): string {
	const x = new Date(d);
	if (Number.isNaN(x.getTime())) return '';
	const tm = `${String(x.getDate()).padStart(2, '0')}.${String(x.getMonth() + 1).padStart(2, '0')}.`;
	return x.getFullYear() === jetzt.getFullYear() ? tm : `${tm}${x.getFullYear()}`;
}

export interface QuelleKurz {
	storeName: string;
	available: boolean;
	priceCents?: number | null;
	unit?: string;
	seenAt: Date | string;
}

/** Teilstücke für „gibt es bei: Spar 2,99 € (11.12.)“ und „nicht bei: Hofer (11.12.)“. */
export function quellenText(quellen: QuelleKurz[], jetzt: Date = new Date()): { gibt: string[]; gibtNicht: string[] } {
	const gibt: string[] = [];
	const gibtNicht: string[] = [];
	for (const q of quellen) {
		const datum = formatDatum(q.seenAt, jetzt);
		if (q.available) {
			const preis = typeof q.priceCents === 'number' ? ` ${formatPreis(q.priceCents)}${q.unit ? ` / ${q.unit}` : ''}` : '';
			gibt.push(`${q.storeName}${preis} (${datum})`);
		} else {
			gibtNicht.push(`${q.storeName} (${datum})`);
		}
	}
	return { gibt, gibtNicht };
}

/**
 * Welche Zutaten müssen auf die Einkaufsliste? Doppelte fallen weg, ebenso alles, was der Vorrat noch hat
 * (Füllstand voll/halb; Namen passen auch als Teilwort, z. B. „Olivenöl“ zu „Öl“). Artikel mit Füllstand
 * „leer“ oder „wenig“ zählen nicht als vorrätig und bleiben auf der Liste.
 */
export function zutatenFuerEinkauf<T extends { name: string }>(zutaten: T[], vorrat: { name: string; level?: string }[]): T[] {
	const da = Array.from(new Set(vorrat.filter((i) => istVorraetig(i)).map((i) => i.name.toLowerCase().trim()).filter(Boolean)));
	const gesehen = new Set<string>();
	return zutaten.filter((z) => {
		const name = z.name.toLowerCase().trim();
		if (!name || gesehen.has(name)) return false;
		if (da.some((p) => name === p || name.includes(p) || p.includes(name))) return false;
		gesehen.add(name);
		return true;
	});
}
