import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { isValidObjectId } from 'mongoose';
import { connectMongoose } from '$lib/server/mongoose';
import { Recipe } from '$lib/server/models/Recipe';
import { Cookbook } from '$lib/server/models/Cookbook';
import { resolveHouseholdId, getPersonen } from '$lib/server/household';
import type { Bewertung } from '$lib/bewertung';

export const load: PageServerLoad = async (event) => {
	const session = await event.locals.auth();
	if (!isValidObjectId(event.params.id)) throw error(404, 'Rezept nicht gefunden');

	await connectMongoose();
	const householdId = await resolveHouseholdId(session!.user!.id!, session!.user!.name);

	const recipe = await Recipe.findOne({
		_id: event.params.id,
		householdId
	}).lean();

	if (!recipe) throw error(404, 'Rezept nicht gefunden');

	const buch = recipe.cookbookId && isValidObjectId(recipe.cookbookId)
		? await Cookbook.findOne({ _id: recipe.cookbookId, householdId }).select('title').lean()
		: null;

	const personen = await getPersonen(householdId);

	return {
		personen,
		buch: buch ? { id: buch._id.toString(), title: buch.title as string } : null,
		recipe: {
			...recipe,
			favorite: Boolean(recipe.favorite),
			ratings: (recipe.ratings ?? []) as Bewertung[],
			id: recipe._id.toString(),
			_id: undefined
		}
	};
};
