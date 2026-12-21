// Domínio — tipos e vocabulário do site de gestão CardGraf SG.
//
// Camada mais interna: não importa nada das outras camadas (sem banco, sem
// HTTP, sem tela). Aqui ficam só as formas dos dados e os valores fechados
// que as regras aceitam. Quem valida entrada bruta é dto/; quem guarda e
// busca é repositories/; quem decide o fluxo é services/.
//
// Dinheiro sempre em centavos (inteiro) e calculado no servidor.

export const TIPOS_LOJA = ['WhatsApp', 'DM'] as const;
export type TipoLoja = (typeof TIPOS_LOJA)[number];

export const STATUS_LOJA = [
  'Não contatado',
  'Mensagem enviada',
  'Respondeu',
  'Pediu orçamento',
  'Fechou pedido',
  'Sem interesse',
] as const;
export type StatusLoja = (typeof STATUS_LOJA)[number];

export const RESPONSAVEIS = ['', 'Suelen', 'Parceiro'] as const;
export type Responsavel = (typeof RESPONSAVEIS)[number];

export type Papel = 'admin' | 'parceiro';

/** Usuário como o resto do sistema o conhece: nunca carrega hash de senha. */
export interface Usuario {
  id: number;
  nome: string;
  usuario: string;
  papel: Papel;
  criadoEm: string;
}

export interface Loja {
  id: number;
  chaveOrigem: string | null;
  numero: number | null;
  nome: string;
  categoria: string;
  origem: string;
  detalhe: string;
  telefone: string;
  // Contrato com o frontend neste nome exato (snake_case): link de contato
  // pronto para o botão, ex. link curto wa.me/message/... de loja de
  // WhatsApp sem telefone. '' quando não há link (usa telefone/instagram).
  link_contato: string;
  instagram: string;
  tipo: TipoLoja;
  mensagem: string;
  status: StatusLoja;
  dataContato: string | null;
  observacoes: string;
  responsavel: Responsavel;
  dataRetorno: string | null;
  criadoEm: string;
  atualizadoEm: string;
}

export interface Produto {
  id: number;
  chaveOrigem: string | null;
  nome: string;
  categoria: string;
  descricao: string;
  quantidade: string;
  fornecedor: string;
  contatoFornecedor: string;
  precoCustoCentavos: number | null;
  margemBps: number | null;
  precoVendaCentavos: number | null;
  lucroCentavos: number | null;
  prazo: string;
  observacoes: string;
  criadoEm: string;
  atualizadoEm: string;
}

/**
 * Loja já validada/normalizada, pronta para gravar (sem id nem carimbos:
 * quem gera é o banco/repositório). Produzida por dto/lojas.ts e consumida
 * por repositories/ — por isso o tipo mora no domínio, e não no DTO, para
 * o repositório não depender da camada de borda.
 */
export interface LojaEntrada {
  chaveOrigem: string | null;
  numero: number | null;
  nome: string;
  categoria: string;
  origem: string;
  detalhe: string;
  telefone: string;
  link_contato: string;
  instagram: string;
  tipo: TipoLoja;
  mensagem: string;
  status: StatusLoja;
  dataContato: string | null;
  observacoes: string;
  responsavel: Responsavel;
  dataRetorno: string | null;
}

/** Produto já validado/normalizado, pronto para gravar (ver LojaEntrada). */
export interface ProdutoEntrada {
  chaveOrigem: string | null;
  nome: string;
  categoria: string;
  descricao: string;
  quantidade: string;
  fornecedor: string;
  contatoFornecedor: string;
  precoCustoCentavos: number | null;
  margemBps: number | null;
  prazo: string;
  observacoes: string;
}
