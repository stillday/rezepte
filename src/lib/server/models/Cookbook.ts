import mongoose from 'mongoose';

// Ein Kochbuch aus dem echten Regal. Das Inhaltsverzeichnis (nur Titel, Seite, Kapitel) dient der Planung:
// ein Eintrag kann bei Bedarf als Rezept (mit Verweis auf Buch und Seite) übernommen werden.
const IndexEntrySchema = new mongoose.Schema(
	{
		title: { type: String, required: true },
		page: { type: Number },
		chapter: { type: String }
	},
	{ _id: false }
);

const CookbookSchema = new mongoose.Schema(
	{
		householdId: { type: String, required: true, index: true },
		userId: { type: String, required: true },
		title: { type: String, required: true },
		author: { type: String, default: '' },
		publisher: { type: String, default: '' },
		category: { type: String, default: '' },
		notes: { type: String, default: '' },
		index: { type: [IndexEntrySchema], default: [] }
	},
	{ timestamps: true }
);

export const Cookbook = mongoose.models.Cookbook || mongoose.model('Cookbook', CookbookSchema);
