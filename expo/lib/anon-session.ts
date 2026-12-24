import { supabase } from "../integrations/supabase/client";

let pending: Promise<void> | null = null;

/** The detector needs no account from the person: the phone gets its own anonymous session on first use. */
export function ensureSession(): Promise<void> {
  pending ??= (async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) return;
    const { error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
  })().finally(() => {
    pending = null;
  });
  return pending;
}
