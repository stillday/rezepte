import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { isValidObjectId } from 'mongoose';
import { connectMongoose } from '$lib/server/mongoose';
import { Recipe } from '$lib/server/models/Recipe';
import { Cookbook } from '$lib/server/models/Cookbook';
import { resolveHouseholdId } from '$lib/server/household';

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

	const [buecher, rezepte] = await Promise.all([
		Cookbook.find({ householdId }).select('title').sort({ title: 1 }).lean(),
		Recipe.find({ householdId, _id: { $ne: recipe._id } }).select('title servings').sort({ title: 1 }).lean()
	]);

	return {
		rezepte: rezepte.map((x) => ({ id: x._id.toString(), title: x.title as string, servings: (x.servings ?? 4) as number })),
		buecher: buecher.map((b) => ({ id: b._id.toString(), title: b.title as string })),
		recipe: {
			...recipe,
			id: recipe._id.toString(),
			_id: undefined
		}
	};
};
