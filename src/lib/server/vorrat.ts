import { Pantry } from './models/Pantry';
import { Store } from './models/Store';
import { Source } from './models/Source';
import { levelVon, normalisiereName } from '$lib/pantry';
import type { PantryItemInput, SourceInput } from './vorratInput';

export interface GespeicherterArtikel {
	name: string;
	category: string;
	level: string;
	checkedAt?: Date | string | null;
	note?: string;
	priceKeys?: string[];
}

/** Ergänzt Altdaten um die Standardwerte, damit die Oberfläche immer vollständige Artikel bekommt. */
export function artikelMitStandard(i: { name: string; category?: string; level?: string; checkedAt?: Date | string | null; note?: string; priceKeys?: string[] }) {
	return {
		name: i.name,
		key: normalisiereName(i.name),
		category: i.category ?? 'basic',
		level: levelVon(i),
		checkedAt: i.checkedAt ? new Date(i.checkedAt).toISOString() : null,
		note: i.note ?? '',
		priceKeys: [...(i.priceKeys ?? [])]
	};
}

/**
 * Legt Artikel an oder ändert sie (Zuordnung über den normalisierten Namen). Nur gesendete Felder ändern sich.
 * Wer den Füllstand setzt, ohne ein Prüfdatum zu nennen, hat den Artikel damit auch geprüft („geprüft jetzt“).
 * Mehrere gleichzeitige Änderungen (schnelles Tippen am Handy) werden über `updatedAt` abgesichert und wiederholt.
 */
export async function upsertVorrat(householdId: string, eingaben: PantryItemInput[]): Promise<number> {
	for (let versuch = 0; versuch < 5; versuch++) {
		const doc = await Pantry.findOne({ householdId }).lean();
		const items: GespeicherterArtikel[] = (doc?.items ?? []).map((i: GespeicherterArtikel) => ({ ...i }));
		const index = new Map(items.map((i, n) => [normalisiereName(i.name), n]));
		const jetzt = new Date();

		for (const e of eingaben) {
			const key = normalisiereName(e.name);
			if (!key) continue;
			const n = index.get(key);
			const bestehend = n === undefined ? undefined : items[n];
			const gepruefterStand = e.checkedAt ?? (e.level ? jetzt : undefined);
			const neu: GespeicherterArtikel = {
				name: bestehend?.name ?? e.name,
				category: e.category ?? bestehend?.category ?? 'basic',
				level: e.level ?? bestehend?.level ?? 'voll',
				checkedAt: gepruefterStand ?? bestehend?.checkedAt ?? undefined,
				note: e.note ?? bestehend?.note,
				priceKeys: e.priceKeys ?? bestehend?.priceKeys
			};
			if (n === undefined) {
				index.set(key, items.length);
				items.push(neu);
			} else {
				items[n] = neu;
			}
		}

		try {
			if (doc) {
				const r = await Pantry.updateOne({ householdId, updatedAt: doc.updatedAt }, { $set: { items } });
				if (r.matchedCount === 0) continue; // zwischenzeitlich geändert -> neu lesen
			} else {
				await Pantry.create({ householdId, items });
			}
			return eingaben.length;
		} catch (err) {
			if ((err as { code?: number }).code === 11000) continue; // parallel neu angelegt
			throw err;
		}
	}
	throw new Error('Vorrat gerade nicht speicherbar, bitte erneut versuchen');
}

export async function entferneVorratsArtikel(householdId: string, key: string): Promise<boolean> {
	const doc = await Pantry.findOne({ householdId }).lean();
	if (!doc) return false;
	const rest = doc.items.filter((i: GespeicherterArtikel) => normalisiereName(i.name) !== key);
	if (rest.length === doc.items.length) return false;
	await Pantry.updateOne({ householdId }, { $set: { items: rest } });
	return true;
}

/** Quellen zu den gegebenen Artikelschlüsseln, mit Shopnamen. */
export async function quellenFuerArtikel(householdId: string, keys: string[]) {
	if (keys.length === 0) return new Map<string, QuelleAnzeige[]>();
	const [quellen, shops] = await Promise.all([
		Source.find({ householdId, itemKey: { $in: keys } }).sort({ seenAt: -1 }).lean(),
		Store.find({ householdId }).lean()
	]);
	const shopName = new Map(shops.map((s: { _id: { toString(): string }; name: string }) => [s._id.toString(), s.name]));
	const aus = new Map<string, QuelleAnzeige[]>();
	for (const q of quellen) {
		const name = shopName.get(q.storeId);
		if (!name) continue;
		const liste = aus.get(q.itemKey) ?? [];
		liste.push({
			id: q._id.toString(),
			storeId: q.storeId,
			storeName: name,
			available: q.available,
			priceCents: q.priceCents ?? null,
			unit: q.unit ?? '',
			product: q.product ?? '',
			seenAt: new Date(q.seenAt).toISOString()
		});
		aus.set(q.itemKey, liste);
	}
	return aus;
}

export interface QuelleAnzeige {
	id: string;
	storeId: string;
	storeName: string;
	available: boolean;
	priceCents: number | null;
	unit: string;
	product: string;
	seenAt: string;
}

export function quelleAlsJson(q: {
	_id: { toString(): string };
	itemName: string;
	itemKey: string;
	storeId: string;
	product?: string;
	brand?: string;
	priceCents?: number | null;
	unit?: string;
	seenAt: Date;
	available: boolean;
	shelf?: string;
}) {
	return {
		id: q._id.toString(),
		itemName: q.itemName,
		itemKey: q.itemKey,
		storeId: q.storeId,
		product: q.product ?? '',
		brand: q.brand ?? '',
		priceCents: q.priceCents ?? null,
		unit: q.unit ?? '',
		seenAt: new Date(q.seenAt).toISOString(),
		available: q.available,
		shelf: q.shelf ?? ''
	};
}

/**
 * Legt Bezugsquellen an oder aktualisiert sie (ein Eintrag je Artikel und Shop, neuester Stand gewinnt).
 * Der Shop kommt über `storeId` oder `storeName` (muss im Haushalt existieren). Gibt zurück, was gespeichert wurde.
 */
export async function upsertQuellen(householdId: string, eingaben: SourceInput[]) {
	const shops = await Store.find({ householdId }).lean();
	const nachId = new Map(shops.map((s: { _id: { toString(): string }; name: string }) => [s._id.toString(), s]));
	const nachName = new Map(shops.map((s: { nameKey: string; _id: { toString(): string } }) => [s.nameKey, s._id.toString()]));

	const fehler: string[] = [];
	const ops = [];
	for (const e of eingaben) {
		const storeId = e.storeId ?? (e.storeName ? nachName.get(normalisiereName(e.storeName)) : undefined);
		if (!storeId || !nachId.has(storeId)) {
			fehler.push(`Shop unbekannt: ${e.storeName ?? e.storeId}`);
			continue;
		}
		const itemKey = normalisiereName(e.itemName);
		if (!itemKey) {
			fehler.push(`Artikelname leer: ${e.itemName}`);
			continue;
		}
		const set: Record<string, unknown> = { itemName: e.itemName, seenAt: e.seenAt ?? new Date() };
		for (const f of ['product', 'brand', 'unit', 'shelf', 'available'] as const) if (e[f] !== undefined) set[f] = e[f];
		const unset: Record<string, ''> = {};
		if (e.priceCents === null) unset.priceCents = '';
		else if (e.priceCents !== undefined) set.priceCents = e.priceCents;
		// „gibt es dort nicht“ hat keinen Preis mehr, der alte Preis wäre irreführend
		if (e.available === false && e.priceCents === undefined) unset.priceCents = '';
		ops.push({
			updateOne: {
				filter: { householdId, itemKey, storeId },
				update: { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
				upsert: true
			}
		});
	}
	if (ops.length) await Source.bulkWrite(ops);
	return { gespeichert: ops.length, fehler };
}

export function storeAlsJson(s: { _id: { toString(): string }; name: string; type?: string; note?: string }) {
	return { id: s._id.toString(), name: s.name, type: s.type ?? 'markt', note: s.note ?? '' };
}
