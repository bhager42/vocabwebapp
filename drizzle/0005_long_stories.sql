ALTER TABLE `reading_question` ADD `part` text;--> statement-breakpoint
ALTER TABLE `reading_story` ADD `long` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `reading_story` ADD `part_two_starts` integer;