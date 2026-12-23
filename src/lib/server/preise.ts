import { PriceObservation } from './models/PriceObservation';
import { Store } from './models/Store';
import { normalisiereName } from '$lib/pantry';
import { preisArtikel, tagVon, type Beobachtung } from '$lib/preise';
import { positionenZumSpeichern } from './preisImport';
import type { BonImport } from './preisInput';
import type { Kauf } from '$lib/preisChart';

/** Höchstzahl gelesener Positionen; bei Überschreitung fallen die ältesten weg. */
const LESE_GRENZE = 50_000;

/** Shop des Haushalts über den Namen finden, sonst anlegen. */
async function shopId(householdId: string, store: string): Promise<string> {
	const name = store.slice(0, 80);
	const nameKey = normalisiereName(name);
	const shop = await Store.findOneAndUpdate(
		{ householdId, nameKey },
		{ $setOnInsert: { name, type: 'markt' } },
		{ upsert: true, returnDocument: 'after' }
	).lean();
	return String(shop!._id);
}

export async function importiereBons(householdId: string, bons: BonImport) {
	const { positionen, uebersprungen } = positionenZumSpeichern(bons.items);
	if (!positionen.length) return { neu: 0, schonDa: 0, uebersprungen };
	const storeId = await shopId(householdId, bons.store);
	await PriceObservation.init(); // der eindeutige Index muss stehen, bevor geschrieben wird
	const r = await PriceObservation.bulkWrite(
		positionen.map((p) => ({
			updateOne: {
				filter: { householdId, receiptId: p.receiptId, itemKey: p.itemKey, pos: p.pos },
				update: { $setOnInsert: { ...p, householdId, storeId, source: 'spar-bon' as const } },
				upsert: true
			}
		})),
		{ ordered: false }
	);
	return { neu: r.upsertedCount, schonDa: positionen.length - r.upsertedCount, uebersprungen };
}

const FELDER = 'itemKey itemName unit shelfUnitCents seenAt receiptId -_id';

export async function ladeBeobachtungen(householdId: string, keys?: string[]): Promise<Beobachtung[]> {
	const filter: Record<string, unknown> = { householdId };
	if (keys) filter.itemKey = { $in: keys };
	return PriceObservation.find(filter).select(FELDER).sort({ seenAt: -1 }).limit(LESE_GRENZE).lean() as unknown as Promise<Beobachtung[]>;
}

/** Einzelverlauf eines Artikels: Zusammenfassung und jede Position, älteste zuerst. */
export async function artikelVerlauf(householdId: string, itemKey: string) {
	const roh = await PriceObservation.find({ householdId, itemKey }).sort({ seenAt: 1, pos: 1 }).limit(5000).lean();
	if (!roh.length) return null;
	const artikel = preisArtikel(roh as unknown as Beobachtung[])[0];
	const shops = await Store.find({ householdId }).select('name').lean();
	const shopName = new Map(shops.map((s) => [String(s._id), s.name as string]));
	return {
		artikel,
		// Nur die Einheit, mit der auch die Übersicht rechnet
		kaeufe: roh.filter((p) => p.unit === artikel.unit).map((p): Kauf => ({
			shop: shopName.get(p.storeId as string) ?? '',
			datum: tagVon(p.seenAt),
			name: p.itemName as string,
			unit: p.unit as string,
			qty: p.qty as number,
			paidUnitCents: p.paidUnitCents as number,
			shelfUnitCents: p.shelfUnitCents as number,
			totalCents: p.totalCents as number,
			promo: Boolean(p.promo)
		}))
	};
}

export interface VorratsPreis {
	itemKey: string;
	itemName: string;
	unit: string;
	letzterKauf: { datum: string; cent: number };
	monate: { monat: string; cent: number }[];
}

/**
 * Preise zu Vorratsartikeln: gleicher Artikelschlüssel oder die am Artikel hinterlegten `priceKeys`.
 * Keine unscharfe Zuordnung.
 */
export async function preiseFuerVorrat(householdId: string, items: { key: string; priceKeys?: string[] }[]) {
	const jeArtikel = items.map((i) => ({ key: i.key, suche: [...new Set([...(i.priceKeys ?? []), i.key])] }));
	const alle = [...new Set(jeArtikel.flatMap((i) => i.suche))];
	const aus: Record<string, VorratsPreis[]> = {};
	if (!alle.length) return aus;
	const gefunden = new Map(preisArtikel(await ladeBeobachtungen(householdId, alle)).map((a) => [a.itemKey, a]));
	for (const { key, suche } of jeArtikel) {
		const treffer = suche.flatMap((k) => {
			const a = gefunden.get(k);
			return a ? [{ itemKey: a.itemKey, itemName: a.itemName, unit: a.unit, letzterKauf: a.letzterKauf, monate: a.monate }] : [];
		});
		if (treffer.length) aus[key] = treffer;
	}
	return aus;
}
