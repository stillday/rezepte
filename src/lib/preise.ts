/**
 * Reine Logik für den Preisverlauf aus Kassabons: Monats-Median, Änderung, Verdacht auf andere Packung
 * und Korb-Index. Grundlage ist immer der Regalpreis ohne Aktion, in ganzen Cent. Monate sind „JJJJ-MM“.
 */

/** Außerhalb dieses Verhältnisses (neu/alt) ist es eher eine andere Packung als eine Preisänderung. */
export const FAKTOR_MIN = 0.55;
export const FAKTOR_MAX = 1.8;
/** Bis zu dieser Änderung (in Prozent) gilt ein Preis als gleich. */
export const GLEICH_PROZENT = 0.5;
/** Liegen Stückpreise in einem Monat weiter auseinander, ist es vermutlich gewogene Ware ohne Gewicht. */
export const FAKTOR_MONAT = 1.5;

export interface Beobachtung {
	itemKey: string;
	itemName: string;
	unit: string;
	shelfUnitCents: number;
	seenAt: Date | string;
	receiptId: string;
}

export interface MonatsPreis {
	monat: string;
	cent: number;
}

export type Richtung = 'teurer' | 'billiger' | 'gleich' | 'unsicher' | 'offen';

export interface PreisArtikel {
	itemKey: string;
	itemName: string;
	unit: string;
	monate: MonatsPreis[];
	erster: MonatsPreis;
	letzter: MonatsPreis;
	/** Änderung in Prozent; null, solange es nur einen Monat gibt. */
	aenderung: number | null;
	unsicher: boolean;
	/** Stückpreise schwanken im selben Monat stark: nicht vergleichbar (auch `unsicher`). */
	ohneGewicht: boolean;
	richtung: Richtung;
	kaeufe: number;
	letzterKauf: { datum: string; cent: number };
}

export interface KorbIndex {
	prozent: number;
	artikel: number;
	erst: { von: string; bis: string };
	letzt: { von: string; bis: string };
}

export function median(werte: number[]): number {
	const s = [...werte].sort((a, b) => a - b);
	const m = Math.floor(s.length / 2);
	return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export const tagVon = (d: Date | string) => new Date(d).toISOString().slice(0, 10);

export function monatsZahl(monat: string): number {
	return Number(monat.slice(0, 4)) * 12 + Number(monat.slice(5, 7)) - 1;
}

export function monatAus(zahl: number): string {
	return `${Math.floor(zahl / 12)}-${String((zahl % 12) + 1).padStart(2, '0')}`;
}

export function istUnsicher(erst: number, letzt: number): boolean {
	const faktor = letzt / erst;
	return faktor < FAKTOR_MIN || faktor > FAKTOR_MAX;
}

function ohneGewicht(liste: Beobachtung[]): boolean {
	const jeMonat = new Map<string, { min: number; max: number }>();
	return liste.some((b) => {
		if (b.unit !== 'stk') return false;
		const monat = tagVon(b.seenAt).slice(0, 7);
		const m = jeMonat.get(monat) ?? { min: b.shelfUnitCents, max: b.shelfUnitCents };
		m.min = Math.min(m.min, b.shelfUnitCents);
		m.max = Math.max(m.max, b.shelfUnitCents);
		jeMonat.set(monat, m);
		return m.max / m.min > FAKTOR_MONAT;
	});
}

function nachArtikel(beobachtungen: Beobachtung[]): Map<string, Beobachtung[]> {
	const gruppen = new Map<string, Beobachtung[]>();
	for (const b of beobachtungen) {
		if (!(b.shelfUnitCents > 0)) continue;
		const g = gruppen.get(b.itemKey);
		if (g) g.push(b);
		else gruppen.set(b.itemKey, [b]);
	}
	for (const [key, liste] of gruppen) {
		liste.sort((a, b) => new Date(a.seenAt).getTime() - new Date(b.seenAt).getTime());
		// Stück- und Kilopreise sind nicht vergleichbar: es zählt die zuletzt gesehene Einheit.
		const einheit = liste[liste.length - 1].unit;
		gruppen.set(key, liste.filter((b) => b.unit === einheit));
	}
	return gruppen;
}

export function preisArtikel(beobachtungen: Beobachtung[]): PreisArtikel[] {
	const aus: PreisArtikel[] = [];
	for (const [itemKey, liste] of nachArtikel(beobachtungen)) {
		const jeMonat = new Map<string, number[]>();
		for (const b of liste) {
			const monat = tagVon(b.seenAt).slice(0, 7);
			const werte = jeMonat.get(monat);
			if (werte) werte.push(b.shelfUnitCents);
			else jeMonat.set(monat, [b.shelfUnitCents]);
		}
		const monate = [...jeMonat].sort(([a], [b]) => a.localeCompare(b)).map(([monat, w]) => ({ monat, cent: Math.round(median(w)) }));
		const erster = monate[0];
		const letzter = monate[monate.length - 1];
		const vergleichbar = monate.length > 1;
		const aenderung = vergleichbar ? Math.round((letzter.cent / erster.cent - 1) * 1000) / 10 : null;
		const schwankt = ohneGewicht(liste);
		const unsicher = schwankt || (vergleichbar && istUnsicher(erster.cent, letzter.cent));
		const richtung: Richtung =
			unsicher ? 'unsicher' : aenderung === null ? 'offen' : aenderung > GLEICH_PROZENT ? 'teurer' : aenderung < -GLEICH_PROZENT ? 'billiger' : 'gleich';
		const neu = liste[liste.length - 1];
		aus.push({
			itemKey,
			itemName: neu.itemName,
			unit: neu.unit,
			monate,
			erster,
			letzter,
			aenderung,
			unsicher,
			ohneGewicht: schwankt,
			richtung,
			kaeufe: new Set(liste.map((b) => b.receiptId)).size,
			letzterKauf: { datum: tagVon(neu.seenAt), cent: neu.shelfUnitCents }
		});
	}
	return aus.sort((a, b) => a.itemName.localeCompare(b.itemName, 'de'));
}

/**
 * Korb-Index: Artikel, die in den ersten 3 Kalendermonaten der Daten und in den letzten 3 gekauft wurden;
 * Mittel von median(letzt)/median(erst) − 1. Die beiden Fenster überschneiden sich nie, Artikel mit
 * Verdacht auf andere Packung zählen nicht mit. null, wenn nichts vergleichbar ist.
 */
export function korbIndex(beobachtungen: Beobachtung[]): KorbIndex | null {
	const gruppen = nachArtikel(beobachtungen);
	const zahl = (b: Beobachtung) => monatsZahl(tagVon(b.seenAt).slice(0, 7));
	let min = Infinity;
	let max = -Infinity;
	for (const liste of gruppen.values()) {
		for (const b of liste) {
			min = Math.min(min, zahl(b));
			max = Math.max(max, zahl(b));
		}
	}
	const erstBis = min + 2;
	const letztVon = Math.max(max - 2, erstBis + 1);
	if (!(letztVon <= max)) return null;

	const verhaeltnisse: number[] = [];
	for (const liste of gruppen.values()) {
		const erst = liste.filter((b) => zahl(b) <= erstBis).map((b) => b.shelfUnitCents);
		const letzt = liste.filter((b) => zahl(b) >= letztVon).map((b) => b.shelfUnitCents);
		if (!erst.length || !letzt.length || ohneGewicht(liste)) continue;
		const a = median(erst);
		const z = median(letzt);
		if (!istUnsicher(a, z)) verhaeltnisse.push(z / a);
	}
	if (!verhaeltnisse.length) return null;
	const mittel = verhaeltnisse.reduce((s, v) => s + v, 0) / verhaeltnisse.length;
	return {
		prozent: Math.round((mittel - 1) * 1000) / 10,
		artikel: verhaeltnisse.length,
		erst: { von: monatAus(min), bis: monatAus(erstBis) },
		letzt: { von: monatAus(letztVon), bis: monatAus(max) }
	};
}

export function zusammenfassung(beobachtungen: Beobachtung[], artikel: PreisArtikel[] = preisArtikel(beobachtungen)) {
	const tage = beobachtungen.map((b) => tagVon(b.seenAt)).sort();
	return {
		einkaeufe: new Set(beobachtungen.map((b) => b.receiptId)).size,
		von: tage[0] ?? null,
		bis: tage[tage.length - 1] ?? null,
		korbIndex: korbIndex(beobachtungen),
		teurer: artikel.filter((a) => a.richtung === 'teurer').length,
		billiger: artikel.filter((a) => a.richtung === 'billiger').length
	};
}

const falten = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

/** Suche wie auf der Vorratsseite: Teilwort, Akzente und Umlaute egal. */
export function sucheArtikel<T extends { itemName: string }>(artikel: T[], wort: string): T[] {
	const s = falten(wort.trim());
	return s ? artikel.filter((a) => falten(a.itemName).includes(s)) : artikel;
}

const MONATE = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

/** „2024-12“ -> „Dez 24“ */
export function monatKurz(monat: string): string {
	return `${MONATE[Number(monat.slice(5, 7)) - 1]} ${monat.slice(2, 4)}`;
}

/** 12.34 -> „+12,3 %“ */
export function formatProzent(p: number): string {
	const t = Math.abs(p).toFixed(1).replace('.', ',');
	return `${p > 0 ? '+' : p < 0 ? '−' : '±'}${t} %`;
}

/** Punkte der Verlaufslinie; waagrecht nach echtem Zeitabstand, damit Lücken sichtbar bleiben. */
export function linienPunkte(monate: MonatsPreis[], breite: number, hoehe: number, rand = 4): [number, number][] {
	const x = monate.map((m) => monatsZahl(m.monat));
	const y = monate.map((m) => m.cent);
	const dx = x[x.length - 1] - x[0];
	const lo = Math.min(...y);
	const dy = Math.max(...y) - lo;
	const r = (n: number) => Math.round(n * 10) / 10;
	return monate.map((_, i) => [
		r(dx ? rand + ((x[i] - x[0]) / dx) * (breite - 2 * rand) : breite / 2),
		r(dy ? hoehe - rand - ((y[i] - lo) / dy) * (hoehe - 2 * rand) : hoehe / 2)
	]);
}
