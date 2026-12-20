// ─────────────────────────────────────────────────────────────
// Fill these in from Supabase → Project Settings → API.
// Both values are safe to publish (the anon key only allows what the database rules allow).
// While SUPABASE_URL is empty the site runs in PREVIEW mode with sample products and no real payments.
// ─────────────────────────────────────────────────────────────
window.VZ_CONFIG = {
  ORDERING_OPEN: false,    // false = buttons say "Coming soon" and the cart/checkout are off. Set to true once Stripe is connected (SETUP.md).

  SUPABASE_URL: '',        // e.g. 'https://abcdefgh.supabase.co'
  SUPABASE_ANON_KEY: '',   // the "anon public" key
  PHONE: '(646) 770-1541',
  PHONE_LINK: '+16467701541',
  EMAIL: 'thevendorzusa@gmail.com',
  INSTAGRAM: 'thevendorz'
};
