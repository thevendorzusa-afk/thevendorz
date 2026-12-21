# The Vendorz — going live with orders and payments

The website runs on GitHub Pages like before. Two free services are added:

- **Supabase** stores products, seasons and orders, runs your admin login, and runs three small server functions.
- **Stripe** takes card payments and collects the delivery address.

Until step 5 is done, the site runs in **preview mode** with sample products. Nothing is charged and nothing is saved.

---

## 1. Create the database (Supabase, ~10 min)

1. Sign up at supabase.com and create a project (any name, e.g. `thevendorz`). Save the database password somewhere safe.
2. Open **SQL Editor → New query**, paste all of `supabase/setup-all.sql` (tables, starting catalog, and thevendorzusa@gmail.com as admin), and click **Run**. Then skip to step 5.
3. New query again: paste all of `supabase/seed.sql`, **Run**. This loads the starting catalog. **All prices are placeholders.**
4. New query again: add yourself as an admin (use the email you'll sign in with):
   ```sql
   insert into public.admins (email) values ('thevendorzusa@gmail.com');
   ```
5. **Authentication → URL Configuration**:
   - Site URL: `https://thevendorz.com`
   - Redirect URLs: add `https://thevendorz.com/admin/`

## 2. Set up Stripe (~10 min)

1. Sign up at stripe.com. Stay in **Test mode** (toggle at the top) for now.
2. **Developers → API keys**: copy the **Secret key** (`sk_test_…`).
3. **Developers → Webhooks → Add endpoint**:
   - URL: `https://YOUR-PROJECT.supabase.co/functions/v1/stripe-webhook`
     (YOUR-PROJECT is in Supabase → Project Settings → API → Project URL)
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `charge.refunded`
   - After saving, copy the **Signing secret** (`whsec_…`).
4. **Settings → Customer emails**: turn on **Successful payments** so customers get a receipt.

## 3. Deploy the server functions (~5 min, needs a computer with Node.js)

From the repo folder:

```bash
npx supabase login
npx supabase link --project-ref YOUR-PROJECT
npx supabase secrets set STRIPE_SECRET_KEY=sk_test_... STRIPE_WEBHOOK_SECRET=whsec_... SITE_URL=https://thevendorz.com
npx supabase functions deploy create-checkout
npx supabase functions deploy stripe-webhook
npx supabase functions deploy upload-artwork
```

## 4. Connect the website

Edit `assets/js/config.js` and fill in both values from Supabase → Project Settings → API:

```js
SUPABASE_URL: 'https://YOUR-PROJECT.supabase.co',
SUPABASE_ANON_KEY: 'eyJ...',   // the "anon public" key — safe to publish
```

Commit and push. The "Preview mode" badge disappears.

## 5. Test, then go live

1. Go to **thevendorz.com/admin/**, enter your email, and click the link you receive.
2. In **Seasons & products**, set your real prices, packs, sticker sizes and ribbon colors. Upload real photos and template designs.
3. In **Delivery & site**, set the delivery fees. Sticker and ribbon orders have no bags, so to give them free local delivery, set "free when the order total reaches".
4. Place a test order on the site with card `4242 4242 4242 4242`, any future date, any CVC. It should show up in the admin page as **New — paid**.
5. When it all works: in Stripe, switch to **Live mode**, copy the live secret key, create the same webhook in live mode, then run
   `npx supabase secrets set STRIPE_SECRET_KEY=sk_live_... STRIPE_WEBHOOK_SECRET=whsec_...` (live signing secret).

---

## Day to day

- **New orders** appear in the admin page under **To do**. It refreshes every minute.
- **Custom orders** (stickers, ribbons) have a **Proof** section. Make the proof, paste a share link, use **Send by WhatsApp / email**, and click **Proof sent**. When the customer approves, click **Proof approved**, then **In production**.
- **Customer logos** open from the order with **Open customer logo**. They're private, and only admins can see them.
- **Shipping:** add the carrier and tracking number, then click **Shipped**.
- **Refunds** are done in Stripe (the order has a link). The order then shows **Refunded** automatically.
- **New season:** Seasons & products → **New season**, add products, set it to **Open**, and tick **Feature on the homepage**. Set the old season to **Coming soon** or **Hidden**.
- **Export CSV** gives you a packing/printing list of whatever orders are showing.

## Files

| What | Where |
|---|---|
| Pages | `index.html`, `shop.html`, `checkout.html`, `order-success.html`, `contact.html` |
| Admin | `admin/` |
| Styles / scripts | `assets/css/site.css`, `assets/js/` |
| Database setup | `supabase/schema.sql`, `supabase/seed.sql` (built from `seed-data.json` by `node supabase/build-seed.mjs`) |
| Server functions | `supabase/functions/` |

Old links (`bags.html`, `quote-*.html`) redirect to the shop.
