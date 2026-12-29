import { defineCollection } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';
import { EVENT_TYPES } from './config';

const events = defineCollection({
  // Каждое событие — папка src/content/events/<slug>/ с index.md и папкой photos/
  loader: glob({ pattern: '*/index.md', base: './src/content/events', generateId: ({ entry }) => entry.split('/')[0] }),
  schema: ({ image }) =>
    z.object({
      type: z.enum(EVENT_TYPES.map((t) => t.key) as [string, ...string[]]).default('meetup'),
      title: z.string(),
      date: z.coerce.date(),
      city: z.string(),
      venue: z.string().optional(),
      attendees: z.number().optional(),
      cover: image().optional(),
      summary: z.string().optional(),
      talks: z
        .array(
          z.object({
            title: z.string(),
            speaker: z.string().optional(), // id из people.yaml или просто имя
            speakers: z.array(z.string()).optional(), // если докладчиков несколько
            note: z.string().optional(),
            slides: z.string().url().optional(),
            video: z.string().url().optional(),
          }),
        )
        .default([]),
      album: z.string().url().optional(), // ссылка на полный альбом (Google Photos и т.п.)
    }),
});

const people = defineCollection({
  loader: file('src/content/people/people.yaml'),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      role: z.string().optional(),
      company: z.string().optional(),
      photo: image().optional(),
      org: z.boolean().default(false),
      speaker: z.boolean().default(false), // показывать в докладчиках даже без доклада в событиях
      telegram: z.string().url().optional(),
      linkedin: z.string().url().optional(),
    }),
});

export const collections = { events, people };
