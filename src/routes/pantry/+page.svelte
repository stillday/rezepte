<script lang="ts">
	import { addToast } from '$lib/stores/toast.svelte';
	import { untrack } from 'svelte';
	import {
		GEPRUEFT_NACH_TAGEN,
		LEVELS,
		istVorraetig,
		langeNichtGeprueft,
		normalisiereName,
		quellenText,
		tageSeitPruefung,
		type Category,
		type Level
	} from '$lib/pantry';
	import VorratsPreise from '$lib/components/VorratsPreise.svelte';
	import { etikett, fachVon, FAECHER, glasFarbe, istAbgelaufen, setzeAbgelaufen } from '$lib/regal';

	let { data } = $props();

	interface PantryItem {
		name: string;
		key: string;
		category: Category;
		level: Level;
		checkedAt: string | null;
		note: string;
	}

	// Einmalige Übernahme der geladenen Items in editierbaren State (untrack = nur Initialwert).
	let items = $state<PantryItem[]>(untrack(() => [...data.items] as PantryItem[]));
	const quellen = $derived(data.quellen as Record<string, { storeName: string; available: boolean; priceCents: number | null; unit: string; seenAt: string }[]>);
	let suche = $state('');
	let newCategory = $state<Category>('spice');
	let filter = $state<'alle' | 'nachkaufen' | 'abgelaufen' | 'ungeprueft'>('alle');

	// Der angetippte Artikel; das Blatt liest ihn immer frisch aus `items`.
	let offenKey = $state<string | null>(null);
	const offen = $derived(items.find((i) => i.key === offenKey) ?? null);
	let blatt = $state<HTMLDialogElement>();

	let entfernt = $state<PantryItem | null>(null);
	let entferntTimer: ReturnType<typeof setTimeout> | undefined;

	const kategorien: { id: Category; label: string }[] = [
		{ id: 'spice', label: 'Gewürz' },
		{ id: 'oil', label: 'Öl/Fett' },
		{ id: 'basic', label: 'Grundzutat' },
		{ id: 'sauce', label: 'Sauce' },
		{ id: 'baking', label: 'Backen/Süßes' },
		{ id: 'drink', label: 'Getränk' },
		{ id: 'other', label: 'Sonstiges' }
	];

	const fuellung: Record<Level, { label: string; hoehe: number }> = {
		voll: { label: 'Voll', hoehe: 84 },
		halb: { label: 'Halb', hoehe: 48 },
		wenig: { label: 'Wenig', hoehe: 18 },
		leer: { label: 'Leer', hoehe: 0 }
	};

	function oeffne(item: PantryItem) {
		offenKey = item.key;
		blatt?.showModal();
	}

	function setCategory(item: PantryItem, category: Category) {
		speichere(item.key, { category }, { name: item.name, category });
	}

	// Speichert einen einzelnen Artikel sofort; bei Fehler wird der alte Stand wiederhergestellt.
	async function speichere(key: string, patch: Partial<PantryItem>, body: Record<string, unknown>) {
		const vorher = items;
		items = items.map((i) => (i.key === key ? { ...i, ...patch } : i));
		try {
			const res = await fetch('/api/pantry', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});
			if (!res.ok) throw new Error('Speichern fehlgeschlagen');
		} catch (e) {
			items = vorher;
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		}
	}

	function setLevel(item: PantryItem, level: Level) {
		if (item.level === level) return;
		speichere(item.key, { level, checkedAt: new Date().toISOString() }, { name: item.name, level });
	}

	function geprueft(item: PantryItem) {
		const jetzt = new Date().toISOString();
		speichere(item.key, { checkedAt: jetzt }, { name: item.name, checkedAt: jetzt });
	}

	function speichereNotiz(item: PantryItem, note: string) {
		if (note.trim() === item.note) return;
		speichere(item.key, { note: note.trim() }, { name: item.name, note: note.trim() });
	}

	async function addItem(name = suche, category: Category = newCategory) {
		const n = name.trim();
		const key = normalisiereName(n);
		if (!key) return;
		if (items.some((i) => i.key === key)) {
			addToast(`„${n}“ ist schon im Vorrat`, 'error');
			return;
		}
		const jetzt = new Date().toISOString();
		const neu: PantryItem = { name: n, key, category, level: 'voll', checkedAt: jetzt, note: '' };
		items = [...items, neu];
		suche = '';
		filter = 'alle';
		try {
			const res = await fetch('/api/pantry', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: n, category, level: 'voll' })
			});
			if (!res.ok) throw new Error('Speichern fehlgeschlagen');
		} catch (e) {
			items = items.filter((i) => i.key !== key);
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		}
	}

	async function removeItem(item: PantryItem) {
		const vorher = items;
		blatt?.close();
		items = items.filter((i) => i.key !== item.key);
		try {
			const res = await fetch(`/api/pantry?key=${encodeURIComponent(item.key)}`, { method: 'DELETE' });
			if (!res.ok) throw new Error('Entfernen fehlgeschlagen');
			entfernt = item;
			clearTimeout(entferntTimer);
			entferntTimer = setTimeout(() => (entfernt = null), 7000);
		} catch (e) {
			items = vorher;
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		}
	}

	async function rueckgaengig() {
		const item = entfernt;
		entfernt = null;
		if (!item || items.some((i) => i.key === item.key)) return;
		items = [...items, item];
		const { name, category, level, note, checkedAt } = item;
		try {
			const res = await fetch('/api/pantry', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name, category, level, note, ...(checkedAt ? { checkedAt } : {}) })
			});
			if (!res.ok) throw new Error('Wiederherstellen fehlgeschlagen');
		} catch (e) {
			items = items.filter((i) => i.key !== item.key);
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		}
	}

	const defaultItems: { name: string; category: Category }[] = [
		{ name: 'Salz', category: 'spice' },
		{ name: 'Pfeffer', category: 'spice' },
		{ name: 'Paprikapulver', category: 'spice' },
		{ name: 'Knoblauchpulver', category: 'spice' },
		{ name: 'Olivenöl', category: 'oil' },
		{ name: 'Butter', category: 'oil' },
		{ name: 'Zucker', category: 'basic' },
		{ name: 'Mehl', category: 'basic' }
	];

	async function addDefaults() {
		const vorhanden = new Set(items.map((i) => i.key));
		const neu = defaultItems.filter((d) => !vorhanden.has(normalisiereName(d.name)));
		if (neu.length === 0) return;
		const jetzt = new Date().toISOString();
		const vorher = items;
		items = [...items, ...neu.map((d) => ({ ...d, key: normalisiereName(d.name), level: 'voll' as Level, checkedAt: jetzt, note: '' }))];
		try {
			const res = await fetch('/api/pantry', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ items: neu.map((d) => ({ ...d, level: 'voll' })) })
			});
			if (!res.ok) throw new Error('Speichern fehlgeschlagen');
		} catch (e) {
			items = vorher;
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		}
	}

	const nachkaufen = $derived(items.filter((i) => !istVorraetig(i)));
	const abgelaufen = $derived(items.filter((i) => istAbgelaufen(i.note)));
	const ungeprueft = $derived(items.filter((i) => langeNichtGeprueft(i.checkedAt)));

	const filterListe = $derived([
		{ id: 'alle' as const, label: 'Alle', anzahl: items.length },
		{ id: 'nachkaufen' as const, label: 'Nachkaufen', anzahl: nachkaufen.length },
		{ id: 'abgelaufen' as const, label: 'Abgelaufen', anzahl: abgelaufen.length },
		...(ungeprueft.length > 0 || filter === 'ungeprueft' ? [{ id: 'ungeprueft' as const, label: 'Lange nicht geprüft', anzahl: ungeprueft.length }] : [])
	]);

	const falten = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
	const suchwort = $derived(falten(suche.trim()));
	const kannHinzufuegen = $derived(normalisiereName(suche) !== '' && !items.some((i) => i.key === normalisiereName(suche)));

	const sichtbar = $derived(
		(filter === 'nachkaufen' ? nachkaufen : filter === 'abgelaufen' ? abgelaufen : filter === 'ungeprueft' ? ungeprueft : items).filter(
			(i) => !suchwort || falten(`${i.name} ${i.note} ${fachVon(i)}`).includes(suchwort)
		)
	);

	const regale = $derived(
		FAECHER.map((fach) => ({
			fach,
			artikel: sichtbar.filter((i) => fachVon(i) === fach).sort((a, b) => a.name.localeCompare(b.name, 'de'))
		})).filter((r) => r.artikel.length > 0)
	);

	async function alleSichtbarenGeprueft() {
		const jetzt = new Date().toISOString();
		const keys = new Set(sichtbar.map((i) => i.key));
		const vorher = items;
		items = items.map((i) => (keys.has(i.key) ? { ...i, checkedAt: jetzt } : i));
		try {
			const res = await fetch('/api/pantry', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ items: sichtbar.map((i) => ({ name: i.name, checkedAt: jetzt })).slice(0, 200) })
			});
			if (!res.ok) throw new Error('Speichern fehlgeschlagen');
			addToast('Als geprüft markiert ✅', 'success');
		} catch (e) {
			items = vorher;
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		}
	}

	function geprueftText(checkedAt: string | null): string {
		const tage = tageSeitPruefung(checkedAt);
		if (tage === null) return 'noch nie geprüft';
		if (tage === 0) return 'heute geprüft';
		if (tage === 1) return 'gestern geprüft';
		return `vor ${tage} Tagen geprüft`;
	}
</script>

<svelte:head>
	<title>Mein Vorrat</title>
</svelte:head>

<div class="pb-20">
	<h1 class="font-baloo font-extrabold text-3xl text-stone-900 dark:text-stone-100">Mein Vorrat</h1>
	<p class="text-stone-500 dark:text-stone-400 font-nunito text-sm">
		Wenig und Leer kommen auf die Bring!-Liste, Voll und Halb nicht.
	</p>

	<input
		bind:value={suche}
		type="search"
		maxlength="100"
		autocomplete="off"
		placeholder="Suchen oder hinzufügen"
		aria-label="Vorrat durchsuchen oder Artikel hinzufügen"
		class="mt-4 w-full min-h-12 px-4 bg-white dark:bg-stone-800 dark:text-stone-100 dark:placeholder:text-stone-400 border border-orange-200 dark:border-stone-600 rounded-2xl font-nunito text-base focus:outline-none focus:ring-2 focus:ring-orange-400"
		onkeydown={(e) => e.key === 'Enter' && kannHinzufuegen && sichtbar.length === 0 && addItem()}
	/>

	{#if kannHinzufuegen}
		<div class="mt-2 flex gap-2">
			<button onclick={() => addItem()} class="flex-1 min-w-0 min-h-12 px-4 rounded-2xl border-2 border-dashed border-orange-500 text-orange-700 dark:text-orange-300 font-baloo font-bold truncate cursor-pointer active:scale-95">
				„{suche.trim()}“ hinzufügen
			</button>
			<select bind:value={newCategory} aria-label="Kategorie für den neuen Artikel" class="min-h-12 px-3 bg-white dark:bg-stone-800 dark:text-stone-100 border border-orange-200 dark:border-stone-600 rounded-2xl font-nunito text-sm">
				{#each kategorien as k (k.id)}<option value={k.id}>{k.label}</option>{/each}
			</select>
		</div>
	{/if}

	{#if items.length === 0}
		<div class="mt-5 bg-white dark:bg-stone-800 border border-orange-100 dark:border-stone-700 rounded-3xl p-5 text-center">
			<p class="text-stone-500 dark:text-stone-400 font-nunito mb-3">Dein Regal ist noch leer. Starte mit typischen Grundzutaten:</p>
			<button onclick={addDefaults} class="min-h-12 bg-orange-600 text-white font-baloo font-bold px-5 rounded-2xl cursor-pointer active:scale-95">
				Standard-Vorrat hinzufügen
			</button>
		</div>
	{:else}
		<div class="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter">
			{#each filterListe as f (f.id)}
				<button
					onclick={() => (filter = f.id)}
					aria-pressed={filter === f.id}
					class="min-h-11 px-3.5 rounded-2xl text-sm font-baloo font-bold border cursor-pointer active:scale-95 {filter === f.id
						? 'bg-orange-600 border-orange-600 text-white'
						: 'bg-white dark:bg-stone-800 border-orange-200 dark:border-stone-600 text-stone-700 dark:text-stone-200'}"
				>{f.label} {f.anzahl}</button>
			{/each}
		</div>
	{/if}

	{#if filter === 'ungeprueft' && sichtbar.length > 0}
		<div class="mt-3 flex items-center justify-between gap-3">
			<p class="font-nunito text-sm text-stone-600 dark:text-stone-300">Seit über {GEPRUEFT_NACH_TAGEN} Tagen nicht nachgesehen.</p>
			<button onclick={alleSichtbarenGeprueft} class="shrink-0 min-h-11 px-4 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 font-baloo font-bold text-sm cursor-pointer active:scale-95">
				Alle heute geprüft
			</button>
		</div>
	{/if}

	{#each regale as r (r.fach)}
		<section class="mt-5">
			<h2 class="flex items-baseline justify-between px-0.5 mb-2 font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">
				{r.fach}<span class="font-nunito font-semibold text-sm text-stone-500 dark:text-stone-400">{r.artikel.length}</span>
			</h2>
			<div class="regal">
				{#each r.artikel as item (item.key)}
					{@const alt = istAbgelaufen(item.note)}
					<button
						class="glas"
						onclick={() => oeffne(item)}
						aria-label="{item.name}, {fuellung[item.level].label}{alt ? ', abgelaufen' : ''}"
						style:--farbe={glasFarbe(item)}
						style:--hoehe="{fuellung[item.level].hoehe}%"
					>
						<span class="deckel"></span>
						<span class="koerper"><span class="etikett">{etikett(item.name)}</span></span>
						{#if alt}<span class="marke">MHD</span>{:else if !istVorraetig(item)}<span class="marke knapp">{fuellung[item.level].label}</span>{/if}
					</button>
				{/each}
			</div>
		</section>
	{/each}

	{#if items.length > 0 && sichtbar.length === 0}
		<p class="text-stone-500 dark:text-stone-400 font-nunito py-6">
			{suchwort ? 'Nichts gefunden.' : filter === 'nachkaufen' ? 'Nichts nachzukaufen.' : filter === 'abgelaufen' ? 'Nichts abgelaufen.' : 'Alles geprüft.'}
		</p>
	{/if}
</div>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (Escape schließt den Dialog ohnehin) -->
<dialog
	bind:this={blatt}
	aria-labelledby="blatt-titel"
	onclose={() => (offenKey = null)}
	onclick={(e) => e.target === blatt && blatt?.close()}
	class="w-full max-w-lg max-h-[90dvh] m-auto mb-0 sm:mb-auto p-0 rounded-t-3xl sm:rounded-3xl bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 backdrop:bg-black/60"
>
	{#if offen}
		{@const item = offen}
		{@const alt = istAbgelaufen(item.note)}
		{@const q = quellenText(quellen[item.key] ?? [])}
		<div class="p-5 pb-7 space-y-4 font-nunito">
			<div class="flex items-center gap-3">
				<h2 id="blatt-titel" class="flex-1 min-w-0 font-baloo font-extrabold text-2xl leading-tight break-words">{item.name}</h2>
				<button onclick={() => blatt?.close()} aria-label="Schließen" class="shrink-0 w-11 h-11 rounded-2xl bg-amber-50 dark:bg-stone-700 text-2xl leading-none cursor-pointer">×</button>
			</div>

			<div class="grid grid-cols-4 gap-2" role="group" aria-label="Füllstand {item.name}">
				{#each LEVELS as l (l)}
					<button
						onclick={() => setLevel(item, l)}
						aria-pressed={item.level === l}
						class="min-h-12 rounded-2xl border font-baloo font-bold text-sm cursor-pointer active:scale-95 {item.level === l
							? 'bg-orange-600 border-orange-600 text-white'
							: 'bg-amber-50 dark:bg-stone-700 border-orange-200 dark:border-stone-600'}"
					>{fuellung[l].label}</button>
				{/each}
			</div>

			<div class="flex items-center justify-between gap-3">
				<p class="text-sm text-stone-600 dark:text-stone-300">{geprueftText(item.checkedAt)}</p>
				{#if tageSeitPruefung(item.checkedAt) !== 0}
					<button onclick={() => geprueft(item)} class="shrink-0 min-h-11 px-4 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 font-baloo font-bold text-sm cursor-pointer active:scale-95">Heute geprüft</button>
				{/if}
			</div>

			<label class="block text-sm font-bold">
				Notiz
				<input
					type="text"
					value={item.note}
					maxlength="200"
					placeholder="Marke, Menge, MHD 03/2027"
					onchange={(e) => speichereNotiz(item, e.currentTarget.value)}
					class="mt-1 w-full min-h-12 px-4 bg-amber-50 dark:bg-stone-700 dark:placeholder:text-stone-400 border border-orange-200 dark:border-stone-600 rounded-2xl font-medium text-base focus:outline-none focus:ring-2 focus:ring-orange-400"
				/>
			</label>

			<label class="block text-sm font-bold">
				Kategorie
				<select
					value={item.category}
					onchange={(e) => setCategory(item, e.currentTarget.value as Category)}
					class="mt-1 w-full min-h-12 px-3 bg-amber-50 dark:bg-stone-700 border border-orange-200 dark:border-stone-600 rounded-2xl font-medium text-base"
				>
					{#each kategorien as k (k.id)}<option value={k.id}>{k.label}</option>{/each}
				</select>
			</label>

			{#if q.gibt.length > 0 || q.gibtNicht.length > 0}
				<div class="text-sm text-stone-600 dark:text-stone-300">
					{#if q.gibt.length > 0}<p>Gibt es bei: {q.gibt.join(' · ')}</p>{/if}
					{#if q.gibtNicht.length > 0}<p>Nicht bei: {q.gibtNicht.join(' · ')}</p>{/if}
					<p class="text-stone-500 dark:text-stone-400">Preise sind Richtwerte vom angegebenen Datum.</p>
				</div>
			{/if}

			<VorratsPreise preise={data.preise[item.key] ?? []} />

			<div class="grid grid-cols-2 gap-2">
				<button onclick={() => speichereNotiz(item, setzeAbgelaufen(item.note, !alt))} class="min-h-12 rounded-2xl border border-orange-200 dark:border-stone-600 font-baloo font-bold text-sm cursor-pointer active:scale-95">
					{alt ? 'Doch noch gut' : 'Ist abgelaufen'}
				</button>
				<button onclick={() => removeItem(item)} class="min-h-12 rounded-2xl border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 font-baloo font-bold text-sm cursor-pointer active:scale-95">Entfernen</button>
			</div>
		</div>
	{/if}
</dialog>

{#if entfernt}
	<div role="status" class="fixed z-40 inset-x-4 bottom-5 max-w-md mx-auto flex items-center justify-between gap-3 pl-4 pr-2 py-2 rounded-2xl bg-stone-800 dark:bg-stone-700 text-white shadow-lg font-nunito">
		<span class="min-w-0 truncate">{entfernt.name} entfernt</span>
		<button onclick={rueckgaengig} class="shrink-0 min-h-11 px-3 text-orange-300 font-baloo font-bold cursor-pointer">Rückgängig</button>
	</div>
{/if}

<style>
	.regal {
		--wand: #f8ead0;
		--holz: #b07a45;
		--kante: #8a5a2e;
		--glas: #ffffffb0;
		--rand: #c9b79a;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
		grid-auto-rows: 134px;
		padding: 0 6px;
		border: 6px solid var(--holz);
		border-bottom: 0;
		border-radius: 12px;
		background: repeating-linear-gradient(var(--wand) 0 122px, var(--holz) 122px 130px, var(--kante) 130px 134px);
	}
	:global(.dark) .regal {
		--wand: #2b231d;
		--holz: #7a5230;
		--kante: #553619;
		--glas: #ffffff1c;
		--rand: #7d7066;
	}
	.glas {
		position: relative;
		min-width: 0;
		padding: 0 5px 12px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
		cursor: pointer;
	}
	.glas:focus-visible {
		outline: 3px solid #f59e0b;
		outline-offset: -3px;
		border-radius: 14px;
	}
	.deckel {
		width: 62%;
		height: 13px;
		border-radius: 5px 5px 2px 2px;
		background: linear-gradient(90deg, #57504a, #8a817a 35%, #3f3a36);
	}
	.koerper {
		position: relative;
		width: 100%;
		max-width: 112px;
		height: 90px;
		display: grid;
		place-items: center;
		overflow: hidden;
		border: 2px solid var(--rand);
		border-radius: 13px 13px 9px 9px;
		background: var(--glas);
	}
	.koerper::before {
		content: '';
		position: absolute;
		inset: auto 0 0;
		height: var(--hoehe);
		background: linear-gradient(90deg, #0002, transparent 30%, transparent 70%, #0003), var(--farbe);
		transition: height 0.35s;
	}
	.koerper::after {
		content: '';
		position: absolute;
		inset: 8px auto 10px 7px;
		width: 5px;
		border-radius: 4px;
		background: #ffffff59;
	}
	.etikett {
		position: relative;
		z-index: 1;
		width: calc(100% - 8px);
		max-height: 78px;
		overflow: hidden;
		padding: 6px 2px;
		border-radius: 4px;
		background: #fffaf0;
		color: #1c1917;
		box-shadow: 0 1px 2px #0004;
		font: 700 13px/1.15 var(--font-nunito);
		text-align: center;
		hyphens: manual;
		overflow-wrap: anywhere;
	}
	.marke {
		position: absolute;
		z-index: 2;
		top: 4px;
		right: 2px;
		padding: 4px 6px;
		border-radius: 9px;
		background: #b91c1c;
		color: #fff;
		font: 800 13px/1 var(--font-nunito);
	}
	.marke.knapp {
		background: #c2410c;
	}
	@media (prefers-reduced-motion: reduce) {
		.koerper::before {
			transition: none;
		}
	}
</style>
