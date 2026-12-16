/**
 * Reine Logik fürs Gewürzregal auf der Vorratsseite: Regalfach, Glasfarbe und Haltbarkeit aus der Notiz.
 * Alles wird aus vorhandenen Feldern abgeleitet, in der Datenbank kommt nichts dazu.
 */
import type { Category } from '$lib/pantry';

export const FAECHER = [
	'Salz & Pfeffer',
	'Kräuter',
	'Gewürze',
	'Mischungen & Rubs',
	'Öle & Fette',
	'Saucen',
	'Grundzutaten',
	'Backen & Süßes',
	'Getränke',
	'Sonstiges'
] as const;
export type Fach = (typeof FAECHER)[number];

const FACH_JE_KATEGORIE: Record<Exclude<Category, 'spice'>, Fach> = {
	oil: 'Öle & Fette',
	sauce: 'Saucen',
	basic: 'Grundzutaten',
	baking: 'Backen & Süßes',
	drink: 'Getränke',
	other: 'Sonstiges'
};

const SALZ_PFEFFER = /salz|pfeffer/i;
const KRAEUTER =
	/kräuter|lorbeer|majoran|minze|oregano|rosmarin|thymian|basilikum|petersilie|schnittlauch|dill|salbei|estragon|bohnenkraut|koriandergrün|liebstöckel|kerbel/i;
const MISCHUNG = /gewürz|rub\b|curry|grill|masala|zaatar|za'atar|hanout|harissa|dukkah|baharat|allerlei|mischung/i;

/** In welches Regalfach gehört der Artikel? Gewürze werden nach Namen weiter aufgeteilt. */
export function fachVon(item: { name: string; category: Category }): Fach {
	if (item.category !== 'spice') return FACH_JE_KATEGORIE[item.category] ?? 'Sonstiges';
	if (SALZ_PFEFFER.test(item.name)) return 'Salz & Pfeffer';
	if (KRAEUTER.test(item.name)) return 'Kräuter';
	if (MISCHUNG.test(item.name)) return 'Mischungen & Rubs';
	return 'Gewürze';
}

// Erster Treffer gewinnt, deshalb steht Genaueres vor Allgemeinem.
const FARBEN: [RegExp, string][] = [
	[/geräuchert/i, '#8f2415'],
	[/rosenscharf|cayenne|chili/i, '#a81d12'],
	[/paprika/i, '#c2331a'],
	[/espelette|curry rot/i, '#bd3a1d'],
	[/zitronen-?pfeffer/i, '#b59a3a'],
	[/szechuan|pfeffer bunt|bunter pfeffer/i, '#8d4636'],
	[/pfeffer/i, '#3d3531'],
	[/rauchsalz/i, '#b9a58c'],
	[/gewürzsalz|kräutersalz/i, '#c9b48a'],
	[/salz|zucker|mehl|stärke/i, '#ebe5d8'],
	[/kurkuma|curry/i, '#dba61c'],
	[/nelke/i, '#4f2d1c'],
	[/sternanis|muskat/i, '#6d3a1f'],
	[/zimt/i, '#9a5426'],
	[/wacholder/i, '#39405a'],
	[/kardamom|fenchel|anis/i, '#98a050'],
	[/ingwer|knoblauch|zwiebel|sesam|pinien|mandel/i, '#dfc88f'],
	[/piment/i, '#5e3a26'],
	[/bockshorn|senf/i, '#c39a3f'],
	[/kümmel|ajowan|sellerie|koriander/i, '#8f7140'],
	[/zaatar|za'atar|gemüse/i, '#75883c'],
	[/butter/i, '#f0cf5b'],
	[/öl/i, '#b5a021'],
	[/rauch|soja|kakao|kaffee/i, '#5a3517']
];

const FARBE_JE_FACH: Record<Fach, string> = {
	'Salz & Pfeffer': '#8a7a6c',
	Kräuter: '#68813c',
	Gewürze: '#a86a2c',
	'Mischungen & Rubs': '#a85a28',
	'Öle & Fette': '#b5a021',
	Saucen: '#96341c',
	Grundzutaten: '#d8c49a',
	'Backen & Süßes': '#c98a7a',
	Getränke: '#4f8196',
	Sonstiges: '#8b8378'
};

export function glasFarbe(item: { name: string; category: Category }): string {
	return FARBEN.find(([muster]) => muster.test(item.name))?.[1] ?? FARBE_JE_FACH[fachVon(item)];
}

const MHD = /MHD:?\s*(abgelaufen|(?:\d{1,2}\.\s?)?\d{1,2}[./]\s?\d{4}|\d{4})/gi;

/**
 * Steht in der Notiz ein abgelaufenes Haltbarkeitsdatum? Versteht „MHD abgelaufen“, „MHD 17.03.2029“,
 * „MHD 03/2027“ und „MHD 2016“. Monat und Jahr gelten jeweils bis zu ihrem Ende.
 */
export function istAbgelaufen(note: string, jetzt: Date = new Date()): boolean {
	for (const [, wert] of note.matchAll(MHD)) {
		if (/abgelaufen/i.test(wert)) return true;
		const z = wert.split(/[./]/).map((t) => Number(t.trim()));
		const [tag, monat, jahr] = z.length === 3 ? z : z.length === 2 ? [0, z[0] + 1, z[1]] : [0, 13, z[0]];
		// Tag 0 = letzter Tag des Vormonats; der Tag selbst zählt noch als haltbar.
		if (new Date(jahr, monat - 1, tag + 1) <= jetzt) return true;
	}
	return false;
}

/** Trägt „MHD abgelaufen“ in die Notiz ein bzw. nimmt die abgelaufenen MHD-Angaben wieder heraus. */
export function setzeAbgelaufen(note: string, abgelaufen: boolean, jetzt: Date = new Date()): string {
	if (abgelaufen === istAbgelaufen(note, jetzt)) return note;
	if (abgelaufen) {
		const zusatz = 'MHD abgelaufen';
		return note ? `${note.slice(0, 200 - zusatz.length - 2)}, ${zusatz}` : zusatz;
	}
	return note
		.replace(MHD, (treffer) => (istAbgelaufen(treffer, jetzt) ? '' : treffer))
		.replace(/\s+,/g, ',')
		.replace(/,(\s*,)+/g, ',')
		.replace(/\s+/g, ' ')
		.replace(/^[\s,]+|[\s,]+$/g, '');
}

/** Weiche Trennstellen für lange Namen auf dem schmalen Etikett. */
export function etikett(name: string): string {
	return name.replace(/([a-zäöüß])(gewürz|pfeffer|pulver|samen|kümmel|rauch|kerne|klee|braten|blätter|flocken|kräuter|sauce|zucker)/g, '$1­$2');
}
