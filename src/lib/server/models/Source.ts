import mongoose from 'mongoose';

// Wo es einen Artikel gibt (oder nicht): ein Eintrag je Artikel und Shop mit dem neuesten gesehenen Stand.
// Preise sind Richtwerte und gehören immer mit `seenAt` angezeigt. `available: false` heißt „dort nicht gefunden“.
// Preis in Cent als ganze Zahl. `itemKey` = normalisierter Artikelname (siehe normalisiereName).
const SourceSchema = new mongoose.Schema(
	{
		householdId: { type: String, required: true, index: true },
		itemName: { type: String, required: true },
		itemKey: { type: String, required: true },
		storeId: { type: String, required: true },
		product: { type: String, default: '' },
		brand: { type: String, default: '' },
		priceCents: { type: Number },
		unit: { type: String, default: '' },
		seenAt: { type: Date, required: true },
		available: { type: Boolean, default: true },
		shelf: { type: String, default: '' }
	},
	{ timestamps: true }
);
SourceSchema.index({ householdId: 1, itemKey: 1, storeId: 1 }, { unique: true });

export const Source = mongoose.models.Source || mongoose.model('Source', SourceSchema);
