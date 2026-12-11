import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isValidObjectId } from 'mongoose';
import { connectMongoose } from '$lib/server/mongoose';
import { Source } from '$lib/server/models/Source';
import { resolveHouseholdId } from '$lib/server/household';
import { SourceUpdateIn } from '$lib/server/vorratInput';
import { normalisiereName } from '$lib/pantry';

async function haushalt(event: Parameters<RequestHandler>[0]) {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	if (!isValidObjectId(event.params.id)) throw error(400, 'Ungültige ID');
	await connectMongoose();
	return resolveHouseholdId(session.user.id, session.user.name);
}

export const PUT: RequestHandler = async (event) => {
	const householdId = await haushalt(event);
	const daten = SourceUpdateIn.safeParse(await event.request.json().catch(() => null));
	if (!daten.success) throw error(400, 'Ungültige Bezugsquellen-Daten');
	const { priceCents, ...rest } = daten.data;
	const set: Record<string, unknown> = { ...rest };
	const unset: Record<string, ''> = {};
	if (priceCents === null) unset.priceCents = '';
	else if (priceCents !== undefined) set.priceCents = priceCents;
	if (daten.data.available === false && priceCents === undefined) unset.priceCents = '';
	if (daten.data.itemName !== undefined) {
		const itemKey = normalisiereName(daten.data.itemName);
		if (!itemKey) throw error(400, 'Artikelname fehlt');
		set.itemKey = itemKey;
	}
	try {
		const q = await Source.findOneAndUpdate(
			{ _id: event.params.id, householdId },
			{ $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
			{ new: true }
		).lean();
		if (!q) throw error(404, 'Nicht gefunden');
		return json({ id: q._id.toString() });
	} catch (err) {
		if ((err as { code?: number }).code === 11000) throw error(409, 'Für diesen Artikel gibt es in diesem Shop schon einen Eintrag');
		throw err;
	}
};

/** Löschen nur für angemeldete Menschen (Mira darf das nicht, siehe agentToken.ts). */
export const DELETE: RequestHandler = async (event) => {
	const householdId = await haushalt(event);
	const r = await Source.deleteOne({ _id: event.params.id, householdId });
	if (r.deletedCount === 0) throw error(404, 'Nicht gefunden');
	return json({ ok: true });
};
