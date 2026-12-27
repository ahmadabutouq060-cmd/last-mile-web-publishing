/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly DENTBRIDGE_NETLIFY_RUNTIME: boolean;
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  readonly VITE_SUPABASE_PROJECT_ID: string;
  readonly VITE_GOOGLE_AUTH_ENABLED?: string;
}
