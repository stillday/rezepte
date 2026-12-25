// Logik des Wochenplaners: Gerichte zwischen Tagen verschieben (Tag 0 = Montag).
// Ein Tag kann mehrere Gerichte haben – Verschieben auf einen belegten Tag fügt hinzu.

export const TAGE_KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;
export const TAGE_LANG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'] as const;

export interface PlanSlot {
	/** Nur im Browser: hält ein Gericht beim Verschieben eindeutig (dasselbe Rezept kann doppelt vorkommen). */
	uid: number;
	day: number;
	recipeId: string;
	erledigt?: boolean;
}

export interface Position {
	day: number;
	/** Stelle innerhalb des Tages. */
	pos: number;
}

/**
 * Verschiebt ein Gericht auf `toDay`, ohne `toPos` ans Ende. `from` erlaubt das Zurücknehmen.
 * `null`, wenn sich nichts ändert (unbekannt, ungültiger Tag, gleicher Tag ohne Stelle).
 */
export function moveSlot<T extends PlanSlot>(slots: T[], uid: number, toDay: number, toPos?: number): { slots: T[]; from: Position } | null {
	const item = slots.find((s) => s.uid === uid);
	if (!item || !Number.isInteger(toDay) || toDay < 0 || toDay > 6) return null;
	if (item.day === toDay && toPos === undefined) return null;

	const from = { day: item.day, pos: slots.filter((s) => s.day === item.day).indexOf(item) };
	const rest = slots.filter((s) => s !== item);
	const before = toPos === undefined ? undefined : rest.filter((s) => s.day === toDay)[toPos];
	const next = [...rest];
	next.splice(before ? rest.indexOf(before) : rest.length, 0, { ...item, day: toDay });
	return { slots: next, from };
}

/** Nachbartag für die Pfeiltasten, bleibt innerhalb von Montag bis Sonntag. */
export function stepDay(day: number, key: string): number {
	if (key === 'ArrowLeft' || key === 'ArrowUp') return Math.max(0, day - 1);
	if (key === 'ArrowRight' || key === 'ArrowDown') return Math.min(6, day + 1);
	if (key === 'Home') return 0;
	if (key === 'End') return 6;
	return day;
}

/** Montag der laufenden Woche in Wien als „2026-12-21“. */
export function wocheVon(jetzt: Date = new Date()): string {
	const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna' }).format(jetzt).split('-').map(Number);
	const tag = new Date(Date.UTC(y, m - 1, d));
	tag.setUTCDate(tag.getUTCDate() - ((tag.getUTCDay() + 6) % 7));
	return tag.toISOString().slice(0, 10);
}

export interface GespeicherterSlot {
	day: number;
	recipeId: string;
	doneWeek?: string;
}

/**
 * Beim Speichern wird der Plan als Ganzes ersetzt, Häkchen kommen dabei nicht mit. Hier wandern sie vom alten Plan
 * auf den neuen: zuerst gleicher Tag und gleiches Rezept, sonst dasselbe Rezept (es wurde verschoben).
 */
export function behalteHaken(neu: { day: number; recipeId: string }[], alt: GespeicherterSlot[]): GespeicherterSlot[] {
	const frei = [...alt];
	const nimm = (passt: (a: GespeicherterSlot) => boolean) => {
		const i = frei.findIndex(passt);
		return i < 0 ? undefined : frei.splice(i, 1)[0];
	};
	const genau = neu.map((n) => nimm((a) => a.day === n.day && a.recipeId === n.recipeId));
	return neu.map(({ day, recipeId }, i) => {
		const vorher = genau[i] ?? nimm((a) => a.recipeId === recipeId);
		return vorher?.doneWeek ? { day, recipeId, doneWeek: vorher.doneWeek } : { day, recipeId };
	});
}
