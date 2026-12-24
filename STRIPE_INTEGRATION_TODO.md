# Stripe Checkout integration

## Values to Replace

The following values are examples or deployment-specific configuration. Do not commit secret keys or webhook secrets.

**Files containing placeholders:**
- [.env.example](./.env.example)
- [payments.service.ts](./apps/api/src/modules/creator/payments.service.ts)

| Field | Current Value | What to Set |
|-------|---------------|-------------|
| `STRIPE_SECRET_KEY` | empty | Your Stripe test or live secret key, set in the runtime environment. |
| `STRIPE_PREMIUM_PRICE_ID` | `price_...` | A recurring USD $9.99/month Price ID from the same Stripe mode as the secret key. |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` | The signing secret for the configured Stripe webhook endpoint. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | empty | The matching Stripe test or live publishable key. |
| `FRONTEND_URL` | `http://localhost:3000` | The deployed web application's origin. |
| `return_url` | `${FRONTEND_URL}/premium?session_id={CHECKOUT_SESSION_ID}` | Set `FRONTEND_URL`; preserve Stripe's `{CHECKOUT_SESSION_ID}` template unchanged. |

## Configured Parameters

These Checkout Session values are configured in the API:

**Files containing these parameters:**
- [payments.service.ts](./apps/api/src/modules/creator/payments.service.ts)
- [page.tsx](./apps/web/src/app/premium/page.tsx)

| Parameter | Value |
|-----------|-------|
| `ui_mode` | `form` |
| `mode` | `subscription` |
| `billing_address_collection` | `auto` |
| `phone_number_collection` | `{ enabled: false }` |
| `automatic_tax` | `{ enabled: false }` |
| `payment_method_collection` | `always` |
| `submit_type` | `auto` |
| `integration_identifier` | `custom_embedded_web_0001` |
| `line_items` | One quantity of `STRIPE_PREMIUM_PRICE_ID` |
| `return_url` | Web app premium page with the Checkout Session ID |
| `appearance` | Stripe theme, automatic labels, spaced inputs, configured variables |

## Setup and next steps

1. In Stripe, create a recurring USD $9.99/month Price and set its ID as `STRIPE_PREMIUM_PRICE_ID`. The amount must match the server's premium plan amount.
2. Set `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_PREMIUM_PRICE_ID`, `STRIPE_WEBHOOK_SECRET`, and `FRONTEND_URL` in the API/web deployment environments. Use matching test keys and Price IDs in test environments; never put the secret key in client-side configuration.
3. Configure a Stripe webhook at `POST /api/v1/monetization/stripe/webhook` for `invoice.paid` and `customer.subscription.deleted`, using API version `2026-12-16.endive`, then set the endpoint's signing secret as `STRIPE_WEBHOOK_SECRET`.
4. Apply the database migration with `npx prisma migrate deploy --schema=packages/database/prisma/schema.prisma`. It adds subscription and invoice identifiers used to reconcile payments.
5. Test in Stripe test mode with card `4242 4242 4242 4242`, any future expiration date, and any CVC. Use Stripe's test-mode 3DS card `4000 0025 0000 3155` to test authentication flows. Never use these test card numbers in live mode.
6. Add a customer self-service cancellation flow (for example, Stripe Customer Portal) before presenting cancellation as available in the app. Subscription renewals update premium access through the `invoice.paid` webhook; failed invoices do not extend access.
7. Before launch, test successful checkout, canceled/abandoned checkout, webhook signature rejection, duplicate webhook delivery, renewal, and expiry behavior in Stripe test mode. Confirm your fulfillment and customer-support processes for refunds and disputes.

## Project structure and flow

**New persistence migration:**
- [migration.sql](./packages/database/prisma/migrations/20261224100000_stripe_checkout/migration.sql)

**Updated integration files:**
- [creator.controller.ts](./apps/api/src/modules/creator/creator.controller.ts)
- [payments.service.ts](./apps/api/src/modules/creator/payments.service.ts)
- [monetization.service.ts](./apps/api/src/modules/creator/monetization.service.ts)
- [main.ts](./apps/api/src/main.ts)
- [page.tsx](./apps/web/src/app/premium/page.tsx)
- [layout.tsx](./apps/web/src/app/layout.tsx)

- The API creates an authenticated subscription Checkout Session and returns its client secret.
- The premium page loads Stripe.js directly from Stripe, mounts the embedded Checkout form, and confirms the form using Stripe's Checkout Form SDK.
- Stripe returns the customer to the premium page. The API independently retrieves the session and verifies ownership, payment status, amount, and subscription metadata before activating premium access.
- The API verifies signed `invoice.paid` webhooks and records invoice/subscription IDs so renewals extend the paid period idempotently.
- The database migration updates `User` and `PremiumPayment` to retain the Stripe subscription and invoice identifiers.

## Resources

- [Stripe Support](https://support.stripe.com)
- [Stripe documentation and MCP](https://docs.stripe.com/mcp)
