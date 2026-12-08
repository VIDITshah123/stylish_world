import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Stylish World E2E & Accessibility', () => {
  test('home, PLP, PDP, accessibility, bag merge, checkout & admin fulfilment flow', async ({
    page,
  }) => {
    page.on('response', async (res) => {
      if (res.status() >= 400 && !res.url().endsWith('/api/v1/me')) {
        console.log('HTTP ERROR:', res.status(), res.url(), await res.text().catch(() => ''));
      }
    });
    // 1. Home page renders 4 product families + passes axe WCAG 2.2 AA
    await page.goto('/');
    await expect(page.getByText('Clothing').first()).toBeVisible();
    await expect(page.getByText('Shoes').first()).toBeVisible();
    await expect(page.getByText('Watches').first()).toBeVisible();
    await expect(page.getByText('Perfumes').first()).toBeVisible();

    const axeHome = await new AxeBuilder({ page }).analyze();
    expect(axeHome.violations).toEqual([]);

    // 2. Navigate to Shoes PLP and open Derby PDP
    await page.goto('/c/shoes');
    await expect(page.getByRole('heading', { name: 'Shoes' })).toBeVisible();
    await page.getByRole('link', { name: /Wholecut Calfskin Derby/i }).first().click();

    await expect(
      page.getByRole('heading', { name: 'Wholecut Calfskin Derby' }),
    ).toBeVisible();

    const axePdp = await new AxeBuilder({ page }).analyze();
    expect(axePdp.violations).toEqual([]);

    // 3. Pressing Add to bag before choosing options shows guidance (UI_UX §6.3)
    await page.getByRole('button', { name: 'Add to bag' }).first().click();
    await expect(page.getByText(/Choose a size to continue/i)).toBeVisible();

    // Select Size 8 + Black and Add to bag
    await page.getByRole('radio', { name: /Size 8/i }).click();
    await page.getByRole('radio', { name: /Colour Black/i }).click();
    await page.getByRole('button', { name: 'Add to bag' }).first().click();

    // Bag drawer opens with item
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText(/Wholecut Calfskin Derby/i).last()).toBeVisible();

    // 4. Proceed to checkout -> redirects/gates at sign-in
    await page.getByRole('link', { name: 'Checkout' }).click();
    await expect(page.getByText(/Sign in to check out/i)).toBeVisible();

    // 5. Sign in as owner via dev Google auth
    await page.getByRole('link', { name: /Continue with Google/i }).click();
    await page.getByRole('button', { name: /Local dev \/ test sign-in/i }).click();
    await page.getByRole('button', { name: 'Sign in (Dev)' }).click();

    // 6. Back on Checkout with merged bag -> add address, choose COD, place order
    await expect(page.getByRole('heading', { name: 'Delivery address' })).toBeVisible();

    const hasSavedAddr = await page.getByRole('button', { name: 'Continue to delivery' }).isVisible();
    if (!hasSavedAddr) {
      await page.getByLabel('Full name').fill('Vidit Test');
      await page.getByLabel('Mobile number').fill('9876543210');
      await page.getByLabel('PIN code').fill('380009');
      await page.getByLabel('City').fill('Ahmedabad');
      await page.getByLabel('Address line 1').fill('42 CG Road');
      await page.getByRole('button', { name: /Save & continue/i }).click();
    } else {
      await page.getByRole('button', { name: 'Continue to delivery' }).click();
    }

    await page.getByRole('button', { name: 'Continue to payment' }).click();
    await page.getByLabel(/Cash on Delivery/i).check();
    await page.getByRole('button', { name: 'Review order' }).click();

    await page.getByRole('button', { name: /Place order/i }).click();
    await expect(page.getByRole('heading', { name: /Thank you for your order/i })).toBeVisible();

    // 7. Visit Admin Dashboard & Orders & P&L
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByText('Net revenue')).toBeVisible();
    await expect(page.getByText('Net profit')).toBeVisible();

    await page.goto('/admin/finance/pnl');
    await expect(page.getByRole('heading', { name: /Profit & loss/i })).toBeVisible();
    await expect(page.getByText('Gross sales (ex-GST)')).toBeVisible();
  });
});
