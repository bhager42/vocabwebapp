// Validates the reading stories in ./content/reading, and the long stories in
// ./content/reading/long. Run with: npm run reading:check
// Exits with status 1 if any rule is broken. See PLAN.md Phases 12 and 13.

import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { loadReading } from '../src/lib/server/content/load.ts';
import { countWords, readability, validateStories } from '../src/lib/server/content/reading.ts';

const grades = loadReading(path.resolve('content/reading'));
const longDir = path.resolve('content/reading/long');
const longGrades = existsSync(longDir) ? loadReading(longDir) : [];
const issues = validateStories(grades, longGrades);

const report = (label: string, list: typeof grades) => {
	for (const { grade, stories } of list) {
		console.log(`${label} ${grade}: ${stories.length} stories`);
		for (const story of stories) {
			if (!Array.isArray(story.paragraphs)) continue;
			const text = story.paragraphs.join('\n\n');
			const kinds = (story.questions ?? [])
				.map((question) => (question.part ? `${question.kind} (${question.part})` : question.kind))
				.join(', ');
			const split = story.partTwoStarts;
			const parts =
				split === undefined
					? ''
					: ` (parts: ${countWords(story.paragraphs.slice(0, split).join(' '))} + ` +
						`${countWords(story.paragraphs.slice(split).join(' '))})`;
			console.log(
				`  ${story.id}: ${story.paragraphs.length} paragraphs, ${countWords(text)} words${parts}, ` +
					`reads at grade ${readability(text).toFixed(1)}; ${kinds}`
			);
		}
	}
};
report('Grade', grades);
report('Long stories, grade', longGrades);

for (const issue of issues) {
	const subject = issue.story ? `"${issue.story}"` : 'file';
	console.error(`Grade ${issue.grade} ${subject} [${issue.rule}]: ${issue.message}`);
}

if (issues.length > 0) {
	console.error(`\n${issues.length} problem${issues.length === 1 ? '' : 's'} found.`);
	process.exit(1);
}
console.log('\nAll reading checks passed.');
