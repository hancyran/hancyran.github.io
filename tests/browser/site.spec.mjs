import { expect, test } from "@playwright/test";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const axeSource = await readFile(require.resolve("axe-core/axe.min.js"), "utf8");
const widths = [390, 768, 1440];
const legacyPaths = [
  "/jekyll/update/2021/07/25/rpnet.html/",
  "/jekyll/update/2022/01/28/pointmlp.html/",
  "/jekyll/update/2022/03/28/repsurf.html/",
  "/jekyll/update/2023/02/28/geomae.html/",
  "/jekyll/update/2024/04/02/lidm.html/",
];
const publicationPath = "/publications/learning-inner-group-relations-on-point-clouds/";

async function assertPageHealth(page, targetPath, width) {
  const response = await page.goto(targetPath, { waitUntil: "networkidle" });
  expect(response?.status(), `${targetPath} at ${width}px`).toBe(200);
  await expect(page.locator("main")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${targetPath} at ${width}px has horizontal overflow`).toBeLessThanOrEqual(1);
  await page.addScriptTag({ content: axeSource });
  const serious = await page.evaluate(async () => {
    const result = await globalThis.axe.run(document, { resultTypes: ["violations"] });
    return result.violations.filter((item) => item.impact === "serious" || item.impact === "critical")
      .map((item) => item.id);
  });
  expect(serious, `${targetPath} at ${width}px has serious/critical axe violations`).toEqual([]);
}

for (const width of widths) {
  test.describe(`${width}px integration`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("homepage is responsive, accessible, keyboard-safe and visually renderable", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await assertPageHealth(page, "/", width);
      await expect(page.locator("#publications")).toBeVisible();
      await expect(page.locator("#projects")).toHaveCount(0);
      await expect(page.locator("main img").first()).toHaveAttribute("alt", /\S/);
      await page.keyboard.press("Tab");
      await expect(page.locator(".skip-link")).toBeFocused();
      const reduced = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
      expect(reduced).toBe(true);
      const png = await page.screenshot({ fullPage: true, animations: "disabled" });
      expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    });

    test("owned publication detail has canonical metadata and healthy media", async ({ page }) => {
      await assertPageHealth(page, publicationPath, width);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${publicationPath}$`));
      await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
      for (const image of await page.locator("main img").all()) {
        await expect(image).toHaveAttribute("alt", /\S/);
        expect(await image.evaluate((element) => element.complete && element.naturalWidth > 0)).toBe(true);
      }
    });

    test("all five legacy publication paths remain valid", async ({ page }) => {
      for (const targetPath of legacyPaths) {
        await assertPageHealth(page, targetPath, width);
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/publications\//);
      }
    });
  });
}
