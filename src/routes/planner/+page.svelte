<script lang="ts">
	import { goto } from '$app/navigation';
	import { addToast, removeToast } from '$lib/stores/toast.svelte';
	import { moveSlot, stepDay, TAGE_KURZ, TAGE_LANG, type PlanSlot } from '$lib/planer';
	import { onDestroy, tick, untrack } from 'svelte';

	let { data } = $props();

	let nextUid = 0;
	let slots = $state<PlanSlot[]>(untrack(() => data.slots.map((s) => ({ uid: nextUid++, day: s.day, recipeId: s.recipeId, erledigt: s.erledigt }))));
	let picking = $state<number | null>(null);
	let saving = $state(false);
	let creatingList = $state(false);

	function focusOnMount(node: HTMLElement) {
		node.focus();
	}

	function titleFor(recipeId: string): string {
		return data.recipes.find((r) => r.id === recipeId)?.title ?? '(gelöschtes Rezept)';
	}

	function teileFor(recipeId: string): string[] {
		return data.recipes.find((r) => r.id === recipeId)?.teile ?? [];
	}

	function addSlot(day: number, recipeId: string) {
		if (!recipeId) return;
		slots = [...slots, { uid: nextUid++, day, recipeId }];
		picking = null;
	}

	function removeSlot(uid: number) {
		slots = slots.filter((s) => s.uid !== uid);
	}

	// Speichervorgänge laufen nacheinander und senden immer den dann aktuellen Plan.
	let queue: Promise<unknown> = Promise.resolve();

	function persist(onFail?: () => void): Promise<boolean> {
		const job = queue.then(async () => {
			try {
				const res = await fetch('/api/planner', {
					method: 'PUT',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ slots: slots.map(({ day, recipeId }) => ({ day, recipeId })) })
				});
				if (!res.ok) throw new Error();
				return true;
			} catch {
				onFail?.();
				return false;
			}
		});
		queue = job;
		return job;
	}

	function hakeAb(uid: number) {
		const slot = slots.find((s) => s.uid === uid);
		if (!slot) return;
		const erledigt = !slot.erledigt;
		const title = titleFor(slot.recipeId);
		slots = slots.map((s) => (s.uid === uid ? { ...s, erledigt } : s));
		// Erst den Plan sichern: das Gericht kann gerade neu oder verschoben und noch nicht gespeichert sein.
		void persist();
		queue = queue.then(async () => {
			const jetzt = slots.find((s) => s.uid === uid);
			if (!jetzt || jetzt.erledigt !== erledigt) return;
			try {
				const res = await fetch('/api/planner/erledigt', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ day: jetzt.day, recipeId: jetzt.recipeId, erledigt })
				});
				if (!res.ok) throw new Error();
				announcement = `„${title}“ ${erledigt ? 'abgehakt' : 'wieder offen'}.`;
			} catch {
				slots = slots.map((s) => (s.uid === uid ? { ...s, erledigt: !erledigt } : s));
				addToast('Abhaken fehlgeschlagen', 'error');
			}
		});
	}

	async function savePlan() {
		saving = true;
		if (await persist()) addToast('Wochenplan gespeichert ✅', 'success');
		else addToast('Speichern fehlgeschlagen', 'error');
		saving = false;
	}

	// --- Verschieben ---------------------------------------------------------

	let announcement = $state('');
	let undoToast: number | undefined;

	async function focusCard(uid: number, part: 'griff' | 'menue' = 'griff') {
		await tick();
		document.querySelector<HTMLElement>(`[data-uid="${uid}"] [data-${part}]`)?.focus();
	}

	function move(uid: number, toDay: number, undoPos?: number) {
		const result = moveSlot(slots, uid, toDay, undoPos);
		if (!result) return;
		const { from } = result;
		const title = titleFor(slots.find((s) => s.uid === uid)!.recipeId);
		const isUndo = undoPos !== undefined;
		slots = result.slots;

		if (undoToast !== undefined) removeToast(undoToast);
		const message = `${isUndo ? 'Zurück' : 'Verschoben'} auf ${TAGE_LANG[toDay]}`;
		announcement = `„${title}“: ${message}.`;
		const toast = addToast(message, 'success', isUndo ? undefined : { label: 'Rückgängig', run: () => { move(uid, from.day, from.pos); void focusCard(uid); } });
		undoToast = toast;

		void persist(() => {
			removeToast(toast);
			// Nur zurücknehmen, wenn das Gericht nicht schon wieder woanders liegt.
			const back = slots.find((s) => s.uid === uid)?.day === toDay ? moveSlot(slots, uid, from.day, from.pos) : null;
			if (back) slots = back.slots;
			announcement = `Speichern fehlgeschlagen.${back ? ` „${title}“ liegt wieder auf ${TAGE_LANG[from.day]}.` : ''}`;
			addToast(back ? `Speichern fehlgeschlagen – zurück auf ${TAGE_LANG[from.day]}` : 'Speichern fehlgeschlagen', 'error');
		});
	}

	// Menü „Verschieben nach …“
	let menuFor = $state<number | null>(null);

	function chooseDay(uid: number, day: number) {
		menuFor = null;
		move(uid, day);
		void focusCard(uid);
	}

	function menuKeydown(e: KeyboardEvent, uid: number) {
		if (e.key !== 'Escape' || menuFor !== uid) return;
		menuFor = null;
		void focusCard(uid, 'menue');
	}

	// Tastatur: Leertaste/Enter nimmt auf, Pfeile wählen, Enter legt ab.
	let held = $state<{ uid: number; target: number } | null>(null);

	async function griffKeydown(e: KeyboardEvent, slot: PlanSlot) {
		const pickKey = e.key === ' ' || e.key === 'Enter';
		if (held?.uid !== slot.uid) {
			if (!pickKey) return;
			e.preventDefault();
			if (e.repeat) return;
			menuFor = null;
			held = { uid: slot.uid, target: slot.day };
			announcement = `„${titleFor(slot.recipeId)}“ aufgenommen, ${TAGE_LANG[slot.day]}. Pfeiltasten wählen den Tag, Enter legt ab, Escape bricht ab.`;
		} else if (pickKey) {
			e.preventDefault();
			if (e.repeat) return;
			const { target } = held;
			held = null;
			if (target === slot.day) announcement = 'Nicht verschoben.';
			else {
				move(slot.uid, target);
				void focusCard(slot.uid);
			}
		} else if (e.key === 'Escape') {
			e.preventDefault();
			cancelHeld(slot.uid);
		} else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
			e.preventDefault();
			held.target = stepDay(held.target, e.key);
			announcement = TAGE_LANG[held.target];
			const target = held.target;
			await tick();
			document.querySelector(`[data-day="${target}"]`)?.scrollIntoView({ block: 'nearest' });
		}
	}

	function cancelHeld(uid: number) {
		if (held?.uid !== uid) return;
		held = null;
		announcement = 'Abgebrochen, nicht verschoben.';
	}

	// Screenreader lösen den Griff per Klick ohne Zeiger aus (detail 0): dann das Menü öffnen.
	function griffClick(e: MouseEvent, uid: number) {
		if (e.detail === 0) menuFor = menuFor === uid ? null : uid;
	}

	// Zeiger (Maus und Finger)
	const LONG_PRESS_MS = 300;
	const MOUSE_THRESHOLD = 5;
	const TOUCH_TOLERANCE = 8;

	let drag = $state<{ uid: number; x: number; y: number; offX: number; offY: number; width: number; target: number | null } | null>(null);
	let press: { uid: number; pointerId: number; mouse: boolean; x: number; y: number; node: HTMLElement; timer?: ReturnType<typeof setTimeout> } | null = null;
	let lastX = 0;
	let lastY = 0;
	let frame = 0;

	const draggedSlot = $derived(slots.find((s) => s.uid === drag?.uid));
	const hover = $derived(drag ? { uid: drag.uid, day: drag.target } : held ? { uid: held.uid, day: held.target } : null);
	const hoverSlot = $derived(slots.find((s) => s.uid === hover?.uid));

	function dayAt(x: number, y: number): number | null {
		const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-day]');
		return el ? Number(el.dataset.day) : null;
	}

	function lift() {
		if (!press) return;
		clearTimeout(press.timer);
		const rect = press.node.getBoundingClientRect();
		held = null;
		menuFor = null;
		drag = { uid: press.uid, x: lastX, y: lastY, offX: press.x - rect.left, offY: press.y - rect.top, width: rect.width, target: dayAt(lastX, lastY) };
		window.getSelection()?.removeAllRanges();
		const slot = slots.find((s) => s.uid === press?.uid);
		if (slot) announcement = `„${titleFor(slot.recipeId)}“ aufgenommen.`;
		frame = requestAnimationFrame(autoScroll);
	}

	// Am oberen und unteren Rand weiterscrollen, je näher am Rand, desto schneller.
	function autoScroll() {
		if (!drag) return;
		const zone = 90;
		const top = (document.querySelector('nav')?.getBoundingClientRect().bottom ?? 0) + zone;
		const bottom = window.innerHeight - zone;
		const over = drag.y < top ? drag.y - top : drag.y > bottom ? drag.y - bottom : 0;
		if (over) {
			const before = window.scrollY;
			window.scrollBy(0, Math.round(Math.max(-1, Math.min(1, over / zone)) * 14));
			if (window.scrollY !== before) drag.target = dayAt(drag.x, drag.y);
		}
		frame = requestAnimationFrame(autoScroll);
	}

	function pointerMove(e: PointerEvent) {
		if (!press || e.pointerId !== press.pointerId) return;
		lastX = e.clientX;
		lastY = e.clientY;
		if (!drag) {
			const distance = Math.hypot(e.clientX - press.x, e.clientY - press.y);
			if (press.mouse && distance > MOUSE_THRESHOLD) lift();
			else if (!press.mouse && distance > TOUCH_TOLERANCE) endPress(); // Wischen: Seite scrollt
			return;
		}
		drag.x = e.clientX;
		drag.y = e.clientY;
		drag.target = dayAt(e.clientX, e.clientY);
	}

	function pointerUp(e: PointerEvent) {
		if (!press || e.pointerId !== press.pointerId) return;
		const dropped = drag ? { uid: drag.uid, day: dayAt(e.clientX, e.clientY) } : null;
		endPress();
		if (dropped && dropped.day !== null) move(dropped.uid, dropped.day);
	}

	function pointerCancel(e: PointerEvent) {
		if (press && e.pointerId === press.pointerId) endPress();
	}

	function escapeDrag(e: KeyboardEvent) {
		if (e.key !== 'Escape' || !drag) return;
		endPress();
		announcement = 'Abgebrochen, nicht verschoben.';
	}

	function endPress() {
		if (!press) return;
		clearTimeout(press.timer);
		cancelAnimationFrame(frame);
		press = null;
		drag = null;
		window.removeEventListener('pointermove', pointerMove);
		window.removeEventListener('pointerup', pointerUp);
		window.removeEventListener('pointercancel', pointerCancel);
		window.removeEventListener('keydown', escapeDrag);
	}

	onDestroy(() => {
		if (typeof window !== 'undefined') endPress();
	});

	function draggable(node: HTMLElement, uid: number) {
		function down(e: PointerEvent) {
			if (!e.isPrimary || e.button !== 0 || press || (e.target as Element).closest('[data-knopf]')) return;
			press = { uid, pointerId: e.pointerId, mouse: e.pointerType === 'mouse', x: e.clientX, y: e.clientY, node };
			lastX = e.clientX;
			lastY = e.clientY;
			if (!press.mouse) press.timer = setTimeout(lift, LONG_PRESS_MS);
			window.addEventListener('pointermove', pointerMove);
			window.addEventListener('pointerup', pointerUp);
			window.addEventListener('pointercancel', pointerCancel);
			window.addEventListener('keydown', escapeDrag);
		}
		// Nach dem Aufnehmen darf der Finger die Seite nicht mehr scrollen (braucht passive: false).
		const touchMove = (e: TouchEvent) => {
			if (drag) e.preventDefault();
		};
		// Langes Drücken soll aufnehmen, nicht das Kontextmenü öffnen.
		const contextMenu = (e: Event) => {
			if (press && !press.mouse) e.preventDefault();
		};
		node.addEventListener('pointerdown', down);
		node.addEventListener('touchmove', touchMove, { passive: false });
		node.addEventListener('contextmenu', contextMenu);
		return {
			destroy() {
				node.removeEventListener('pointerdown', down);
				node.removeEventListener('touchmove', touchMove);
				node.removeEventListener('contextmenu', contextMenu);
			}
		};
	}

	async function createShoppingList() {
		creatingList = true;
		try {
			const res = await fetch('/api/planner/shopping-list', { method: 'POST' });
			const data = await res.json();
			if (res.status === 409) void goto('/verbindungen');
			if (!res.ok) throw new Error(data.message || 'Fehlgeschlagen');
			const count = data.added ?? 0;
			addToast(count > 0 ? `${count} Zutaten zu Bring! hinzugefügt 🛒` : (data.message ?? 'Alles schon im Vorrat!'), 'success');
		} catch (e) {
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		} finally {
			creatingList = false;
		}
	}
</script>

<svelte:head>
	<title>Wochenplaner</title>
</svelte:head>

<div class="space-y-6 pb-10">
	<div class="flex items-center justify-between flex-wrap gap-3">
		<div>
			<h1 class="font-baloo font-extrabold text-3xl text-stone-900 dark:text-stone-100">📅 Wochenplaner</h1>
			<p class="text-stone-500 dark:text-stone-400 font-nunito text-sm">Wiederkehrender Plan. Häkchen gelten für diese Woche, am Montag ist alles wieder offen.</p>
		</div>
		<div class="flex gap-2">
			<button
				onclick={createShoppingList}
				disabled={creatingList || slots.length === 0}
				class="bg-white dark:bg-stone-800 border-2 border-orange-200 dark:border-stone-600 hover:border-orange-400 text-stone-700 dark:text-stone-200 font-baloo font-bold px-4 py-2.5 rounded-2xl shadow-sm active:scale-95 transition-all cursor-pointer disabled:opacity-50"
			>
				{creatingList ? '⏳' : '🛒'} Einkaufsliste zu Bring!
			</button>
			<button
				onclick={savePlan}
				disabled={saving}
				class="bg-orange-700 hover:bg-orange-800 disabled:opacity-50 text-white font-baloo font-bold px-5 py-2.5 rounded-2xl shadow-md active:scale-95 transition-all cursor-pointer"
			>
				{saving ? '⏳' : '💾'} Speichern
			</button>
		</div>
	</div>

	{#if data.recipes.length === 0}
		<div class="bg-amber-50 dark:bg-stone-800 border border-orange-100 dark:border-stone-700 rounded-3xl p-5 text-center text-stone-500 dark:text-stone-400 font-nunito">
			Lege zuerst ein paar Rezepte an, um sie hier einzuplanen.
		</div>
	{/if}

	{#if slots.length > 0}
		<p class="text-stone-500 dark:text-stone-400 font-nunito text-sm">
			Gericht auf einen anderen Tag ziehen (am Handy kurz gedrückt halten) oder über ⇄ verschieben.
		</p>
		<p id="planer-hilfe" class="sr-only">Leertaste oder Enter nimmt das Gericht auf, Pfeiltasten wählen den Tag, Enter legt ab, Escape bricht ab.</p>
	{/if}
	<div class="sr-only" aria-live="assertive" aria-atomic="true">{announcement}</div>

	<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
		{#each TAGE_KURZ as dayLabel, day}
			{@const isTarget = hover?.day === day && hoverSlot !== undefined && hoverSlot.day !== day}
			<div
				data-day={day}
				role="group"
				aria-label={TAGE_LANG[day]}
				class="scroll-mt-20 scroll-mb-4 rounded-3xl shadow-md p-4 space-y-2 {isTarget ? 'bg-orange-50 dark:bg-stone-700/60 ring-2 ring-orange-600 dark:ring-orange-400' : 'bg-white dark:bg-stone-800'}"
			>
				<h2 class="font-baloo font-bold text-stone-900 dark:text-stone-100">{dayLabel}</h2>
				{#each slots.filter((s) => s.day === day) as slot (slot.uid)}
					{@const title = titleFor(slot.recipeId)}
					{@const teile = teileFor(slot.recipeId)}
					<div
						data-uid={slot.uid}
						use:draggable={slot.uid}
						class="bg-amber-50 dark:bg-stone-700 rounded-xl select-none touch-manipulation [-webkit-touch-callout:none] cursor-grab {drag?.uid === slot.uid ? 'opacity-40' : ''} {held?.uid === slot.uid ? 'ring-2 ring-orange-600 dark:ring-orange-400' : ''}"
					>
						<!-- In schmalen Spalten rutschen die Knöpfe unter den Titel, statt ihn zu zerquetschen. -->
						<div class="flex flex-wrap items-center justify-end pr-1">
							<button
								type="button"
								data-knopf
								role="checkbox"
								aria-checked={slot.erledigt ?? false}
								aria-label="„{title}“ gekocht"
								onclick={() => hakeAb(slot.uid)}
								class="w-11 h-11 shrink-0 grid place-items-center rounded-xl cursor-pointer focus-visible:outline-2 focus-visible:outline-orange-600 dark:focus-visible:outline-orange-400"
							><span aria-hidden="true" class="w-6 h-6 grid place-items-center rounded-lg border-2 text-sm font-bold {slot.erledigt ? 'bg-green-700 border-green-700 text-white' : 'border-stone-500 dark:border-stone-400 text-transparent'}">✓</span></button>
							<button
								type="button"
								data-griff
								aria-describedby="planer-hilfe"
								onkeydown={(e) => griffKeydown(e, slot)}
								onkeyup={(e) => e.key === ' ' && e.preventDefault()}
								onclick={(e) => griffClick(e, slot.uid)}
								onblur={() => cancelHeld(slot.uid)}
								class="grow basis-32 min-w-0 self-stretch text-left hyphens-auto [overflow-wrap:anywhere] pl-3 pr-1 py-2 text-sm font-nunito {slot.erledigt ? 'line-through text-stone-500 dark:text-stone-300' : 'text-stone-700 dark:text-stone-300'} rounded-xl cursor-grab focus-visible:outline-2 focus-visible:outline-orange-600 dark:focus-visible:outline-orange-400"
							>{title}{#if teile.length}<span class="block mt-1 text-xs text-stone-500 dark:text-stone-300"><span aria-hidden="true">🔗</span> dazu: {teile.join(', ')}</span>{/if}</button>
							<div class="flex shrink-0 gap-0.5">
								<button
									type="button"
									data-knopf
									data-menue
									onclick={() => (menuFor = menuFor === slot.uid ? null : slot.uid)}
									onkeydown={(e) => menuKeydown(e, slot.uid)}
									aria-expanded={menuFor === slot.uid}
									aria-label="„{title}“ verschieben nach …"
									title="Verschieben nach …"
									class="w-8 h-9 shrink-0 rounded-lg text-stone-500 dark:text-stone-300 hover:text-orange-700 dark:hover:text-orange-400 cursor-pointer focus-visible:outline-2 focus-visible:outline-orange-600 dark:focus-visible:outline-orange-400"
								>⇄</button>
								<button
									type="button"
									data-knopf
									onclick={() => removeSlot(slot.uid)}
									class="w-7 h-9 shrink-0 rounded-lg text-red-700 hover:text-red-900 dark:text-red-300 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-orange-600 dark:focus-visible:outline-orange-400 dark:hover:text-red-200"
									aria-label="„{title}“ entfernen"
								>×</button>
							</div>
						</div>
						{#if menuFor === slot.uid}
							<div data-knopf class="grid grid-cols-4 gap-1 px-2 pb-2 cursor-default" role="group" aria-label="Verschieben nach">
								{#each TAGE_KURZ as short, target}
									<button
										type="button"
										disabled={target === slot.day}
										onclick={() => chooseDay(slot.uid, target)}
										onkeydown={(e) => menuKeydown(e, slot.uid)}
										aria-label={TAGE_LANG[target]}
										class="h-9 rounded-lg text-sm font-semibold font-nunito whitespace-nowrap bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 border border-orange-200 dark:border-stone-600 hover:border-orange-500 cursor-pointer disabled:opacity-40 disabled:cursor-default focus-visible:outline-2 focus-visible:outline-orange-600 dark:focus-visible:outline-orange-400"
									>{short}</button>
								{/each}
							</div>
						{/if}
					</div>
				{/each}
				{#if isTarget && hoverSlot}
					<div aria-hidden="true" class="border-2 border-dashed border-orange-500 dark:border-orange-400 rounded-xl px-3 py-2 text-sm font-nunito text-orange-800 dark:text-orange-200 [overflow-wrap:anywhere]">
						{titleFor(hoverSlot.recipeId)}
					</div>
				{/if}

				{#if picking === day}
					<select
						use:focusOnMount
						onchange={(e) => addSlot(day, (e.target as HTMLSelectElement).value)}
						onblur={() => (picking = null)}
						class="w-full px-3 py-2 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 border border-orange-100 dark:border-stone-600 rounded-xl text-sm font-nunito"
					>
						<option value="">Rezept wählen…</option>
						{#each data.recipes as r}
							<option value={r.id}>{r.title}</option>
						{/each}
					</select>
				{:else}
					<button
						onclick={() => (picking = day)}
						disabled={data.recipes.length === 0}
						class="w-full text-sm text-orange-700 hover:text-orange-800 dark:text-orange-400 font-semibold font-nunito cursor-pointer transition-colors disabled:opacity-40 dark:hover:text-orange-300"
					>
						+ Rezept
					</button>
				{/if}
			</div>
		{/each}
	</div>
</div>

{#if drag && draggedSlot}
	<div
		aria-hidden="true"
		class="fixed left-0 top-0 z-40 pointer-events-none"
		style="width: {drag.width}px; transform: translate3d({drag.x - drag.offX}px, {drag.y - drag.offY}px, 0)"
	>
		<div class="rotate-2 motion-reduce:rotate-0 bg-amber-100 dark:bg-stone-600 border border-orange-300 dark:border-stone-500 rounded-xl shadow-xl px-3 py-2 text-sm font-nunito font-semibold text-stone-800 dark:text-stone-100 [overflow-wrap:anywhere]">
			{titleFor(draggedSlot.recipeId)}
		</div>
	</div>
{/if}
