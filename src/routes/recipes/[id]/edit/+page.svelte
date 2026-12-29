<script lang="ts">
	import TagChip from '$lib/components/TagChip.svelte';
	import { addToast } from '$lib/stores/toast.svelte';
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	import type { Zutat } from '$lib/verknuepfung';
	let { data } = $props();
	const recipeId = $derived(data.recipe.id);
	const r = untrack(() => data.recipe);

	let title = $state(r.title ?? '');
	let description = $state(r.description ?? '');
	let servings = $state(r.servings ?? 4);
	let prepTime = $state<number | ''>(r.prepTime ?? '');
	let tags = $state<string[]>([...(r.tags ?? [])]);
	let ingredients = $state<Zutat[]>(
		r.ingredients?.length ? r.ingredients.map((i: Zutat) => ({ ...i, link: i.link ? { ...i.link } : undefined })) : [{ name: '', amount: '', unit: '' }]
	);
	let steps = $state<string[]>(r.steps?.length ? [...r.steps] : ['']);
	let calories = $state<number | ''>(r.nutrition?.calories ?? '');
	let fat = $state<number | ''>(r.nutrition?.fat ?? '');
	let sugar = $state<number | ''>(r.nutrition?.sugar ?? '');
	let protein = $state<number | ''>(r.nutrition?.protein ?? '');
	let cookbookId = $state<string>(r.cookbookId ?? '');
	let cookbookPage = $state<number | ''>(r.cookbookPage ?? '');
	let saving = $state(false);

	const availableTags = [
		{ key: 'kids', label: '❤️ Kinder' },
		{ key: 'quick', label: '⚡ Schnell' },
		{ key: 'airfryer', label: '🌡️ Air Fryer' },
		{ key: 'ricecooker', label: '🍚 Reiskocher' },
		{ key: 'lowcal', label: '💧 Wenig Kalorien' },
		{ key: 'lowsugar', label: '🍃 Wenig Zucker' }
	];

	function toggleTag(key: string) {
		tags = tags.includes(key) ? tags.filter((t) => t !== key) : [...tags, key];
	}

	function addIngredient() {
		ingredients = [...ingredients, { name: '', amount: '', unit: '' }];
	}
	function removeIngredient(i: number) {
		linkOffen = null;
		ingredients = ingredients.filter((_: unknown, idx: number) => idx !== i);
	}
	// Zutat, die selbst ein Rezept ist (Sauce, Teig …)
	let linkOffen = $state<number | null>(null);
	function setzeRezept(ing: Zutat, id: string) {
		const ziel = data.rezepte.find((x) => x.id === id);
		ing.link = ziel ? { recipeId: id, servings: ziel.servings } : ing.link?.page ? { page: ing.link.page } : undefined;
		if (ziel && !ing.name.trim()) ing.name = ziel.title;
	}
	function setzeSeite(ing: Zutat, wert: number) {
		ing.link = wert > 0 ? { page: wert } : undefined;
	}
	function addStep() {
		steps = [...steps, ''];
	}
	function removeStep(i: number) {
		steps = steps.filter((_: unknown, idx: number) => idx !== i);
	}

	async function save() {
		saving = true;
		try {
			const res = await fetch(`/api/recipes/${recipeId}`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title, description, servings: Number(servings), prepTime: prepTime ? Number(prepTime) : undefined,
					tags,
					cookbookId: cookbookId || null,
					cookbookPage: cookbookId && cookbookPage ? Number(cookbookPage) : null,
					ingredients: ingredients.filter((i) => i.name.trim()),
					steps: steps.filter((s) => s.trim()),
					nutrition: {
						calories: calories ? Number(calories) : undefined,
						fat: fat ? Number(fat) : undefined,
						sugar: sugar ? Number(sugar) : undefined,
						protein: protein ? Number(protein) : undefined
					}
				})
			});
			if (!res.ok) throw new Error('Speichern fehlgeschlagen');
			addToast('Rezept gespeichert ✅', 'success');
			goto(`/recipes/${recipeId}`);
		} catch (e) {
			addToast(e instanceof Error ? e.message : 'Fehler', 'error');
		} finally {
			saving = false;
		}
	}
</script>

<svelte:head>
	<title>{title || 'Rezept bearbeiten'}</title>
</svelte:head>

<a href="/recipes/{recipeId}" class="inline-flex items-center gap-2 text-stone-500 hover:text-orange-700 dark:hover:text-orange-400 font-nunito text-sm mb-6 transition-colors dark:text-stone-400">
	← Zurück
</a>

<div class="space-y-5 pb-10">
	<h1 class="font-baloo font-extrabold text-2xl text-stone-900 dark:text-stone-100">Rezept bearbeiten</h1>

	<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 space-y-4">
		<h2 class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">Grundinfo</h2>
		<div>
			<label for="recipe-title" class="block text-sm font-semibold text-stone-600 dark:text-stone-400 mb-1.5 font-nunito">Titel *</label>
			<input id="recipe-title" bind:value={title} type="text" placeholder="Spaghetti Bolognese" class="w-full px-4 py-2.5 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 dark:placeholder:text-stone-300 border border-orange-100 dark:border-stone-600 rounded-2xl font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500" />
		</div>
		<div>
			<label for="recipe-description" class="block text-sm font-semibold text-stone-600 dark:text-stone-400 mb-1.5 font-nunito">Beschreibung</label>
			<textarea id="recipe-description" bind:value={description} rows="2" placeholder="Kurze Beschreibung…" class="w-full px-4 py-2.5 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 dark:placeholder:text-stone-300 border border-orange-100 dark:border-stone-600 rounded-2xl font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500 resize-none"></textarea>
		</div>
		<div class="grid grid-cols-2 gap-3">
			<div>
				<label for="recipe-servings" class="block text-sm font-semibold text-stone-600 dark:text-stone-400 mb-1.5 font-nunito">Portionen</label>
				<input id="recipe-servings" bind:value={servings} type="number" min="1" class="w-full px-4 py-2.5 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 border border-orange-100 dark:border-stone-600 rounded-2xl font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500" />
			</div>
			<div>
				<label for="recipe-preptime" class="block text-sm font-semibold text-stone-600 dark:text-stone-400 mb-1.5 font-nunito">⏱️ Zeit (Min)</label>
				<input id="recipe-preptime" bind:value={prepTime} type="number" min="1" placeholder="30" class="w-full px-4 py-2.5 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 dark:placeholder:text-stone-300 border border-orange-100 dark:border-stone-600 rounded-2xl font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500" />
			</div>
		</div>
		{#if data.buecher.length}
			<div class="grid grid-cols-[1fr_7rem] gap-3">
				<div>
					<label for="recipe-buch" class="block text-sm font-semibold text-stone-600 dark:text-stone-400 mb-1.5 font-nunito">📖 Aus dem Kochbuch</label>
					<select id="recipe-buch" bind:value={cookbookId} class="w-full px-4 py-2.5 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 border border-orange-100 dark:border-stone-600 rounded-2xl font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500">
						<option value="">— kein Buch —</option>
						{#each data.buecher as b (b.id)}<option value={b.id}>{b.title}</option>{/each}
					</select>
				</div>
				<div>
					<label for="recipe-seite" class="block text-sm font-semibold text-stone-600 dark:text-stone-400 mb-1.5 font-nunito">Seite</label>
					<input id="recipe-seite" bind:value={cookbookPage} type="number" min="1" disabled={!cookbookId} class="w-full px-4 py-2.5 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 border border-orange-100 dark:border-stone-600 rounded-2xl font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500 disabled:opacity-50" />
				</div>
			</div>
		{/if}
	</div>

	<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 space-y-3">
		<h2 class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">Tags</h2>
		<div class="flex flex-wrap gap-2">
			{#each availableTags as t}
				<button
					onclick={() => toggleTag(t.key)}
					class="px-3 py-1.5 rounded-full text-sm font-semibold font-nunito transition-all active:scale-95 cursor-pointer
					{tags.includes(t.key) ? 'bg-orange-700 text-white' : 'bg-amber-50 dark:bg-stone-700 text-stone-600 dark:text-stone-300 border border-orange-100 dark:border-stone-600 hover:bg-orange-100 dark:hover:bg-stone-600'}"
				>
					{t.label}
				</button>
			{/each}
		</div>
	</div>

	<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 space-y-3">
		<h2 class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">🔥 Nährwerte pro Portion</h2>
		<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
			{#each [['calories', '🔥 kcal', calories], ['fat', '🫒 Fett g', fat], ['sugar', '🍬 Zucker g', sugar], ['protein', '💪 Protein g', protein]] as [key, label, val]}
				<div>
					<label for="nutrition-{key}" class="block text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1 font-nunito">{label}</label>
					<input
						id="nutrition-{key}"
						type="number" min="0"
						value={val}
						oninput={(e) => {
							const v = (e.target as HTMLInputElement).value;
							const n: number | '' = v === '' ? '' : Number(v);
							if (key === 'calories') calories = n;
							else if (key === 'fat') fat = n;
							else if (key === 'sugar') sugar = n;
							else if (key === 'protein') protein = n;
						}}
						class="w-full px-3 py-2 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 border border-orange-100 dark:border-stone-600 rounded-xl text-sm font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500"
					/>
				</div>
			{/each}
		</div>
	</div>

	<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 space-y-3">
		<h2 class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">🛒 Zutaten</h2>
		{#each ingredients as ing, i}
			<div class="flex gap-2 items-center">
				<input bind:value={ing.amount} type="text" placeholder="200" class="w-20 px-3 py-2 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 dark:placeholder:text-stone-300 border border-orange-100 dark:border-stone-600 rounded-xl text-sm font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500" />
				<input bind:value={ing.unit} type="text" placeholder="g" class="w-16 px-3 py-2 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 dark:placeholder:text-stone-300 border border-orange-100 dark:border-stone-600 rounded-xl text-sm font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500" />
				<input bind:value={ing.name} type="text" placeholder="Mehl" class="flex-1 min-w-0 px-3 py-2 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 dark:placeholder:text-stone-300 border border-orange-100 dark:border-stone-600 rounded-xl text-sm font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500" />
				<button
					type="button"
					onclick={() => (linkOffen = linkOffen === i ? null : i)}
					aria-expanded={linkOffen === i}
					aria-label="{ing.name || 'Zutat'}: {ing.link ? 'Verknüpfung ändern' : 'mit Rezept verknüpfen'}"
					title="Mit Rezept verknüpfen"
					class="shrink-0 w-9 h-9 rounded-xl cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-orange-600 dark:focus-visible:outline-orange-400 {ing.link ? 'bg-orange-200 dark:bg-orange-900/60' : 'opacity-50 hover:opacity-100 hover:bg-orange-100 dark:hover:bg-stone-700'}"
				>🔗</button>
				<button onclick={() => removeIngredient(i)} class="text-red-700 hover:text-red-900 transition-colors cursor-pointer text-lg dark:text-red-300 dark:hover:text-red-200" aria-label="{ing.name || 'Zutat'} entfernen">×</button>
			</div>
			{#if linkOffen === i}
				<div class="grid grid-cols-[1fr_6rem] gap-3 bg-orange-50 dark:bg-stone-700/50 rounded-2xl p-3 font-nunito">
					<div class="min-w-0">
						<label for="link-rezept-{i}" class="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">🔗 Ist ein eigenes Rezept</label>
						<select id="link-rezept-{i}" value={ing.link?.recipeId ?? ''} onchange={(e) => setzeRezept(ing, e.currentTarget.value)} class="w-full px-3 py-2 bg-white dark:bg-stone-700 dark:text-stone-100 border border-orange-200 dark:border-stone-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500">
							<option value="">— nicht verknüpft —</option>
							{#each data.rezepte as x (x.id)}<option value={x.id}>{x.title}</option>{/each}
						</select>
					</div>
					{#if ing.link?.recipeId}
						<div>
							<label for="link-portionen-{i}" class="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">Portionen</label>
							<input id="link-portionen-{i}" type="number" min="0.1" step="any" bind:value={ing.link.servings} class="w-full px-3 py-2 bg-white dark:bg-stone-700 dark:text-stone-100 border border-orange-200 dark:border-stone-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500" />
						</div>
						<p class="col-span-2 text-xs text-stone-500 dark:text-stone-400">
							So viele Portionen davon braucht dieses Rezept. Das ganze Rezept ergibt {data.rezepte.find((x) => x.id === ing.link?.recipeId)?.servings ?? '?'}.
						</p>
					{:else}
						<div>
							<label for="link-seite-{i}" class="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">Fehlt, Seite</label>
							<input id="link-seite-{i}" type="number" min="1" value={ing.link?.page ?? ''} oninput={(e) => setzeSeite(ing, Number(e.currentTarget.value))} class="w-full px-3 py-2 bg-white dark:bg-stone-700 dark:text-stone-100 border border-orange-200 dark:border-stone-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500" />
						</div>
						<p class="col-span-2 text-xs text-stone-500 dark:text-stone-400">Noch nicht in der App? Trag die Buchseite ein, dann erscheint es als fehlend.</p>
					{/if}
				</div>
			{/if}
		{/each}
		<button onclick={addIngredient} class="text-sm text-orange-700 hover:text-orange-800 dark:text-orange-400 dark:hover:text-orange-300 font-semibold font-nunito cursor-pointer transition-colors">
			+ Zutat hinzufügen
		</button>
	</div>

	<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-5 space-y-3">
		<h2 class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100">👨‍🍳 Zubereitung</h2>
		{#each steps as step, i}
			<div class="flex gap-3 items-start">
				<span class="shrink-0 w-7 h-7 rounded-full bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-400 font-baloo font-bold text-sm flex items-center justify-center mt-2">{i + 1}</span>
				<textarea
					bind:value={steps[i]}
					rows="2"
					placeholder="Schritt beschreiben…"
					class="flex-1 px-3 py-2 bg-amber-50 dark:bg-stone-700 dark:text-stone-100 dark:placeholder:text-stone-300 border border-orange-100 dark:border-stone-600 rounded-xl text-sm font-nunito focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500 resize-none"
				></textarea>
				<button onclick={() => removeStep(i)} class="text-red-700 hover:text-red-900 mt-2 cursor-pointer text-lg transition-colors dark:text-red-300 dark:hover:text-red-200">×</button>
			</div>
		{/each}
		<button onclick={addStep} class="text-sm text-orange-700 hover:text-orange-800 dark:text-orange-400 dark:hover:text-orange-300 font-semibold font-nunito cursor-pointer transition-colors">
			+ Schritt hinzufügen
		</button>
	</div>

	<button
		onclick={save}
		disabled={saving || !title.trim()}
		class="w-full bg-orange-700 hover:bg-orange-800 disabled:opacity-50 text-white font-baloo font-bold py-4 rounded-2xl shadow-md hover:shadow-lg active:scale-95 transition-all text-lg cursor-pointer"
	>
		{saving ? '⏳ Wird gespeichert…' : '✅ Rezept speichern'}
	</button>
</div>
