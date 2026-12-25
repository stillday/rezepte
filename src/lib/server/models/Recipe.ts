import mongoose from 'mongoose';

// Zutat, die selbst ein Rezept ist, siehe $lib/verknuepfung
const LinkSchema = new mongoose.Schema({
	recipeId: { type: String },
	servings: { type: Number },
	page: { type: Number }
}, { _id: false });

const IngredientSchema = new mongoose.Schema({
	name: { type: String, required: true },
	amount: { type: String },
	unit: { type: String },
	link: { type: LinkSchema, default: undefined }
}, { _id: false });

const NutritionSchema = new mongoose.Schema({
	calories: { type: Number },
	fat: { type: Number },
	sugar: { type: Number },
	protein: { type: Number }
}, { _id: false });

// Wem hat es geschmeckt? personId verweist auf Household.personen[].id
const RatingSchema = new mongoose.Schema({
	personId: { type: String, required: true },
	urteil: { type: String, enum: ['gut', 'geht', 'nicht'], required: true }
}, { _id: false });

const RecipeSchema = new mongoose.Schema({
	// Zugriff läuft über householdId (geteilter Rezeptpool) — userId bleibt als Attribution erhalten,
	// wer das Rezept ursprünglich angelegt hat.
	householdId: { type: String, required: true, index: true },
	userId: { type: String, required: true, index: true },
	title: { type: String, required: true },
	description: { type: String, default: '' },
	servings: { type: Number, default: 4 },
	prepTime: { type: Number },
	ingredients: { type: [IngredientSchema], default: [] },
	steps: { type: [String], default: [] },
	tags: { type: [String], default: [] },
	nutrition: { type: NutritionSchema, default: {} },
	sourceUrl: { type: String },
	imageUrl: { type: String },
	// Aus welchem Kochbuch im Regal (optional) und auf welcher Seite
	cookbookId: { type: String, index: true },
	cookbookPage: { type: Number },
	// Bewertung (optional, alte Rezepte haben die Felder nicht)
	favorite: { type: Boolean },
	ratings: { type: [RatingSchema], default: undefined }
}, { timestamps: true });

export const Recipe = mongoose.models.Recipe || mongoose.model('Recipe', RecipeSchema);
