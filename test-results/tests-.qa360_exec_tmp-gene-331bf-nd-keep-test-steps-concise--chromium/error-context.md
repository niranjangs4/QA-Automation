# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tests\.qa360_exec_tmp\generated_beee5d01163b40e9a6e15f21b025d13f.spec.ts >> TC-6-1 Validate Amazon India user story: Delivery promise visibility by pincode - scenario 1 (Prefer role-based selectors and keep test steps concise.)
- Location: tests\.qa360_exec_tmp\generated_beee5d01163b40e9a6e15f21b025d13f.spec.ts:51:5

# Error details

```
Test timeout of 30000ms exceeded while running "beforeEach" hook.
```

# Test source

```ts
  1  | import { test as _qa360Test } from '@playwright/test';
  2  | 
> 3  | _qa360Test.beforeEach(async ({ page }) => {
     |            ^ Test timeout of 30000ms exceeded while running "beforeEach" hook.
  4  |   const _qa360ExecutionId = process.env.QA360_EXECUTION_ID || '';
  5  |   if (!_qa360ExecutionId) return;
  6  |   const _qa360BackendUrl = process.env.QA360_BACKEND_URL || 'http://127.0.0.1:8001';
  7  |   try {
  8  |     const client = await page.context().newCDPSession(page);
  9  |     let _qa360Sending = false;
  10 |     let _qa360Pending: string | null = null;
  11 |     const _qa360Send = async (data: string): Promise<void> => {
  12 |       if (_qa360Sending) { _qa360Pending = data; return; }
  13 |       _qa360Sending = true;
  14 |       try {
  15 |         await fetch(`${_qa360BackendUrl}/executions/${_qa360ExecutionId}/screencast-frame`, {
  16 |           method: 'POST',
  17 |           headers: { 'Content-Type': 'application/json' },
  18 |           body: JSON.stringify({ data }),
  19 |         });
  20 |       } catch {
  21 |         // best-effort streaming only
  22 |       } finally {
  23 |         _qa360Sending = false;
  24 |         if (_qa360Pending) {
  25 |           const _qa360Next = _qa360Pending;
  26 |           _qa360Pending = null;
  27 |           void _qa360Send(_qa360Next);
  28 |         }
  29 |       }
  30 |     };
  31 |     client.on('Page.screencastFrame', (evt: any) => {
  32 |       void _qa360Send(evt.data);
  33 |       client.send('Page.screencastFrameAck', { sessionId: evt.sessionId }).catch(() => {});
  34 |     });
  35 |     await client.send('Page.startScreencast', {
  36 |       format: 'jpeg',
  37 |       quality: 60,
  38 |       maxWidth: 1280,
  39 |       maxHeight: 720,
  40 |       everyNthFrame: 1,
  41 |     });
  42 |   } catch {
  43 |     // ignore screencast errors, execution continues regardless
  44 |   }
  45 | });
  46 | 
  47 | import { test, expect } from '@playwright/test'
  48 | 
  49 | test.use({ headless: false, channel: 'chrome' })
  50 | 
  51 | test('TC-6-1 Validate Amazon India user story: Delivery promise visibility by pincode - scenario 1 (Prefer role-based selectors and keep test steps concise.)', async ({ page }) => {
  52 |   await page.goto('https://www.amazon.in/')
  53 |   // platform: web
  54 |   await page.waitForLoadState('domcontentloaded')
  55 |   await page.getByText(/deliver to|delivery|pincode/i).first().click()
  56 |   await page.getByRole('textbox').first().fill('560001')
  57 |   await page.keyboard.press('Enter')
  58 |   await page.getByRole('button', { name: /add to cart|buy now|continue|proceed/i }).first().click()
  59 |   await expect(page).toHaveURL(/http/)
  60 |   await expect(page.getByText(/cod|cash on delivery/i)).toBeVisible()
  61 |   await expect(page.getByText(/delivery|eta|pincode/i)).toBeVisible()
  62 | })
  63 | 
```