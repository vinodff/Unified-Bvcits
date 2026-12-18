import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function checkAccessibility(page: Page) {
  const result = await new AxeBuilder({page}).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const issues = result.violations.filter(v => v.impact === "critical" || v.impact === "serious");
  expect(issues.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
}

test("landing keeps primary actions visible in all languages and opens every agent", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#agents [data-agent]")).toHaveCount(7);
  await checkAccessibility(page);
  for (const lang of ["en", "te", "hi"]) {
    await page.locator("header select").selectOption(lang);
    await expect(page.locator("main > div")).toHaveAttribute("lang", lang);
    for (const width of [320, 360, 768, 980, 1150, 1280, 1440]) {
      await page.setViewportSize({width, height: 900});
      await page.evaluate(() => document.fonts.ready);
      const result = await page.locator("section:first-of-type").first().evaluate(section => {
        const controls = Array.from(section.querySelectorAll("a"), a => a.getBoundingClientRect())
          .filter(rect => rect.width > 0);
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          overlap: controls.some((a, i) => controls.slice(i + 1).some(b =>
            a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y)),
        };
      });
      expect(result, lang + " " + width).toEqual({overflow:false, overlap:false});
    }
  }
  await page.locator("header select").selectOption("en");
  await page.getByRole("link", {name:"Open dashboard"}).click();
  await expect(page.getByRole("heading", {name:"Agent dashboard"})).toBeVisible();
  await checkAccessibility(page);
  const buttons = page.locator("button[data-agent]");
  await expect(buttons).toHaveCount(7);
  for (const button of await buttons.all()) {
    await button.focus();
    await page.keyboard.press("Enter");
    const modal = page.getByRole("dialog");
    await expect(modal).toBeVisible();
    await expect(modal.locator("form")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(modal).toHaveCount(0);
    await expect(button).toBeFocused();
  }
});

test("build, reopen, run, edit and delete a local agent at phone width", async ({page}) => {
  await page.setViewportSize({width:360, height:780});
  await page.goto("/dashboard");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", {name:"Build an agent"}).click();
  await expect(dialog).toBeVisible();
  await checkAccessibility(page);
  await dialog.getByLabel("Agent name").fill("Admission helper");
  await dialog.getByLabel("Workflow template").selectOption("assistant");
  await dialog.locator("textarea").fill("How do I apply for admission?");
  await dialog.getByRole("button", {name:"Save agent"}).click();
  const saved = page.getByRole("button", {name:/Admission helper Campus Assistant/});
  await expect(saved).toBeVisible();
  await page.reload();
  await saved.click();
  await expect(dialog.getByRole("textbox")).toHaveValue("How do I apply for admission?");
  await dialog.getByRole("button", {name:"Send question"}).click();
  await expect(dialog.locator('a[href="/admissions"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", {name:"Edit agent"}).click();
  await dialog.getByLabel("Agent name").fill("Admissions desk");
  await dialog.getByRole("button", {name:"Save agent"}).click();
  await page.getByRole("button", {name:"Delete agent Admissions desk"}).click();
  await dialog.getByRole("button", {name:"Delete agent"}).click();
  await expect(page.getByText("My agents")).toHaveCount(0);
  await expect(page.locator("button[data-agent]")).toHaveCount(7);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("the demo exposes no private account details or privileged forms", async ({ page }) => {
  await page.goto("/dashboard/services");
  await expect(page).toHaveURL(/\/login\?next=/);
  const bad = await page.request.post("/api/assistant", {data: "null"});
  expect(bad.status()).toBe(400);
  const start = Date.now();
  const result = await page.request.post("/api/assistant", {data: {
    query: "MBA fees", groundedOnly: true, context: {lastDeptKey: "constructor"},
  }});
  expect(result.status()).toBe(200);
  expect(await result.json()).toMatchObject({topic: "fees", source:"grounded"});
  expect(Date.now() - start).toBeLessThan(5000);
});

test("direct links keep user input and clear the agent query on close", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", error => errors.push(error));
  await page.goto("/dashboard?agent=blog");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Article topic").fill("Starting a campus robotics club");
  await dialog.getByRole("button", {name:"Create outline"}).click();
  await expect(dialog.getByRole("region")).toContainText("Starting a campus robotics club");
  await dialog.getByRole("button", {name:"Close"}).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.reload();
  await expect(page.getByText("First time here?")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the original portal still has a usable tablet menu with reduced motion", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", error => errors.push(error));
  await page.setViewportSize({width:1100, height:800});
  await page.goto("/campus");
  await expect(page.locator("h1").first()).toBeVisible();
  const menu = page.getByRole("button", {name:"Open menu"});
  await expect(async () => {
    if (!await page.getByRole("button", {name:"Close menu"}).isVisible()) await menu.click();
    await expect(page.getByRole("button", {name:"Close menu"})).toBeVisible({timeout:1000});
  }).toPass({timeout:15000});
  await page.getByRole("button", {name:"Portals", exact:true}).click();
  await expect(page.getByRole("navigation").getByRole("link", {name:"Students", exact:true}).first()).toBeVisible();
  expect(errors).toEqual([]);
});
