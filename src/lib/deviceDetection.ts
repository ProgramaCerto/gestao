import { supabaseGeral } from "./supabase";
import { isLatestScrambleFormat, passwordsMatch, scramblePassword } from "./passwordCipher";

export type DeviceModel =
  | "iPhone"
  | "iPad"
  | "Celular Android"
  | "Tablet Android"
  | "Windows PC"
  | "Mac"
  | "Chromebook"
  | "Linux PC"
  | "Computador";

export type DeviceBrowser =
  | "Microsoft Edge"
  | "Opera"
  | "Google Chrome"
  | "Mozilla Firefox"
  | "Safari"
  | "Navegador Web";

export interface DispositivoRecord {
  id: number;
  matricula_usuario: string;
  ip_dispositivo: string;
  modelo_dispositivo: string | null;
  navegador: string | null;
  e_principal: boolean;
  status: "pendente" | "liberado" | "bloqueado" | string;
  ultimo_acesso: string | null;
  criado_em: string | null;
}

export interface ClientDeviceInfo {
  ip: string;
  userAgent: string;
  modelo_dispositivo: DeviceModel;
  navegador: DeviceBrowser;
}

export function detectDeviceModel(userAgent: string): DeviceModel {
  const ua = userAgent || "";
  if (/ipad/i.test(ua)) return "iPad";
  if (/iphone|ipod/i.test(ua)) return "iPhone";
  if (/android/i.test(ua)) {
    return /mobile/i.test(ua) ? "Celular Android" : "Tablet Android";
  }
  if (/cros/i.test(ua)) return "Chromebook";
  if (/windows/i.test(ua)) return "Windows PC";
  if (/macintosh|mac os x/i.test(ua)) return "Mac";
  if (/linux/i.test(ua)) return "Linux PC";
  return "Computador";
}

export function detectBrowser(userAgent: string): DeviceBrowser {
  const ua = userAgent || "";
  if (/edg\/|edge\//i.test(ua)) return "Microsoft Edge";
  if (/opr\/|opera/i.test(ua)) return "Opera";
  if (/chrome\/|crios\//i.test(ua)) return "Google Chrome";
  if (/firefox\/|fxios\//i.test(ua)) return "Mozilla Firefox";
  if (/safari\//i.test(ua)) return "Safari";
  return "Navegador Web";
}

export function normalizeIp(ip: string | null | undefined): string {
  let clean = String(ip || "").trim().toLowerCase();
  if (!clean) return "";
  if (clean.includes(",")) {
    clean = clean.split(",")[0].trim();
  }
  if (clean.startsWith("[") && clean.includes("]")) {
    clean = clean.slice(1, clean.indexOf("]"));
  }
  if (clean.startsWith("::ffff:")) {
    clean = clean.slice(7);
  }
  const ipv4Port = clean.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (ipv4Port) {
    clean = ipv4Port[1];
  }
  if (clean === "::1" || clean === "localhost") {
    return "127.0.0.1";
  }
  return clean;
}

export function isLoopbackIp(ip: string | null | undefined): boolean {
  const clean = normalizeIp(ip);
  return !clean || clean === "127.0.0.1";
}

async function fetchPublicIpFallback(): Promise<string> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch("https://api.ipify.org?format=json", {
        cache: "no-store",
        signal: controller.signal
      });
      if (res.ok) {
        const data = await res.json();
        const normalized = normalizeIp(data?.ip);
        if (normalized) return normalized;
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // ignore fallback failure
  }
  return "";
}

export async function fetchClientInfo(): Promise<ClientDeviceInfo> {
  const fallbackUa = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const isLocalHost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

  let resolvedIp = "";
  let resolvedUa = fallbackUa;

  try {
    const res = await fetch("/api/auth/client-info", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data?.userAgent) {
        resolvedUa = String(data.userAgent).trim();
      }
      if (data?.ip) {
        resolvedIp = normalizeIp(String(data.ip));
      }
    }
  } catch {
    // fallback below
  }

  if (!resolvedIp || (isLoopbackIp(resolvedIp) && !isLocalHost)) {
    const publicIp = await fetchPublicIpFallback();
    if (publicIp) {
      resolvedIp = publicIp;
    }
  }

  if (!resolvedIp) {
    resolvedIp = "127.0.0.1";
  }

  return {
    ip: resolvedIp,
    userAgent: resolvedUa,
    modelo_dispositivo: detectDeviceModel(resolvedUa),
    navegador: detectBrowser(resolvedUa)
  };
}

function getRecordTimestamp(record: DispositivoRecord): number {
  const raw = record.ultimo_acesso || record.criado_em || "";
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function matchDeviceRecord(
  devices: DispositivoRecord[],
  info: ClientDeviceInfo
): DispositivoRecord | null {
  if (!Array.isArray(devices) || devices.length === 0) return null;

  const targetIp = normalizeIp(info.ip);
  if (!targetIp) return null;

  // Verificação baseada exclusivamente no IP do usuário (navegador não importa)
  const ipMatches = devices
    .filter((d) => normalizeIp(d.ip_dispositivo) === targetIp)
    .sort((a, b) => getRecordTimestamp(b) - getRecordTimestamp(a));

  if (ipMatches.length === 0) return null;

  const latestLiberado = ipMatches.find((d) => d.status === "liberado");
  const latestBloqueado = ipMatches.find((d) => d.status === "bloqueado");

  if (latestLiberado && latestBloqueado) {
    return getRecordTimestamp(latestBloqueado) > getRecordTimestamp(latestLiberado)
      ? latestBloqueado
      : latestLiberado;
  }

  if (latestLiberado) return latestLiberado;
  if (latestBloqueado) return latestBloqueado;

  return ipMatches[0];
}

export async function updateDevicesStatusByIp(params: {
  matricula: string;
  ip: string | null | undefined;
  fallbackDeviceId: number;
  status: "liberado" | "bloqueado";
  ultimoAcesso?: string;
  extraFields?: Record<string, any>;
}): Promise<DispositivoRecord | null> {
  if (!supabaseGeral) return null;

  const mat = String(params.matricula || "").trim();
  const targetIp = normalizeIp(params.ip);
  const nowIso = params.ultimoAcesso || new Date().toISOString();
  const updatePayload: Record<string, any> = {
    status: params.status,
    ultimo_acesso: nowIso,
    ...(params.extraFields || {})
  };

  let matchingIds: number[] = [params.fallbackDeviceId];
  if (mat && targetIp) {
    const { data: userRows } = await supabaseGeral
      .from("dispositivos")
      .select("id, ip_dispositivo")
      .eq("matricula_usuario", mat);

    if (Array.isArray(userRows) && userRows.length > 0) {
      const sameIpIds = userRows
        .filter((r: any) => normalizeIp(r.ip_dispositivo) === targetIp)
        .map((r: any) => Number(r.id))
        .filter((id: number) => Number.isFinite(id));
      if (sameIpIds.length > 0) {
        matchingIds = Array.from(new Set([params.fallbackDeviceId, ...sameIpIds]));
      }
    }
  }

  const { data: updatedRows, error } = await supabaseGeral
    .from("dispositivos")
    .update(updatePayload)
    .eq("matricula_usuario", mat)
    .in("id", matchingIds)
    .select("*");

  if (error) throw error;

  const rows = (updatedRows || []) as DispositivoRecord[];
  return rows.find((r) => r.id === params.fallbackDeviceId) || rows[0] || null;
}

export async function verifyAccountPasswordInDb(params: {
  matricula?: string;
  email?: string;
  inputPassword: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { matricula, email, inputPassword } = params;
  const trimmedInput = inputPassword.trim();
  if (!trimmedInput) {
    return { ok: false, error: "Digite a senha da conta para continuar." };
  }

  if (!supabaseGeral) {
    return { ok: false, error: "Banco de dados indisponível no momento." };
  }

  const cleanMat = (matricula || "").trim();
  const cleanEmail = (email || "").trim().toLowerCase();

  let userRow: any = null;
  if (cleanMat) {
    const { data } = await supabaseGeral
      .from("usuarios")
      .select("matricula, email, senha")
      .eq("matricula", cleanMat)
      .maybeSingle();
    if (data) userRow = data;
  }

  if (!userRow && cleanEmail) {
    const { data } = await supabaseGeral
      .from("usuarios")
      .select("matricula, email, senha")
      .ilike("email", cleanEmail)
      .limit(1)
      .maybeSingle();
    if (data) userRow = data;
  }

  if (!userRow || !userRow.senha) {
    return { ok: false, error: "Não foi possível localizar as credenciais da conta." };
  }

  const matched = passwordsMatch(userRow.senha, trimmedInput);
  if (!matched) {
    return { ok: false, error: "Senha incorreta. Verifique e tente novamente." };
  }

  // Se ainda estiver em formato antigo (pc.seg2_, pc.seg_, pc_seg_, pc_sec_ ou texto puro), atualiza silenciosamente para pc.seg3_
  if (!isLatestScrambleFormat(userRow.senha)) {
    try {
      const upgraded = scramblePassword(trimmedInput);
      if (userRow.matricula) {
        await supabaseGeral.from("usuarios").update({ senha: upgraded }).eq("matricula", userRow.matricula);
      } else if (userRow.email) {
        await supabaseGeral.from("usuarios").update({ senha: upgraded }).ilike("email", userRow.email);
      }
    } catch {
      // silent upgrade best-effort
    }
  }

  return { ok: true };
}
