export type ToastType = 'success' | 'error' | 'info';

interface Toast {
	id: number;
	message: string;
	type: ToastType;
	action?: ToastAction;
}

export interface ToastAction {
	label: string;
	run: () => void;
}

let nextId = 0;
let toasts = $state<Toast[]>([]);

export function addToast(message: string, type: ToastType = 'success', action?: ToastAction): number {
	const id = nextId++;
	toasts.push({ id, message, type, action });
	// Mit Knopf bleibt die Meldung länger stehen, damit man ihn erreicht.
	setTimeout(() => removeToast(id), action ? 8000 : 4000);
	return id;
}

export function removeToast(id: number) {
	const idx = toasts.findIndex((t) => t.id === id);
	if (idx !== -1) toasts.splice(idx, 1);
}

export { toasts };
