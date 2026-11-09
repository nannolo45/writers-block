# Screen tests (Playwright)

Every screen at 390 px with touch (Android, `body.is-mobile`) and at laptop width, in Chromium (like WebView2 and
Android's WebView) and WebKit (like WebKitGTK on Linux), against the browser's in-memory vault (`app/ui/src/host.ts`,
`demo.ts`). `window.wbVault` is that vault, so tests check what was really written. Screenshots go to `shots/`
(not kept in git). Story Planner 2's 14 checks from `sp3_test.py` join them in Phase 7 (PLAN, section 10).

```bash
npx playwright test                                   # all four: laptop and phone, Chromium and WebKit
npx playwright test --project=phone-chromium          # one
```
