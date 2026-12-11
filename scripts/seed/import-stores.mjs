#!/usr/bin/env node
// Importiert Shops und Bezugsquellen aus einer Seed-Datei in die Rezepte-Datenbank.
//
//   MONGO_URI=mongodb://localhost:27017/rezepte-test \
//     node scripts/seed/import-stores.mjs --haushalt <householdId> [--datei scripts/seed/stores-spar-2026-12-11.json] [--ja]
//
// Ohne --ja nur Trockenlauf (zeigt, was passieren würde, schreibt nichts). Mit --ja werden Shops und
// Bezugsquellen per Upsert geschrieben (je Artikel + Shop ein Eintrag, der Seed-Stand überschreibt dort).
// Der Import in die Produktionsdatenbank passiert nur nach Jans Freigabe.
import { readFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { normalisiereName } from '../../src/lib/pantry.ts';

const args = process.argv.slice(2);
const wert = (name) => {
	const i = args.indexOf(name);
	return i >= 0 ? args[i + 1] : undefined;
};
const haushalt = wert('--haushalt');
const datei = wert('--datei') ?? new URL('./stores-spar-2026-12-11.json', import.meta.url).pathname;
const schreiben = args.includes('--ja');
const uri = process.env.MONGO_URI;

if (!haushalt || !uri) {
	console.error('Nötig: --haushalt <id> und die Umgebungsvariable MONGO_URI. Optional --datei <json>, --ja (sonst Trockenlauf).');
	process.exit(2);
}

const seed = JSON.parse(readFileSync(datei, 'utf8'));
const shops = seed.stores ?? [];
const quellen = seed.sources ?? [];

const shopKeys = new Set(shops.map((s) => normalisiereName(s.name)));
const unbekannt = quellen.filter((q) => !shopKeys.has(normalisiereName(q.storeName)));
if (unbekannt.length) {
	console.error(`Abbruch: ${unbekannt.length} Quellen verweisen auf Shops, die nicht in "stores" stehen (z. B. ${unbekannt[0].storeName}).`);
	process.exit(1);
}

await mongoose.connect(uri);
const db = mongoose.connection.db;
// Nur Host und Datenbankname anzeigen, nie Zugangsdaten.
const ziel = `${mongoose.connection.host}/${db.databaseName}`;
console.log(`Ziel: ${ziel} | Haushalt: ${haushalt} | ${shops.length} Shops, ${quellen.length} Bezugsquellen | ${schreiben ? 'SCHREIBEN' : 'Trockenlauf'}`);

if (!schreiben) {
	const vorhanden = await db.collection('stores').countDocuments({ householdId: haushalt });
	console.log(`(Trockenlauf) Shops im Haushalt bisher: ${vorhanden}. Nichts geschrieben. Mit --ja ausführen.`);
	await mongoose.disconnect();
	process.exit(0);
}

const jetzt = new Date();
const shopId = new Map();
for (const s of shops) {
	const nameKey = normalisiereName(s.name);
	const r = await db.collection('stores').findOneAndUpdate(
		{ householdId: haushalt, nameKey },
		{
			$set: { name: s.name, type: s.type ?? 'markt', note: s.note ?? '', updatedAt: jetzt },
			$setOnInsert: { createdAt: jetzt }
		},
		{ upsert: true, returnDocument: 'after' }
	);
	shopId.set(nameKey, r._id.toString());
}

const ops = quellen.map((q) => {
	const itemKey = normalisiereName(q.itemName);
	const storeId = shopId.get(normalisiereName(q.storeName));
	const set = {
		itemName: q.itemName,
		product: q.product ?? '',
		brand: q.brand ?? '',
		unit: q.unit ?? '',
		shelf: q.shelf ?? '',
		available: q.available !== false,
		seenAt: new Date(q.seenAt),
		updatedAt: jetzt
	};
	const unset = {};
	if (Number.isInteger(q.priceCents)) set.priceCents = q.priceCents;
	else unset.priceCents = '';
	return {
		updateOne: {
			filter: { householdId: haushalt, itemKey, storeId },
			update: { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}), $setOnInsert: { createdAt: jetzt } },
			upsert: true
		}
	};
});
const res = await db.collection('sources').bulkWrite(ops);
console.log(`Fertig: ${shops.length} Shops, Bezugsquellen neu ${res.upsertedCount}, aktualisiert ${res.modifiedCount}.`);
await mongoose.disconnect();
