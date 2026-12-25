import { Recipe } from '$lib/server/models/Recipe';
import { MAX_TIEFE, verweisIds, type TeilRezept, type Zutat } from '$lib/verknuepfung';

/** Lädt alle verknüpften Rezepte (auch verschachtelte), immer nur aus dem eigenen Haushalt. */
export async function ladeTeile(householdId: string, rezepte: { ingredients?: Zutat[] }[]): Promise<Map<string, TeilRezept>> {
	const alle = new Map<string, TeilRezept>();
	let offen = [...new Set(rezepte.flatMap((r) => verweisIds(r.ingredients)))];
	for (let tiefe = 0; offen.length && tiefe < MAX_TIEFE; tiefe++) {
		const gefunden = await Recipe.find({ _id: { $in: offen }, householdId })
			.select('title servings prepTime ingredients steps')
			.lean();
		for (const r of gefunden) {
			alle.set(r._id.toString(), {
				id: r._id.toString(),
				title: r.title,
				servings: r.servings ?? undefined,
				prepTime: r.prepTime ?? undefined,
				ingredients: (r.ingredients ?? []) as Zutat[],
				steps: r.steps ?? []
			});
		}
		offen = [...new Set(gefunden.flatMap((r) => verweisIds(r.ingredients as Zutat[])))].filter((id) => !alle.has(id));
	}
	return alle;
}
