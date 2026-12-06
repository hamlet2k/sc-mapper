import { createClient } from "@supabase/supabase-js";

export const cloud = createClient(
  import.meta.env.VITE_SUPABASE_URL ||
    "https://zukabdekwshsheroxfrf.supabase.co",
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    "sb_publishable_54v-JCkw46AF2nOGJveg2w_2atOnKsJ",
  { auth: { storageKey: "sc-mapper:cloud-account:v1" } },
);
