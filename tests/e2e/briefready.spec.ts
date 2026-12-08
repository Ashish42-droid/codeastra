import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import fs from 'node:fs/promises';

const SAMPLE_REQUEST = 'Build a modern website quickly';
const EXPORT_FOOTER =
  'Generated from confirmed statements only. Items marked To be confirmed need client input.';

test.describe('BriefReady E2E and Accessibility', () => {
  test('landing page renders navbar, hero, interactive preview, FAQ accordion, passes axe audit, validates empty submit, and redacts emails/phones client-side', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: /Turn Client Requests Into Clear Project Briefs\./i,
      }),
    ).toBeVisible();
    await expect(page.getByLabel('Interactive product preview')).toContainText(
      'Build a modern website quickly.',
    );

    // Expand an FAQ accordion item cleanly via accessible button role
    const faqTrigger = page.getByRole('button', {
      name: /Does BriefReady invent missing requirements\?/i,
    });
    await faqTrigger.click();
    await expect(
      page.getByText(/Every Confirmed or Unclear finding must map verbatim/i),
    ).toBeVisible();

    const homeAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      homeAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // Empty submission shows clean accessible validation error without throwing
    await page.getByRole('button', { name: /Analyze Request/i }).click();
    await expect(page.getByRole('alert', { name: /Validation error/i })).toContainText(
      /paste a project request/i,
    );

    // Enable Redact emails and phone numbers and verify client-side masking BEFORE network call
    const sentTexts: string[] = [];
    await page.route('**/api/analyze', async (route) => {
      const req = route.request();
      const body = req.postDataJSON() as { text?: string } | null;
      if (typeof body?.text === 'string') {
        sentTexts.push(body.text);
      }
      await route.continue();
    });

    await page.getByRole('switch', { name: /Redact emails and phone numbers/i }).click();
    await page
      .getByLabel(/Analyze a Project Request/i)
      .fill('Contact alice@example.com or +1-555-234-5678 to build a modern website quickly');
    await page.getByRole('button', { name: /Analyze Request/i }).click();

    await expect(
      page.getByRole('heading', { name: /0 of 10 key decisions confirmed/i }),
    ).toBeVisible();
    expect(sentTexts).toHaveLength(1);
    const forwardedText = sentTexts[0] ?? '';
    expect(forwardedText).not.toContain('alice@example.com');
    expect(forwardedText).not.toContain('555-234-5678');
    expect(forwardedText).toContain('[REDACTED_EMAIL]');
    expect(forwardedText).toContain('[REDACTED_PHONE]');
  });

  test('full desktop workflow: paste -> analyze -> highlight linking -> edit brief & checklist -> questions -> export + axe results scan', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/');

    const textarea = page.getByLabel(/Analyze a Project Request/i);
    await textarea.fill(SAMPLE_REQUEST);
    await expect(page.locator('#char-counter')).toHaveText('30/6000');
    await textarea.press('Control+Enter');

    await expect(
      page.getByRole('heading', { name: /0 of 10 key decisions confirmed/i }),
    ).toBeVisible();
    await expect(page.getByText('Deterministic Rules-Only', { exact: true })).toBeVisible();

    // Results view passes axe accessibility scan with zero serious/critical violations
    const resultsAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      resultsAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // Bidirectional highlight linking (Analysis tab active initially):
    const modernFindingQuoteBtn = page.getByRole('button', { name: /Quote:\s*["“]modern["”]/i });
    await modernFindingQuoteBtn.click();
    const modernHighlight = page
      .locator('#analysis-results [data-highlight-segment="true"]')
      .filter({ hasText: 'modern' });
    await expect(modernHighlight).toHaveAttribute('data-active', 'true');

    // Hover vague highlight to confirm HoverCard renders why_vague and clarification needed
    await modernHighlight.hover();
    await expect(page.getByText(/Why unclear:/i)).toBeVisible();
    await expect(page.getByText(/Clarification needed:/i)).toBeVisible();

    // Click confirmed highlight "website" in Original Request -> finding card becomes selected
    const websiteHighlight = page
      .locator('#analysis-results [data-highlight-segment="true"]')
      .filter({ hasText: 'website' });
    await websiteHighlight.click();
    const selectedFinding = page
      .locator('[data-finding-id][data-selected="true"]')
      .filter({ hasText: 'website' });
    await expect(selectedFinding).toBeVisible();

    // Edit Project Brief tab (9 structured sections, unresolved = "To be confirmed")
    await page.getByRole('tab', { name: /^Project Brief$/i }).click();
    const constraintsInput = page.getByLabel(/^Constraints$/i);
    await expect(constraintsInput).toHaveValue('To be confirmed');
    await constraintsInput.fill('$4,000 budget confirmed on follow-up call');

    // Checklist interaction (10 key decisions + custom add)
    await page.getByRole('tab', { name: /Checklist/i }).click();
    await page.getByLabel(/Add custom decision checklist item/i).fill('Client signed NDA');
    await page.getByRole('button', { name: /Add item/i }).click();
    await expect(page.locator('input[value="Client signed NDA"]')).toBeVisible();

    // Client Questions interaction: copy single, edit toggle, reorder, delete, Copy All as Message
    await page.getByRole('tab', { name: /Client Questions/i }).click();
    const firstQuestionText = await page.locator('[data-question-text]').nth(0).innerText();
    const secondQuestionText = await page.locator('[data-question-text]').nth(1).innerText();

    await page.getByRole('button', { name: /^Copy question 1$/i }).click();
    await expect(page.getByRole('status')).toContainText(/Copied question/i);

    await page.getByRole('button', { name: /^Edit question 1$/i }).click();
    await expect(page.getByLabel(/^Edit question 1$/i)).toHaveValue(firstQuestionText);
    await page.getByRole('button', { name: /^Finish editing question 1$/i }).click();

    await page.getByRole('button', { name: /^Move question 2 up$/i }).click();
    await expect(page.locator('[data-question-text]').nth(0)).toHaveText(secondQuestionText);
    await expect(page.locator('[data-question-text]').nth(1)).toHaveText(firstQuestionText);

    const beforeDeleteCount = await page.locator('[data-question-id]').count();
    await page.getByRole('button', { name: /^Delete question 1$/i }).click();
    await expect(page.locator('[data-question-id]')).toHaveCount(beforeDeleteCount - 1);

    await page.getByRole('button', { name: /Copy All as Message/i }).click();
    await expect(page.getByRole('status')).toContainText(/Copied all questions/i);

    // Export checks: Copy Markdown + Download .md + Download .txt
    await page.getByRole('button', { name: /Copy Markdown/i }).click();
    const copiedMd = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiedMd).toContain('$4,000 budget confirmed on follow-up call');
    expect(copiedMd).toContain(EXPORT_FOOTER);

    const mdDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download \.md/i }).click();
    const mdDownload = await mdDownloadPromise;
    expect(mdDownload.suggestedFilename()).toMatch(/\.md$/);
    const mdPath = await mdDownload.path();
    if (mdPath) {
      const mdContent = await fs.readFile(mdPath, 'utf8');
      expect(mdContent).toContain('$4,000 budget confirmed on follow-up call');
      expect(mdContent).toContain(EXPORT_FOOTER);
    }

    const txtDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download \.txt/i }).click();
    const txtDownload = await txtDownloadPromise;
    expect(txtDownload.suggestedFilename()).toMatch(/\.txt$/);
  });

  test('mobile viewport (390x844) renders hamburger menu, analyzes without overflow, and passes axe scan', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await page.getByRole('button', { name: /Open navigation menu/i }).click();
    await expect(page.getByRole('navigation', { name: /Mobile navigation/i })).toBeVisible();
    await page.getByRole('button', { name: /Close navigation menu/i }).click();

    await page.getByRole('button', { name: /Vague \(Demo\)/i }).click();
    await page.getByRole('button', { name: /Analyze Request/i }).click();

    await expect(
      page.getByRole('heading', { name: /0 of 10 key decisions confirmed/i }),
    ).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(hasHorizontalOverflow).toBe(false);

    const mobileAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      mobileAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  test('dark mode axe audit, sample quality comparison, and print/PDF stylesheet verification', async ({
    page,
  }) => {
    await page.goto('/');

    // Toggle sample quality comparison panel and load the Detailed brief example
    await page.getByRole('button', { name: /Compare sample quality/i }).click();
    await expect(page.getByText(/Request Quality Comparison/i)).toBeVisible();
    await expect(page.locator('[data-comparison-card="vague"]')).toContainText('0 / 10 confirmed');
    await expect(page.locator('[data-comparison-card="partial"]')).toContainText(
      '2 / 10 confirmed',
    );
    await expect(page.locator('[data-comparison-card="detailed"]')).toContainText(
      '6 / 10 confirmed',
    );
    await page
      .locator('[data-comparison-card="detailed"]')
      .getByRole('button', { name: /Load into editor/i })
      .click();
    await page.getByRole('button', { name: /Analyze Request/i }).click();
    await expect(
      page.getByRole('heading', { name: /6 of 10 key decisions confirmed/i }),
    ).toBeVisible();

    // Switch to Dark mode and verify zero serious/critical axe violations on Results
    await page.getByRole('button', { name: /Switch to dark theme/i }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    const darkAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      darkAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // Emulate print media to verify assumption-free Printable Brief renders cleanly
    await page.emulateMedia({ media: 'print' });
    const printSheet = page.getByRole('article', { name: /Printable brief summary/i });
    await expect(printSheet).toBeVisible();
    await expect(printSheet).toContainText(EXPORT_FOOTER);
  });

  test('follow-up question answers append under [Follow-up Answers], update brief, and save original in Previous Requests', async ({
    page,
  }) => {
    await page.goto('/');

    const originalMsg = 'BUILD A HOSPITAL MANAGEMENT WEBSITE';
    await page.getByLabel(/Analyze a Project Request/i).fill(originalMsg);
    await page.getByRole('button', { name: /Analyze Request/i }).click();

    await expect(
      page.getByRole('heading', { name: /0 of 10 key decisions confirmed/i }),
    ).toBeVisible();

    // Answer questions directly in the Client Questions tab
    await page.getByRole('tab', { name: /Client Questions/i }).click();
    await page
      .getByLabel(/Client's answer for question #1/i)
      .fill('8 pages including patient login and appointment booking');
    await page.getByLabel(/Client's answer for question #3/i).fill('July 15, 2026');

    await page.getByRole('button', { name: /Apply 2 answers & re-analyse/i }).click();

    await expect(
      page.getByRole('heading', { name: /2 of 10 key decisions confirmed/i }),
    ).toBeVisible();
    await expect(page.getByText('Original intact + Follow-up answers')).toBeVisible();
    await expect(
      page
        .locator('#analysis-results [data-highlight-segment="true"]')
        .filter({ hasText: 'July 15, 2026' }),
    ).toBeVisible();

    // Reload browser and confirm Previous Requests retained the immutable original + follow-ups
    await page.reload();
    await page.getByRole('button', { name: /Previous requests \(1\)/i }).click();

    const historySection = page.getByRole('region', { name: /Previous client requests/i });
    await expect(historySection).toContainText(originalMsg);
    await expect(historySection).toContainText('2 follow-up answers');

    const historyAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      historyAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    await page.getByRole('button', { name: /Load original only/i }).click();
    await expect(page.getByLabel(/Analyze a Project Request/i)).toHaveValue(originalMsg);
  });
});
