// Verknüpfte Rezepte: Eine Zutat kann selbst ein Rezept sein (Paradeissauce, Meatballs …).
// Die Verknüpfung sitzt an der Zutat, damit Einkauf und Anzeige wissen, welche Zeile sie ersetzt.
import { normalisiereName } from './pantry';
import { scaleAmount } from './scaleAmount';

export interface Verweis {
	/** Rezept im selben Haushalt. Fehlt es, ist das Rezept noch nicht eingetragen. */
	recipeId?: string;
	/** So viele Portionen des verknüpften Rezepts braucht das Hauptrezept (bei dessen eigener Portionenzahl). */
	servings?: number;
	/** Seite im Kochbuch, solange das Rezept noch fehlt. */
	page?: number;
}

export interface Zutat {
	name: string;
	amount?: string;
	unit?: string;
	link?: Verweis;
}

export interface TeilRezept {
	id: string;
	title: string;
	servings?: number;
	prepTime?: number;
	ingredients: Zutat[];
	steps: string[];
}

export interface Teil {
	rezept: TeilRezept;
	/** Anteil des Teilrezepts für das Hauptrezept in seiner eigenen Portionenzahl. */
	faktor: number;
}

export interface Fehlend {
	name: string;
	page?: number;
}

/** Wie tief Rezepte ineinander stecken dürfen (Sandwich → Sauce → Grundsauce). */
export const MAX_TIEFE = 4;

/** Prüft eine Verknüpfung aus fremder Eingabe. Ungültiges fällt weg. */
export function pruefeVerweis(roh: unknown, eigeneId?: string): Verweis | undefined {
	if (!roh || typeof roh !== 'object') return undefined;
	const { recipeId, servings, page } = roh as Record<string, unknown>;
	const aus: Verweis = {};
	if (typeof recipeId === 'string' && /^[0-9a-f]{24}$/i.test(recipeId) && recipeId.toLowerCase() !== eigeneId?.toLowerCase()) {
		aus.recipeId = recipeId.toLowerCase();
		if (typeof servings === 'number' && servings > 0 && servings <= 1000) aus.servings = servings;
	}
	if (typeof page === 'number' && Number.isInteger(page) && page > 0 && page < 10_000) aus.page = page;
	return aus.recipeId || aus.page ? aus : undefined;
}

/** Bereinigt nur die Verknüpfungen, alles andere prüft wie bisher das Datenmodell. */
export function pruefeZutaten(roh: unknown, eigeneId?: string): unknown {
	if (!Array.isArray(roh)) return roh;
	return roh.map((z) => {
		if (!z || typeof z !== 'object' || !('link' in z)) return z;
		const { link, ...rest } = z as Record<string, unknown>;
		const gut = pruefeVerweis(link, eigeneId);
		return gut ? { ...rest, link: gut } : rest;
	});
}

export function verweisIds(zutaten: Zutat[] | undefined): string[] {
	return [...new Set((zutaten ?? []).flatMap((z) => (z.link?.recipeId ? [z.link.recipeId] : [])))];
}

function anteil(z: Zutat, teil: TeilRezept): number {
	const ganz = teil.servings && teil.servings > 0 ? teil.servings : 1;
	return (z.link?.servings ?? ganz) / ganz;
}

type Quelle = { id: string; ingredients?: Zutat[] };

/** Alle Teilrezepte (auch verschachtelte), in Kochreihenfolge: was andere brauchen, kommt zuerst. */
export function teileVon(rezept: Quelle, alle: Map<string, TeilRezept>): { teile: Teil[]; fehlt: Fehlend[] } {
	const teile = new Map<string, Teil>();
	const fehlt: Fehlend[] = [];
	const lauf = (r: Quelle, faktor: number, pfad: string[]) => {
		for (const z of r.ingredients ?? []) {
			if (!z.link) continue;
			const teil = z.link.recipeId ? alle.get(z.link.recipeId) : undefined;
			if (!teil) {
				if (!fehlt.some((f) => f.name === z.name)) fehlt.push({ name: z.name, page: z.link.page });
				continue;
			}
			if (pfad.includes(teil.id) || pfad.length > MAX_TIEFE) continue;
			const f = faktor * anteil(z, teil);
			lauf(teil, f, [...pfad, teil.id]);
			const da = teile.get(teil.id);
			if (da) da.faktor += f;
			else teile.set(teil.id, { rezept: teil, faktor: f });
		}
	};
	lauf(rezept, 1, [rezept.id]);
	return { teile: [...teile.values()], fehlt };
}

/**
 * Zutaten für den Einkauf: Eine verknüpfte Zutat wird durch die Zutaten ihres Rezepts ersetzt.
 * Liegt das fertige Teilrezept im Vorrat (`fertigDa`, z. B. eingefrorene Sauce), fällt es ganz weg.
 */
export function einkaufsZutaten(rezept: Quelle, ratio: number, alle: Map<string, TeilRezept>, fertigDa: (name: string) => boolean = () => false): Zutat[] {
	const lauf = (r: Quelle, faktor: number, pfad: string[]): Zutat[] =>
		(r.ingredients ?? []).flatMap((z) => {
			const teil = z.link?.recipeId ? alle.get(z.link.recipeId) : undefined;
			if (teil && !pfad.includes(teil.id) && pfad.length <= MAX_TIEFE) {
				if (fertigDa(z.name) || fertigDa(teil.title)) return [];
				return lauf(teil, faktor * anteil(z, teil), [...pfad, teil.id]);
			}
			return [{ name: z.name, unit: z.unit, amount: scaleAmount(z.amount, faktor) }];
		});
	return lauf(rezept, ratio, [rezept.id]);
}

const ZAHL = /^\d+(?:[.,]\d+)?$/;

/** Gleiche Zutaten aus mehreren Rezepten zu einer Zeile: gleiche Einheit wird addiert, sonst „50 g + 1 EL“. */
export function zusammenfassen(zutaten: Zutat[]): Zutat[] {
	const gruppen = new Map<string, Zutat[]>();
	for (const z of zutaten) {
		const key = z.name.toLowerCase().trim();
		if (!key) continue;
		const g = (gruppen.get(key) ?? gruppen.set(key, []).get(key))!;
		const amount = (z.amount ?? '').trim();
		const unit = (z.unit ?? '').trim();
		const gleich = ZAHL.test(amount) ? g.find((x) => x.unit === unit && ZAHL.test(x.amount ?? '')) : undefined;
		if (gleich) {
			const summe = Number(gleich.amount!.replace(',', '.')) + Number(amount.replace(',', '.'));
			gleich.amount = String(Math.round(summe * 10) / 10).replace('.', ',');
		} else if (!g.some((x) => x.amount === amount && x.unit === unit)) g.push({ name: z.name, amount, unit });
	}
	return [...gruppen.values()].map((g) => {
		const mitMenge = g.filter((x) => x.amount || x.unit);
		if (mitMenge.length <= 1) return mitMenge[0] ?? g[0];
		return { name: g[0].name, amount: mitMenge.map((x) => `${x.amount} ${x.unit}`.trim()).join(' + '), unit: '' };
	});
}

/** Liegt genau dieses fertige Teilrezept im Vorrat? Bewusst nur bei gleichem Namen. */
export function fertigImVorrat(vorrat: { name: string; level?: string }[], istDa: (item: { level?: string }) => boolean): (name: string) => boolean {
	const namen = new Set(vorrat.filter(istDa).map((v) => normalisiereName(v.name)));
	return (name) => namen.has(normalisiereName(name));
}
