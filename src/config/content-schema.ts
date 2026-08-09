import { z } from "astro/zod";

const nonBlank = z.string().trim().min(1);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be a lowercase kebab-case slug");

export function isRealDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

const calendarDate = z.string().refine(isRealDate, "must be a real YYYY-MM-DD date");
const webUrl = z.string().url().refine((value) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}, "must use http or https");

export function isSafePublicPath(value: string): boolean {
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return false;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return false;
  }
  if (decoded.includes("\\") || /[\0-\x1f\x7f]/.test(decoded) || decoded.includes("//")) return false;
  return decoded.split("/").every((segment) => segment !== "." && segment !== "..");
}

const publicPath = z.string().refine(isSafePublicPath, "must be a safe site-root-relative path");
const publicMediaPath = publicPath.refine(
  (value) => /^\/(?:assets|media)\//.test(value) && !/[?#]/.test(value),
  "must point below /assets or /media",
);

export const authorSchema = z.object({ name: nonBlank, self: z.boolean(), url: webUrl.optional() }).strict();
export const mediaSchema = z.object({
  type: z.enum(["image", "video"]),
  src: publicMediaPath,
  alt: nonBlank,
  poster: publicMediaPath.optional(),
  caption: nonBlank.optional(),
}).strict().superRefine((media, context) => {
  if (media.type === "image" && media.poster !== undefined) {
    context.addIssue({ code: "custom", message: "poster is only valid for video media", path: ["poster"] });
  }
});

export const linkSchema = z.object({ label: nonBlank, url: webUrl }).strict();
const commonFields = {
  slug,
  title: nonBlank,
  order: z.number().int().nonnegative(),
  featured: z.boolean(),
  date: calendarDate.optional(),
  links: z.array(linkSchema).default([]),
  media: z.array(mediaSchema).default([]),
};
const recordSchema = <Fields extends Record<string, z.ZodTypeAny>>(fields: Fields) => z.object({ ...commonFields, ...fields }).strict();

export const collectionSchemas = {
  profile: recordSchema({ name: nonBlank, tagline: nonBlank, summary: nonBlank }),
  projects: recordSchema({ summary: nonBlank, authors: z.array(authorSchema).min(1) }),
  publications: recordSchema({ venue: nonBlank, authors: z.array(authorSchema).min(1), abstract: nonBlank.optional() }),
  education: recordSchema({ institution: nonBlank, qualification: nonBlank, endDate: calendarDate.optional() }),
  experience: recordSchema({ organization: nonBlank, role: nonBlank, endDate: calendarDate.optional() }),
  awards: recordSchema({ issuer: nonBlank }),
  teaching: recordSchema({ organization: nonBlank, role: nonBlank }),
  services: recordSchema({ organization: nonBlank, role: nonBlank }),
  talks: recordSchema({ event: nonBlank, location: nonBlank.optional() }),
  qualifications: recordSchema({ issuer: nonBlank, result: nonBlank }),
} as const;

export type CollectionName = keyof typeof collectionSchemas;

export const collectionNames = Object.freeze(Object.keys(collectionSchemas) as CollectionName[]);

const siteLinkSchema = z.object({ label: nonBlank, url: webUrl }).strict();
const navigationSchema = z.object({ label: nonBlank, href: publicPath }).strict();
export const siteConfigSchema = z.object({
  name: nonBlank,
  tagline: nonBlank,
  description: nonBlank,
  canonicalUrl: webUrl,
  email: z.string().email(),
  links: z.array(siteLinkSchema),
  navigation: z.array(navigationSchema),
  sectionOrder: z.array(z.enum([
    "projects", "publications", "education", "experience", "awards",
    "teaching", "services", "talks", "qualifications",
  ])).refine((items) => new Set(items).size === items.length, "section order contains duplicates"),
}).strict();

export const themeConfigSchema = z.object({
  colors: z.object({ background: nonBlank, foreground: nonBlank, accent: nonBlank, notation: nonBlank }).strict(),
  typography: z.object({ baseSize: z.number().positive(), lineHeight: z.number().positive() }).strict(),
  layout: z.object({ maxWidth: z.number().int().positive(), profileColumn: z.number().int().positive() }).strict(),
  spacing: z.object({ section: z.number().int().nonnegative(), item: z.number().int().nonnegative() }).strict(),
  breakpoints: z.object({ wide: z.number().int().positive() }).strict(),
  media: z.object({ aspectRatio: z.string().regex(/^\d+\/\d+$/) }).strict(),
}).strict();
