import YAML from "yaml";
import { siteConfigSchema, themeConfigSchema } from "../config/content-schema";
import siteConfigSource from "../config/site.yaml?raw";
import themeConfigSource from "../config/theme.yaml?raw";

export const siteConfig = siteConfigSchema.parse(YAML.parse(siteConfigSource));
export const themeConfig = themeConfigSchema.parse(YAML.parse(themeConfigSource));

export function absoluteUrl(path = "/"): string {
  return new URL(path, siteConfig.canonicalUrl).toString();
}
