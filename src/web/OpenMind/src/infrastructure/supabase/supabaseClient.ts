import { createClient } from '@supabase/supabase-js'

export const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? 'https://sxiooanldoifxvdjddsy.supabase.co').replace(/\/$/, '')
export const supabasePublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_g1_BUZ22uYcfLiXlM0PTGA_UDaODBi6'

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true },
})
