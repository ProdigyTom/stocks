import { test, expect } from "@playwright/test";

// These tests are stateful — run them sequentially
test.describe.configure({ mode: "serial" });

test.describe("Stock search, buying, and selling", () => {
  test("search page shows search input", async ({ page }) => {
    await page.goto("/search");
    await expect(page.getByPlaceholder(/search by company/i)).toBeVisible();
  });

  test("can search for a stock and see results", async ({ page }) => {
    await page.goto("/search");
    await page.getByPlaceholder(/search by company/i).fill("Apple");
    await page.getByRole("button", { name: "Search" }).click();

    await expect(page).toHaveURL(/q=Apple/);
    // Wait for results
    await expect(page.getByText("AAPL")).toBeVisible({ timeout: 15000 });
  });

  test("clicking a search result navigates to stock page", async ({ page }) => {
    await page.goto("/search?q=Apple");
    await expect(page.getByText("AAPL")).toBeVisible({ timeout: 15000 });
    await page.getByText("AAPL").first().click();
    await expect(page).toHaveURL(/\/stock\/AAPL/i);
  });

  test("stock detail page shows ticker, price, and chart", async ({ page }) => {
    await page.goto("/stock/AAPL");

    await expect(page.getByRole("heading", { name: "AAPL" })).toBeVisible({ timeout: 15000 });
    // Price should be visible and look like a dollar amount
    await expect(page.getByText(/\$\d+\.\d{2}/).first()).toBeVisible({ timeout: 15000 });
    // Range selector buttons
    await expect(page.getByRole("button", { name: "1D" })).toBeVisible();
    await expect(page.getByRole("button", { name: "1Y" })).toBeVisible();
  });

  test("can switch chart time ranges", async ({ page }) => {
    await page.goto("/stock/AAPL");
    await expect(page.getByRole("button", { name: "1Y" })).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "1Y" }).click();
    // Button should now appear active (bg-gray-700 class applied)
    await expect(page.getByRole("button", { name: "1Y" })).toHaveClass(/bg-gray-700/);
  });

  test("buy form rejects 0 shares", async ({ page }) => {
    await page.goto("/stock/AAPL");
    await expect(page.getByRole("button", { name: /buy aapl/i })).toBeVisible({ timeout: 15000 });

    await page.getByLabel("Shares").fill("0");
    await page.getByRole("button", { name: /buy aapl/i }).click();
    await expect(page.getByText(/at least 1 share/i)).toBeVisible();
  });

  test("can buy a stock", async ({ page }) => {
    await page.goto("/");
    // Get initial balance
    const balanceBefore = await page.getByText("Cash Balance").locator("..").getByText(/\$/).textContent();

    await page.goto("/stock/AAPL");
    await expect(page.getByRole("button", { name: /buy aapl/i })).toBeVisible({ timeout: 15000 });

    await page.getByLabel("Shares").fill("1");
    await page.getByRole("button", { name: /buy aapl/i }).click();

    await expect(page.getByText(/bought 1 share/i)).toBeVisible({ timeout: 10000 });

    // Return to dashboard and confirm holding appears
    await page.goto("/");
    await expect(page.getByText("AAPL")).toBeVisible({ timeout: 10000 });
  });

  test("owned stock shows on portfolio dashboard with current price", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("AAPL")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("1 shares")).toBeVisible();
  });

  test("clicking holding on dashboard navigates to stock page", async ({ page }) => {
    await page.goto("/");
    await page.getByText("AAPL").first().click();
    await expect(page).toHaveURL(/\/stock\/AAPL/i);
  });

  test("sell tab is enabled when stock is owned", async ({ page }) => {
    await page.goto("/stock/AAPL");
    await expect(page.getByRole("button", { name: /^sell$/i })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("button", { name: /^sell$/i })).not.toBeDisabled();
  });

  test("can sell a stock", async ({ page }) => {
    await page.goto("/stock/AAPL");
    await expect(page.getByRole("button", { name: /^sell$/i })).toBeVisible({ timeout: 15000 });

    await page.getByRole("button", { name: /^sell$/i }).click();
    await page.getByLabel("Shares").fill("1");
    await page.getByRole("button", { name: /sell aapl/i }).click();

    await expect(page.getByText(/sold 1 share/i)).toBeVisible({ timeout: 10000 });
  });

  test("portfolio is empty again after selling all shares", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText(/don't own any stocks/i)).toBeVisible({ timeout: 10000 });
  });
});
