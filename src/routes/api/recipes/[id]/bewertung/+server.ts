import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isValidObjectId } from 'mongoose';
import { connectMongoose } from '$lib/server/mongoose';
import { Recipe } from '$lib/server/models/Recipe';
import { resolveHouseholdId, getPersonen } from '$lib/server/household';
import { BewertungIn, bewertungenAnwenden } from '$lib/server/bewertungInput';
import type { Bewertung } from '$lib/bewertung';

// Favorit und „wem schmeckt's“ setzen. Eigener Endpunkt, damit das Bearbeiten-Formular
// die Bewertungen nie versehentlich überschreibt. Auch für Mira freigegeben.
export const PUT: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	if (!isValidObjectId(event.params.id)) throw error(400, 'Ungültige ID');

	const body = await event.request.json().catch(() => null);
	const eingabe = BewertungIn.safeParse(body);
	if (!eingabe.success) throw error(400, 'Ungültige Bewertung');

	await connectMongoose();
	const householdId = await resolveHouseholdId(session.user.id, session.user.name);
	const recipe = await Recipe.findOne({ _id: event.params.id, householdId }).select('ratings favorite').lean();
	if (!recipe) throw error(404, 'Nicht gefunden');

	const set: { favorite?: boolean; ratings?: Bewertung[] } = {};
	if (eingabe.data.favorite !== undefined) set.favorite = eingabe.data.favorite;
	if (eingabe.data.ratings) {
		const personen = await getPersonen(householdId);
		const ratings = bewertungenAnwenden((recipe.ratings ?? []) as Bewertung[], eingabe.data.ratings, personen);
		if (!ratings) throw error(400, 'Unbekannte Person');
		set.ratings = ratings;
	}

	const neu = await Recipe.findOneAndUpdate({ _id: event.params.id, householdId }, { $set: set }, { new: true })
		.select('ratings favorite')
		.lean();
	if (!neu) throw error(404, 'Nicht gefunden');
	return json({ favorite: Boolean(neu.favorite), ratings: neu.ratings ?? [] });
};
