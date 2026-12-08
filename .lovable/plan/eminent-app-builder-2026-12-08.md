# Eminent App Builder

Users describe a website or app in a prompt. The app writes the code, shows it running, and lets them edit it with more prompts, save it, download it and publish it. Each generation costs credits, which they buy through Paystack.

## Build order (one feature at a time, each tested before the next)

1. **Look and layout**: dark theme with a soft glow, landing page, pricing page, and a layout that works on phones.
2. **Accounts**: sign up, log in, log out, with email and password. Each new account gets 10 free credits.
3. **Builder workspace**: a prompt box, a chat history, and a live preview beside it. On phones the preview sits in a tab.
4. **AI generation**: the server sends the prompt to the AI and gets back a complete single-page web app (HTML, CSS and JS). Each generation costs 1 credit. If the balance is too low, nothing is generated.
5. **Follow-up edits**: later prompts send the current code along with the new request, and each version is saved.
6. **Saved projects**: a dashboard to list, open, rename and delete projects.
7. **Code download**: a button that downloads the project as a ZIP file.
8. **Publishing**: each project gets a public link (`/p/<slug>`) that shows the app in a sandbox, plus an unpublish option.
9. **Credits display**: the balance in the header and a history of credit changes.
10. **Payments (Paystack, USD)**: Pro $20/month (+200 credits each month), Scale $50/month (+600 credits each month), and a $10 top-up for 50 credits.

## Assumptions (tell me if any should change)
- 10 free credits at signup, 1 credit per generation.
- Pro gives 200 credits a month and Scale gives 600. You didn't give these numbers, so I picked them.
- Your Paystack business must have USD turned on. If it doesn't, payments will fail and I'll tell you.

## Technical details
- Stack: TanStack Start with Lovable Cloud (database, sign-in), and the Lovable AI Gateway with its default model, called only from server functions.
- Tables:
  - `profiles` (credits, plan)
  - `projects` (name, slug, published)
  - `project_versions` (code, prompt)
  - `credit_ledger` (append-only)
  - `payments` (reference, amount, status)
  - RLS restricts every table to its owner. Only the server changes credits.
- Credit deduction is an atomic SQL function. The credit is taken before the AI call and refunded if the call fails.
- Sandbox: the preview and published pages render generated code in an `<iframe sandbox="allow-scripts">` loaded through `srcdoc`, without `allow-same-origin`, so the code can't reach the user's session or the app's cookies.
- Paystack:
  - Linked through the Paystack connector.
  - Plans are created through `POST plan`, and checkout uses `transaction/initialize` with a reference derived from the order.
  - The return page and the webhook `/api/public/paystack-webhook` both call one `confirmPayment`, which checks status, amount and currency with `transaction/verify` before granting credits, once per reference.
  - Subscription events are re-read from Paystack before access changes.
- ZIP export with JSZip, in the browser.
- Tests: credit deduction and refund, the insufficient-balance block, and payment verification (an amount or currency mismatch grants nothing).
