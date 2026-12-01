// Validation rules for the built-in reading stories. See PLAN.md Phases 12 and 13.
//
// This module is pure (no file or database access) so every rule can be unit-tested.
// The rules catch mechanical mistakes; whether a story makes sense and its questions
// are fair is decided by review (content/reading/REVIEW.md), not here.

import { blockedWords } from './validate.ts';

export const QUESTION_KINDS = [
	'literal',
	'inference',
	'vocabulary',
	'main_idea',
	'sequence'
] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

/** Which part of a two-part long story a question is about. */
export type QuestionPart = 1 | 2 | 'both';

export interface StoryQuestion {
	kind: QuestionKind;
	/** Only in a two-part long story. */
	part?: QuestionPart;
	prompt: string;
	correct: string;
	wrong: string[];
	explanation: string;
	evidence: string[];
}

export interface Story {
	id: string;
	title: string;
	paragraphs: string[];
	/** Two-part long stories only: the index in `paragraphs` where part 2 begins. */
	partTwoStarts?: number;
	questions: StoryQuestion[];
}

export interface GradeStories {
	grade: number;
	stories: Story[];
}

export type ReadingRule =
	| 'shape'
	| 'id-format'
	| 'duplicate-id'
	| 'paragraph-count'
	| 'word-count'
	| 'readability'
	| 'question-count'
	| 'question-kinds'
	| 'parts'
	| 'choices'
	| 'evidence'
	| 'inference-stated'
	| 'answer-length'
	| 'blocked-word';

export interface ReadingIssue {
	grade: number;
	/** Empty for issues about the grade as a whole. */
	story: string;
	rule: ReadingRule;
	message: string;
}

export interface GradeLimits {
	paragraphs: [number, number];
	words: [number, number];
	readability: [number, number];
	/** Long stories told in two parts: the words in each part. */
	partWords?: [number, number];
	questions: number;
}

/** Size and reading level per grade. See the table in PLAN.md Phase 12. */
export const QUESTIONS_PER_STORY = 5;
export const QUESTIONS_PER_LONG_STORY = 8;

const regular = (
	paragraphs: [number, number],
	words: [number, number],
	readability: [number, number]
): GradeLimits => ({ paragraphs, words, readability, questions: QUESTIONS_PER_STORY });

/** Size and reading level per grade. See the table in PLAN.md Phase 12. */
export const LIMITS: Record<number, GradeLimits> = {
	3: regular([3, 5], [200, 400], [2, 4]),
	4: regular([3, 6], [250, 500], [3, 5]),
	5: regular([4, 6], [300, 600], [4, 6]),
	6: regular([4, 7], [350, 700], [5, 7]),
	7: regular([4, 8], [400, 800], [6, 8]),
	8: regular([5, 8], [450, 850], [7, 9]),
	9: regular([5, 9], [500, 900], [8, 10]),
	10: regular([5, 9], [550, 950], [9, 11]),
	11: regular([6, 10], [600, 1000], [10, 12]),
	12: regular([6, 10], [600, 1000], [11, 13])
};

const long = (
	paragraphs: [number, number],
	words: [number, number],
	readability: [number, number],
	partWords?: [number, number]
): GradeLimits => ({
	paragraphs,
	words,
	readability,
	questions: QUESTIONS_PER_LONG_STORY,
	...(partWords && { partWords })
});

/**
 * Long stories, the length of a state test's passages. See PLAN.md Phase 13. Grade 3 long
 * stories come in two parts, as on the NC grade 3 test.
 */
export const LONG_LIMITS: Record<number, GradeLimits> = {
	3: long([8, 16], [600, 900], [2, 4], [280, 480]),
	4: long([8, 16], [650, 1000], [3, 5]),
	5: long([9, 18], [700, 1050], [4, 6]),
	6: long([9, 18], [700, 1050], [5, 7]),
	7: long([10, 18], [800, 1100], [6, 8]),
	8: long([10, 18], [800, 1100], [7, 9]),
	9: long([10, 20], [850, 1200], [8, 10]),
	10: long([10, 20], [850, 1200], [9, 11]),
	11: long([10, 20], [850, 1200], [10, 12]),
	12: long([10, 20], [850, 1200], [11, 13])
};

/** At least this many questions on each part of a two-part story, and on both together. */
export const QUESTIONS_PER_PART = 2;
export const WRONG_PER_QUESTION = 3;

// ---- Measuring text ----

const wordsOf = (text: string) => text.match(/[A-Za-z]+(?:['’][A-Za-z]+)*/g) ?? [];

export const countWords = (text: string) => wordsOf(text).length;

/**
 * Syllables in an English word, by the usual rule of thumb: count groups of vowels,
 * drop a silent final "e", and count at least one. Good enough for a readability guide.
 */
export function syllables(word: string): number {
	const lower = word.toLowerCase().replace(/['’]s?$/, '');
	if (lower.length <= 3) return 1;
	const trimmed = lower
		.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, (end) => end[0])
		.replace(/^y/, '');
	const groups = trimmed.match(/[aeiouy]{1,2}/g)?.length ?? 0;
	return Math.max(1, groups);
}

/**
 * Sentences end at . ! or ?, possibly followed by a closing quote, when what comes next
 * starts a new sentence. In `"Stop!" she said.` the "!" does not end the sentence.
 */
export function countSentences(text: string): number {
	// Titles such as "Mr." and "Dr." are not the end of a sentence.
	const untitled = text.replace(/\b(?:Mr|Mrs|Ms|Dr|St)\./g, (title) => title.slice(0, -1));
	const ends = untitled.match(/[.!?]+["”’']?(?=\s+[^\sa-z]|\s*$)/g)?.length ?? 0;
	return Math.max(1, ends);
}

/** The Flesch-Kincaid grade level of a passage. */
export function readability(text: string): number {
	const words = wordsOf(text);
	if (words.length === 0) return 0;
	const syllableCount = words.reduce((total, word) => total + syllables(word), 0);
	return (
		0.39 * (words.length / countSentences(text)) + 11.8 * (syllableCount / words.length) - 15.59
	);
}

/** Lower case, curly quotes made straight, and runs of space made single. */
const normalize = (text: string) =>
	text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

/** Letters and digits only, for "is this answer written out in the story?". */
const bare = (text: string) =>
	normalize(text)
		.replace(/[^a-z0-9 ]/g, '')
		.replace(/\s+/g, ' ')
		.trim();

// ---- Rules ----

function isText(value: unknown): value is string {
	return typeof value === 'string' && value.trim() !== '';
}

/** Checks one story's shape. Returns a message, or null when the shape is right. */
function shapeProblem(story: Story): string | null {
	if (!isText(story.id) || !isText(story.title)) return 'needs an id and a title';
	if (!Array.isArray(story.paragraphs) || !story.paragraphs.every(isText)) {
		return 'paragraphs must be a list of text';
	}
	if (!Array.isArray(story.questions)) return 'questions must be a list';
	for (const [index, question] of story.questions.entries()) {
		const where = `question ${index + 1}`;
		if (!QUESTION_KINDS.includes(question.kind)) return `${where} has an unknown kind`;
		if (![question.prompt, question.correct, question.explanation].every(isText)) {
			return `${where} needs a prompt, a correct answer and an explanation`;
		}
		if (!Array.isArray(question.wrong) || !question.wrong.every(isText)) {
			return `${where}: wrong must be a list of text`;
		}
		if (!Array.isArray(question.evidence) || !question.evidence.every(isText)) {
			return `${where}: evidence must be a list of text`;
		}
		if (question.part !== undefined && ![1, 2, 'both'].includes(question.part)) {
			return `${where}: part must be 1, 2 or "both"`;
		}
	}
	if (
		story.partTwoStarts !== undefined &&
		(!Number.isInteger(story.partTwoStarts) ||
			story.partTwoStarts < 1 ||
			story.partTwoStarts >= story.paragraphs.length)
	) {
		return 'partTwoStarts must be the index of a paragraph after the first';
	}
	return null;
}

/** Two-part long stories: the split, each part's size, and which part each question uses. */
function partProblems(story: Story, limits: GradeLimits): string[] {
	const split = story.partTwoStarts;
	const parts = story.questions.map((question) => question.part);
	if (!limits.partWords) {
		return split !== undefined || parts.some((part) => part !== undefined)
			? ['Only grade 3 long stories come in two parts; remove partTwoStarts and part.']
			: [];
	}
	if (split === undefined) return ['Needs partTwoStarts: a grade 3 long story has two parts.'];

	const problems: string[] = [];
	const partText = [
		story.paragraphs.slice(0, split).join('\n\n'),
		story.paragraphs.slice(split).join('\n\n')
	];
	partText.forEach((text, index) => {
		const words = countWords(text);
		const [min, max] = limits.partWords!;
		if (words < min || words > max) {
			problems.push(`Part ${index + 1} has ${words} words; each part needs ${min} to ${max}.`);
		}
	});

	for (const part of [1, 2, 'both'] as const) {
		const count = parts.filter((entry) => entry === part).length;
		if (count < QUESTIONS_PER_PART) {
			const name = part === 'both' ? 'both parts' : `part ${part}`;
			problems.push(`Needs at least ${QUESTIONS_PER_PART} questions on ${name}; has ${count}.`);
		}
	}
	const order = { 1: 0, 2: 1, both: 2 } as const;
	story.questions.forEach((question, index) => {
		const where = `Question ${index + 1}`;
		if (question.part === undefined) {
			problems.push(`${where} needs a part: 1, 2 or "both".`);
			return;
		}
		const previous = story.questions[index - 1]?.part;
		if (previous !== undefined && order[previous] > order[question.part]) {
			problems.push(`${where}: questions go in order, part 1, then part 2, then both.`);
		}
		const inPart = question.evidence.map((phrase) =>
			partText.map((text) => normalize(text).includes(normalize(phrase)))
		);
		if (question.part === 1 && inPart.some(([first]) => !first)) {
			problems.push(`${where} is on part 1, so all its evidence must be in part 1.`);
		}
		if (question.part === 2 && inPart.some(([, second]) => !second)) {
			problems.push(`${where} is on part 2, so all its evidence must be in part 2.`);
		}
		if (
			question.part === 'both' &&
			!(inPart.some(([first]) => first) && inPart.some(([, second]) => second))
		) {
			problems.push(`${where} is on both parts, so it needs evidence from each.`);
		}
	});
	return problems;
}

/**
 * Checks every story. Long stories (Phase 13) are passed separately, since their limits
 * differ; ids must be unique across both.
 */
export function validateStories(
	grades: readonly GradeStories[],
	longGrades: readonly GradeStories[] = []
): ReadingIssue[] {
	const issues: ReadingIssue[] = [];
	const seen = new Map<string, number>();
	const all = [
		...grades.map((entry) => ({ ...entry, isLong: false })),
		...longGrades.map((entry) => ({ ...entry, isLong: true }))
	];

	for (const { grade, stories, isLong } of all) {
		const limits = (isLong ? LONG_LIMITS : LIMITS)[grade];
		if (!limits) {
			issues.push({
				grade,
				story: '',
				rule: 'shape',
				message: `No limits are set for grade ${grade}.`
			});
			continue;
		}

		for (const story of stories) {
			const add = (rule: ReadingRule, message: string) =>
				issues.push({ grade, story: String(story.id ?? ''), rule, message });

			const shape = shapeProblem(story);
			if (shape) {
				add('shape', shape);
				continue;
			}

			if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(story.id)) {
				add(
					'id-format',
					'An id is lower-case letters, digits and hyphens, such as "the-lost-kite".'
				);
			}
			if (seen.has(story.id)) add('duplicate-id', `Also used in grade ${seen.get(story.id)}.`);
			seen.set(story.id, grade);

			const text = story.paragraphs.join('\n\n');
			const kindOf = isLong ? 'a long story' : 'a story';
			const [minParagraphs, maxParagraphs] = limits.paragraphs;
			if (story.paragraphs.length < minParagraphs || story.paragraphs.length > maxParagraphs) {
				add(
					'paragraph-count',
					`Has ${story.paragraphs.length} paragraphs; ${kindOf} at grade ${grade} needs ${minParagraphs} to ${maxParagraphs}.`
				);
			}
			const words = countWords(text);
			if (words < limits.words[0] || words > limits.words[1]) {
				add(
					'word-count',
					`Has ${words} words; ${kindOf} at grade ${grade} needs ${limits.words[0]} to ${limits.words[1]}.`
				);
			}
			const level = readability(text);
			if (level < limits.readability[0] || level > limits.readability[1]) {
				add(
					'readability',
					`Reads at grade ${level.toFixed(1)}; grade ${grade} needs ${limits.readability[0]} to ${limits.readability[1]}.`
				);
			}

			// Question counts and kinds.
			const kinds = story.questions.map((question) => question.kind);
			const literal = kinds.filter((kind) => kind === 'literal').length;
			const inference = kinds.filter((kind) => kind === 'inference').length;
			if (story.questions.length !== limits.questions) {
				add(
					'question-count',
					`Has ${story.questions.length} questions; needs ${limits.questions}.`
				);
			}
			if (literal < 2 || inference < 2 || literal + inference === story.questions.length) {
				add(
					'question-kinds',
					'Needs at least 2 literal and 2 inference questions, and one vocabulary, main idea or sequence question.'
				);
			}
			for (const problem of partProblems(story, limits)) add('parts', problem);

			const storyText = normalize(text);
			const storyBare = bare(text);
			story.questions.forEach((question, index) => {
				const where = `Question ${index + 1}`;
				const choices = [question.correct, ...question.wrong];
				if (
					question.wrong.length !== WRONG_PER_QUESTION ||
					new Set(choices.map(normalize)).size !== choices.length
				) {
					add(
						'choices',
						`${where} needs ${WRONG_PER_QUESTION} wrong answers, all different from each other and from the right one.`
					);
				}
				if (question.evidence.length === 0) add('evidence', `${where} has no evidence.`);
				for (const phrase of question.evidence) {
					if (!storyText.includes(normalize(phrase))) {
						add('evidence', `${where}: "${phrase}" is not in the story word for word.`);
					}
				}
				if (question.kind === 'inference' && storyBare.includes(bare(question.correct))) {
					add(
						'inference-stated',
						`${where} is an inference question, but its answer is written in the story.`
					);
				}
				const longestWrong = Math.max(0, ...question.wrong.map(countWords));
				if (countWords(question.correct) > longestWrong * 1.5 + 2) {
					add(
						'answer-length',
						`${where}: the right answer is much longer than the wrong ones, which gives it away.`
					);
				}
			});

			const everything = [
				story.title,
				text,
				...story.questions.flatMap((question) => [
					question.prompt,
					question.correct,
					...question.wrong,
					question.explanation
				])
			].join(' ');
			const blocked = blockedWords(everything);
			if (blocked.length > 0) add('blocked-word', `Uses a blocked word: ${blocked.join(', ')}.`);
		}
	}
	return issues;
}
