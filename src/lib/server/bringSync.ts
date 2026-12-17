import { env } from '$env/dynamic/private';
import { error } from '@sveltejs/kit';
import { zutatenFuerEinkauf } from '$lib/pantry';
import { istBesitzer, type Nutzer } from './besitzer';
import { BringAbgelehnt, bringEintragen, bringErneuern, bringListen, bringLogin, type BringListe, type BringTokens } from './bringClient';
import { entschluesseln, verschluesseln } from './geheim';
import { Verbindung } from './models/Verbindung';

export interface IngredientLike {
	name: string;
	amount?: string;
	unit?: string;
}

export interface PantryItemLike {
	name: string;
	level?: string;
}

interface Konto {
	tokens: BringTokens;
	listUuid?: string;
	erneuern: () => Promise<BringTokens>;
}

const NEU_VERBINDEN = 'Deine Bring!-Verbindung ist abgelaufen. Bitte unter „Verbindungen“ neu anmelden.';

/** Bring! tauscht beim Erneuern den Token. Gleichzeitige Anfragen teilen sich deshalb eine Erneuerung. */
const laufend = new Map<string, Promise<BringTokens>>();

const packen = (userId: string, t: BringTokens) => verschluesseln(userId, 'bring', JSON.stringify(t));

async function eigenesKonto(userId: string): Promise<Konto | null> {
	const v = await Verbindung.findOne({ userId }, { bring: 1 }).lean<{ bring?: { geheim: string; listUuid?: string } }>();
	if (!v?.bring?.geheim) return null;
	const roh = entschluesseln(userId, 'bring', v.bring.geheim);
	if (!roh) throw error(409, NEU_VERBINDEN);
	const tokens = JSON.parse(roh) as BringTokens;
	const alt = v.bring.geheim;
	return {
		tokens,
		listUuid: v.bring.listUuid,
		erneuern: () => {
			let p = laufend.get(userId);
			if (!p) {
				p = bringErneuern(tokens)
					.then(async (neu) => {
						// Nur ersetzen, wenn sich der Nutzer nicht inzwischen neu verbunden oder getrennt hat
						await Verbindung.updateOne({ userId, 'bring.geheim': alt }, { $set: { 'bring.geheim': packen(userId, neu) } });
						return neu;
					})
					.finally(() => laufend.delete(userId));
				laufend.set(userId, p);
			}
			return p;
		}
	};
}

/** Das Bring!-Konto aus der Server-Konfiguration gehört dem Betreiber und gilt nur für ihn. */
let besitzerTokens: BringTokens | null = null;
async function besitzerKonto(): Promise<Konto | null> {
	if (!env.BRING_EMAIL || !env.BRING_PASSWORD) return null;
	const erneuern = async () => (besitzerTokens = await bringLogin(env.BRING_EMAIL!, env.BRING_PASSWORD!));
	return { tokens: besitzerTokens ?? (await erneuern()), listUuid: env.BRING_LIST_UUID || undefined, erneuern };
}

async function kontoFuer(nutzer: Nutzer): Promise<Konto> {
	const konto = (await eigenesKonto(nutzer.id)) ?? (istBesitzer(nutzer.email) ? await besitzerKonto() : null);
	if (!konto) throw error(409, 'Verbinde zuerst dein eigenes Bring!-Konto unter „Verbindungen“.');
	return konto;
}

/** Führt `arbeit` mit gültigem Token aus und erneuert ihn höchstens einmal. */
async function mitToken<T>(konto: Konto, arbeit: (t: BringTokens) => Promise<T>): Promise<T> {
	try {
		if (konto.tokens.bis < Date.now()) konto.tokens = await konto.erneuern();
		try {
			return await arbeit(konto.tokens);
		} catch (e) {
			if (!(e instanceof BringAbgelehnt)) throw e;
			konto.tokens = await konto.erneuern();
			return await arbeit(konto.tokens);
		}
	} catch (e) {
		if (e instanceof BringAbgelehnt) throw error(409, NEU_VERBINDEN);
		throw e;
	}
}

// Fasst Zutaten aus einem oder mehreren Rezepten zusammen, filtert bereits im Vorrat
// vorhandene Dinge heraus und legt den Rest im Bring!-Konto DIESES Nutzers an. Wird sowohl vom
// einzelnen "Zu Bring! hinzufügen"-Button als auch vom Wochenplaner genutzt.
export async function addIngredientsToBring(
	nutzer: Nutzer,
	ingredients: IngredientLike[],
	pantryItems: PantryItemLike[]
): Promise<{ added: number; items: string[] }> {
	const konto = await kontoFuer(nutzer);
	const toAdd = zutatenFuerEinkauf(ingredients, pantryItems);
	if (toAdd.length === 0) return { added: 0, items: [] };

	const listUuid = konto.listUuid ?? (await mitToken(konto, bringListen))[0]?.listUuid;
	if (!listUuid) throw error(409, 'In deinem Bring!-Konto gibt es noch keine Liste.');

	for (const ing of toAdd) {
		const spec = [ing.amount, ing.unit].filter(Boolean).join(' ').trim().slice(0, 100);
		await mitToken(konto, (t) => bringEintragen(t, listUuid, ing.name.slice(0, 100), spec));
	}
	return { added: toAdd.length, items: toAdd.map((i) => i.name) };
}

/** Meldet sich einmal bei Bring! an und speichert nur die Tokens, nie das Passwort. */
export async function bringVerbinden(userId: string, email: string, passwort: string): Promise<BringListe[]> {
	let tokens: BringTokens;
	try {
		tokens = await bringLogin(email, passwort);
	} catch (e) {
		if (e instanceof BringAbgelehnt) throw error(400, 'Bring! kennt diese E-Mail oder dieses Passwort nicht.');
		throw e;
	}
	const listen = await bringListen(tokens);
	const bring = { email, uuid: tokens.uuid, geheim: packen(userId, tokens), listUuid: listen[0]?.listUuid, listName: listen[0]?.name };
	await Verbindung.updateOne({ userId }, { $set: { bring } }, { upsert: true });
	return listen;
}

export async function eigeneBringListen(userId: string): Promise<BringListe[]> {
	const konto = await eigenesKonto(userId);
	if (!konto) throw error(409, 'Kein Bring!-Konto verbunden.');
	return mitToken(konto, bringListen);
}

export async function bringListeWaehlen(userId: string, listUuid: string): Promise<void> {
	const liste = (await eigeneBringListen(userId)).find((l) => l.listUuid === listUuid);
	if (!liste) throw error(400, 'Diese Liste gehört nicht zu deinem Bring!-Konto.');
	await Verbindung.updateOne({ userId, bring: { $exists: true } }, { $set: { 'bring.listUuid': liste.listUuid, 'bring.listName': liste.name } });
}

export async function bringTrennen(userId: string): Promise<void> {
	await Verbindung.updateOne({ userId }, { $unset: { bring: '' } });
}
