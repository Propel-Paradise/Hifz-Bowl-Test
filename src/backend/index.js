// Picks the backend: real Supabase if .env has keys, otherwise DEMO mode.
import { makeSupabaseApi } from "./supabase.js";
import { makeDemoApi } from "./demo.js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const api = url && key ? makeSupabaseApi(url, key) : makeDemoApi();
