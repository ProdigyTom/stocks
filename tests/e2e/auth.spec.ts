import { test, expect } from "@playwright/test";

// These tests run WITHOUT the stored auth state
test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Authentication", () => {
  test("redirects unauthenticated users to /login", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
  });

  test("redirects unauthenticated users from /search to /login", async ({ page }) => {
    await page.goto("/search");
    await expect(page).toHaveURL(/\/login/);
  });

  test("redirects unauthenticated users from /transactions to /login", async ({ page }) => {
    await page.goto("/transactions");
    await expect(page).toHaveURL(/\/login/);
  });

  test("shows login page with Google sign-in button", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("PaperTrade")).toBeVisible();
    await expect(page.getByText("Continue with Google")).toBeVisible();
  });

  test("redirects authenticated users away from /login", async ({ page }) => {
    // Sign in first via test credentials
    const csrfRes = await page.request.get("/api/auth/csrf");
    const { csrfToken } = await csrfRes.json();
    await page.request.post("/api/auth/signin/test-credentials", {
      form: { csrfToken, id: "test-user-id", email: "test@papertrade.dev", name: "Test User" },
    });

    await page.goto("/login");
    await expect(page).toHaveURL("/");
  });
});
