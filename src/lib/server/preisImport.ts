/** Reine Aufbereitung der Bon-Positionen für die Datenbank (ohne Datenbankzugriff, damit prüfbar). */
import { normalisiereName } from '$lib/pantry';
import type { Position } from './preisInput';

export function positionenZumSpeichern(items: Position[]) {
	const zaehler = new Map<string, number>();
	const positionen = [];
	let uebersprungen = 0;
	for (const i of items) {
		const itemKey = normalisiereName(i.name);
		// Leergut-Gutschriften und Gratis-Zugaben (Sticker) sind keine Preise.
		if (!itemKey || i.shelfUnitCents <= 0 || i.paidUnitCents < 0) {
			uebersprungen++;
			continue;
		}
		const gruppe = `${i.receiptId}\n${itemKey}`;
		const pos = zaehler.get(gruppe) ?? 0;
		zaehler.set(gruppe, pos + 1);
		positionen.push({
			receiptId: i.receiptId,
			itemKey,
			pos,
			itemName: i.name,
			unit: i.unit,
			qty: i.qty,
			paidUnitCents: i.paidUnitCents,
			shelfUnitCents: i.shelfUnitCents,
			totalCents: i.totalCents,
			promo: i.promo,
			// Mittags (UTC), damit keine Zeitzone den Tag oder Monat verschiebt.
			seenAt: new Date(`${i.date}T12:00:00Z`)
		});
	}
	return { positionen, uebersprungen };
}
