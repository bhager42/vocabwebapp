<script lang="ts">
	import { enhance } from '$app/forms';
	import Button from '#lib/components/Button.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const grades = $derived([...new Set(data.stories.map((story) => story.grade))]);
	const KINDS = {
		literal: 'In the story',
		inference: 'Worked out',
		vocabulary: 'Word meaning',
		main_idea: 'Main idea',
		sequence: 'Order of events'
	};
	const PARTS = { 1: 'part 1', 2: 'part 2', both: 'both parts' };
	type StoryRow = (typeof data.stories)[number];
</script>

{#snippet storyList(stories: StoryRow[])}
	<ul class="stories">
		{#each stories as story (story.id)}
			<li class="story">
				<div class="row">
					<details>
						<summary>
							<span class="title">{story.title}</span>
							<span class="muted">{story.words} words</span>
						</summary>
						<div class="stack preview">
							{#each story.paragraphs as paragraph, index (index)}
								{#if story.partTwoStarts !== null && (index === 0 || index === story.partTwoStarts)}
									<h4>Part {index === 0 ? 1 : 2}</h4>
								{/if}
								<p>{paragraph}</p>
							{/each}
							<ol class="stack">
								{#each story.questions as question, index (index)}
									<li>
										<p>
											<strong>{question.prompt}</strong>
											<span class="muted">
												({KINDS[question.kind]}{question.part === null
													? ''
													: `, on ${PARTS[question.part]}`})
											</span>
										</p>
										<p>Answer: {question.correct}</p>
										<p class="muted">Wrong choices: {question.wrong.join(' · ')}</p>
									</li>
								{/each}
							</ol>
						</div>
					</details>
					<form method="POST" action="?/toggle" class="switch" {@attach enhance()}>
						<input type="hidden" name="id" value={story.id} />
						<input type="hidden" name="active" value={String(!story.active)} />
						<span>{story.active ? 'On' : 'Off'}</span>
						<Button variant="secondary">
							Switch {story.active ? 'off' : 'on'}
							<span class="visually-hidden">{story.title}</span>
						</Button>
					</form>
				</div>
			</li>
		{/each}
	</ul>
{/snippet}

<svelte:head>
	<title>Stories · Vocab</title>
</svelte:head>

<div class="stack-lg">
	<header class="stack">
		<h1>Stories</h1>
		<p class="muted">
			The built-in reading stories, with five questions each, and the long stories, with eight. Long
			stories are as long as the passages on the North Carolina reading tests; every fourth story a
			child reads is a long one while their grade has some left. At grade 3 they come in two parts,
			as on the test. Open a story to read it with its questions and answers. A story that is
			switched off is never given to a child.
		</p>
	</header>

	{#if data.stories.length === 0}
		<p class="notice notice-info">There are no stories yet.</p>
	{/if}

	{#each grades as grade (grade)}
		{const all = $derived(data.stories.filter((story) => story.grade === grade))}
		{const regular = $derived(all.filter((story) => !story.long))}
		{const long = $derived(all.filter((story) => story.long))}
		<section class="stack" aria-labelledby="grade-{grade}">
			<h2 id="grade-{grade}">Grade {grade}</h2>
			<p class="muted">
				{regular.length} stories, {regular.filter((story) => story.active).length} switched on.
			</p>
			{@render storyList(regular)}
			{#if long.length > 0}
				<h3 id="grade-{grade}-long">Grade {grade} long stories</h3>
				<p class="muted">
					{long.length} long stories, {long.filter((story) => story.active).length} switched on.
				</p>
				{@render storyList(long)}
			{/if}
		</section>
	{/each}
</div>

<style>
	.stories {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.story {
		padding: var(--space-3) var(--space-4);
		border: 2px solid var(--color-border);
		border-radius: var(--radius-md);
		background: var(--color-surface);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-3);
	}

	details {
		flex: 1 1 20rem;
		min-inline-size: 0;
	}

	/* Left as a list item so the browser keeps its open/close triangle. */
	summary {
		min-block-size: var(--target-min);
		padding-block: var(--space-2);
		cursor: pointer;
	}

	.title {
		margin-inline-end: var(--space-2);
		font-weight: var(--weight-bold);
	}

	.preview {
		padding-block: var(--space-3);
	}

	.preview p {
		margin: 0;
	}

	.preview ol {
		padding-inline-start: var(--space-5);
	}

	.switch {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}

	.switch > span {
		min-inline-size: 2rem;
		font-weight: var(--weight-bold);
	}
</style>
