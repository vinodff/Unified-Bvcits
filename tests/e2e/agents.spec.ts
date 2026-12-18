import { expect, test, type Page } from "@playwright/test";

async function openAgent(page: Page, agent: string) {
  await page.goto("/dashboard");
  await expect(page.getByText("First time here?")).toBeVisible();
  await page.locator(`button[data-agent="${agent}"]`).click();
  return page.getByRole("dialog");
}

test("HOD edits and approves the staff draft before portal release, preserving both versions", async ({ page }) => {
  const panel = await openAgent(page, "circulars");
  await panel.getByLabel("Subject").fill("Mock interviews");
  await panel.getByLabel("Details for students").fill("Meet in Room A.");
  await panel.getByRole("button", { name: "Draft for HOD review" }).click();
  const draft = panel.getByLabel("Circular text");
  await expect(draft).toHaveValue(/Mock interviews[\s\S]*Room A/);
  await expect(panel.getByRole("button", { name: "Publish now" })).toHaveCount(0);
  await draft.fill((await draft.inputValue()).replace("Room A", "Room B"));
  await panel.getByRole("button", { name: "Approve", exact: true }).click();
  await panel.getByRole("button", { name: "Publish now" }).click();
  await expect(panel.getByRole("heading", { name: "Published to the demo portal" })).toBeVisible();
  await openAgent(page, "circulars");
  await expect(panel.getByText(/Meet in Room B/).first()).toBeVisible();
  await panel.getByText(/Activity history/).click();
  const events = panel.getByRole("listitem");
  await expect(events).toContainText(["Staff · Drafted", "HOD · Edited", "HOD · Approved", "HOD · Published"]);
  await expect(panel.locator("time[datetime]")).toHaveCount(4);
  await events.first().getByText("Circular text").click();
  await expect(events.first()).toContainText("Meet in Room A.");
});

test("opportunity match carries both the chosen job and the second student's résumé into scoring", async ({ page }) => {
  const panel = await openAgent(page, "opportunities");
  const find = panel.getByRole("button", { name: "Find my top 5" });
  const matches = panel.getByRole("listitem");
  await find.click();
  await expect(matches).toHaveCount(5);
  await expect(matches.first()).toContainText("React");
  await panel.getByLabel("Sample student").selectOption({ label: "Kiran · ECE" });
  await find.click();
  await expect(matches).toHaveCount(5);
  const job = matches.filter({ hasText: "Firmware internship" });
  await expect(job.getByRole("link", { name: /3-day reminder/ })).toHaveAttribute("href", /TRIGGER%3A-P3D/);
  await job.getByRole("button", { name: /Check resume fit/ }).click();
  await expect(panel.getByLabel(/Résumé text/)).toHaveValue(/^KIRAN\s/);
  await expect(panel.getByLabel("Target job description")).toHaveValue(/Firmware internship.*IoT/);
  await panel.getByRole("button", { name: "Score résumé" }).click();
  await expect(panel.getByRole("progressbar", { name: "Résumé score" })).toHaveAttribute("max", "100");
  await expect(panel.getByRole("listitem")).toHaveCount(3);
});

test("placement practice gives feedback for each answer and a final score", async ({ page }) => {
  const panel = await openAgent(page, "exams");
  await panel.getByRole("button", { name: "Start practice" }).click();
  const practice = panel.getByRole("region", { name: "Start practice" });
  for (let i = 1; i <= 3; i++) {
    await expect(practice).toContainText(`${i} / 3`);
    await practice.getByRole("button", { name: /^A\s/ }).click();
    await expect(practice.getByRole("status")).toContainText(i === 1 ? "36" : "Correct");
    if (i < 3) await practice.getByRole("button", { name: /Next question/ }).click();
  }
  await expect(practice.getByRole("status")).toContainText(/Practice score 2 \/ 3/);
});

test("blog preview builds an expandable brief from the writer's own topic", async ({ page }) => {
  const panel = await openAgent(page, "blog");
  const topic = "Preparing for a campus coding round";
  await panel.getByLabel("Article topic").fill(topic);
  await panel.getByRole("button", { name: "Create outline" }).click();
  const outline = panel.getByRole("region", { name: "Create outline" });
  await outline.getByText(/Why this matters right now/).click();
  await expect(outline.locator("details[open]")).toContainText(topic);
  await expect(outline.getByRole("link")).toHaveCount(2);
});

test("campaign preview plans three channels from a campus event", async ({ page }) => {
  const panel = await openAgent(page, "marketing");
  await panel.getByRole("button", { name: "Plan campaign" }).click();
  const plan = panel.getByRole("region", { name: "Plan campaign" });
  await expect(plan).toContainText("Build your first robot");
  for (const channel of ["LinkedIn", "Instagram", "WhatsApp"]) {
    await expect(plan.getByText(channel, { exact: true })).toBeVisible();
  }
});

test("campus assistant answers English and Telugu questions with campus sources", async ({ page }) => {
  const panel = await openAgent(page, "assistant");
  await panel.getByRole("button", { name: "MBA fees" }).click();
  await expect(panel.getByRole("link", { name: "Admissions page" })).toHaveAttribute("href", "/admissions");
  await expect(panel).toContainText("₹35,000");
  await panel.getByRole("button", { name: "తెలుగు" }).click();
  await panel.getByLabel("మీ ప్రశ్న").fill("పరీక్ష ఫలితాలు");
  await panel.getByRole("button", { name: "అడగండి" }).click();
  await expect(panel.getByRole("link", { name: "పరీక్ష ఫలితాలు" })).toBeVisible();
  await expect(panel).toContainText("హాల్ టికెట్");
});
