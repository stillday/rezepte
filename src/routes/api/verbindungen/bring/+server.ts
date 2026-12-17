import { error, isHttpError, json } from '@sveltejs/kit';
import { z } from 'zod';
import type { RequestEvent, RequestHandler } from './$types';
import { connectMongoose } from '$lib/server/mongoose';
import { bringListeWaehlen, bringTrennen, bringVerbinden } from '$lib/server/bringSync';

const Anmelden = z.object({ email: z.email().max(200), passwort: z.string().min(1).max(200) });
const Waehlen = z.object({ listUuid: z.string().min(1).max(100) });

async function nutzerId(event: RequestEvent): Promise<string> {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');
	await connectMongoose();
	return session.user.id;
}

async function bring<T>(arbeit: () => Promise<T>): Promise<T> {
	try {
		return await arbeit();
	} catch (e) {
		if (isHttpError(e)) throw e;
		throw error(502, 'Bring! ist gerade nicht erreichbar. Bitte später noch einmal versuchen.');
	}
}

/** Eigenes Bring!-Konto verbinden. Das Passwort wird nur für die Anmeldung benutzt und nicht gespeichert. */
export const POST: RequestHandler = async (event) => {
	const userId = await nutzerId(event);
	const d = Anmelden.safeParse(await event.request.json().catch(() => null));
	if (!d.success) throw error(400, 'Bitte E-Mail und Passwort eingeben.');
	await bring(() => bringVerbinden(userId, d.data.email, d.data.passwort));
	return json({ ok: true });
};

export const PUT: RequestHandler = async (event) => {
	const userId = await nutzerId(event);
	const d = Waehlen.safeParse(await event.request.json().catch(() => null));
	if (!d.success) throw error(400, 'Ungültige Liste');
	await bring(() => bringListeWaehlen(userId, d.data.listUuid));
	return json({ ok: true });
};

export const DELETE: RequestHandler = async (event) => {
	await bringTrennen(await nutzerId(event));
	return json({ ok: true });
};
