import mongoose from 'mongoose';

/** Eigene Zugänge eines Nutzers. `geheim` ist immer verschlüsselt (siehe geheim.ts) und verlässt den Server nie. */
const VerbindungSchema = new mongoose.Schema(
	{
		userId: { type: String, required: true, unique: true },
		bring: {
			type: new mongoose.Schema({ email: String, uuid: String, geheim: String, listUuid: String, listName: String }, { _id: false }),
			default: undefined
		},
		ki: {
			type: new mongoose.Schema({ anbieter: String, geheim: String, endung: String, modell: String }, { _id: false }),
			default: undefined
		}
	},
	{ timestamps: true }
);

export const Verbindung = mongoose.models.Verbindung || mongoose.model('Verbindung', VerbindungSchema);
