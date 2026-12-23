/**
 * Prüfung des Kassabon-Imports (Format `spar-bons/1`). Alle Beträge sind ganze Cent.
 * Negative Beträge (Leergut-Gutschriften) werden angenommen, aber nicht als Preis gespeichert.
 */
import { z } from 'zod';
import { saubern } from './vorratInput';

const BETRAG_MAX = 100_000;
const betrag = z.number().int().min(-BETRAG_MAX).max(BETRAG_MAX);
const text = (max: number) => z.preprocess(saubern, z.string().min(1).max(max));
const tag = z.iso.date().refine((d) => d >= '2000-01-01' && d < '2100-01-01');

const PositionIn = z.object({
	receiptId: text(80),
	date: tag,
	name: text(80),
	unit: z.enum(['stk', 'kg']),
	qty: z.number().positive().max(10_000),
	paidUnitCents: betrag,
	shelfUnitCents: betrag,
	totalCents: betrag,
	promo: z.boolean()
});
export type Position = z.infer<typeof PositionIn>;

export const BonImportIn = z.object({
	format: z.literal('spar-bons/1'),
	store: text(120),
	items: z.array(PositionIn).min(1).max(5000)
});
export type BonImport = z.infer<typeof BonImportIn>;
