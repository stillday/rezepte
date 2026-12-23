<script lang="ts">
	import { toasts, removeToast } from '$lib/stores/toast.svelte';
</script>

<div class="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] flex-col gap-2 items-center pointer-events-none">
	{#each toasts as toast (toast.id)}
		<div
			class="pointer-events-auto animate-toast-in flex items-center gap-3 px-5 py-3 rounded-2xl shadow-xl font-nunito font-semibold text-sm min-w-[220px] max-w-sm
			{toast.type === 'success' ? (toast.action ? 'bg-green-700 text-white' : 'bg-green-500 text-white') : ''}
			{toast.type === 'error' ? 'bg-red-500 text-white' : ''}
			{toast.type === 'info' ? 'bg-orange-500 text-white' : ''}"
		>
			<span>
				{#if toast.type === 'success'}✅{:else if toast.type === 'error'}❌{:else}ℹ️{/if}
			</span>
			<span class="flex-1">{toast.message}</span>
			{#if toast.action}
				<button
					onclick={() => {
						removeToast(toast.id);
						toast.action?.run();
					}}
					class="shrink-0 whitespace-nowrap underline underline-offset-2 font-bold px-2 py-1 rounded-lg cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
				>
					{toast.action.label}
				</button>
			{/if}
			<button
				onclick={() => removeToast(toast.id)}
				class="opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
				aria-label="Schließen"
			>
				×
			</button>
		</div>
	{/each}
</div>
