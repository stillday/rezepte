import mongoose from 'mongoose';

// Eine Position von einem Kassabon: was ein Artikel an einem Tag gekostet hat. Alle Beträge in ganzen Cent,
// bei `unit: 'kg'` je Kilo. `shelfUnitCents` = Regalpreis ohne Aktion, `paidUnitCents` = bezahlt.
// `pos` zählt gleiche Artikel innerhalb eines Bons; mit Bon und Artikelschlüssel macht das den Import wiederholbar.
const PriceObservationSchema = new mongoose.Schema(
	{
		householdId: { type: String, required: true },
		storeId: { type: String, required: true },
		itemName: { type: String, required: true },
		itemKey: { type: String, required: true },
		unit: { type: String, enum: ['stk', 'kg'], required: true },
		qty: { type: Number, required: true },
		paidUnitCents: { type: Number, required: true },
		shelfUnitCents: { type: Number, required: true },
		totalCents: { type: Number, required: true },
		promo: { type: Boolean, default: false },
		seenAt: { type: Date, required: true },
		receiptId: { type: String, required: true },
		pos: { type: Number, required: true },
		source: { type: String, enum: ['spar-bon'], default: 'spar-bon' }
	},
	{ timestamps: true }
);
PriceObservationSchema.index({ householdId: 1, receiptId: 1, itemKey: 1, pos: 1 }, { unique: true });
PriceObservationSchema.index({ householdId: 1, itemKey: 1, seenAt: 1 });

export const PriceObservation =
	mongoose.models.PriceObservation || mongoose.model('PriceObservation', PriceObservationSchema);
