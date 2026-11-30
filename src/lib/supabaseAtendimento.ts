import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getProtectedAtendimentoEndpoint, getProtectedAtendimentoSecret } from "./securityCipher.js";

/**
 * Cliente Supabase DEDICADO para a Central de Atendimento (schema: geral).
 */

let atendimentoUrl = getProtectedAtendimentoEndpoint();
let atendimentoKey = getProtectedAtendimentoSecret();

// Normalização de URL
if (atendimentoUrl) {
  atendimentoUrl = atendimentoUrl.trim();
  if (atendimentoUrl.endsWith("/rest/v1/")) {
    atendimentoUrl = atendimentoUrl.slice(0, -9);
  } else if (atendimentoUrl.endsWith("/rest/v1")) {
    atendimentoUrl = atendimentoUrl.slice(0, -8);
  }
  if (atendimentoUrl.endsWith("/")) {
    atendimentoUrl = atendimentoUrl.slice(0, -1);
  }
}

export const isSupabaseAtendimentoConfigured = !!(atendimentoUrl && atendimentoKey);

export const supabaseAtendimento: SupabaseClient | null = isSupabaseAtendimentoConfigured
  ? createClient(atendimentoUrl, atendimentoKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    })
  : null;

export const supabaseAtendimentoGeral = supabaseAtendimento
  ? supabaseAtendimento.schema("geral")
  : null;

export const getAtendimentoClient = () => {
  return supabaseAtendimentoGeral;
};
