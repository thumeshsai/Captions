import { test, expect } from "@playwright/test";

test.describe("Public dashboard", () => {
  test("loads dashboard and key sections", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(String(err)));
    page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text()); });

    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Drop a reel, get captions" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sample Reels" })).toBeVisible();
    await page.locator("#sample-editor").scrollIntoViewIfNeeded();
    await expect(page.getByRole("heading", { name: "Try the sample" })).toBeVisible();

    // sections exist
    await expect(page.locator("#dashboard-home")).toBeVisible();
    await expect(page.locator("#my-projects")).toBeVisible();
    await expect(page.locator("#sample-videos")).toBeVisible();
    await expect(page.locator("#sample-editor")).toBeVisible();

    // no horizontal overflow
    const overflow = await page.evaluate(() => {
      const el = document.documentElement;
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, diff: el.scrollWidth - el.clientWidth };
    });
    expect(overflow.diff).toBeLessThanOrEqual(2);

    // filter benign console noise
    const critical = consoleErrors.filter((t) => !/favicon|third-party|clerk-telemetry|Failed to load resource.*\.map/i.test(t));
    expect(critical, `Console/page errors: ${critical.join("\n")}`).toEqual([]);
  });

  test("theme toggle works", async ({ page }) => {
    await page.goto("/dashboard");
    const root = page.locator("html");
    const before = await root.getAttribute("data-theme");
    await page.getByRole("button", { name: /Switch to (light|dark) theme/ }).click();
    const after = await root.getAttribute("data-theme");
    expect(after).not.toBe(before);
  });

  test("sample editor switches languages without Sarvam calls", async ({ page }) => {
    const sarvamCalls: string[] = [];
    page.on("request", (req) => {
      if (req.url().includes("/api/transcribe") || req.url().includes("sarvam")) sarvamCalls.push(req.url());
    });
    await page.goto("/dashboard");
    await page.locator("#sample-editor").scrollIntoViewIfNeeded();
    await expect(page.getByRole("heading", { name: "Try the sample" })).toBeVisible();

    // click language options
    for (const label of ["English", "Mixed", "Tenglish (Roman)", "Native Telugu"]) {
      const btn = page.getByRole("radio", { name: label, exact: true });
      await expect(btn).toBeVisible();
      await btn.click();
      await expect(btn).toHaveAttribute("aria-checked", "true");
    }
    expect(sarvamCalls).toEqual([]);
  });

  test("signed-out restricted actions show auth prompt", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Drop Files" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText(/Sign in to upload/i)).toBeVisible();
    await page.getByRole("button", { name: /close|cancel/i }).first().click().catch(() => {});

    await page.locator("#sample-editor").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Try in editor" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText(/Sign in to open the editor/i)).toBeVisible();
  });
});

test.describe("Auth and protection", () => {
  test("sign-in page renders", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { name: /sign in to your studio/i })).toBeVisible();
  });

  test("sign-up page renders", async ({ page }) => {
    await page.goto("/sign-up");
    await expect(page.getByRole("heading", { name: /create your account/i })).toBeVisible();
  });

  test("protected editor redirects to sign-in", async ({ page }) => {
    await page.goto("/editor");
    await expect(page).toHaveURL(/\/sign-in/);
    expect(page.url()).toContain("redirect_url");
  });

  test("unauthenticated API transcribe returns JSON 401", async ({ request }) => {
    const res = await request.post("/api/transcribe");
    expect(res.status()).toBe(401);
    const contentType = res.headers()["content-type"] ?? "";
    expect(contentType).toContain("application/json");
    const body = await res.json();
    expect(body.code).toBe("AUTH_REQUIRED");
  });

  test("unauthenticated API projects returns JSON 401", async ({ request }) => {
    const res = await request.get("/api/projects");
    expect(res.status()).toBe(401);
    const contentType = res.headers()["content-type"] ?? "";
    expect(contentType).toContain("application/json");
    const body = await res.json();
    expect(body.code).toBe("AUTH_REQUIRED");
  });
});

test.describe("Responsive", () => {
  for (const vp of [
    { name: "mobile", width: 390, height: 844 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "desktop", width: 1440, height: 900 },
  ]) {
    test(`no horizontal overflow on ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/dashboard");
      const overflow = await page.evaluate(() => {
        const el = document.documentElement;
        return el.scrollWidth - el.clientWidth;
      });
      expect(overflow).toBeLessThanOrEqual(2);
    });
  }
});
