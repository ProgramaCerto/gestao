export interface TermClause {
  number: number;
  title: string;
  paragraphs: string[];
  subitems?: {
    letter?: string;
    text: string;
  }[];
}

export const OFFICIAL_TERMS_CLAUSES: TermClause[] = [
  {
    number: 1,
    title: "Sobre o Portal de Gestão (Exclusivo para Gestores)",
    paragraphs: [
      "1.1. Este Termo de Uso estabelece as regras para a utilização do Gestão Cursos Programa Certo, o painel administrativo exclusivo destinado a gestores, coordenadores e administradores autorizados.",
      "1.2. Este ambiente é separado do portal de acesso dos alunos e concentra as ferramentas para administração de trilhas, cursos, aulas, projetos, usuários, atendimentos, documentos oficiais, ocorrências, notificações, dispositivos e assinaturas.",
      "1.3. Ao criar uma conta administrativa ou acessar este painel, o gestor concorda integralmente com todas as responsabilidades aqui descritas.",
    ],
  },
  {
    number: 2,
    title: "Cadastro, Credenciais e Acesso Administrativo",
    paragraphs: [
      "2.1. O acesso ao portal é restrito a gestores autorizados, mediante cadastro com nome completo, e-mail válido, matrícula administrativa e senha pessoal.",
      "2.2. Cada conta de gestão é estritamente individual e intransferível. É proibido compartilhar login, senha ou sessão aberta com estudantes ou terceiros não autorizados.",
      "2.3. Novos aparelhos ou navegadores utilizados pelo gestor podem passar por aprovação de segurança na aba Dispositivos antes de liberar o acesso completo ao painel.",
    ],
  },
  {
    number: 3,
    title: "Gestão das Assinaturas Mensais dos Estudantes (R$ 20,00/mês)",
    paragraphs: [
      "3.1. A plataforma de cursos destinada aos estudantes opera com cobrança de assinatura mensal no valor de R$ 20,00 (vinte reais) por mês dos estudantes cadastrados que contratam o plano completo de acesso aos cursos e recursos.",
      "3.2. Pela aba Assinaturas deste portal, o gestor acompanha planos ativos (R$ 20,00/mês), renovações mensais, pagamentos realizados, pendências e cancelamentos sincronizados com o processador de pagamentos (Stripe).",
      "3.3. O gestor compromete-se a utilizar os dados financeiros exclusivamente para conferência administrativa, suporte ao estudante e regularização de matrícula, sendo vedada qualquer cobrança paralela não autorizada.",
    ],
  },
  {
    number: 4,
    title: "Administração de Usuários, Bloqueios e Ocorrências",
    paragraphs: [
      "4.1. O gestor autorizado pode gerenciar contas de estudantes e colaboradores, liberar ou bloquear acessos mediante motivo registrado e acompanhar ocorrências disciplinares ou operacionais.",
      "4.2. Toda suspensão, desbloqueio, registro de ocorrência ou envio de notificação deve seguir critérios objetivos, transparência e respeito institucional, mantendo registro auditável no sistema.",
    ],
  },
  {
    number: 5,
    title: "Gestão de Cursos, Trilhas, Aulas e Projetos",
    paragraphs: [
      "5.1. O gestor pode cadastrar, editar e organizar trilhas de estudo, cursos, aulas, partes explicativas, testes de fixação e avaliar projetos enviados pelos estudantes.",
      "5.2. Todo material didático publicado ou editado no painel é de uso exclusivo do Programa Certo, devendo preservar qualidade técnica, clareza e proteção contra reprodução externa não autorizada.",
    ],
  },
  {
    number: 6,
    title: "Documentos Oficiais e Central de Atendimento",
    paragraphs: [
      "6.1. O módulo de Documentos permite redigir, organizar em pastas, incluir assinaturas institucionais e emitir documentos oficiais em PDF. O gestor é responsável pela exatidão das informações inseridas.",
      "6.2. Os chamados abertos pelos estudantes na Central de Atendimento devem ser respondidos com clareza, cordialidade e dentro das diretrizes da instituição.",
    ],
  },
  {
    number: 7,
    title: "Condutas Proibidas ao Gestor",
    paragraphs: [
      "7.1. Ao utilizar este portal de gestão, é expressamente proibido ao gestor:",
    ],
    subitems: [
      {
        letter: "a",
        text: "Exportar, vazar, copiar ou comercializar listas de estudantes, e-mails, dados pessoais ou informações de cobrança (R$ 20,00/mês) para fora da plataforma;",
      },
      {
        letter: "b",
        text: "Alterar registros de pagamento, assinaturas mensais, aprovações ou documentos oficiais de forma fraudulenta;",
      },
      {
        letter: "c",
        text: "Ceder ou emprestar suas credenciais de gestor para alunos ou pessoas sem autorização administrativa;",
      },
      {
        letter: "d",
        text: "Tentar burlar controles de segurança de dispositivos, praticar engenharia reversa ou enviar comandos maliciosos ao sistema.",
      },
    ],
  },
  {
    number: 8,
    title: "Suspensão ou Revogação do Acesso Administrativo",
    paragraphs: [
      "8.1. O descumprimento destas normas, o uso indevido de privilégios administrativos ou o vazamento de dados implicará a revogação imediata do acesso de gestão e o bloqueio da conta.",
      "8.2. Caso ocorra bloqueio de acesso, o gestor poderá solicitar revisão diretamente junto à coordenação geral ou pela Central de Atendimento.",
    ],
  },
  {
    number: 9,
    title: "Suporte e Dúvidas Operacionais",
    paragraphs: [
      "9.1. Em caso de dúvidas sobre as responsabilidades do gestor, gestão das assinaturas de R$ 20,00/mês ou regras deste termo, utilize a Central de Atendimento ou contate a administração principal do Programa Certo.",
    ],
  },
];

export const OFFICIAL_PRIVACY_CLAUSES: TermClause[] = [
  {
    number: 1,
    title: "Compromisso e Dever de Sigilo do Gestor",
    paragraphs: [
      "1.1. Este Termo de Privacidade explica como o Gestão Cursos Programa Certo trata os dados dos gestores e define as regras de confidencialidade que o gestor deve respeitar ao acessar informações dos estudantes cadastrados.",
      "1.2. Por se tratar de um portal exclusivo para gestores — separado do acesso de alunos —, cada gestor assume responsabilidade pelo tratamento ético, seguro e restrito dos dados pessoais e financeiros visualizados na plataforma, em conformidade com a LGPD.",
    ],
  },
  {
    number: 2,
    title: "Quais Dados do Gestor São Coletados",
    paragraphs: [
      "2.1. Armazenamos apenas as informações indispensáveis para autenticar e proteger a atuação administrativa:",
    ],
    subitems: [
      {
        letter: "a",
        text: "Identificação Administrativa: Nome, e-mail, matrícula e papel de acesso (gestor ou administrador);",
      },
      {
        letter: "b",
        text: "Senha Criptografada: A senha do gestor não fica salva em texto legível. Ela passa por proteção e embaralhamento de caracteres antes de ser enviada ao banco de dados, impedindo a leitura direta na base;",
      },
      {
        letter: "c",
        text: "Dispositivos Autorizados: Registro de IP, modelo do aparelho, navegador, status de aprovação e último acesso para garantir que apenas aparelhos confiáveis acessem o painel de gestão;",
      },
      {
        letter: "d",
        text: "Registros Operacionais: Documentos emitidos, respostas na Central de Atendimento, notificações enviadas e histórico de moderação.",
      },
    ],
  },
  {
    number: 3,
    title: "Dados dos Estudantes e Cobrança Mensal (R$ 20,00/mês)",
    paragraphs: [
      "3.1. Para administrar a plataforma educacional, o gestor acessa dados cadastrais dos estudantes (nome, e-mail, matrícula, progresso de estudos, chamados e ocorrências) e o acompanhamento das assinaturas mensais no valor de R$ 20,00/mês cobradas dos estudantes cadastrados.",
      "3.2. Os pagamentos recorrentes de R$ 20,00/mês são processados diretamente pelo gateway de pagamento integrado (Stripe). Este portal de gestão não armazena números completos de cartão de crédito ou códigos de segurança (CVV), exibindo apenas status da assinatura, valores pagos, datas de vencimento/renovação e referências de comprovante.",
      "3.3. Não coletamos dados pessoais sensíveis alheios à gestão educacional (como biometria, histórico médico ou convicções políticas e religiosas) e não rastreamos navegação externa.",
    ],
  },
  {
    number: 4,
    title: "Finalidade do Uso das Informações",
    paragraphs: [
      "4.1. As informações tratadas no painel de gestão destinam-se exclusivamente a:",
    ],
    subitems: [
      {
        letter: "a",
        text: "Manter a autenticação segura do gestor e controlar dispositivos autorizados;",
      },
      {
        letter: "b",
        text: "Gerenciar cursos, matrículas, progresso dos estudantes, projetos e emissão de documentos oficiais;",
      },
      {
        letter: "c",
        text: "Acompanhar cobranças, renovações, inadimplências e cancelamentos da mensalidade de R$ 20,00/mês dos estudantes cadastrados;",
      },
      {
        letter: "d",
        text: "Responder chamados da Central de Atendimento e enviar comunicados importantes.",
      },
    ],
  },
  {
    number: 5,
    title: "Sigilo Absoluto e Proibição de Venda ou Repasse",
    paragraphs: [
      "5.1. O Programa Certo não vende, não aluga e não compartilha dados pessoais de gestores ou estudantes com empresas de marketing ou terceiros alheios à operação da plataforma.",
      "5.2. É expressamente proibido ao gestor baixar, repassar ou utilizar fora do ambiente institucional os dados cadastrais ou informações das assinaturas de R$ 20,00/mês dos estudantes.",
    ],
  },
  {
    number: 6,
    title: "Segurança do Acesso e Criptografia",
    paragraphs: [
      "6.1. Toda comunicação entre o navegador do gestor e o sistema ocorre por conexão segura com certificado digital (HTTPS).",
      "6.2. As senhas recebem embaralhamento por cifra de substituição antes do envio e armazenamento, somado ao controle de aprovação de dispositivos para evitar acessos indevidos ao painel administrativo.",
    ],
  },
  {
    number: 7,
    title: "Direitos do Gestor Sobre Sua Conta",
    paragraphs: [
      "7.1. O gestor possui controle sobre os dados do próprio perfil administrativo:",
    ],
    subitems: [
      {
        letter: "a",
        text: "Consultar suas informações cadastrais e os dispositivos vinculados à sua conta;",
      },
      {
        letter: "b",
        text: "Atualizar seu nome ou alterar sua senha na aba 'Meu Perfil';",
      },
      {
        letter: "c",
        text: "Solicitar a exclusão definitiva de sua conta de gestão quando encerrar suas atividades.",
      },
    ],
  },
  {
    number: 8,
    title: "Exclusão da Conta de Gestão",
    paragraphs: [
      "8.1. Caso não atue mais como gestor, você pode solicitar a exclusão da sua conta na aba 'Meu Perfil' mediante confirmação de código enviado ao seu e-mail.",
      "8.2. Após a confirmação, suas credenciais e dados pessoais de acesso são removidos permanentemente, preservando-se apenas documentos oficiais e registros históricos exigidos por auditoria administrativa ou obrigação legal.",
    ],
  },
  {
    number: 9,
    title: "Contato e Dúvidas Sobre Privacidade",
    paragraphs: [
      "9.1. Para esclarecimentos sobre proteção de dados, sigilo no tratamento de informações dos estudantes ou regras de cobrança de R$ 20,00/mês, utilize a Central de Atendimento do próprio portal.",
    ],
  },
];

export const TERMS_PLAIN_TEXT_FOR_CLIPBOARD = `TERMO DE USO PARA GESTORES - GESTÃO CURSOS PROGRAMA CERTO
Portal Administrativo Exclusivo para Gestores
Última Atualização: 2026

1. SOBRE O PORTAL DE GESTÃO (EXCLUSIVO PARA GESTORES)
1.1. Este Termo de Uso estabelece as regras para a utilização do Gestão Cursos Programa Certo, o painel administrativo exclusivo destinado a gestores, coordenadores e administradores autorizados.
1.2. Este ambiente é separado do portal de acesso dos alunos e concentra as ferramentas para administração de trilhas, cursos, aulas, projetos, usuários, atendimentos, documentos oficiais, ocorrências, notificações, dispositivos e assinaturas.
1.3. Ao criar uma conta administrativa ou acessar este painel, o gestor concorda integralmente com todas as responsabilidades aqui descritas.

2. CADASTRO, CREDENCIAIS E ACESSO ADMINISTRATIVO
2.1. O acesso ao portal é restrito a gestores autorizados, mediante cadastro com nome completo, e-mail válido, matrícula administrativa e senha pessoal.
2.2. Cada conta de gestão é estritamente individual e intransferível. É proibido compartilhar login, senha ou sessão aberta com estudantes ou terceiros não autorizados.
2.3. Novos aparelhos ou navegadores utilizados pelo gestor podem passar por aprovação de segurança na aba Dispositivos antes de liberar o acesso completo ao painel.

3. GESTÃO DAS ASSINATURAS MENSAIS DOS ESTUDANTES (R$ 20,00/MÊS)
3.1. A plataforma de cursos destinada aos estudantes opera com cobrança de assinatura mensal no valor de R$ 20,00 (vinte reais) por mês dos estudantes cadastrados que contratam o plano completo de acesso aos cursos e recursos.
3.2. Pela aba Assinaturas deste portal, o gestor acompanha planos ativos (R$ 20,00/mês), renovações mensais, pagamentos realizados, pendências e cancelamentos sincronizados com o processador de pagamentos (Stripe).
3.3. O gestor compromete-se a utilizar os dados financeiros exclusivamente para conferência administrativa, suporte ao estudante e regularização de matrícula, sendo vedada qualquer cobrança paralela não autorizada.

4. ADMINISTRAÇÃO DE USUÁRIOS, BLOQUEIOS E OCORRÊNCIAS
4.1. O gestor autorizado pode gerenciar contas de estudantes e colaboradores, liberar ou bloquear acessos mediante motivo registrado e acompanhar ocorrências disciplinares ou operacionais.
4.2. Toda suspensão, desbloqueio, registro de ocorrência ou envio de notificação deve seguir critérios objetivos, transparência e respeito institucional, mantendo registro auditável no sistema.

5. GESTÃO DE CURSOS, TRILHAS, AULAS E PROJETOS
5.1. O gestor pode cadastrar, editar e organizar trilhas de estudo, cursos, aulas, partes explicativas, testes de fixação e avaliar projetos enviados pelos estudantes.
5.2. Todo material didático publicado ou editado no painel é de uso exclusivo do Programa Certo, devendo preservar qualidade técnica, clareza e proteção contra reprodução externa não autorizada.

6. DOCUMENTOS OFICIAIS E CENTRAL DE ATENDIMENTO
6.1. O módulo de Documentos permite redigir, organizar em pastas, incluir assinaturas institucionais e emitir documentos oficiais em PDF. O gestor é responsável pela exatidão das informações inseridas.
6.2. Os chamados abertos pelos estudantes na Central de Atendimento devem ser respondidos com clareza, cordialidade e dentro das diretrizes da instituição.

7. CONDUTAS PROIBIDAS AO GESTOR
7.1. Ao utilizar este portal de gestão, é expressamente proibido ao gestor:
a) Exportar, vazar, copiar ou comercializar listas de estudantes, e-mails, dados pessoais ou informações de cobrança (R$ 20,00/mês) para fora da plataforma;
b) Alterar registros de pagamento, assinaturas mensais, aprovações ou documentos oficiais de forma fraudulenta;
c) Ceder ou emprestar suas credenciais de gestor para alunos ou pessoas sem autorização administrativa;
d) Tentar burlar controles de segurança de dispositivos, praticar engenharia reversa ou enviar comandos maliciosos ao sistema.

8. SUSPENSÃO OU REVOGAÇÃO DO ACESSO ADMINISTRATIVO
8.1. O descumprimento destas normas, o uso indevido de privilégios administrativos ou o vazamento de dados implicará a revogação imediata do acesso de gestão e o bloqueio da conta.
8.2. Caso ocorra bloqueio de acesso, o gestor poderá solicitar revisão diretamente junto à coordenação geral ou pela Central de Atendimento.

9. SUPORTE E DÚVIDAS OPERACIONAIS
9.1. Em caso de dúvidas sobre as responsabilidades do gestor, gestão das assinaturas de R$ 20,00/mês ou regras deste termo, utilize a Central de Atendimento ou contate a administração principal do Programa Certo.`;

export const PRIVACY_PLAIN_TEXT_FOR_CLIPBOARD = `TERMO DE PRIVACIDADE PARA GESTORES - GESTÃO CURSOS PROGRAMA CERTO
Portal Administrativo Exclusivo para Gestores
Última Atualização: 2026

1. COMPROMISSO E DEVER DE SIGILO DO GESTOR
1.1. Este Termo de Privacidade explica como o Gestão Cursos Programa Certo trata os dados dos gestores e define as regras de confidencialidade que o gestor deve respeitar ao acessar informações dos estudantes cadastrados.
1.2. Por se tratar de um portal exclusivo para gestores — separado do acesso de alunos —, cada gestor assume responsabilidade pelo tratamento ético, seguro e restrito dos dados pessoais e financeiros visualizados na plataforma, em conformidade com a LGPD.

2. QUAIS DADOS DO GESTOR SÃO COLETADOS
2.1. Armazenamos apenas as informações indispensáveis para autenticar e proteger a atuação administrativa:
a) Identificação Administrativa: Nome, e-mail, matrícula e papel de acesso (gestor ou administrador);
b) Senha Criptografada: A senha do gestor não fica salva em texto legível. Ela passa por proteção e embaralhamento de caracteres antes de ser enviada ao banco de dados, impedindo a leitura direta na base;
c) Dispositivos Autorizados: Registro de IP, modelo do aparelho, navegador, status de aprovação e último acesso para garantir que apenas aparelhos confiáveis acessem o painel de gestão;
d) Registros Operacionais: Documentos emitidos, respostas na Central de Atendimento, notificações enviadas e histórico de moderação.

3. DADOS DOS ESTUDANTES E COBRANÇA MENSAL (R$ 20,00/MÊS)
3.1. Para administrar a plataforma educacional, o gestor acessa dados cadastrais dos estudantes (nome, e-mail, matrícula, progresso de estudos, chamados e ocorrências) e o acompanhamento das assinaturas mensais no valor de R$ 20,00/mês cobradas dos estudantes cadastrados.
3.2. Os pagamentos recorrentes de R$ 20,00/mês são processados diretamente pelo gateway de pagamento integrado (Stripe). Este portal de gestão não armazena números completos de cartão de crédito ou códigos de segurança (CVV), exibindo apenas status da assinatura, valores pagos, datas de vencimento/renovação e referências de comprovante.
3.3. Não coletamos dados pessoais sensíveis alheios à gestão educacional (como biometria, histórico médico ou convicções políticas e religiosas) e não rastreamos navegação externa.

4. FINALIDADE DO USO DAS INFORMAÇÕES
4.1. As informações tratadas no painel de gestão destinam-se exclusivamente a:
a) Manter a autenticação segura do gestor e controlar dispositivos autorizados;
b) Gerenciar cursos, matrículas, progresso dos estudantes, projetos e emissão de documentos oficiais;
c) Acompanhar cobranças, renovações, inadimplências e cancelamentos da mensalidade de R$ 20,00/mês dos estudantes cadastrados;
d) Responder chamados da Central de Atendimento e enviar comunicados importantes.

5. SIGILO ABSOLUTO E PROIBIÇÃO DE VENDA OU REPASSE
5.1. O Programa Certo não vende, não aluga e não compartilha dados pessoais de gestores ou estudantes com empresas de marketing ou terceiros alheios à operação da plataforma.
5.2. É expressamente proibido ao gestor baixar, repassar ou utilizar fora do ambiente institucional os dados cadastrais ou informações das assinaturas de R$ 20,00/mês dos estudantes.

6. SEGURANÇA DO ACESSO E CRIPTOGRAFIA
6.1. Toda comunicação entre o navegador do gestor e o sistema ocorre por conexão segura com certificado digital (HTTPS).
6.2. As senhas recebem embaralhamento por cifra de substituição antes do envio e armazenamento, somado ao controle de aprovação de dispositivos para evitar acessos indevidos ao painel administrativo.

7. DIREITOS DO GESTOR SOBRE SUA CONTA
7.1. O gestor possui controle sobre os dados do próprio perfil administrativo:
a) Consultar suas informações cadastrais e os dispositivos vinculados à sua conta;
b) Atualizar seu nome ou alterar sua senha na aba 'Meu Perfil';
c) Solicitar a exclusão definitiva de sua conta de gestão quando encerrar suas atividades.

8. EXCLUSÃO DA CONTA DE GESTÃO
8.1. Caso não atue mais como gestor, você pode solicitar a exclusão da sua conta na aba 'Meu Perfil' mediante confirmação de código enviado ao seu e-mail.
8.2. Após a confirmação, suas credenciais e dados pessoais de acesso são removidos permanentemente, preservando-se apenas documentos oficiais e registros históricos exigidos por auditoria administrativa ou obrigação legal.

9. CONTATO E DÚVIDAS SOBRE PRIVACIDADE
9.1. Para esclarecimentos sobre proteção de dados, sigilo no tratamento de informações dos estudantes ou regras de cobrança de R$ 20,00/mês, utilize a Central de Atendimento do próprio portal.`;

// Aliases para compatibilidade reversa
export const OFFICIAL_LGPD_CLAUSES = OFFICIAL_PRIVACY_CLAUSES;
export const LGPD_PLAIN_TEXT_FOR_CLIPBOARD = PRIVACY_PLAIN_TEXT_FOR_CLIPBOARD;
