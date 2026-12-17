import { error, isHttpError, json } from '@sveltejs/kit';
import { z } from 'zod';
import type { RequestEvent, RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { istAnbieter, kiLoeschen, kiModellWaehlen, kiSpeichern } from '$lib/server/ki';

// Nur druckbare Zeichen ohne Leerraum: der Wert landet in einem HTTP-Kopf
const Eintragen = z.object({ anbieter: z.string(), schluessel: z.string().trim().regex(/^[\x21-\x7e]{20,300}$/) });
const Waehlen = z.object({ modell: z.string().min(1).max(100) });

async function nutzerId(event: RequestEvent): Promise<string> {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	await connectMongoose();
	return session.user.id;
}

async function ki<T>(arbeit: () => Promise<T>): Promise<T> {
	try {
		return await arbeit();
	} catch (e) {
		if (isHttpError(e)) throw e;
		throw error(502, 'Der KI-Anbieter ist gerade nicht erreichbar. Bitte später noch einmal versuchen.');
	}
}

/** Eigenen Schlüssel eintragen; wird vorher beim Anbieter geprüft und nie wieder ausgegeben. */
export const POST: RequestHandler = async (event) => {
	const userId = await nutzerId(event);
	const d = Eintragen.safeParse(await event.request.json().catch(() => null));
	if (!d.success || !istAnbieter(d.data.anbieter)) throw error(400, 'Das sieht nicht nach einem gültigen Schlüssel aus.');
	const { anbieter, schluessel } = d.data;
	await ki(() => kiSpeichern(userId, anbieter, schluessel));
	return json({ ok: true });
};

export const PUT: RequestHandler = async (event) => {
	const userId = await nutzerId(event);
	const d = Waehlen.safeParse(await event.request.json().catch(() => null));
	if (!d.success) throw error(400, 'Ungültiges Modell');
	await ki(() => kiModellWaehlen(userId, d.data.modell));
	return json({ ok: true });
};

export const DELETE: RequestHandler = async (event) => {
	await kiLoeschen(await nutzerId(event));
	return json({ ok: true });
};
