import { json, error, isHttpError } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { Recipe } from '$lib/server/models/Recipe';
import { Pantry } from '$lib/server/models/Pantry';
import { resolveHouseholdId } from '$lib/server/household';
import { addIngredientsToBring } from '$lib/server/bringSync';
import { einkaufsZutaten, fertigImVorrat, zusammenfassen, type Zutat } from '$lib/verknuepfung';
import { ladeTeile } from '$lib/server/verknuepfung';
import { istVorraetig } from '$lib/pantry';
import { isValidObjectId } from 'mongoose';

export const POST: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');

	const { recipeId, servings } = await event.request.json();
	if (!recipeId || !isValidObjectId(recipeId)) throw error(400, 'Ungültige recipeId');

	await connectMongoose();
	const householdId = await resolveHouseholdId(session.user.id, session.user.name);

	const [recipe, pantry] = await Promise.all([
		Recipe.findOne({ _id: recipeId, householdId }).lean(),
		Pantry.findOne({ householdId }).lean()
	]);
	if (!recipe) throw error(404, 'Rezept nicht gefunden');

	// Optional auf die gewählte Portionenzahl umrechnen (siehe Skalierung auf der Rezeptseite).
	const ratio =
		typeof servings === 'number' && recipe.servings ? servings / recipe.servings : 1;
	// Verknüpfte Rezepte (z.B. Sauce) kommen mit ihren eigenen Zutaten auf die Liste.
	const hauptrezept = { id: recipe._id.toString(), ingredients: (recipe.ingredients ?? []) as Zutat[] };
	const teile = await ladeTeile(householdId, [hauptrezept]);
	const ingredients = zusammenfassen(einkaufsZutaten(hauptrezept, ratio, teile, fertigImVorrat(pantry?.items ?? [], istVorraetig)));

	try {
		const result = await addIngredientsToBring({ id: session.user.id, email: session.user.email }, ingredients, pantry?.items ?? []);
		if (result.added === 0) return json({ added: 0, message: 'Alle Zutaten im Vorrat vorhanden' });
		return json(result);
	} catch (e) {
		if (isHttpError(e)) throw e; // z.B. „Verbinde zuerst dein eigenes Bring!-Konto“
		throw error(502, 'Bring! nicht erreichbar — bitte erneut versuchen');
	}
};
