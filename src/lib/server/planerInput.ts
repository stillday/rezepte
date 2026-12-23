import { z } from 'zod';

const Slot = z.object({
	day: z.number().int().min(0).max(6),
	recipeId: z.string().regex(/^[a-f0-9]{24}$/i)
});

/** Eingabe für PUT /api/planner. Der Plan wird als Ganzes ersetzt, darum wird Ungültiges abgelehnt statt still gestrichen. */
export const PlanIn = z.object({ slots: z.array(Slot).max(50) });
