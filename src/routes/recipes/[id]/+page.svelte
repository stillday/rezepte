<script lang="ts">
	import TagChip from '$lib/components/TagChip.svelte';
	import NutritionBadge from '$lib/components/NutritionBadge.svelte';
	import BringButton from '$lib/components/BringButton.svelte';
	import RatingPanel from '$lib/components/RatingPanel.svelte';
	import { addToast } from '$lib/stores/toast.svelte';
	import { goto } from '$app/navigation';
	import { scaleAmount } from '$lib/scaleAmount';

	let { data } = $props();
	const r = $derived(data.recipe);

	let scaledServings = $state(4);
	$effect(() => {
		scaledServings = r.servings || 4;
	});
	const teilIds = $derived(new Set(data.teile.map((t) => t.rezept.id)));
	const ratio = $derived(r.servings ? scaledServings / r.servings : 1);

	async function deleteRecipe() {
		if (!confirm('Rezept wirklich löschen?')) return;
		const res = await fetch(`/api/recipes/${r.id}`, { method: 'DELETE' });
		if (res.ok) {
			addToast('Rezept gelöscht', 'success');
			goto('/recipes');
		} else {
			addToast('Fehler beim Löschen', 'error');
		}
	}
</script>

<svelte:head>
	<title>{r.title}</title>
</svelte:head>

<a href="/recipes" class="inline-flex items-center gap-2 text-stone-500 hover:text-orange-700 dark:hover:text-orange-400 font-nunito text-sm mb-6 transition-colors dark:text-stone-400">
	← Zurück
</a>

<div class="space-y-6">
	<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md overflow-hidden animate-pop-in">
		{#if r.imageUrl?.startsWith('http')}
			<img src={r.imageUrl} alt={r.title} class="w-full h-56 object-cover" />
		{:else}
			<div class="w-full h-36 bg-gradient-to-br from-orange-100 to-amber-50 dark:from-stone-700 dark:to-stone-800 flex items-center justify-center">
				<span class="text-6xl">🍽️</span>
			</div>
		{/if}

		<div class="p-6">
			<div class="flex items-start justify-between gap-4 mb-3">
				<h1 class="font-baloo font-extrabold text-2xl sm:text-3xl text-stone-900 dark:text-stone-100">{r.title}</h1>
				<div class="flex gap-2 shrink-0">
					<a href="/recipes/{r.id}/edit" class="text-xs font-semibold text-orange-700 hover:text-orange-800 bg-orange-50 dark:bg-stone-700 dark:hover:bg-stone-600 px-3 py-1.5 rounded-xl transition-colors dark:text-orange-300 dark:hover:text-orange-200">
						✏️ Bearbeiten
					</a>
					<button onclick={deleteRecipe} class="text-xs font-semibold text-red-700 hover:text-red-900 bg-red-50 dark:bg-stone-700 dark:hover:bg-stone-600 px-3 py-1.5 rounded-xl transition-colors cursor-pointer dark:text-red-300 dark:hover:text-red-200">
						🗑️
					</button>
				</div>
			</div>

			{#if data.buch}
				<a href="/kochbuecher/{data.buch.id}" class="inline-flex items-center gap-1 text-sm text-orange-700 dark:text-orange-400 font-nunito mb-3 hover:underline">
					📖 {data.buch.title}{#if r.cookbookPage}, Seite {r.cookbookPage}{/if}
				</a>
			{/if}

			{#if r.description}
				<p class="text-stone-500 dark:text-stone-400 font-nunito mb-4">{r.description}</p>
			{/if}

			{#if data.fehlt.length}
				<p class="bg-amber-50 dark:bg-stone-700 border border-amber-300 dark:border-amber-500/60 rounded-2xl px-4 py-3 mb-4 text-sm font-nunito text-stone-700 dark:text-stone-200">
					⚠️ <strong>Noch nicht eingetragen:</strong>
					{data.fehlt.map((f) => (f.page && !f.name.includes(`S. ${f.page}`) ? `${f.name} (S. ${f.page})` : f.name)).join(', ')}
				</p>
			{/if}

			<div class="flex flex-wrap gap-3 mb-4 text-sm text-stone-500 dark:text-stone-400 font-nunito">
				{#if r.prepTime}
					<span class="flex items-center gap-1">⏱️ {r.prepTime} Minuten</span>
				{/if}
				{#if r.servings}
					<span class="flex items-center gap-1">
						👥
						<button onclick={() => (scaledServings = Math.max(1, scaledServings - 1))} class="w-6 h-6 flex items-center justify-center rounded-full hover:bg-orange-100 dark:hover:bg-stone-700 cursor-pointer" aria-label="weniger Portionen">−</button>
						<span class="font-baloo font-bold w-4 text-center">{scaledServings}</span>
						<button onclick={() => scaledServings++} class="w-6 h-6 flex items-center justify-center rounded-full hover:bg-orange-100 dark:hover:bg-stone-700 cursor-pointer" aria-label="mehr Portionen">+</button>
						Portionen
						{#if scaledServings !== r.servings}
							<button onclick={() => (scaledServings = r.servings)} class="text-xs text-orange-700 hover:text-orange-800 underline cursor-pointer dark:text-orange-400 dark:hover:text-orange-300">zurücksetzen</button>
						{/if}
					</span>
				{/if}
				{#if r.sourceUrl?.startsWith('http')}
					<a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" class="flex items-center gap-1 text-orange-700 hover:text-orange-800 dark:text-orange-400 dark:hover:text-orange-300">
						🔗 Quelle
					</a>
				{/if}
			</div>

			{#if r.tags?.length}
				<div class="flex flex-wrap gap-2 mb-4">
					{#each r.tags as tag}
						<TagChip {tag} />
					{/each}
				</div>
			{/if}

			{#if r.nutrition?.calories}
				<NutritionBadge
					calories={r.nutrition.calories}
					fat={r.nutrition.fat}
					sugar={r.nutrition.sugar}
					protein={r.nutrition.protein}
				/>
			{/if}
		</div>
	</div>

	<RatingPanel recipeId={r.id} personen={data.personen} favorite={r.favorite} ratings={r.ratings} />

	{#if r.ingredients?.length}
		<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-6 animate-fade-up">
			<h2 class="font-baloo font-bold text-xl mb-4 flex items-center gap-2 text-stone-900 dark:text-stone-100">
				🛒 Zutaten
				<span class="text-sm font-nunito font-normal text-stone-500 dark:text-stone-400">({r.ingredients.length})</span>
			</h2>
			<ul class="space-y-2">
				{#each r.ingredients as ing}
					<li class="flex items-center gap-3 py-1.5 border-b border-stone-50 dark:border-stone-700 last:border-0">
						<span class="w-2 h-2 rounded-full bg-orange-400 shrink-0"></span>
						<span class="font-nunito text-stone-700 dark:text-stone-300">
							{#if ing.amount}<strong>{scaleAmount(ing.amount, ratio)} {ing.unit ?? ''}</strong>{' '}{/if}{#if ing.link?.recipeId && teilIds.has(ing.link.recipeId)}<a href="#teil-{ing.link.recipeId}" class="text-orange-700 dark:text-orange-400 underline underline-offset-2 hover:no-underline">{ing.name}</a>{:else}{ing.name}{/if}
						</span>
					</li>
				{/each}
			</ul>

			<div class="mt-5">
				<BringButton recipeId={r.id} servings={scaledServings} />
			</div>
		</div>
	{/if}

	{#each data.teile as teil (teil.rezept.id)}
		{@const portionen = teil.rezept.servings ? Math.round(teil.faktor * ratio * teil.rezept.servings * 10) / 10 : null}
		<details open id="teil-{teil.rezept.id}" class="group scroll-mt-20 bg-white dark:bg-stone-800 rounded-3xl shadow-md p-6 border-l-4 border-orange-400">
			<summary class="flex items-start justify-between gap-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-600 dark:focus-visible:outline-orange-400">
				<div>
					<p class="text-xs font-semibold font-nunito text-orange-700 dark:text-orange-400">🔗 Gehört dazu</p>
					<h2 class="font-baloo font-bold text-xl text-stone-900 dark:text-stone-100">{teil.rezept.title}</h2>
					<p class="text-sm font-nunito text-stone-500 dark:text-stone-400">
						{#if portionen}Menge für {String(portionen).replace('.', ',')} {portionen === 1 ? 'Portion' : 'Portionen'}{/if}{#if portionen && teil.rezept.prepTime}{' · '}{/if}{#if teil.rezept.prepTime}⏱️ {teil.rezept.prepTime} Minuten{/if}
					</p>
				</div>
				<span aria-hidden="true" class="shrink-0 text-stone-500 transition-transform group-open:rotate-180 motion-reduce:transition-none dark:text-stone-400">▼</span>
			</summary>
			<ul class="mt-4 space-y-1">
				{#each teil.rezept.ingredients as ing}
					<li class="font-nunito text-stone-700 dark:text-stone-300 py-1 border-b border-stone-50 dark:border-stone-700 last:border-0">
						{#if ing.amount}<strong>{scaleAmount(ing.amount, teil.faktor * ratio)} {ing.unit ?? ''}</strong>{' '}{/if}{ing.name}
					</li>
				{/each}
			</ul>
			{#if teil.rezept.steps.length}
				<ol class="mt-4 space-y-3 list-decimal pl-6 font-nunito text-stone-700 dark:text-stone-300 marker:font-bold marker:text-orange-700 dark:marker:text-orange-400">
					{#each teil.rezept.steps as step}<li class="pl-1">{step}</li>{/each}
				</ol>
			{/if}
			<a href="/recipes/{teil.rezept.id}" class="inline-block mt-4 py-1 text-sm font-semibold font-nunito text-orange-700 dark:text-orange-400 hover:underline">Zum ganzen Rezept →</a>
		</details>
	{/each}

	{#if r.steps?.length}
		<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-6 animate-fade-up recipe-stagger-2">
			<h2 class="font-baloo font-bold text-xl mb-4 text-stone-900 dark:text-stone-100">👨‍🍳 Zubereitung</h2>
			<ol class="space-y-4">
				{#each r.steps as step, i}
					<li class="flex gap-4">
						<span class="shrink-0 w-8 h-8 rounded-full bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-400 font-baloo font-bold text-sm flex items-center justify-center">
							{i + 1}
						</span>
						<p class="font-nunito text-stone-700 dark:text-stone-300 pt-1">{step}</p>
					</li>
				{/each}
			</ol>
		</div>
	{/if}

	{#if data.verwendetIn.length}
		<div class="bg-white dark:bg-stone-800 rounded-3xl shadow-md p-6">
			<h2 class="font-baloo font-bold text-lg mb-2 text-stone-900 dark:text-stone-100">Wird gebraucht für</h2>
			<ul class="font-nunito">
				{#each data.verwendetIn as v (v.id)}
					<li><a href="/recipes/{v.id}" class="inline-block py-1 text-orange-700 dark:text-orange-400 hover:underline">{v.title}</a></li>
				{/each}
			</ul>
		</div>
	{/if}
</div>
