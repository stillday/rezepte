import type { PageServerLoad } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { WeekPlan } from '$lib/server/models/WeekPlan';
import { Recipe } from '$lib/server/models/Recipe';
import { resolveHouseholdId } from '$lib/server/household';
import { verweisIds, type Zutat } from '$lib/verknuepfung';
import { wocheVon, type GespeicherterSlot } from '$lib/planer';

export const load: PageServerLoad = async (event) => {
	const session = await event.locals.auth();
	await connectMongoose();
	const householdId = await resolveHouseholdId(session!.user!.id!, session!.user!.name);

	const [plan, recipes] = await Promise.all([
		WeekPlan.findOne({ householdId }).lean(),
		Recipe.find({ householdId }).select('title ingredients.link').sort({ title: 1 }).lean()
	]);

	const titel = new Map(recipes.map((r) => [r._id.toString(), r.title as string]));
	const woche = wocheVon();
	return {
		slots: ((plan?.slots ?? []) as GespeicherterSlot[]).map((s) => ({ day: s.day, recipeId: s.recipeId, erledigt: s.doneWeek === woche })),
		recipes: recipes.map((r) => ({
			id: r._id.toString(),
			title: r.title as string,
			teile: verweisIds((r.ingredients ?? []) as Zutat[]).flatMap((id) => titel.get(id) ?? [])
		}))
	};
};
