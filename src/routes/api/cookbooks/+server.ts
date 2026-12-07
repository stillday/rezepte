import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { Cookbook } from '$lib/server/models/Cookbook';
import { resolveHouseholdId } from '$lib/server/household';
import { pruefeKochbuch } from '$lib/server/cookbookInput';

/** Alle Kochbücher des Haushalts, ohne Inhaltsverzeichnis (nur die Anzahl der Einträge). */
export const GET: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	await connectMongoose();
	const householdId = await resolveHouseholdId(session.user.id, session.user.name);
	const buecher = await Cookbook.aggregate([
		{ $match: { householdId } },
		{ $project: { title: 1, author: 1, publisher: 1, category: 1, notes: 1, eintraege: { $size: '$index' } } },
		{ $sort: { category: 1, title: 1 } }
	]);
	return json(buecher.map((b) => ({ ...b, id: b._id.toString(), _id: undefined })));
};

export const POST: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	const daten = pruefeKochbuch(await event.request.json().catch(() => null), true);
	if (!daten) throw error(400, 'Ungültige Kochbuchdaten');
	await connectMongoose();
	const householdId = await resolveHouseholdId(session.user.id, session.user.name);
	const buch = await Cookbook.create({ ...daten, householdId, userId: session.user.id });
	return json({ id: buch._id.toString() }, { status: 201 });
};
