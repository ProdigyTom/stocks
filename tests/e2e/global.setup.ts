import { test as setup, expect } from "@playwright/test";
import { execSync } from "child_process";
import path from "path";

const authFile = path.join(__dirname, ".auth/user.json");

setup("seed db and authenticate", async ({ page }) => {
  // Migrate and seed test DB
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: "file:./prisma/test.db" },
    stdio: "pipe",
  });
  execSync("npx tsx tests/e2e/seed.ts", {
    env: { ...process.env, DATABASE_URL: "file:./prisma/test.db" },
    stdio: "inherit",
  });

  // Get CSRF token
  const csrfRes = await page.request.get("/api/auth/csrf");
  const { csrfToken } = await csrfRes.json();

  // Sign in via test credentials provider
  const signInRes = await page.request.post("/api/auth/signin/test-credentials", {
    form: {
      csrfToken,
      id: "test-user-id",
      email: "test@papertrade.dev",
      name: "Test User",
    },
  });

  // Follow redirect to dashboard
  await page.goto("/");
  await expect(page).toHaveURL("/", { timeout: 10000 });

  await page.context().storageState({ path: authFile });
});
