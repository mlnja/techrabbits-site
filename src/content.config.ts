import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const meetups = defineCollection({
  // Каждый митап — папка src/content/meetups/<slug>/ с index.md и папкой photos/
  loader: glob({ pattern: '*/index.md', base: './src/content/meetups', generateId: ({ entry }) => entry.split('/')[0] }),
  schema: ({ image }) =>
    z.object({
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
            speaker: z.string(),
            role: z.string().optional(),
            slides: z.string().url().optional(),
            video: z.string().url().optional(),
          }),
        )
        .default([]),
      album: z.string().url().optional(), // ссылка на полный альбом (Google Photos и т.п.)
    }),
});

export const collections = { meetups };
