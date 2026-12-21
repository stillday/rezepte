import type { PageServerLoad } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { Recipe } from '$lib/server/models/Recipe';
import { resolveHouseholdId, getPersonen } from '$lib/server/household';
import type { Bewertung } from '$lib/bewertung';

export const load: PageServerLoad = async (event) => {
	const session = await event.locals.auth();
	await connectMongoose();
	const householdId = await resolveHouseholdId(session!.user!.id!, session!.user!.name);

	const [recipes, personen] = await Promise.all([
		Recipe.find({ householdId })
			.select('title description prepTime tags nutrition imageUrl ingredients favorite ratings')
			.sort({ createdAt: -1 })
			.lean(),
		getPersonen(householdId)
	]);

	return {
		personen,
		recipes: recipes.map((r) => ({
			...r,
			favorite: Boolean(r.favorite),
			ratings: (r.ratings ?? []) as Bewertung[],
			id: r._id.toString(),
			_id: undefined
		}))
	};
};
