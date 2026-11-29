import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Laptop,
  Smartphone,
  Tablet,
  Monitor,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Unlock,
  Trash2,
  Eye,
  EyeOff,
  Star,
  RefreshCw,
  Mail,
  CheckCircle2,
  AlertCircle,
  Clock,
  Globe,
  X,
  KeyRound,
  Loader2,
  Search
} from "lucide-react";
import { supabaseGeral, isSupabaseConfigured } from "../lib/supabase";
import {
  ClientDeviceInfo,
  DispositivoRecord,
  fetchClientInfo,
  matchDeviceRecord,
  verifyAccountPasswordInDb
} from "../lib/deviceDetection";

interface DispositivosManagerProps {
  currentUserMatricula: string;
  currentUserEmail: string;
  currentUserName?: string;
  allUsers?: any[];
  currentDeviceId?: number | null;
  onCurrentDeviceTerminated: () => Promise<void> | void;
  onDeviceUpdated?: (updated: DispositivoRecord) => void;
}

type PasswordActionType = "reveal_ip" | "block" | "delete";
type StatusFilter = "todos" | "liberado" | "pendente" | "bloqueado";

export const DispositivosManager: React.FC<DispositivosManagerProps> = ({
  currentUserMatricula,
  currentUserEmail,
  allUsers = [],
  currentDeviceId = null,
  onCurrentDeviceTerminated,
  onDeviceUpdated
}) => {
  const [devices, setDevices] = useState<DispositivoRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [clientInfo, setClientInfo] = useState<ClientDeviceInfo | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [revealedIpIds, setRevealedIpIds] = useState<Record<number, boolean>>({});
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busyDeviceId, setBusyDeviceId] = useState<number | null>(null);

  // Modal de verificação por senha (Ver IP, Bloquear, Excluir)
  const [passwordModal, setPasswordModal] = useState<{
    action: PasswordActionType;
    device: DispositivoRecord;
  } | null>(null);
  const [passwordInput, setPasswordInput] = useState("");
  const [showPasswordInput, setShowPasswordInput] = useState(false);
  const [passwordModalError, setPasswordModalError] = useState<string | null>(null);
  const [passwordModalLoading, setPasswordModalLoading] = useState(false);

  // Modal de verificação por e-mail (Liberar dispositivo atual pendente ou qualquer bloqueado)
  const [emailVerifyModal, setEmailVerifyModal] = useState<{
    device: DispositivoRecord;
    email: string;
    token: string;
    code: string;
    sending: boolean;
    verifying: boolean;
    error: string | null;
    sent: boolean;
  } | null>(null);

  const userByMat = useMemo(() => {
    const map = new Map<string, { matricula: string; nome: string; email: string }>();
    allUsers.forEach((u) => {
      const mat = String(u.matricula || u.id || "").trim();
      if (!mat) return;
      map.set(mat, {
        matricula: mat,
        nome: String(u.name || u.nome || "Usuário").trim(),
        email: String(u.email || "").trim()
      });
    });
    return map;
  }, [allUsers]);

  const loadDevices = useCallback(async () => {
    if (!isSupabaseConfigured || !supabaseGeral) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [info, { data, error }] = await Promise.all([
        fetchClientInfo(),
        supabaseGeral
          .from("dispositivos")
          .select("*")
          .order("ultimo_acesso", { ascending: false })
          .order("e_principal", { ascending: false })
      ]);

      setClientInfo(info);
      if (error) {
        console.error("Erro ao carregar dispositivos:", error);
        setFeedback({ type: "error", text: "Não foi possível carregar os dispositivos no banco de dados." });
      } else {
        setDevices((data || []) as DispositivoRecord[]);
      }
    } catch (err) {
      console.error("Erro ao buscar dispositivos:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const detectedCurrentId = useMemo(() => {
    const ownDevices = devices.filter(
      (d) => String(d.matricula_usuario || "").trim() === String(currentUserMatricula || "").trim()
    );
    if (ownDevices.length === 0) return null;
    if (currentDeviceId && ownDevices.some((d) => d.id === currentDeviceId)) return currentDeviceId;
    if (!clientInfo) return null;
    return matchDeviceRecord(ownDevices, clientInfo)?.id ?? null;
  }, [devices, currentUserMatricula, currentDeviceId, clientInfo]);

  const stats = useMemo(() => {
    return {
      total: devices.length,
      liberados: devices.filter((d) => d.status === "liberado").length,
      pendentes: devices.filter((d) => d.status === "pendente").length,
      bloqueados: devices.filter((d) => d.status === "bloqueado").length
    };
  }, [devices]);

  const enrichedAndFilteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return devices
      .map((device) => {
        const mat = String(device.matricula_usuario || "").trim();
        const owner = userByMat.get(mat);
        return {
          device,
          ownerName: owner?.nome || "Usuário",
          ownerEmail: owner?.email || "",
          ownerMatricula: mat
        };
      })
      .filter(({ device, ownerName, ownerEmail, ownerMatricula }) => {
        if (statusFilter !== "todos" && device.status !== statusFilter) return false;
        if (!q) return true;
        return (
          ownerMatricula.toLowerCase().includes(q) ||
          ownerName.toLowerCase().includes(q) ||
          ownerEmail.toLowerCase().includes(q)
        );
      });
  }, [devices, userByMat, searchQuery, statusFilter]);

  const formatDateTime = (iso?: string | null) => {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch {
      return "—";
    }
  };

  const renderDeviceIcon = (modelo?: string | null) => {
    const m = (modelo || "").toLowerCase();
    if (m.includes("iphone") || m.includes("celular")) {
      return <Smartphone className="w-5 h-5" />;
    }
    if (m.includes("ipad") || m.includes("tablet")) {
      return <Tablet className="w-5 h-5" />;
    }
    if (m.includes("windows") || m.includes("mac") || m.includes("chromebook") || m.includes("linux")) {
      return <Laptop className="w-5 h-5" />;
    }
    return <Monitor className="w-5 h-5" />;
  };

  const openPasswordPrompt = (action: PasswordActionType, device: DispositivoRecord) => {
    if (action === "reveal_ip" && revealedIpIds[device.id]) {
      setRevealedIpIds((prev) => {
        const next = { ...prev };
        delete next[device.id];
        return next;
      });
      return;
    }
    setPasswordInput("");
    setShowPasswordInput(false);
    setPasswordModalError(null);
    setPasswordModal({ action, device });
  };

  const handleConfirmPasswordAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordModal || !supabaseGeral) return;

    setPasswordModalLoading(true);
    setPasswordModalError(null);

    try {
      const check = await verifyAccountPasswordInDb({
        matricula: currentUserMatricula,
        email: currentUserEmail,
        inputPassword: passwordInput
      });

      if (!check.ok) {
        setPasswordModalError(check.error || "Senha incorreta.");
        setPasswordModalLoading(false);
        return;
      }

      const { action, device } = passwordModal;
      const isCurrent = detectedCurrentId !== null && device.id === detectedCurrentId;

      if (action === "reveal_ip") {
        setRevealedIpIds((prev) => ({ ...prev, [device.id]: true }));
        setPasswordModal(null);
        setPasswordInput("");
      } else if (action === "block") {
        const nowIso = new Date().toISOString();
        const { error } = await supabaseGeral
          .from("dispositivos")
          .update({
            status: "bloqueado",
            e_principal: false,
            ultimo_acesso: nowIso
          })
          .eq("id", device.id)
          .eq("matricula_usuario", device.matricula_usuario);

        if (error) throw error;

        setPasswordModal(null);
        setPasswordInput("");
        setFeedback({ type: "success", text: `Dispositivo "${device.modelo_dispositivo}" bloqueado com sucesso.` });

        if (isCurrent) {
          await onCurrentDeviceTerminated();
          return;
        }
        await loadDevices();
      } else if (action === "delete") {
        const { error } = await supabaseGeral
          .from("dispositivos")
          .delete()
          .eq("id", device.id)
          .eq("matricula_usuario", device.matricula_usuario);

        if (error) throw error;

        setPasswordModal(null);
        setPasswordInput("");
        setFeedback({ type: "success", text: `Dispositivo "${device.modelo_dispositivo}" excluído com sucesso.` });

        if (isCurrent) {
          await onCurrentDeviceTerminated();
          return;
        }
        await loadDevices();
      }
    } catch (err: any) {
      setPasswordModalError(err?.message || "Erro ao executar ação no dispositivo.");
    } finally {
      setPasswordModalLoading(false);
    }
  };

  const requestDeviceEmailCode = async (device: DispositivoRecord, emailToSend: string) => {
    setEmailVerifyModal({
      device,
      email: emailToSend,
      token: "",
      code: "",
      sending: true,
      verifying: false,
      error: null,
      sent: false
    });

    try {
      const res = await fetch("/api/auth/request-device-verification-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailToSend,
          deviceModel: device.modelo_dispositivo || "Computador",
          browser: device.navegador || "Navegador Web",
          ip: device.ip_dispositivo
        })
      });
      const data = await res.json();
      if (!res.ok) {
        const errMsg =
          data?.code === "MISSING_SMTP_PASS" || data?.error === "MISSING_SMTP_PASS"
            ? "Envio indisponível: variável SMTP_PASS não configurada nos Secrets do servidor."
            : data?.error || data?.message || "Não foi possível enviar o código por e-mail.";
        setEmailVerifyModal((prev) => (prev ? { ...prev, sending: false, error: errMsg } : null));
        return;
      }

      setEmailVerifyModal((prev) =>
        prev ? { ...prev, sending: false, token: data.token || "", sent: true } : null
      );
    } catch (err: any) {
      setEmailVerifyModal((prev) =>
        prev ? { ...prev, sending: false, error: err?.message || "Erro de rede ao solicitar código." } : null
      );
    }
  };

  const handleReleaseOrUnblock = async (device: DispositivoRecord) => {
    if (!supabaseGeral) return;
    setFeedback(null);

    const isCurrent = detectedCurrentId !== null && device.id === detectedCurrentId;
    const requiresEmailVerification =
      device.status === "bloqueado" || (isCurrent && device.status === "pendente");

    if (requiresEmailVerification) {
      const owner = userByMat.get(String(device.matricula_usuario || "").trim());
      const targetEmail =
        owner?.email ||
        (String(device.matricula_usuario || "").trim() === String(currentUserMatricula || "").trim()
          ? currentUserEmail
          : "");
      if (!targetEmail) {
        setFeedback({ type: "error", text: "E-mail do titular do dispositivo não localizado para envio do código." });
        return;
      }
      await requestDeviceEmailCode(device, targetEmail);
      return;
    }

    // Outro dispositivo pendente -> libera direto no banco
    setBusyDeviceId(device.id);
    try {
      const nowIso = new Date().toISOString();
      const { data: updatedRows, error } = await supabaseGeral
        .from("dispositivos")
        .update({ status: "liberado", ultimo_acesso: nowIso })
        .eq("id", device.id)
        .eq("matricula_usuario", device.matricula_usuario)
        .select("*")
        .single();

      if (error) throw error;
      if (updatedRows && onDeviceUpdated) onDeviceUpdated(updatedRows as DispositivoRecord);
      setFeedback({ type: "success", text: `Dispositivo "${device.modelo_dispositivo}" liberado com sucesso!` });
      await loadDevices();
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Erro ao liberar dispositivo." });
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleVerifyEmailCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailVerifyModal || !supabaseGeral) return;
    const cleanCode = emailVerifyModal.code.trim();
    if (cleanCode.length !== 6) {
      setEmailVerifyModal((prev) => (prev ? { ...prev, error: "Digite os 6 dígitos enviados ao e-mail." } : null));
      return;
    }

    setEmailVerifyModal((prev) => (prev ? { ...prev, verifying: true, error: null } : null));

    try {
      const res = await fetch("/api/auth/verify-device-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailVerifyModal.email,
          code: cleanCode,
          token: emailVerifyModal.token
        })
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setEmailVerifyModal((prev) =>
          prev ? { ...prev, verifying: false, error: data?.error || "Código inválido ou expirado." } : null
        );
        return;
      }

      const nowIso = new Date().toISOString();
      const { data: updatedRow, error: dbErr } = await supabaseGeral
        .from("dispositivos")
        .update({ status: "liberado", ultimo_acesso: nowIso })
        .eq("id", emailVerifyModal.device.id)
        .eq("matricula_usuario", emailVerifyModal.device.matricula_usuario)
        .select("*")
        .single();

      if (dbErr) throw dbErr;
      if (updatedRow && onDeviceUpdated) onDeviceUpdated(updatedRow as DispositivoRecord);

      setEmailVerifyModal(null);
      setFeedback({ type: "success", text: "Dispositivo verificado e liberado com sucesso!" });
      await loadDevices();
    } catch (err: any) {
      setEmailVerifyModal((prev) =>
        prev ? { ...prev, verifying: false, error: err?.message || "Erro ao validar código." } : null
      );
    }
  };

  const handleSetPrincipal = async (device: DispositivoRecord) => {
    if (!supabaseGeral || device.status === "bloqueado") return;
    setBusyDeviceId(device.id);
    setFeedback(null);
    try {
      const { error: resetErr } = await supabaseGeral
        .from("dispositivos")
        .update({ e_principal: false })
        .eq("matricula_usuario", device.matricula_usuario);
      if (resetErr) throw resetErr;

      const { data: updatedRow, error: setErr } = await supabaseGeral
        .from("dispositivos")
        .update({ e_principal: true })
        .eq("id", device.id)
        .eq("matricula_usuario", device.matricula_usuario)
        .select("*")
        .single();
      if (setErr) throw setErr;

      if (updatedRow && onDeviceUpdated) onDeviceUpdated(updatedRow as DispositivoRecord);
      setFeedback({ type: "success", text: `"${device.modelo_dispositivo}" definido como dispositivo principal.` });
      await loadDevices();
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Erro ao definir dispositivo principal." });
    } finally {
      setBusyDeviceId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="bg-gradient-to-r from-[#eff4fc] via-white to-white border border-blue-200/70 rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#0b439c] text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-900/15">
            <Laptop className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900 font-display tracking-tight">
              Dispositivos Conectados
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Controle geral de aparelhos cadastrados na plataforma, liberação por e-mail e IPs protegidos por senha.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadDevices}
          disabled={loading}
          className="self-start sm:self-auto px-4 py-2.5 bg-white hover:bg-blue-50 text-[#0b439c] border border-blue-200 font-bold text-xs rounded-xl transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Atualizar
        </button>
      </div>

      {/* Resumo por Status (Clicável para filtrar) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter("todos")}
          className={`text-left rounded-2xl p-4 border transition-all cursor-pointer ${
            statusFilter === "todos"
              ? "bg-blue-50/70 border-blue-300 shadow-xs"
              : "bg-white border-slate-200 hover:border-blue-200"
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Total Registrados
          </span>
          <strong className="text-2xl font-display font-black tabular-nums text-[#0b439c] mt-1 block">
            {stats.total}
          </strong>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("liberado")}
          className={`text-left rounded-2xl p-4 border transition-all cursor-pointer ${
            statusFilter === "liberado"
              ? "bg-emerald-50/80 border-emerald-300 shadow-xs"
              : "bg-white border-slate-200 hover:border-emerald-200"
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
            Liberados
          </span>
          <strong className="text-2xl font-display font-black tabular-nums text-emerald-700 mt-1 block">
            {stats.liberados}
          </strong>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("pendente")}
          className={`text-left rounded-2xl p-4 border transition-all cursor-pointer ${
            statusFilter === "pendente"
              ? "bg-amber-50/80 border-amber-300 shadow-xs"
              : "bg-white border-slate-200 hover:border-amber-200"
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 block">
            Pendentes
          </span>
          <strong className="text-2xl font-display font-black tabular-nums text-amber-700 mt-1 block">
            {stats.pendentes}
          </strong>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("bloqueado")}
          className={`text-left rounded-2xl p-4 border transition-all cursor-pointer ${
            statusFilter === "bloqueado"
              ? "bg-rose-50/80 border-rose-300 shadow-xs"
              : "bg-white border-slate-200 hover:border-rose-200"
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 block">
            Bloqueados
          </span>
          <strong className="text-2xl font-display font-black tabular-nums text-rose-700 mt-1 block">
            {stats.bloqueados}
          </strong>
        </button>
      </div>

      {/* Barra de Pesquisa por Matrícula, Nome e E-mail + Filtro de Status */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar por matrícula, nome ou e-mail do usuário..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-9 py-2.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0b439c] focus:bg-white transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              title="Limpar pesquisa"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
          {(
            [
              { id: "todos", label: "Todos" },
              { id: "liberado", label: "Liberados" },
              { id: "pendente", label: "Pendentes" },
              { id: "bloqueado", label: "Bloqueados" }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-white text-[#0b439c] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Lista de Dispositivos */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#0b439c]" />
            <h3 className="text-sm font-extrabold text-slate-900">
              Dispositivos Registrados ({enrichedAndFilteredDevices.length})
            </h3>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            IP protegido por senha da conta
          </span>
        </div>

        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[#0b439c]" />
            <span className="text-xs font-semibold">Carregando dispositivos...</span>
          </div>
        ) : enrichedAndFilteredDevices.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Laptop className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              {searchQuery || statusFilter !== "todos"
                ? "Nenhum dispositivo encontrado para os filtros informados."
                : "Nenhum dispositivo registrado na plataforma."}
            </p>
            <p className="text-xs text-slate-500">
              {searchQuery || statusFilter !== "todos"
                ? "Tente limpar a pesquisa ou selecionar outro status."
                : "Os dispositivos são capturados automaticamente ao cadastrar, entrar ou restaurar a sessão."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {enrichedAndFilteredDevices.map(({ device, ownerName, ownerEmail, ownerMatricula }) => {
              const isCurrent = detectedCurrentId !== null && device.id === detectedCurrentId;
              const isIpRevealed = !!revealedIpIds[device.id];
              const isBusy = busyDeviceId === device.id;

              const statusInfo =
                device.status === "liberado"
                  ? {
                      label: "Liberado",
                      cls: "text-emerald-700",
                      icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    }
                  : device.status === "bloqueado"
                  ? {
                      label: "Bloqueado",
                      cls: "text-rose-700",
                      icon: <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                    }
                  : {
                      label: "Pendente",
                      cls: "text-amber-700",
                      icon: <Clock className="w-3.5 h-3.5 text-amber-600" />
                    };

              return (
                <div
                  key={device.id}
                  className={`p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                    isCurrent ? "bg-blue-50/35" : "hover:bg-slate-50/70"
                  }`}
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div
                      className={`p-3 rounded-xl shrink-0 border ${
                        device.status === "bloqueado"
                          ? "bg-rose-50 text-rose-600 border-rose-200"
                          : isCurrent
                          ? "bg-[#0b439c] text-white border-[#0b439c]"
                          : "bg-blue-50/70 text-[#0b439c] border-blue-100"
                      }`}
                    >
                      {renderDeviceIcon(device.modelo_dispositivo)}
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="font-extrabold text-sm text-slate-900">
                          {device.modelo_dispositivo || "Computador"}
                        </span>
                        <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                        <span className="text-xs font-medium text-slate-600">
                          {device.navegador || "Navegador Web"}
                        </span>
                        <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                        <span className={`inline-flex items-center gap-1 text-xs font-bold ${statusInfo.cls}`}>
                          {statusInfo.icon}
                          {statusInfo.label}
                        </span>
                        {device.e_principal && (
                          <>
                            <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                              Principal
                            </span>
                          </>
                        )}
                        {isCurrent && (
                          <>
                            <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                            <span className="text-xs font-extrabold text-[#0b439c]">
                              Sessão atual
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                        <span className="font-bold text-slate-800">{ownerName}</span>
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-700">Mat. {ownerMatricula}</span>
                        {ownerEmail && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="text-slate-500 truncate max-w-[260px]">{ownerEmail}</span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <div className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                          <Globe className="w-3.5 h-3.5 text-slate-400" />
                          <span className="font-semibold text-slate-700">
                            {isIpRevealed ? device.ip_dispositivo : "•••.•••.•••.•••"}
                          </span>
                          <button
                            type="button"
                            onClick={() => openPasswordPrompt("reveal_ip", device)}
                            className="p-1 rounded-md hover:bg-slate-200/70 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
                            title={isIpRevealed ? "Ocultar IP" : "Ver IP (requer senha)"}
                          >
                            {isIpRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        <span className="tabular-nums">
                          Último acesso: <strong className="text-slate-700 font-semibold">{formatDateTime(device.ultimo_acesso)}</strong>
                        </span>
                        <span className="tabular-nums">
                          Registrado: <strong className="text-slate-700 font-semibold">{formatDateTime(device.criado_em)}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Ações */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!device.e_principal && device.status !== "bloqueado" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSetPrincipal(device)}
                        className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Star className="w-3.5 h-3.5" />
                        Tornar Principal
                      </button>
                    )}

                    {(device.status === "pendente" || device.status === "bloqueado") && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReleaseOrUnblock(device)}
                        className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs whitespace-nowrap"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        {device.status === "bloqueado" ? "Desbloquear" : "Liberar"}
                      </button>
                    )}

                    {device.status !== "bloqueado" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openPasswordPrompt("block", device)}
                        className="px-3 py-2 bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-200 font-bold text-xs rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Bloquear
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openPasswordPrompt("delete", device)}
                      className="px-3 py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-bold text-xs rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Excluir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: Confirmação de Senha (Ver IP / Bloquear / Excluir) */}
      {passwordModal && (
        <div
          className="fixed inset-0 z-[220] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!passwordModalLoading) setPasswordModal(null);
          }}
        >
          <form
            onSubmit={handleConfirmPasswordAction}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`p-2.5 rounded-xl ${
                    passwordModal.action === "reveal_ip"
                      ? "bg-blue-50 text-[#0b439c]"
                      : "bg-rose-50 text-rose-600"
                  }`}
                >
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-base text-slate-900">
                    {passwordModal.action === "reveal_ip"
                      ? "Visualizar Endereço IP"
                      : passwordModal.action === "block"
                      ? "Bloquear Dispositivo"
                      : "Excluir Dispositivo"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {passwordModal.device.modelo_dispositivo} · {passwordModal.device.navegador}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={passwordModalLoading}
                onClick={() => setPasswordModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(passwordModal.action === "block" || passwordModal.action === "delete") &&
              detectedCurrentId === passwordModal.device.id && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                  Atenção: este é o seu dispositivo atual. Ao confirmar esta ação, sua sessão será encerrada imediatamente.
                </div>
              )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                Digite a senha da sua conta
              </label>
              <div className="relative">
                <input
                  type={showPasswordInput ? "text" : "password"}
                  autoFocus
                  required
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (passwordModalError) setPasswordModalError(null);
                  }}
                  placeholder="Sua senha de acesso"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-[#0b439c] focus:bg-white rounded-xl pl-4 pr-11 py-2.5 text-sm font-medium text-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswordInput((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  {showPasswordInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {passwordModalError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{passwordModalError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={passwordModalLoading}
                onClick={() => setPasswordModal(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={passwordModalLoading || !passwordInput.trim()}
                className={`px-5 py-2.5 font-extrabold text-xs rounded-xl text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 ${
                  passwordModal.action === "reveal_ip"
                    ? "bg-[#0b439c] hover:bg-blue-800"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {passwordModalLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmar</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Verificação de 6 dígitos por E-mail para Liberar / Desbloquear */}
      {emailVerifyModal && (
        <div
          className="fixed inset-0 z-[220] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!emailVerifyModal.verifying) setEmailVerifyModal(null);
          }}
        >
          <form
            onSubmit={handleVerifyEmailCodeSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-50 text-[#0b439c]">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-base text-slate-900">
                    Verificação de Dispositivo por E-mail
                  </h3>
                  <p className="text-xs text-slate-500">
                    {emailVerifyModal.device.modelo_dispositivo} · {emailVerifyModal.device.navegador}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={emailVerifyModal.verifying}
                onClick={() => setEmailVerifyModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-600 space-y-1">
              {emailVerifyModal.sending ? (
                <div className="flex items-center gap-2 font-semibold text-[#0b439c]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enviando código de 6 dígitos para {emailVerifyModal.email}...</span>
                </div>
              ) : (
                <p>
                  Enviamos um código de verificação de 6 dígitos para{" "}
                  <strong className="text-slate-900">{emailVerifyModal.email}</strong>.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Código de 6 dígitos
                </label>
                <button
                  type="button"
                  disabled={emailVerifyModal.sending || emailVerifyModal.verifying}
                  onClick={() => requestDeviceEmailCode(emailVerifyModal.device, emailVerifyModal.email)}
                  className="text-xs font-bold text-[#0b439c] hover:underline disabled:opacity-50 cursor-pointer"
                >
                  Reenviar código
                </button>
              </div>
              <input
                type="text"
                maxLength={6}
                autoFocus
                value={emailVerifyModal.code}
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setEmailVerifyModal((prev) => (prev ? { ...prev, code: clean, error: null } : null));
                }}
                placeholder="000000"
                className="w-full text-center font-mono text-2xl font-black tracking-[0.4em] bg-slate-50 border-2 border-slate-200 focus:border-[#0b439c] focus:bg-white rounded-xl py-3 text-slate-900 focus:outline-none"
              />
            </div>

            {emailVerifyModal.error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{emailVerifyModal.error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={emailVerifyModal.verifying}
                onClick={() => setEmailVerifyModal(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={emailVerifyModal.verifying || emailVerifyModal.sending || emailVerifyModal.code.length !== 6}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-xl inline-flex items-center gap-2 cursor-pointer"
              >
                {emailVerifyModal.verifying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmar e Liberar</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
