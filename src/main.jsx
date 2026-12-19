import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { supabase, supabaseConfigError } from './utils/supabase.js'

function SetupRequired() {
  return (
    <main style={{ maxWidth: 620, margin: '12vh auto', padding: 28, color: '#f8fafc', background: '#111827', borderRadius: 16, fontFamily: 'system-ui, sans-serif', lineHeight: 1.6 }}>
      <h1 style={{ marginTop: 0 }}>Yearning for God</h1>
      <h2>Workspace setup required</h2>
      <p>{supabaseConfigError}</p>
      <p>In Vercel, open the project that owns this deployment, add both variables for the Preview environment, and redeploy:</p>
      <ul>
        <li><code>VITE_SUPABASE_URL</code></li>
        <li><code>VITE_SUPABASE_ANON_KEY</code></li>
      </ul>
      <p>Use the project URL and publishable anon key from Supabase. These are public client settings; never put a service-role key in the browser.</p>
    </main>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {supabase ? <App /> : <SetupRequired />}
  </React.StrictMode>
)
