import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isValidObjectId } from 'mongoose';
import { connectMongoose } from '$lib/server/mongoose';
import { Store } from '$lib/server/models/Store';
import { Source } from '$lib/server/models/Source';
import { resolveHouseholdId } from '$lib/server/household';
import { StoreUpdateIn } from '$lib/server/vorratInput';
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
	const daten = StoreUpdateIn.safeParse(await event.request.json().catch(() => null));
	if (!daten.success) throw error(400, 'Ungültige Shop-Daten');
	const set: Record<string, unknown> = { ...daten.data };
	if (daten.data.name !== undefined) {
		const nameKey = normalisiereName(daten.data.name);
		if (!nameKey) throw error(400, 'Name fehlt');
		set.nameKey = nameKey;
	}
	try {
		const shop = await Store.findOneAndUpdate({ _id: event.params.id, householdId }, { $set: set }, { new: true }).lean();
		if (!shop) throw error(404, 'Nicht gefunden');
		return json({ id: shop._id.toString() });
	} catch (err) {
		if ((err as { code?: number }).code === 11000) throw error(409, 'Diesen Shop gibt es schon');
		throw err;
	}
};

/** Löschen nur für angemeldete Menschen (Mira darf das nicht, siehe agentToken.ts). Entfernt auch die Bezugsquellen des Shops. */
export const DELETE: RequestHandler = async (event) => {
	const householdId = await haushalt(event);
	const r = await Store.deleteOne({ _id: event.params.id, householdId });
	if (r.deletedCount === 0) throw error(404, 'Nicht gefunden');
	await Source.deleteMany({ householdId, storeId: event.params.id });
	return json({ ok: true });
};
