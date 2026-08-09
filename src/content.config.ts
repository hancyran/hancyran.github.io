import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { collectionNames, collectionSchemas } from "./config/content-schema";

export const collections = Object.fromEntries(
  collectionNames.map((name) => [
    name,
    defineCollection({
      loader: glob({ base: `./src/content/${name}`, pattern: "**/*.{md,mdx,yaml,yml,json}" }),
      schema: collectionSchemas[name],
    }),
  ]),
);
