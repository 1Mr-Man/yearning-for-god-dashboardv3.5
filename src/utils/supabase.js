import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

let supabase = null
let supabaseConfigError = ''

if (!supabaseUrl || !supabaseAnonKey) {
  supabaseConfigError = 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the Vercel project environment, then redeploy.'
} else {
  try {
    supabase = createClient(supabaseUrl, supabaseAnonKey)
  } catch {
    supabaseConfigError = 'The Supabase URL or public key is invalid. Check the Vercel project environment, then redeploy.'
  }
}

export { supabase, supabaseConfigError }
