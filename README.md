# Mobile Center

A responsive electronics storefront for a personal portfolio. React and plain CSS live in `frontend/`. The Node.js API, demo catalog, MongoDB integration, and Stripe test checkout live in `backend/`.

## Run locally

Use Node.js 24. From the repository root, install both packages and start the development servers.

```powershell
npm --prefix backend ci
npm --prefix frontend ci
npm --prefix backend run dev
```

Open [http://localhost:5173](http://localhost:5173). The catalog, filters, product pages, and guest cart work without credentials.

To run the production build locally, use `npm --prefix backend run build` followed by `npm --prefix backend start`. The backend serves the compiled site from `backend/dist` and the API at [http://localhost:3000](http://localhost:3000).

## Configure accounts and Stripe test checkout

Copy `backend/.env.example` to `backend/.env.local` and set the following values. Restart the server after changing them.

| Variable | Value |
| --- | --- |
| `MONGODB_URI` | Connection string for your portfolio database. |
| `MONGODB_DB` | Defaults to `MobileCenterDB`. Existing `products`, `categories`, and `users` collections are supported. An empty catalog uses the bundled demo data. |
| `STRIPE_SECRET_KEY` | A Stripe sandbox secret or restricted test key beginning with `sk_test_` or `rk_test_`. |
| `STRIPE_WEBHOOK_SECRET` | The signing secret for the webhook endpoint or local Stripe CLI listener. |
| `SITE_URL` | The storefront origin used for Stripe's return URLs. For local production testing, use `http://localhost:3000`. |

With a Stripe CLI signed in to your test account, forward test Checkout events to the API.

```powershell
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded --forward-to http://localhost:3000/api/webhook
```

Use the displayed signing secret locally. Create an account, add an available product, enter sample shipping details, and complete checkout with Stripe's test card `4242 4242 4242 4242`, a future expiry, and any three-digit CVC. The order appears as paid after the signed webhook arrives. The storefront lists prices in AMD and shows the simulated USD amount before redirecting to Stripe. [Stripe test cards](https://docs.stripe.com/testing)

## Deploy to Vercel

Set the Vercel project's Root Directory to `backend`, select Node.js 24, and enable **Include source files outside of the Root Directory in the Build Step** so Vercel can build `frontend/`. The `backend/vercel.json` file configures the build, client-side routes, and Node.js API function. Add the database and Stripe test variables in Vercel's environment settings. Set `SITE_URL` to the production origin. For previews, you can omit it so Stripe returns to the current Vercel deployment.

Add `https://your-domain/api/webhook` as a **test-mode** webhook destination in Stripe for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Use that endpoint's signing secret in Vercel, then redeploy. [Vercel Vite configuration](https://vercel.com/docs/frameworks/frontend/vite) · [Stripe Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment)

The old repository tracked credentials in `.env` and its setup notes. Rotate those credentials before deploying and use the replacements in local and Vercel environment settings.
