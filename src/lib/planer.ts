// Logik des Wochenplaners: Gerichte zwischen Tagen verschieben (Tag 0 = Montag).
// Ein Tag kann mehrere Gerichte haben – Verschieben auf einen belegten Tag fügt hinzu.

export const TAGE_KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;
export const TAGE_LANG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'] as const;

export interface PlanSlot {
	/** Nur im Browser: hält ein Gericht beim Verschieben eindeutig (dasselbe Rezept kann doppelt vorkommen). */
	uid: number;
	day: number;
	recipeId: string;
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
