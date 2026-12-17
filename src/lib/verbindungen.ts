/** KI-Anbieter, deren Schlüssel Nutzer selbst eintragen können. */
export const KI_ANBIETER = {
	gemini: { name: 'Google Gemini', schluesselLink: 'https://aistudio.google.com/apikey' },
	openai: { name: 'OpenAI', schluesselLink: 'https://platform.openai.com/api-keys' },
	anthropic: { name: 'Anthropic (Claude)', schluesselLink: 'https://console.anthropic.com/settings/keys' }
} as const;
export type KiAnbieter = keyof typeof KI_ANBIETER;
