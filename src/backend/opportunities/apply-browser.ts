import "server-only";
import { chromium, type Browser, type Locator, type Page, type Request } from "playwright-core";
import { applicationTarget, type ApplicationInput, type ApplicationTarget } from "../../shared/opportunities/application";

type Outcome = "submitted" | "manual" | "unknown" | "unavailable";
const MANUAL_WINDOW_MS = 15 * 60_000;
const challenge = [
  '[data-sitekey]', '[name*="captcha" i]', 'iframe[src*="captcha" i]',
  'iframe[src*="challenges.cloudflare.com"]', '[class*="captcha" i]', '[class*="turnstile" i]',
  'input[type="password"]', '[role="dialog"]:visible',
].join(",");

// Use known hosted-board field IDs only. Never derive answers from arbitrary
// employer prompts, demographics, work authorization or terms of service.
const fields = {
  fullName: 'input:is([name="name"],#name,#_systemfield_name,[autocomplete="name"])',
  first: 'input:is(#first_name,[name="first_name"],[autocomplete="given-name"])',
  last: 'input:is(#last_name,[name="last_name"],[autocomplete="family-name"])',
  email: 'input:is(#email,[name="email"],#_systemfield_email)',
  phone: 'input:is(#phone,[name="phone"],#_systemfield_phone)',
  location: 'input:is(#location,[name="location"],#_systemfield_location)',
  note: 'textarea:is(#cover_letter_text,[name="comments"],[name="cover_letter"],#_systemfield_coverletter)',
  resume: 'input[type="file"]:is(#resume,[name="resume"],#_systemfield_resume)',
};

function onPosting(url: string, target: ApplicationTarget) {
  return url === target.formUrl || url === target.url;
}

function receiptUrl(url: string, target: ApplicationTarget) {
  return onPosting(url, target) || onPosting(url.replace(/\/(?:thanks|thank-you|confirmation|success)\/?$/, ""), target);
}

async function safeForm(form: Locator, target: ApplicationTarget) {
  return form.evaluate((element, allowed) => {
    const root = element as HTMLFormElement;
    return allowed.includes(location.href) && allowed.includes(root.action) &&
      (!root.target || root.target === "_self") &&
      !root.querySelector("[formaction],[formmethod],[formtarget],[form]") &&
      Array.from(root.elements).every(control => root.contains(control));
  }, [target.url, target.formUrl]);
}

function answers(data: ApplicationInput) {
  const names = data.fullName.split(/\s+/);
  return {
    fullName: data.fullName, email: data.email, phone: data.phone,
    location: data.location, note: data.note,
    first: names.length === 2 ? names[0] : "", last: names.length === 2 ? names[1] : "",
  };
}

async function prefill(form: Locator, target: ApplicationTarget, data: ApplicationInput) {
  const values = answers(data);
  for (const name of Object.keys(values) as (keyof typeof values)[]) {
    const control = form.locator(fields[name]);
    if (!values[name] || await control.count() !== 1 || !await control.isVisible() || !await control.isEditable()) continue;
    if (!await safeForm(form, target)) return false;
    if (!await control.inputValue()) await control.fill(values[name]);
  }
  const file = form.locator(fields.resume);
  if (await file.count() !== 1 || !await file.isEnabled() || await file.inputValue() || !await safeForm(form, target)) return false;
  await file.setInputFiles({ name: "Resume.pdf", mimeType: "application/pdf", buffer: Buffer.from(data.resume) });
  return true;
}

// A native POST with just the reviewed fields can be sent once. Custom JS
// workflows, nonstandard inputs and consent questions belong to the student.
async function ready(form: Locator, target: ApplicationTarget, data: ApplicationInput) {
  if (!await safeForm(form, target)) return null;
  return form.evaluate((element, expected) => {
    const root = element as HTMLFormElement;
    if (root.method !== "post" || root.enctype !== "multipart/form-data" || !root.checkValidity() || root.querySelector(
      'select,[contenteditable],[role="combobox"],[role="checkbox"],[role="radio"],[aria-invalid="true"],[aria-busy="true"],[formnovalidate],[formenctype]'
    ) || /\b(?:I agree|consent|I certify|I acknowledge|by (?:submitting|applying|clicking)|terms (?:of|and)|privacy policy)\b/i.test(root.innerText)) return null;
    // Resume parsers can replace contact fields or the entire form after upload.
    // Only trust the current controls, never a prior successful fill operation.
    const present = new Set<string>();
    const entries: { key: string; value: string | null }[] = [];
    const names = new Set<string>();
    let attached = false;
    for (const field of root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input,textarea")) {
      if (field.type === "hidden") {
        if (!field.name || field.matches(":disabled")) continue;
        if (!/^(?:csrf(?:_token)?|_csrf|authenticity_token|utf8)$/i.test(field.name) || names.has(field.name)) return null;
        names.add(field.name);
        entries.push({ key: field.name, value: field.value });
        continue;
      }
      if (field.type === "submit") continue;
      if (!field.name.trim() || field.matches(":disabled") || names.has(field.name)) return null;
      names.add(field.name);
      if (field instanceof HTMLInputElement && field.matches(expected.fields.resume)) {
        if (attached || field.files?.length !== 1 || field.files[0].size !== expected.size ||
            field.files[0].name !== "Resume.pdf") return null;
        attached = true;
        entries.push({ key: field.name, value: null });
        continue;
      }
      const keys = Object.keys(expected.values) as (keyof typeof expected.values)[];
      const matches = keys.filter(key => field.matches(expected.fields[key]));
      const name = matches[0];
      if (matches.length !== 1 || present.has(name) || !field.getClientRects().length ||
          field.value !== expected.values[name] ||
          (!field.value && field.getAttribute("aria-required") === "true")) return null;
      entries.push({ key: field.name, value: expected.values[name] });
      if (field.value) present.add(name);
    }
    const identified = present.has("fullName") || (present.has("first") && present.has("last"));
    if (!attached || !present.has("email") || !identified) return null;
    return { action: root.action, entries };
  }, { fields, size: data.resume.byteLength, values: answers(data) });
}

const confirmation = /^(?:thank you for applying|thank you for your application|application (?:submitted|received)|your application has been (?:submitted|received))(?:[!.]|$)/i;

type ReviewedForm = NonNullable<Awaited<ReturnType<typeof ready>>>;

// A submit listener can replace an answer after form validation. Check the
// serialized request before Chrome can send it, including the PDF contents.
async function reviewedBody(request: Request, form: ReviewedForm, resume: Uint8Array) {
  const buffer = request.postDataBuffer();
  if (!buffer || buffer.length > resume.length + 64_000) return false;
  try {
    const actual = await new Response(new Uint8Array(buffer), {
      headers: { "Content-Type": request.headers()["content-type"] },
    }).formData();
    if (Array.from(actual.keys()).length !== form.entries.length) return false;
    for (const { key, value } of form.entries) {
      if (actual.getAll(key).length !== 1) return false;
      const sent = actual.get(key);
      if (value === null) {
        if (!(sent instanceof File) || sent.name !== "Resume.pdf" || sent.type !== "application/pdf" ||
            !Buffer.from(await sent.arrayBuffer()).equals(resume)) return false;
      } else if (typeof sent !== "string" || sent.replaceAll("\r\n", "\n") !== value.replaceAll("\r\n", "\n")) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

// Arm one navigation immediately before the click. Any non-native upload,
// duplicate request or cross-posting write stays blocked during automation.
async function guardRequests(page: Page, target: ApplicationTarget, resume: Uint8Array) {
  const state = { manual: false, blocked: false, form: null as ReviewedForm | null, sent: null as Request | null };
  const context = page.context();
  await context.routeWebSocket("**/*", socket => {
    if (state.manual) socket.connectToServer();
    else void socket.close();
  });
  await context.route("**/*", async route => {
    const request = route.request();
    if (state.manual) return route.fallback();
    const main = request.isNavigationRequest() && request.frame() === page.mainFrame();
    if (request.method() === "GET" || request.method() === "HEAD") {
      if (main && !receiptUrl(request.url(), target)) return route.abort();
      return route.fallback();
    }
    const reviewed = state.form;
    if (state.sent || !reviewed || !main || request.method() !== "POST" || request.url() !== reviewed.action ||
        !onPosting(request.url(), target) || !/^multipart\/form-data;\s*boundary=/i.test(request.headers()["content-type"] ?? "")) {
      state.blocked = true;
      return route.abort();
    }
    state.form = null;
    if (!await reviewedBody(request, reviewed, resume)) {
      state.blocked = true;
      return route.abort();
    }
    state.sent = request;
    return route.fallback();
  });
  return state;
}

async function fillAndSubmit(page: Page, target: ApplicationTarget, data: ApplicationInput,
  gate: Awaited<ReturnType<typeof guardRequests>>): Promise<Outcome> {
  let attempted = false;
  let accepted = false;
  try {
    const response = await page.goto(target.formUrl, { waitUntil: "domcontentloaded", timeout: 20_000 });
    if (!response?.ok() || !onPosting(page.url(), target)) return "unavailable";
    const form = page.locator("form").filter({ has: page.locator(fields.email) }).filter({ has: page.locator(fields.resume) });
    await form.waitFor({ state: "visible", timeout: 8_000 });
    if (!await safeForm(form, target)) return "unavailable";
    if (await page.locator('input[type="password"]').count()) return "manual";
    if (!await prefill(form, target, data)) return "manual";
    const submit = form.getByRole("button", { name: /^submit(?: application| my application)?$/i });
    if (await submit.count() !== 1 || !await submit.isVisible() || !await submit.isEnabled() ||
        !await submit.evaluate(node => (node as HTMLButtonElement).type === "submit") ||
        await page.locator(challenge).count() ||
        await page.getByText(confirmation).count()) return "manual";
    page.on("response", result => {
      if (result.request() === gate.sent && result.status() >= 200 && result.status() < 400) accepted = true;
    });
    // Never retry a click. A lost navigation or unclear response is not proof
    // of failure and must never lead to another automatic application.
    const action = await ready(form, target, data);
    if (!action || gate.blocked) return "manual";
    gate.form = action;
    attempted = true;
    try {
      await submit.click({ timeout: 4_000 });
    } finally {
      gate.form = null;
    }
    if (gate.blocked && !gate.sent) return "manual";
    await page.getByText(confirmation).first().waitFor({ state: "visible", timeout: 12_000 });
    if (accepted && receiptUrl(page.url(), target) && !await form.isVisible()) return "submitted";
    return "unknown";
  } catch {
    if (attempted) return "unknown";
    return !page.isClosed() && onPosting(page.url(), target) ? "manual" : "unavailable";
  }
}

// Keep the employer's scripts under the same restrictions until the applicant
// takes over. Use a separate local tab so the listing cannot accept for them.
async function offerHandoff(page: Page, gate: Awaited<ReturnType<typeof guardRequests>>) {
  const prompt = await page.context().newPage();
  prompt.once("close", () => {
    if (!gate.manual && !page.isClosed()) void page.close().catch(() => undefined);
  });
  await prompt.setContent(`<!doctype html><html lang="en"><title>Finish your application · CampusBridge</title>
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <body style="background:#faf8f2;color:#18181b;font:16px/1.55 system-ui">
      <main style="margin:12vh auto;padding:2rem;max-width:31rem;border:1px solid #e5e2d9;border-radius:1rem;background:white">
        <strong>CampusBridge</strong><h1 style="font-size:1.6rem">Finish your application</h1>
        <p>The employer needs your input. Review the form and complete any remaining steps yourself.
        The site can process your answers once you continue.</p>
        <p>This window closes in 15 minutes. Close it now to cancel.</p>
        <button style="background:#f5b800;padding:.85rem 1rem;border:0;border-radius:.7rem;font:inherit;font-weight:700;cursor:pointer">Continue to employer form</button>
      </main></body></html>`);
  await prompt.bringToFront();
  void prompt.evaluate(() => new Promise<void>(resolve => {
    document.querySelector("button")?.addEventListener("click", event => {
      if (event.isTrusted) resolve();
    });
  })).then(async () => {
    if (prompt.url() !== "about:blank" || page.isClosed()) return;
    gate.manual = true;
    await prompt.close();
    await page.bringToFront();
  }).catch(() => undefined); // Closed by the student or the expiry timer.
}

/** Only invoked on the applicant's local machine after per-listing approval. */
export async function runApplication(target: ApplicationTarget, data: ApplicationInput): Promise<Outcome> {
  const parsed = applicationTarget(target.url);
  if (!parsed || parsed.formUrl !== target.formUrl || parsed.company !== target.company ||
      parsed.postingId !== target.postingId || parsed.provider !== target.provider) return "unavailable";
  let browser: Browser | undefined;
  const close = () => browser?.close().catch(() => undefined);
  try {
    browser = await chromium.launch({ channel: "chrome", headless: false, chromiumSandbox: true });
    const context = await browser.newContext({ acceptDownloads: false, serviceWorkers: "block" });
    const page = await context.newPage();
    page.setDefaultTimeout(3_000);
    const gate = await guardRequests(page, parsed, data.resume);
    page.on("popup", popup => { if (!gate.manual) void popup.close().catch(() => undefined); });
    const outcome = await fillAndSubmit(page, parsed, data, gate);
    if (gate.blocked && !gate.sent) {
      // Do not re-enable a script that may retry an unapproved POST.
      await close();
      return "unavailable";
    }
    if ((outcome === "manual" || outcome === "unknown") && !page.isClosed()) {
      const timer = setTimeout(close, MANUAL_WINDOW_MS);
      timer.unref();
      page.once("close", () => { clearTimeout(timer); void close(); });
      if (outcome === "manual" && !gate.sent) await offerHandoff(page, gate);
      return outcome;
    }
    await close();
    return outcome;
  } catch {
    await close();
    return "unavailable";
  }
}
