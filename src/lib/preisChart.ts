/** Reine Rechnungen für das Preis-Diagramm eines Artikels. Beträge in ganzen Cent, Daten „JJJJ-MM-TT“. */
import { monatsZahl, type MonatsPreis } from './preise';

export interface Kauf {
	datum: string;
	name: string;
	unit: string;
	qty: number;
	paidUnitCents: number;
	shelfUnitCents: number;
	totalCents: number;
	promo: boolean;
	shop: string;
}

/** Fortlaufende Tageszahl, für eine echte Zeitachse. */
export const tagZahl = (datum: string) => Math.round(Date.parse(`${datum}T00:00:00Z`) / 86_400_000);

export const monatsAnfang = (monat: string) => tagZahl(`${monat}-01`);

export function monatsEnde(monat: string): number {
	return Math.round(Date.UTC(Number(monat.slice(0, 4)), Number(monat.slice(5, 7)), 0) / 86_400_000);
}

/** Gleiche Käufe am selben Tag (gleicher Preis, gleicher Shop) sind ein Punkt mit addierter Menge. */
export function kaeufeZuPunkten(kaeufe: Kauf[]): Kauf[] {
	const gruppen = new Map<string, Kauf>();
	for (const k of kaeufe) {
		const key = [k.datum, k.paidUnitCents, k.shelfUnitCents, k.promo, k.shop].join('|');
		const g = gruppen.get(key);
		if (g) {
			g.qty = Math.round((g.qty + k.qty) * 1000) / 1000;
			g.totalCents += k.totalCents;
		} else gruppen.set(key, { ...k });
	}
	return [...gruppen.values()].sort((a, b) => a.datum.localeCompare(b.datum) || a.paidUnitCents - b.paidUnitCents);
}

/** Aufeinanderfolgende Monate bilden ein Linienstück; dazwischen bleibt eine Lücke. */
export function linienStuecke(monate: MonatsPreis[]): MonatsPreis[][] {
	const stuecke: MonatsPreis[][] = [];
	for (const m of monate) {
		const stueck = stuecke[stuecke.length - 1];
		if (stueck && monatsZahl(m.monat) - monatsZahl(stueck[stueck.length - 1].monat) === 1) stueck.push(m);
		else stuecke.push([m]);
	}
	return stuecke;
}

/** Glatte Achsenwerte (1, 2, 5 × Zehnerpotenz), die den ganzen Bereich einschließen. */
export function preisTicks(min: number, max: number, anzahl = 4): number[] {
	const spanne = max - min || Math.max(max * 0.2, 10);
	const roh = spanne / anzahl;
	const potenz = 10 ** Math.floor(Math.log10(roh));
	const schritt = Math.max(1, [1, 2, 5, 10].map((f) => f * potenz).find((s) => s >= roh)!);
	let von = Math.floor(min / schritt) * schritt;
	let bis = Math.ceil(max / schritt) * schritt;
	if (von === bis) {
		von = Math.max(0, von - schritt);
		bis += schritt;
	}
	const aus: number[] = [];
	for (let w = von; w <= bis + schritt / 2; w += schritt) aus.push(Math.round(w));
	return aus;
}

/** Günstigster und teuerster Regalpreis; bei Gleichstand der jüngste Kauf. */
export function spanne(kaeufe: Kauf[]): { guenstigster: Kauf; teuerster: Kauf } {
	let guenstigster = kaeufe[0];
	let teuerster = kaeufe[0];
	for (const k of kaeufe) {
		if (k.shelfUnitCents <= guenstigster.shelfUnitCents) guenstigster = k;
		if (k.shelfUnitCents >= teuerster.shelfUnitCents) teuerster = k;
	}
	return { guenstigster, teuerster };
}

/** „Di, 22.12.2026“ */
export function datumMitTag(datum: string): string {
	const d = new Date(`${datum}T12:00:00Z`);
	const tag = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d.getUTCDay()];
	return `${tag}, ${datum.slice(8, 10)}.${datum.slice(5, 7)}.${datum.slice(0, 4)}`;
}

export function formatMenge(qty: number, unit: string): string {
	return unit === 'kg' ? `${qty.toFixed(3).replace('.', ',')} kg` : `${String(qty).replace('.', ',')} Stück`;
}
