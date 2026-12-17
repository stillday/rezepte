import { env } from '$env/dynamic/private';
import type { PageServerLoad } from './$types';
import { istBesitzer } from '$lib/server/besitzer';
import { eigeneBringListen } from '$lib/server/bringSync';
import { eigeneKiModelle, istAnbieter } from '$lib/server/ki';
import { Verbindung } from '$lib/server/models/Verbindung';
import { connectMongoose } from '$lib/server/mongoose';

const meldung = (e: unknown, sonst: string) => (e as { body?: { message?: string } })?.body?.message ?? sonst;

export const load: PageServerLoad = async (event) => {
	const { user } = (await event.locals.auth())!;
	const userId = user!.id!;
	await connectMongoose();
	// Verschlüsselte Werte gar nicht erst laden
	const v = await Verbindung.findOne({ userId }, { 'bring.email': 1, 'bring.listUuid': 1, 'ki.anbieter': 1, 'ki.endung': 1, 'ki.modell': 1 }).lean<{
		bring?: { email: string; listUuid?: string };
		ki?: { anbieter: string; endung: string; modell: string };
	}>();
	const [listen, modelle] = await Promise.all([
		v?.bring ? eigeneBringListen(userId).then((l) => ({ l, fehler: '' }), (e) => ({ l: [], fehler: meldung(e, 'Bring! ist gerade nicht erreichbar.') })) : { l: [], fehler: '' },
		v?.ki ? eigeneKiModelle(userId).then((m) => ({ m, fehler: '' }), (e) => ({ m: [], fehler: meldung(e, 'Der KI-Anbieter ist gerade nicht erreichbar.') })) : { m: [], fehler: '' }
	]);
	const besitzer = istBesitzer(user!.email);
	return {
		bring: v?.bring ? { email: v.bring.email, listUuid: v.bring.listUuid ?? '', listen: listen.l, fehler: listen.fehler } : null,
		ki: v?.ki && istAnbieter(v.ki.anbieter) ? { anbieter: v.ki.anbieter, endung: v.ki.endung, modell: v.ki.modell, modelle: modelle.m, fehler: modelle.fehler } : null,
		// Nur der Betreiber sieht, dass für ihn die Zugänge des Servers gelten
		serverBring: besitzer && Boolean(env.BRING_EMAIL && env.BRING_PASSWORD),
		serverKi: besitzer && Boolean(env.GEMINI_API_KEY)
	};
};
