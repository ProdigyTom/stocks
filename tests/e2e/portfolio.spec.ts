import { test, expect } from "@playwright/test";

test.describe("Portfolio dashboard", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("shows the dashboard with balance and total assets", async ({ page }) => {
    await expect(page.getByText("Cash Balance")).toBeVisible();
    await expect(page.getByText("Total Assets")).toBeVisible();
  });

  test("shows empty holdings message when no stocks owned", async ({ page }) => {
    // Seed script resets holdings to empty before each run
    await expect(page.getByText(/don't own any stocks/i)).toBeVisible();
    await expect(page.getByText("Search for stocks to buy")).toBeVisible();
  });

  test("deposit modal opens when clicking Deposit Funds", async ({ page }) => {
    await page.getByRole("button", { name: /deposit funds/i }).click();
    await expect(page.getByRole("heading", { name: /deposit funds/i })).toBeVisible();
  });

  test("can deposit fake money", async ({ page }) => {
    // Read current balance
    const balanceText = await page.getByText("Cash Balance").locator("..").getByText(/\$/).textContent();
    const before = parseFloat(balanceText!.replace(/[^0-9.]/g, ""));

    await page.getByRole("button", { name: /deposit funds/i }).click();
    await page.getByPlaceholder("1000").fill("500");
    await page.getByRole("button", { name: /^deposit$/i }).click();

    // Modal closes and balance updates
    await expect(page.getByRole("heading", { name: /deposit funds/i })).not.toBeVisible();
    await page.waitForTimeout(500);

    const afterText = await page.getByText("Cash Balance").locator("..").getByText(/\$/).textContent();
    const after = parseFloat(afterText!.replace(/[^0-9.]/g, ""));
    expect(after).toBeGreaterThan(before);
  });

  test("deposit modal closes when clicking Cancel", async ({ page }) => {
    await page.getByRole("button", { name: /deposit funds/i }).click();
    await page.getByRole("button", { name: /cancel/i }).click();
    await expect(page.getByRole("heading", { name: /deposit funds/i })).not.toBeVisible();
  });

  test("deposit modal closes when clicking outside", async ({ page }) => {
    await page.getByRole("button", { name: /deposit funds/i }).click();
    await page.mouse.click(10, 10); // click backdrop
    await expect(page.getByRole("heading", { name: /deposit funds/i })).not.toBeVisible();
  });

  test("deposit form rejects zero amount", async ({ page }) => {
    await page.getByRole("button", { name: /deposit funds/i }).click();
    await page.getByPlaceholder("1000").fill("0");
    await page.getByRole("button", { name: /^deposit$/i }).click();
    // Modal stays open and shows error
    await expect(page.getByRole("heading", { name: /deposit funds/i })).toBeVisible();
  });

  test("Find stocks link navigates to search", async ({ page }) => {
    await page.getByRole("link", { name: /find stocks/i }).click();
    await expect(page).toHaveURL("/search");
  });

  test("navigation bar shows Portfolio, Search, History links", async ({ page }) => {
    await expect(page.getByRole("link", { name: "Portfolio" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Search" })).toBeVisible();
    await expect(page.getByRole("link", { name: "History" })).toBeVisible();
  });
});
