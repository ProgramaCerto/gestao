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

export function isLoopbackIp(ip: string | null | undefined): boolean {
  const clean = (ip || "").trim().toLowerCase();
  return !clean || clean === "127.0.0.1" || clean === "::1" || clean === "::ffff:127.0.0.1" || clean === "localhost";
}

export async function fetchClientInfo(): Promise<ClientDeviceInfo> {
  const fallbackUa = typeof navigator !== "undefined" ? navigator.userAgent : "";
  try {
    const res = await fetch("/api/auth/client-info", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      const ip = String(data?.ip || "127.0.0.1").trim();
      const userAgent = String(data?.userAgent || fallbackUa || "").trim();
      return {
        ip,
        userAgent,
        modelo_dispositivo: detectDeviceModel(userAgent),
        navegador: detectBrowser(userAgent)
      };
    }
  } catch {
    // fallback below
  }

  return {
    ip: "127.0.0.1",
    userAgent: fallbackUa,
    modelo_dispositivo: detectDeviceModel(fallbackUa),
    navegador: detectBrowser(fallbackUa)
  };
}

export function matchDeviceRecord(
  devices: DispositivoRecord[],
  info: ClientDeviceInfo
): DispositivoRecord | null {
  if (!Array.isArray(devices) || devices.length === 0) return null;

  const exactMatch = devices.find(
    (d) =>
      String(d.ip_dispositivo || "").trim() === info.ip &&
      String(d.modelo_dispositivo || "").trim() === info.modelo_dispositivo &&
      String(d.navegador || "").trim() === info.navegador
  );
  if (exactMatch) return exactMatch;

  if (!isLoopbackIp(info.ip)) {
    const ipMatch = devices.find((d) => String(d.ip_dispositivo || "").trim() === info.ip);
    if (ipMatch) return ipMatch;
  }

  return null;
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

  // Se ainda estiver em formato antigo (pc.seg_, pc_sec_ ou texto puro), atualiza silenciosamente para pc.seg2_
  if (!isLatestScrambleFormat(userRow.senha)) {
    try {
      const upgraded = scramblePassword(trimmedInput);
      if (userRow.matricula) {
        await supabaseGeral.from("usuarios").update({ senha: upgraded }).eq("matricula", userRow.matricula);
      } else if (userRow.email) {
        await supabaseGeral.from("usuarios").update({ senha: upgraded }).eq("email", userRow.email);
      }
    } catch {
      // silent upgrade best-effort
    }
  }

  return { ok: true };
}
