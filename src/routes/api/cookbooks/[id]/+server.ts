import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isValidObjectId } from 'mongoose';
import { connectMongoose } from '$lib/server/mongoose';
import { Cookbook } from '$lib/server/models/Cookbook';
import { Recipe } from '$lib/server/models/Recipe';
import { resolveHouseholdId } from '$lib/server/household';
import { pruefeKochbuch } from '$lib/server/cookbookInput';

async function haushalt(event: Parameters<RequestHandler>[0]) {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	if (!isValidObjectId(event.params.id)) throw error(400, 'Ungültige ID');
	await connectMongoose();
	return { session, householdId: await resolveHouseholdId(session.user.id, session.user.name) };
}

export const GET: RequestHandler = async (event) => {
	const { householdId } = await haushalt(event);
	const buch = await Cookbook.findOne({ _id: event.params.id, householdId }).lean();
	if (!buch) throw error(404, 'Nicht gefunden');
	return json({ ...buch, id: buch._id.toString(), _id: undefined });
};

export const PUT: RequestHandler = async (event) => {
	const { householdId } = await haushalt(event);
	const daten = pruefeKochbuch(await event.request.json().catch(() => null), false);
	if (!daten) throw error(400, 'Ungültige Kochbuchdaten');
	const buch = await Cookbook.findOneAndUpdate({ _id: event.params.id, householdId }, { $set: daten }, { new: true }).lean();
	if (!buch) throw error(404, 'Nicht gefunden');
	return json({ id: buch._id.toString() });
};

/** Löschen nur für angemeldete Menschen (Mira darf das nicht, siehe agentToken.ts). Rezepte verlieren nur den Buchverweis. */
export const DELETE: RequestHandler = async (event) => {
	const { householdId } = await haushalt(event);
	const r = await Cookbook.deleteOne({ _id: event.params.id, householdId });
	if (r.deletedCount === 0) throw error(404, 'Nicht gefunden');
	await Recipe.updateMany({ householdId, cookbookId: event.params.id }, { $unset: { cookbookId: '', cookbookPage: '' } });
	return json({ ok: true });
};
