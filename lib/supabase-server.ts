import { createClient } from '@supabase/supabase-js';

// Cliente PRIVADO de servidor. Solo se usa en rutas del servidor
// (webhook de Stripe y cron). La llave service_role salta RLS,
// por eso NUNCA debe llevar prefijo NEXT_PUBLIC_ ni usarse en el navegador.
export function supabaseServidor() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const llavePrivada = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !llavePrivada) {
    throw new Error('Falta SUPABASE_SERVICE_ROLE_KEY en el servidor');
  }
  return createClient(url, llavePrivada, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
