// POST /functions/v1/upload-artwork   (multipart/form-data, field "file")
// Stores a customer's logo/artwork in the PRIVATE customer-artwork bucket and returns its path.
// Only admins can view these files (via the admin page).
import { createClient } from 'npm:@supabase/supabase-js@2';

const SITE_URL = (Deno.env.get('SITE_URL') ?? 'https://thevendorz.com').replace(/\/$/, '');
const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? SITE_URL,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const MAX = 10 * 1024 * 1024;

// Identify the file by its first bytes, not by what the browser claims.
function sniff(b: Uint8Array): { ext: string; type: string } | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (b[0] === 0x89 && ascii(1, 4) === 'PNG') return { ext: 'png', type: 'image/png' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { ext: 'webp', type: 'image/webp' };
  if (ascii(0, 5) === '%PDF-') return { ext: 'pdf', type: 'application/pdf' };
  if (ascii(4, 8) === 'ftyp' && /^(heic|heix|mif1|msf1|heif)$/.test(ascii(8, 12))) return { ext: 'heic', type: 'image/heic' };
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const len = Number(req.headers.get('content-length') || 0);
  if (len > MAX + 64 * 1024) return json({ error: 'That file is too big. The limit is 10 MB.' }, 413);

  let file: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get('file');
    file = f instanceof File ? f : null;
  } catch {
    return json({ error: 'Upload failed. Please try again.' }, 400);
  }
  if (!file || !file.size) return json({ error: 'No file received.' }, 400);
  if (file.size > MAX) return json({ error: 'That file is too big. The limit is 10 MB.' }, 413);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) return json({ error: 'Please upload a PNG, JPG, WEBP, HEIC or PDF file.' }, 415);

  const month = new Date().toISOString().slice(0, 7);
  const path = `artwork/${month}/${crypto.randomUUID()}.${kind.ext}`;
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { error } = await db.storage.from('customer-artwork').upload(path, bytes, { contentType: kind.type, upsert: false });
  if (error) {
    console.error('upload error', error.message);
    return json({ error: 'Upload failed. Please try again.' }, 500);
  }
  return json({ path, file_name: file.name.slice(0, 120) });
});
