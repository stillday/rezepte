import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { Recipe } from '$lib/server/models/Recipe';
import { resolveHouseholdId } from '$lib/server/household';
import { seite } from '$lib/server/cookbookInput';
import { pruefeZutaten } from '$lib/verknuepfung';
import mongoose, { isValidObjectId } from 'mongoose';

const ALLOWED_FIELDS = ['title', 'description', 'servings', 'prepTime', 'ingredients', 'steps', 'tags', 'nutrition', 'sourceUrl', 'imageUrl', 'cookbookId', 'cookbookPage'] as const;

function sanitizeHttpUrl(url: unknown): string | undefined {
	if (typeof url !== 'string') return undefined;
	try {
		const u = new URL(url);
		return ['http:', 'https:'].includes(u.protocol) ? url : undefined;
	} catch {
		return undefined;
	}
}

function pickAllowed(body: Record<string, unknown>, eigeneId: string) {
	const clean = Object.fromEntries(
		Object.entries(body).filter(([k]) => (ALLOWED_FIELDS as readonly string[]).includes(k))
	);
	if ('sourceUrl' in clean) clean.sourceUrl = sanitizeHttpUrl(clean.sourceUrl);
	if ('imageUrl' in clean) clean.imageUrl = sanitizeHttpUrl(clean.imageUrl);
	// Buchverweis: gültige ID und ganze Seitenzahl, sonst entfernt (ob das Buch zum Haushalt gehört, prüft die Anzeige)
	if ('cookbookId' in clean) clean.cookbookId = typeof clean.cookbookId === 'string' && /^[0-9a-f]{24}$/i.test(clean.cookbookId) ? clean.cookbookId : undefined;
	if ('cookbookPage' in clean) clean.cookbookPage = seite(clean.cookbookPage);
	if ('ingredients' in clean) clean.ingredients = pruefeZutaten(clean.ingredients, eigeneId);
	return clean;
}

export const GET: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	if (!isValidObjectId(event.params.id)) throw error(400, 'Ungültige ID');

	await connectMongoose();
	try {
		const householdId = await resolveHouseholdId(session.user.id, session.user.name);
		const recipe = await Recipe.findOne({ _id: event.params.id, householdId }).lean();
		if (!recipe) throw error(404, 'Nicht gefunden');
		return json({ ...recipe, id: recipe._id.toString(), _id: undefined });
	} catch (e) {
		if (e instanceof mongoose.Error.CastError) throw error(400, 'Ungültige ID');
		throw e;
	}
};

export const PUT: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	if (!isValidObjectId(event.params.id)) throw error(400, 'Ungültige ID');

	const body = await event.request.json();
	await connectMongoose();

	try {
		const householdId = await resolveHouseholdId(session.user.id, session.user.name);
		const felder = pickAllowed(body, event.params.id);
		// Buchverweis bewusst leeren (null/ungültig) statt stillschweigend zu behalten
		const weg = (['cookbookId', 'cookbookPage'] as const).filter((k) => k in felder && felder[k] === undefined);
		for (const k of weg) delete felder[k];
		const recipe = await Recipe.findOneAndUpdate(
			{ _id: event.params.id, householdId },
			weg.length ? { $set: felder, $unset: Object.fromEntries(weg.map((k) => [k, ''])) } : { $set: felder },
			{ new: true }
		).lean();
		if (!recipe) throw error(404, 'Nicht gefunden');
		return json({ id: recipe._id.toString() });
	} catch (e) {
		if (e instanceof mongoose.Error.CastError) throw error(400, 'Ungültige ID');
		throw e;
	}
};

export const DELETE: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	if (!isValidObjectId(event.params.id)) throw error(400, 'Ungültige ID');

	await connectMongoose();
	try {
		const householdId = await resolveHouseholdId(session.user.id, session.user.name);
		const result = await Recipe.deleteOne({ _id: event.params.id, householdId });
		if (result.deletedCount === 0) throw error(404, 'Nicht gefunden');
		return json({ ok: true });
	} catch (e) {
		if (e instanceof mongoose.Error.CastError) throw error(400, 'Ungültige ID');
		throw e;
	}
};
