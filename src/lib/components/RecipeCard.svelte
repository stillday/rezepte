<script lang="ts">
	import TagChip from './TagChip.svelte';
	import NutritionBadge from './NutritionBadge.svelte';
	import { URTEIL_INFO, type Person, type Urteil } from '$lib/bewertung';

	interface Nutrition {
		calories?: number;
		fat?: number;
		sugar?: number;
	}

	interface Props {
		id: string;
		title: string;
		description?: string;
		prepTime?: number;
		tags?: string[];
		nutrition?: Nutrition;
		imageUrl?: string;
		index?: number;
		favorite?: boolean;
		bewertungen?: { person: Person; urteil: Urteil }[];
	}

	const { id, title, description, prepTime, tags = [], nutrition, imageUrl, index = 0, favorite = false, bewertungen = [] }: Props = $props();

	const staggerClasses = ['recipe-stagger-1', 'recipe-stagger-2', 'recipe-stagger-3', 'recipe-stagger-4', 'recipe-stagger-5', 'recipe-stagger-6'];
	const staggerClass = $derived(staggerClasses[index % 6]);
</script>

<a
	href="/recipes/{id}"
	class="group block bg-white dark:bg-stone-800 rounded-3xl shadow-md hover:shadow-xl transition-all duration-200 hover:-translate-y-1 overflow-hidden animate-fade-up opacity-0 {staggerClass} cursor-pointer"
>
	<div class="relative h-44 bg-gradient-to-br from-orange-100 to-amber-50 dark:from-stone-700 dark:to-stone-800 overflow-hidden">
		{#if imageUrl}
			<img src={imageUrl} alt={title} class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
		{:else}
			<div class="w-full h-full flex items-center justify-center">
				<span class="text-6xl opacity-30">🍽️</span>
			</div>
		{/if}
		{#if favorite}
			<div class="absolute top-2 left-2 bg-amber-400 text-stone-900 rounded-full px-2.5 py-1 text-xs font-bold font-nunito shadow-sm" title="Favorit">
				⭐ Favorit
			</div>
		{/if}
		{#if prepTime}
			<div class="absolute bottom-2 right-2 bg-white/90 dark:bg-stone-800/90 backdrop-blur-sm rounded-full px-2.5 py-1 text-xs font-semibold text-stone-600 dark:text-stone-300 font-nunito">
				⏱️ {prepTime} Min
			</div>
		{/if}
	</div>

	<div class="p-4">
		<h3 class="font-baloo font-bold text-lg text-stone-900 dark:text-stone-100 mb-1 line-clamp-1 group-hover:text-orange-700 dark:group-hover:text-orange-400 transition-colors">{title}</h3>

		{#if description}
			<p class="text-stone-500 dark:text-stone-400 text-sm mb-3 line-clamp-2 font-nunito">{description}</p>
		{/if}

		{#if tags.length > 0}
			<div class="flex flex-wrap gap-1.5 mb-3">
				{#each tags.slice(0, 3) as tag}
					<TagChip {tag} />
				{/each}
			</div>
		{/if}

		{#if bewertungen.length > 0}
			<ul class="flex flex-wrap gap-1.5 mb-3" aria-label="Wem es schmeckt">
				{#each bewertungen as b (b.person.id)}
					<li
						class="inline-flex items-center gap-1 rounded-full pl-1 pr-2.5 py-0.5 text-xs font-semibold font-nunito
						{b.urteil === 'gut'
							? 'bg-green-50 text-green-800 dark:bg-green-900/40 dark:text-green-300'
							: b.urteil === 'geht'
								? 'bg-amber-50 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
								: 'bg-red-50 text-red-700 dark:bg-red-900/40 dark:text-red-300'}"
						title="{b.person.name}: {URTEIL_INFO[b.urteil].label}"
					>
						<span class="text-base leading-none" aria-hidden="true">{URTEIL_INFO[b.urteil].emoji}</span>
						{b.person.name}
						<span class="sr-only">: {URTEIL_INFO[b.urteil].label}</span>
					</li>
				{/each}
			</ul>
		{/if}

		{#if nutrition?.calories}
			<NutritionBadge calories={nutrition.calories} compact />
		{/if}
	</div>
</a>
