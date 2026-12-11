<script lang="ts">
	import { addToast } from '$lib/stores/toast.svelte';
	import { untrack } from 'svelte';
	import {
		GEPRUEFT_NACH_TAGEN,
		istVorraetig,
		langeNichtGeprueft,
		normalisiereName,
		quellenText,
		tageSeitPruefung,
		type Category,
		type Level
	} from '$lib/pantry';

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
	let newName = $state('');
	let newCategory = $state<Category>('basic');
	let filter = $state<'alle' | 'nachkaufen' | 'ungeprueft' | Category>('alle');
	let notizOffen = $state<string | null>(null);

	const categoryConfig: Record<Category, { label: string; plural: string; icon: string; color: string; darkColor: string }> = {
		spice: { label: 'Gewürz', plural: 'Gewürze', icon: '🌶️', color: 'bg-red-100 text-red-700', darkColor: 'dark:bg-red-900/30 dark:text-red-400' },
		oil: { label: 'Öl/Fett', plural: 'Öle & Fette', icon: '🫒', color: 'bg-yellow-100 text-yellow-700', darkColor: 'dark:bg-yellow-900/30 dark:text-yellow-400' },
		basic: { label: 'Grundzutat', plural: 'Grundzutaten', icon: '🥫', color: 'bg-stone-100 text-stone-600', darkColor: 'dark:bg-stone-700 dark:text-stone-300' },
		sauce: { label: 'Sauce', plural: 'Saucen', icon: '🥣', color: 'bg-orange-100 text-orange-700', darkColor: 'dark:bg-orange-900/30 dark:text-orange-400' },
		baking: { label: 'Backen/Süßes', plural: 'Backen & Süßes', icon: '🧁', color: 'bg-pink-100 text-pink-700', darkColor: 'dark:bg-pink-900/30 dark:text-pink-400' },
		drink: { label: 'Getränk', plural: 'Getränke', icon: '🥤', color: 'bg-sky-100 text-sky-700', darkColor: 'dark:bg-sky-900/30 dark:text-sky-400' },
		other: { label: 'Sonstiges', plural: 'Sonstiges', icon: '📦', color: 'bg-emerald-100 text-emerald-700', darkColor: 'dark:bg-emerald-900/30 dark:text-emerald-400' }
	};
	const categoryOrder: Category[] = ['spice', 'oil', 'basic', 'sauce', 'baking', 'drink', 'other'];

	const levelConfig: { id: Level; label: string; aktiv: string }[] = [
		{ id: 'voll', label: 'Voll', aktiv: 'bg-emerald-500 border-emerald-500 text-white' },
		{ id: 'halb', label: 'Halb', aktiv: 'bg-amber-400 border-amber-400 text-white' },
		{ id: 'wenig', label: 'Wenig', aktiv: 'bg-orange-500 border-orange-500 text-white' },
		{ id: 'leer', label: 'Leer', aktiv: 'bg-red-500 border-red-500 text-white' }
	];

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

	async function addItem(name = newName, category: Category = newCategory) {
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
		newName = '';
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
		items = items.filter((i) => i.key !== item.key);
		try {
			const res = await fetch(`/api/pantry?key=${encodeURIComponent(item.key)}`, { method: 'DELETE' });
			if (!res.ok) throw new Error('Entfernen fehlgeschlagen');
		} catch (e) {
			items = vorher;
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
	const ungeprueft = $derived(items.filter((i) => langeNichtGeprueft(i.checkedAt)));

	const sichtbar = $derived(
		items
			.filter((i) => {
				if (filter === 'alle') return true;
				if (filter === 'nachkaufen') return !istVorraetig(i);
				if (filter === 'ungeprueft') return langeNichtGeprueft(i.checkedAt);
				return i.category === filter;
			})
			.sort((a, b) => categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category) || a.name.localeCompare(b.name, 'de'))
	);

	const kategorienMitArtikeln = $derived(categoryOrder.filter((c) => items.some((i) => i.category === c)));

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

	const chip = 'shrink-0 min-h-11 px-4 rounded-2xl text-sm font-baloo font-bold border transition-colors cursor-pointer active:scale-95';
	const chipAus = 'bg-white dark:bg-stone-800 border-orange-100 dark:border-stone-700 text-stone-600 dark:text-stone-300';
	const chipAn = 'bg-orange-500 border-orange-500 text-white';
</script>

<svelte:head>
	<title>Mein Vorrat</title>
</svelte:head>

<div class="space-y-5 pb-10">
	<div>
		<h1 class="font-baloo font-extrabold text-3xl text-stone-900 dark:text-stone-100">Mein Vorrat</h1>
		<p class="text-stone-400 dark:text-stone-500 font-nunito text-sm">
			Voll und Halb kommen nicht in die Bring!-Liste, Wenig und Leer schon.
		</p>
	</div>

	{#if items.length === 0}
		<div class="bg-amber-50 dark:bg-stone-800 border border-orange-100 dark:border-stone-700 rounded-3xl p-5 text-center">
			<p class="text-stone-500 dark:text-stone-400 font-nunito mb-3">Starte mit typischen Grundzutaten:</p>
			<button onclick={addDefaults} class="bg-orange-100 dark:bg-orange-900/30 hover:bg-orange-200 dark:hover:bg-orange-900/50 text-orange-700 dark:text-orange-400 font-baloo font-bold px-5 py-2 rounded-2xl transition-colors cursor-pointer active:scale-95">
				🚀 Standard-Vorrat hinzufügen
			</button>
		</div>
	{/if}

	{#if ungeprueft.length > 0 && items.length > 0}
		<div class="bg-amber-100 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-3xl p-4 flex items-center justify-between gap-3">
			<p class="font-nunito text-sm text-amber-800 dark:text-amber-300">
				⏰ {ungeprueft.length} {ungeprueft.length === 1 ? 'Artikel wurde' : 'Artikel wurden'} seit über {GEPRUEFT_NACH_TAGEN} Tagen nicht geprüft.
			</p>
			<button
				onclick={() => (filter = filter === 'ungeprueft' ? 'alle' : 'ungeprueft')}
				class="shrink-0 min-h-11 px-4 rounded-2xl bg-amber-500 text-white font-baloo font-bold text-sm cursor-pointer active:scale-95"
			>
				{filter === 'ungeprueft' ? 'Alle zeigen' : 'Anzeigen'}
			</button>
		</div>
	{/if}

	<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 space-y-3">
		<h2 class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">Zutat hinzufügen</h2>
		<div class="flex flex-wrap gap-2">
			<input
				bind:value={newName}
				type="text"
				placeholder="Kümmel, Kurkuma, …"
				class="flex-1 min-w-40 min-h-11 px-4 py-2.5 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 dark:placeholder:text-stone-500 border border-orange-100 dark:border-stone-600 rounded-2xl font-nunito text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500"
				onkeydown={(e) => e.key === 'Enter' && addItem()}
			/>
			<select
				bind:value={newCategory}
				class="min-h-11 px-3 py-2.5 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 border border-orange-100 dark:border-stone-600 rounded-2xl font-nunito text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500"
			>
				{#each categoryOrder as c}
					<option value={c}>{categoryConfig[c].icon} {categoryConfig[c].label}</option>
				{/each}
			</select>
			<button onclick={() => addItem()} class="min-h-11 min-w-11 bg-orange-500 hover:bg-orange-600 text-white font-baloo font-bold px-4 py-2.5 rounded-2xl transition-all active:scale-95 cursor-pointer" aria-label="Zutat hinzufügen">
				+
			</button>
		</div>
	</div>

	{#if items.length > 0}
		<div class="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label="Filter">
			<button class="{chip} {filter === 'alle' ? chipAn : chipAus}" onclick={() => (filter = 'alle')}>Alle ({items.length})</button>
			<button class="{chip} {filter === 'nachkaufen' ? chipAn : chipAus}" onclick={() => (filter = filter === 'nachkaufen' ? 'alle' : 'nachkaufen')}>
				🛒 Nachkaufen ({nachkaufen.length})
			</button>
			{#each kategorienMitArtikeln as c}
				<button class="{chip} {filter === c ? chipAn : chipAus}" onclick={() => (filter = filter === c ? 'alle' : c)}>
					{categoryConfig[c].icon} {categoryConfig[c].plural}
				</button>
			{/each}
		</div>

		<div class="flex items-center justify-between gap-3">
			<p class="text-sm text-stone-500 dark:text-stone-400 font-nunito">{sichtbar.length} {sichtbar.length === 1 ? 'Artikel' : 'Artikel'}</p>
			{#if sichtbar.length > 0}
				<button onclick={alleSichtbarenGeprueft} class="min-h-11 px-4 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 font-baloo font-bold text-sm cursor-pointer active:scale-95">
					✓ Alle heute geprüft
				</button>
			{/if}
		</div>
	{/if}

	<div class="space-y-3">
		{#each sichtbar as item (item.key)}
			{@const cfg = categoryConfig[item.category] ?? categoryConfig.basic}
			{@const q = quellenText(quellen[item.key] ?? [])}
			{@const alt = langeNichtGeprueft(item.checkedAt)}
			<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-4 space-y-3">
				<div class="flex items-start justify-between gap-2">
					<div class="min-w-0">
						<div class="flex items-center gap-2 flex-wrap">
							<span class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100 break-words">{item.name}</span>
							<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold font-nunito {cfg.color} {cfg.darkColor}">{cfg.icon} {cfg.label}</span>
						</div>
						<p class="text-xs font-nunito {alt ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-stone-400 dark:text-stone-500'}">
							{alt ? '⏰ ' : ''}{geprueftText(item.checkedAt)}
						</p>
					</div>
					<button
						onclick={() => removeItem(item)}
						class="shrink-0 w-11 h-11 flex items-center justify-center rounded-2xl text-stone-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-stone-700 transition-colors cursor-pointer"
						aria-label="{item.name} entfernen"
					>×</button>
				</div>

				<div class="grid grid-cols-4 gap-2" role="group" aria-label="Füllstand {item.name}">
					{#each levelConfig as l}
						<button
							onclick={() => setLevel(item, l.id)}
							aria-pressed={item.level === l.id}
							class="min-h-12 rounded-2xl border text-sm font-baloo font-bold transition-all cursor-pointer active:scale-95 {item.level === l.id ? l.aktiv : 'bg-amber-50 dark:bg-stone-700 border-orange-100 dark:border-stone-600 text-stone-600 dark:text-stone-300'}"
						>{l.label}</button>
					{/each}
				</div>

				<div class="flex items-center gap-2 flex-wrap">
					<button
						onclick={() => geprueft(item)}
						class="min-h-11 px-4 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 font-baloo font-bold text-sm cursor-pointer active:scale-95"
					>✓ Geprüft heute</button>
					<button
						onclick={() => (notizOffen = notizOffen === item.key ? null : item.key)}
						class="min-h-11 px-4 rounded-2xl bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 font-baloo font-bold text-sm cursor-pointer active:scale-95"
					>✎ Notiz</button>
				</div>

				{#if notizOffen === item.key || item.note}
					<input
						type="text"
						value={item.note}
						maxlength="200"
						placeholder="Notiz (z. B. Marke, Regalplatz)"
						onchange={(e) => speichereNotiz(item, e.currentTarget.value)}
						class="w-full min-h-11 px-4 py-2 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 dark:placeholder:text-stone-500 border border-orange-100 dark:border-stone-600 rounded-2xl font-nunito text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500"
					/>
				{/if}

				{#if q.gibt.length > 0 || q.gibtNicht.length > 0}
					<div class="text-xs font-nunito space-y-0.5 text-stone-500 dark:text-stone-400">
						{#if q.gibt.length > 0}<p>🏪 gibt es bei: {q.gibt.join(' · ')}</p>{/if}
						{#if q.gibtNicht.length > 0}<p>🚫 nicht bei: {q.gibtNicht.join(' · ')}</p>{/if}
						<p class="text-stone-400 dark:text-stone-500">Preise sind Richtwerte vom angegebenen Datum.</p>
					</div>
				{/if}
			</div>
		{/each}
		{#if items.length > 0 && sichtbar.length === 0}
			<p class="text-center text-stone-400 dark:text-stone-500 font-nunito py-6">Nichts in dieser Auswahl.</p>
		{/if}
	</div>
</div>
