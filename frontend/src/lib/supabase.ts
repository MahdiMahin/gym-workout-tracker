import { createClient } from '@supabase/supabase-js'

// Only initialize when local environment values are supplied.
// Without them the app runs as a local demo (localStorage, no login).
const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabase =
  url && publishableKey ? createClient(url, publishableKey) : null

export const isSupabaseConfigured = Boolean(supabase)
