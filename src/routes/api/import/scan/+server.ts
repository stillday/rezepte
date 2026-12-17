import { json, error, isHttpError } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { SCAN_PROMPT, parseRecipeJson } from '$lib/server/gemini';
import { kiFuer, kiText } from '$lib/server/ki';
import { connectMongoose } from '$lib/server/mongoose';

const MAX_BASE64_BYTES = 8 * 1024 * 1024; // 8 MB

export const POST: RequestHandler = async (event) => {
	const session = await event.locals.auth();
	if (!session?.user?.id) throw error(401, 'Unauthorized');

	const { imageBase64, mediaType } = await event.request.json();
	if (!imageBase64) throw error(400, 'Bild fehlt');
	if (typeof imageBase64 !== 'string' || imageBase64.length > MAX_BASE64_BYTES) {
		throw error(400, 'Bild zu groß (max 6 MB)');
	}

	const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
	const imgType = validTypes.includes(mediaType) ? mediaType : 'image/jpeg';

	try {
		await connectMongoose();
		const ki = await kiFuer({ id: session.user.id, email: session.user.email });
		return json(parseRecipeJson(await kiText(ki, SCAN_PROMPT, { base64: imageBase64, mimeType: imgType })));
	} catch (e) {
		if (isHttpError(e)) throw e;
		throw error(502, 'KI-Analyse fehlgeschlagen — bitte erneut versuchen');
	}
};
