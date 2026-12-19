import { existsSync } from "node:fs";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { chromium, type Browser, type BrowserContext } from "playwright-core";
import { runApplication } from "./apply-browser";
import { applicationTarget } from "../../shared/opportunities/application";

vi.mock("server-only", () => ({}));

const posting = "11111111-1111-1111-1111-111111111111";
const lever = applicationTarget("https://jobs.lever.co/fixture/" + posting)!;
const greenhouse = applicationTarget("https://job-boards.greenhouse.io/fixture/jobs/1234567")!;
const ashby = applicationTarget("https://jobs.ashbyhq.com/fixture/" + posting)!;
const data = {
  fullName: "Test Student", email: "student@example.test", phone: "1234567890", location: "Test City",
  note: "Sample application", resume: new TextEncoder().encode("%PDF-1.4\nsynthetic"),
};
const sample = `<input name="name" required><input name="email" type="email" required>
  <input name="phone" type="tel"><input name="location"><textarea name="comments"></textarea>
  <input type="file" name="resume" required>`;
const form = (content = sample, attrs = 'method="post"') =>
  `<form ${attrs} enctype="multipart/form-data">${content}<button type="submit">Submit application</button></form>`;

it("does not open Chrome for a substituted target", async () => {
  const launch = vi.spyOn(chromium, "launch").mockRejectedValue(new Error("Unexpected launch"));
  try {
    expect(await runApplication({ ...lever, formUrl: ashby.formUrl }, data)).toBe("unavailable");
    expect(launch).not.toHaveBeenCalled();
  } finally {
    launch.mockRestore();
  }
});

const executablePath = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, process.env.CHROME_PATH, chromium.executablePath(),
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find(path => path && existsSync(path));

// All browser traffic is intercepted before opening a page, with offline mode
// as a second guard. No real employer page is ever loaded or submitted.
describe.skipIf(!executablePath)("local application browser", () => {
  let browser: Browser;
  let context: BrowserContext;
  let html: string;
  let reply: string;
  const requests: string[] = [];
  beforeAll(async () => {
    browser = await chromium.launch({ executablePath, headless: true });
  }, 30_000);
  afterAll(async () => { await browser?.close(); });
  beforeEach(async () => {
    html = form();
    reply = "<h1>Application submitted!</h1>";
    requests.length = 0;
    context = await browser.newContext({ offline: true, serviceWorkers: "block" });
    await context.route("**/*", async route => {
      const request = route.request();
      if (request.method() === "POST") requests.push(request.postData() ?? "");
      if (![lever, greenhouse, ashby].some(target => target.formUrl === request.url())) return route.abort();
      await route.fulfill({ contentType: "text/html", body: request.method() === "POST" ? reply : html });
    });
    vi.spyOn(chromium, "launch").mockResolvedValue({
      newContext: () => Promise.resolve(context), close: () => context.close(),
    } as Browser);
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await context.close();
  });

  it("submits reviewed fields once, requiring the employer receipt", async () => {
    expect(await runApplication(lever, data)).toBe("submitted");
    expect(requests).toHaveLength(1);
    for (const field of [data.email, data.fullName, data.phone, data.location, data.note, "Resume.pdf"]) {
      expect(requests[0]).toContain(field);
    }
  });
  it("hands off for a required question and leaves the answer blank", async () => {
    html = form(`<input id="first_name"><input id="last_name"><input id="email"><input type="file" id="resume">
      <input name="eligibility" required>`);
    expect(await runApplication(greenhouse, data)).toBe("manual");
    const page = context.pages()[0];
    expect(await page.locator("#first_name").inputValue()).toBe("Test");
    expect(await page.locator("#last_name").inputValue()).toBe("Student");
    expect(await page.locator("[name=eligibility]").inputValue()).toBe("");
    expect(requests).toHaveLength(0);
  });
  it("can prefill standard Ashby fields without accepting a consent question", async () => {
    html = form(`<input id="_systemfield_name"><input id="_systemfield_email"><input type="file" id="_systemfield_resume">
      <input type="checkbox" id="accept"> I agree to the terms`);
    expect(await runApplication(ashby, data)).toBe("manual");
    const page = context.pages()[0];
    expect(await page.locator("#_systemfield_email").inputValue()).toBe(data.email);
    expect(await page.locator("#accept").isChecked()).toBe(false);
    expect(requests).toHaveLength(0);
  });
  it("stops for CAPTCHA", async () => {
    html = form() + '<div class="h-captcha"></div>';
    expect(await runApplication(lever, data)).toBe("manual");
    expect(requests).toHaveLength(0);
  });
  it("closes the filled form without submitting when the handoff prompt is dismissed", async () => {
    html = form(sample + '<input required name="question">');
    expect(await runApplication(lever, data)).toBe("manual");
    const [, prompt] = context.pages();
    await Promise.all([context.waitForEvent("close", { timeout: 5000 }), prompt.close()]);
    expect(context.pages()).toHaveLength(0);
    expect(requests).toHaveLength(0);
  });
  it("blocks delayed writes until the applicant takes over in the separate tab", async () => {
    html = form(sample + '<input required name="question">');
    expect(await runApplication(lever, data)).toBe("manual");
    const [page, prompt] = context.pages();
    const write = () => page.evaluate(() => fetch(location.href, { method: "POST", body: "manual" })
      .then(response => response.ok).catch(() => false));
    expect(await write()).toBe(false);
    expect(requests).toHaveLength(0);
    await Promise.all([prompt.waitForEvent("close"), prompt.getByRole("button").click()]);
    expect(await write()).toBe(true);
    expect(requests).toHaveLength(1);
  });
  it.each([
    ["wrong encoding", form().replace('enctype="multipart/form-data"', "")],
    ["unnamed résumé", form().replace('name="resume"', 'id="resume"')],
    ["unnamed contact", form().replace('name="email"', 'id="email"')],
    ["disabled identity", form().replace('name="name"', 'name="name" disabled')],
    ["changed encoding", form().replace('type="submit"', 'type="submit" formenctype="text/plain"')],
  ])("leaves incomplete native data for review (%s)", async (_, content) => {
    html = content;
    expect(await runApplication(lever, data)).toBe("manual");
    expect(requests).toHaveLength(0);
  });
  it("blocks scripted submissions during autofill, including writes to other listings", async () => {
    html = form() + `<script>
      document.querySelector('[name=name]').oninput = () => {
        for (const url of [location.href, "/elsewhere", "https://wrong-board.example.test"]) {
          fetch(url, { method: "POST", body: "fixture" }).catch(() => {});
        }
      };
    </script>`;
    expect(await runApplication(lever, data)).toBe("unavailable");
    expect(context.pages()).toHaveLength(0);
    expect(requests).toHaveLength(0);
  });
  it.each(["form.elements.email.value = 'changed@example.test'", "form.insertAdjacentHTML('beforeend', '<input type=hidden name=consent value=true>')"])(
    "blocks form changes at the instant of submission (%s)", async change => {
      html = form() + `<script>const form = document.querySelector('form'); form.onsubmit = () => { ${change} };</script>`;
      expect(await runApplication(lever, data)).toBe("unavailable");
      expect(requests).toHaveLength(0);
    },
  );
  it("rejects extra answers appended by a formdata listener", async () => {
    html = form() + `<script>
      document.querySelector("form").addEventListener("formdata", e => e.formData.append("consent", "yes"));
    </script>`;
    expect(await runApplication(lever, data)).toBe("unavailable");
    expect(requests).toHaveLength(0);
  });
  it("does not allow a second scripted write alongside an approved submission", async () => {
    html = form() + `<script>
      document.querySelector('form').onsubmit = () => {
        fetch(location.href, {method:"POST", body:"extra", keepalive:true}).catch(() => {});
      };
    </script>`;
    expect(await runApplication(lever, data)).toBe("submitted");
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("Resume.pdf");
  });
  it("rejects another posting even at the correct host", async () => {
    html = form(sample, 'method="post" action="/another-employer/' + posting + '/apply"');
    expect(await runApplication(lever, data)).toBe("unavailable");
    expect(requests).toHaveLength(0);
  });
  it("never equates a receipt-like message with success if the form is still present", async () => {
    reply += form();
    expect(await runApplication(lever, data)).toBe("unknown");
    expect(requests).toHaveLength(1);
  });
});
