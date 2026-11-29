import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  CreditCard,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertCircle,
  X,
  User as UserIcon,
  Sparkles,
  Loader2,
  Eye,
  Receipt
} from "lucide-react";
import { supabaseAssinaturas, isSupabaseConfigured } from "../lib/supabase";

export interface AssinaturaRecord {
  id: string;
  matricula_usuario: string;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  plano: string;
  status: string;
  valor_mensal: number;
  data_inicio?: string | null;
  data_fim_periodo?: string | null;
  cancelar_no_fim?: boolean;
  criado_em?: string | null;
  atualizado_em?: string | null;
}

export interface PagamentoRecord {
  id: string;
  assinatura_id?: string | null;
  matricula_usuario: string;
  stripe_invoice_id?: string | null;
  stripe_payment_intent_id?: string | null;
  valor: number;
  moeda?: string;
  metodo_pagamento?: string;
  status_pagamento: string;
  pago_em?: string | null;
  criado_em?: string | null;
}

interface AssinaturasManagerProps {
  allUsers?: any[];
}

function isAssinaturaAtiva(status?: string | null): boolean {
  const s = (status || "").trim().toLowerCase();
  return s === "ativa" || s === "active";
}

function isPagamentoPago(status?: string | null): boolean {
  const s = (status || "").trim().toLowerCase();
  return s === "pago" || s === "paid";
}

function formatBRL(val?: number | string | null): string {
  const num = Number(val ?? 0);
  if (isNaN(num)) return "R$ 0,00";
  return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDateBR(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  } catch {
    return "—";
  }
}

export const AssinaturasManager: React.FC<AssinaturasManagerProps> = ({ allUsers = [] }) => {
  const [subTab, setSubTab] = useState<"assinaturas" | "pagamentos">("assinaturas");
  const [assinaturas, setAssinaturas] = useState<AssinaturaRecord[]>([]);
  const [pagamentos, setPagamentos] = useState<PagamentoRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"todos" | "ativa" | "gratuito">("todos");
  const [paymentFilter, setPaymentFilter] = useState<"todos" | "pago" | "pendente">("todos");
  const [selectedStudentMat, setSelectedStudentMat] = useState<string>("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured || !supabaseAssinaturas) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [{ data: assData, error: assErr }, { data: payData, error: payErr }] = await Promise.all([
        supabaseAssinaturas.from("assinaturas").select("*").order("criado_em", { ascending: false }),
        supabaseAssinaturas.from("pagamentos").select("*").order("criado_em", { ascending: false })
      ]);

      if (assErr) {
        console.error("Erro ao carregar assinaturas:", assErr);
        setFeedback({ type: "error", text: `Erro ao consultar assinaturas: ${assErr.message}` });
      } else {
        setAssinaturas((assData || []) as AssinaturaRecord[]);
      }

      if (payErr) {
        console.error("Erro ao carregar pagamentos:", payErr);
      } else {
        setPagamentos((payData || []) as PagamentoRecord[]);
      }
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Erro ao carregar dados de assinaturas." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const userByMat = useMemo(() => {
    const map = new Map<string, any>();
    allUsers.forEach((u) => {
      const mat = String(u.matricula || u.id || "").trim();
      if (mat) map.set(mat, u);
    });
    return map;
  }, [allUsers]);

  // Assinatura mais recente por matrícula (espelhando regra da plataforma de Cursos)
  const latestSubscriptionByMat = useMemo(() => {
    const map = new Map<string, AssinaturaRecord>();
    for (const row of assinaturas) {
      const mat = String(row.matricula_usuario || "").trim();
      if (!mat) continue;
      if (!map.has(mat)) {
        map.set(mat, row);
      }
    }
    return map;
  }, [assinaturas]);

  const studentSubscriptionRows = useMemo(() => {
    const mats = new Set<string>();
    allUsers.forEach((u) => {
      const mat = String(u.matricula || u.id || "").trim();
      if (mat) mats.add(mat);
    });
    assinaturas.forEach((a) => {
      const mat = String(a.matricula_usuario || "").trim();
      if (mat) mats.add(mat);
    });

    const rows = Array.from(mats).map((mat) => {
      const u = userByMat.get(mat);
      const latestSub = latestSubscriptionByMat.get(mat) || null;
      const active = latestSub ? isAssinaturaAtiva(latestSub.status) : false;
      const studentPayments = pagamentos.filter((p) => String(p.matricula_usuario || "").trim() === mat);
      return {
        matricula: mat,
        nome: u?.name || u?.nome || "Aluno",
        email: u?.email || "—",
        latestSub,
        isActive: active,
        planoExibido: active ? (latestSub?.plano || "Assinatura Completa") : "Plano Gratuito",
        valorExibido: active ? Number(latestSub?.valor_mensal ?? 20) : 0,
        paymentsCount: studentPayments.length,
        lastPayment: studentPayments[0] || null
      };
    });

    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter === "ativa" && !r.isActive) return false;
      if (statusFilter === "gratuito" && r.isActive) return false;
      if (!q) return true;
      return (
        r.matricula.toLowerCase().includes(q) ||
        r.nome.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.planoExibido.toLowerCase().includes(q)
      );
    });
  }, [allUsers, assinaturas, pagamentos, userByMat, latestSubscriptionByMat, searchQuery, statusFilter]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pagamentos.filter((p) => {
      const pago = isPagamentoPago(p.status_pagamento);
      if (paymentFilter === "pago" && !pago) return false;
      if (paymentFilter === "pendente" && pago) return false;
      if (!q) return true;
      const u = userByMat.get(String(p.matricula_usuario || "").trim());
      const name = String(u?.name || u?.nome || "").toLowerCase();
      const email = String(u?.email || "").toLowerCase();
      return (
        String(p.matricula_usuario || "").toLowerCase().includes(q) ||
        String(p.id || "").toLowerCase().includes(q) ||
        name.includes(q) ||
        email.includes(q)
      );
    });
  }, [pagamentos, paymentFilter, searchQuery, userByMat]);

  const stats = useMemo(() => {
    let ativasCount = 0;
    let mrr = 0;
    latestSubscriptionByMat.forEach((sub) => {
      if (isAssinaturaAtiva(sub.status)) {
        ativasCount += 1;
        mrr += Number(sub.valor_mensal ?? 20);
      }
    });
    const paidRows = pagamentos.filter((p) => isPagamentoPago(p.status_pagamento));
    const pendingRows = pagamentos.filter((p) => !isPagamentoPago(p.status_pagamento));
    const totalPaid = paidRows.reduce((acc, p) => acc + Number(p.valor ?? 0), 0);
    return {
      ativasCount,
      mrr,
      paidCount: paidRows.length,
      pendingCount: pendingRows.length,
      totalPaid
    };
  }, [latestSubscriptionByMat, pagamentos]);

  const selectedStudentDetails = useMemo(() => {
    if (!selectedStudentMat) return null;
    const u = userByMat.get(selectedStudentMat);
    const sub = latestSubscriptionByMat.get(selectedStudentMat) || null;
    const active = sub ? isAssinaturaAtiva(sub.status) : false;
    const history = pagamentos.filter((p) => String(p.matricula_usuario || "").trim() === selectedStudentMat);
    return {
      matricula: selectedStudentMat,
      nome: u?.name || u?.nome || "Aluno",
      email: u?.email || "—",
      latestSub: sub,
      isActive: active,
      history
    };
  }, [selectedStudentMat, userByMat, latestSubscriptionByMat, pagamentos]);

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="bg-gradient-to-r from-[#eff4fc] via-white to-white border border-blue-200/70 rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#0b439c] text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-900/15">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900 font-display tracking-tight">
              Assinaturas e Pagamentos
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Gerenciamento automático via Stripe · Acompanhe planos ativos (R$ 20,00/mês), renovações e comprovantes sincronizados.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="self-start sm:self-auto px-4 py-2.5 bg-white hover:bg-blue-50 text-[#0b439c] border border-blue-200 font-bold text-xs rounded-xl transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Atualizar
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Assinaturas Ativas
          </span>
          <strong className="text-2xl font-display font-black tabular-nums text-[#0b439c] mt-1 block">
            {stats.ativasCount}
          </strong>
          <span className="text-[11px] text-slate-500 mt-0.5 block">
            Sincronizadas pela Stripe
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Receita Mensal Ativa
          </span>
          <strong className="text-2xl font-display font-black tabular-nums text-emerald-700 mt-1 block">
            {formatBRL(stats.mrr)}
          </strong>
          <span className="text-[11px] text-slate-500 mt-0.5 block">
            Plano Completo R$ 20,00/mês
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Pagamentos Confirmados
          </span>
          <strong className="text-2xl font-display font-black tabular-nums text-emerald-700 mt-1 block">
            {stats.paidCount}
          </strong>
          <span className="text-[11px] text-slate-500 tabular-nums mt-0.5 block">
            Total recebido: {formatBRL(stats.totalPaid)}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Pagamentos Pendentes
          </span>
          <strong className="text-2xl font-display font-black tabular-nums text-amber-700 mt-1 block">
            {stats.pendingCount}
          </strong>
          <span className="text-[11px] text-slate-500 mt-0.5 block">
            Aguardando retorno da Stripe
          </span>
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
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="p-1 rounded-lg hover:bg-black/5 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Barra de Busca e Navegação Interna */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start">
          <button
            type="button"
            onClick={() => setSubTab("assinaturas")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === "assinaturas"
                ? "bg-white text-[#0b439c] shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Assinaturas por Aluno
          </button>
          <button
            type="button"
            onClick={() => setSubTab("pagamentos")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === "pagamentos"
                ? "bg-white text-[#0b439c] shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Histórico de Pagamentos ({pagamentos.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 lg:justify-end">
          <div className="relative flex-1 lg:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar por matrícula, nome ou e-mail..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-9 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0b439c] focus:bg-white transition-colors"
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

          {subTab === "assinaturas" ? (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-[#0b439c] cursor-pointer"
            >
              <option value="todos">Todos os planos</option>
              <option value="ativa">Somente Ativas</option>
              <option value="gratuito">Plano Gratuito</option>
            </select>
          ) : (
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as any)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-[#0b439c] cursor-pointer"
            >
              <option value="todos">Todos os pagamentos</option>
              <option value="pago">Pagos</option>
              <option value="pendente">Pendentes / Outros</option>
            </select>
          )}
        </div>
      </div>

      {/* Painel Espelho do Aluno Selecionado */}
      {selectedStudentDetails && (
        <div className="bg-gradient-to-br from-[#eff4fc] via-white to-white border border-blue-200 rounded-2xl p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-blue-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0b439c] text-white flex items-center justify-center font-black text-sm shrink-0">
                <UserIcon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-black text-base text-slate-900">
                  {selectedStudentDetails.nome}
                </h3>
                <p className="text-xs text-slate-500">
                  Matrícula <span className="font-mono tabular-nums text-slate-700 font-semibold">{selectedStudentDetails.matricula}</span> · {selectedStudentDetails.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedStudentMat("")}
              className="self-start sm:self-auto px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
            >
              Fechar detalhes
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Como aparece o plano no site de Cursos */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Plano Espelhado nos Cursos
                </span>
                {selectedStudentDetails.isActive ? (
                  <span className="text-xs font-extrabold text-emerald-700 inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    Assinatura Ativa
                  </span>
                ) : (
                  <span className="text-xs font-bold text-slate-500">
                    Plano Gratuito
                  </span>
                )}
              </div>

              <div>
                <h4 className="text-lg font-black text-slate-900">
                  {selectedStudentDetails.isActive
                    ? selectedStudentDetails.latestSub?.plano || "Assinatura Completa"
                    : "Plano Gratuito (Trilha 1: Lógica de Programação)"}
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  {selectedStudentDetails.isActive
                    ? `${formatBRL(selectedStudentDetails.latestSub?.valor_mensal ?? 20)}/mês · Acesso completo às trilhas, cursos, questionários e projetos do Studio PC.`
                    : "R$ 0,00 · Acesso gratuito restrito à Trilha 1."}
                </p>
              </div>

              {selectedStudentDetails.latestSub && (
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-400 block">Início do período</span>
                    <strong className="text-slate-800 tabular-nums">
                      {formatDateBR(selectedStudentDetails.latestSub.data_inicio)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Próxima renovação</span>
                    <strong className="text-slate-800 tabular-nums">
                      {formatDateBR(selectedStudentDetails.latestSub.data_fim_periodo)}
                    </strong>
                  </div>
                  {(selectedStudentDetails.latestSub.stripe_customer_id ||
                    selectedStudentDetails.latestSub.stripe_subscription_id) && (
                    <div className="col-span-2 pt-2 border-t border-slate-100 space-y-1 text-[11px] text-slate-500 font-mono">
                      {selectedStudentDetails.latestSub.stripe_customer_id && (
                        <div>Stripe Customer: {selectedStudentDetails.latestSub.stripe_customer_id}</div>
                      )}
                      {selectedStudentDetails.latestSub.stripe_subscription_id && (
                        <div>Stripe Subscription: {selectedStudentDetails.latestSub.stripe_subscription_id}</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Histórico de Cobranças do Aluno */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Histórico de Cobranças ({selectedStudentDetails.history.length})
                </span>
                <Receipt className="w-4 h-4 text-slate-400" />
              </div>

              {selectedStudentDetails.history.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  Nenhum pagamento registrado via Stripe para esta matrícula.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto pr-1">
                  {selectedStudentDetails.history.map((pay) => {
                    const pago = isPagamentoPago(pay.status_pagamento);
                    return (
                      <div
                        key={pay.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <strong className="text-slate-900 tabular-nums">{formatBRL(pay.valor)}</strong>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className={`font-bold ${pago ? "text-emerald-700" : "text-amber-700"}`}>
                              {pay.status_pagamento}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {(pay.metodo_pagamento || "stripe").toUpperCase()} ·{" "}
                            {pay.pago_em ? `Pago em ${formatDateBR(pay.pago_em)}` : `Criado em ${formatDateBR(pay.criado_em)}`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lista Principal */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#0b439c]" />
          <span className="text-xs font-semibold">Carregando assinaturas e pagamentos...</span>
        </div>
      ) : subTab === "assinaturas" ? (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Aluno / Matrícula</th>
                  <th className="py-3.5 px-4">Plano · Status</th>
                  <th className="py-3.5 px-4 text-right">Valor Mensal</th>
                  <th className="py-3.5 px-4">Próxima Renovação</th>
                  <th className="py-3.5 px-5 text-right">Visualizar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {studentSubscriptionRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400 font-medium">
                      Nenhum registro encontrado para os filtros aplicados.
                    </td>
                  </tr>
                ) : (
                  studentSubscriptionRows.map((row) => (
                    <tr
                      key={row.matricula}
                      className={`transition-colors ${
                        selectedStudentMat === row.matricula ? "bg-blue-50/40" : "hover:bg-slate-50/80"
                      }`}
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-slate-900">{row.nome}</div>
                        <div className="text-[11px] text-slate-500">
                          Mat. <span className="font-mono tabular-nums text-slate-700 font-semibold">{row.matricula}</span> · {row.email}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{row.planoExibido}</span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          {row.isActive ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              {row.latestSub?.status || "ativa"}
                            </span>
                          ) : (
                            <span className="text-slate-500 font-semibold">
                              {row.latestSub?.status || "gratuito"}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-extrabold tabular-nums text-slate-900">
                        {formatBRL(row.valorExibido)}/mês
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 tabular-nums">
                        {row.latestSub?.data_fim_periodo ? formatDateBR(row.latestSub.data_fim_periodo) : "—"}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedStudentMat(row.matricula)}
                          className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#0b439c] font-bold text-[11px] rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Detalhes
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Aluno / Matrícula</th>
                  <th className="py-3.5 px-4 text-right">Valor</th>
                  <th className="py-3.5 px-4">Método</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Pago em</th>
                  <th className="py-3.5 px-5 text-right">Referência Stripe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                      Nenhum pagamento registrado.
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((pay) => {
                    const u = userByMat.get(String(pay.matricula_usuario || "").trim());
                    const pago = isPagamentoPago(pay.status_pagamento);
                    return (
                      <tr key={pay.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="font-bold text-slate-900">{u?.name || u?.nome || "Aluno"}</div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {pay.matricula_usuario}{u?.email ? ` · ${u.email}` : ""}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-extrabold tabular-nums text-slate-900">
                          {formatBRL(pay.valor)}
                        </td>
                        <td className="py-3.5 px-4 uppercase font-semibold text-slate-600">
                          {pay.metodo_pagamento || "stripe"}
                        </td>
                        <td className="py-3.5 px-4">
                          {pago ? (
                            <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              {pay.status_pagamento}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                              {pay.status_pagamento}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 tabular-nums">
                          {pay.pago_em ? formatDateBR(pay.pago_em) : `Criado ${formatDateBR(pay.criado_em)}`}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono text-[11px] text-slate-500">
                          {pay.stripe_invoice_id || pay.stripe_payment_intent_id || pay.id}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
