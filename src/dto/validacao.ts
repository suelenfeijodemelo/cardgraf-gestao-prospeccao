// DTO — primitivas de validação na borda.
//
// Tudo que entra pela API (ou pelo seed) passa por aqui antes de virar
// dado tipado do domínio. Erro de validação sempre nomeia o campo, para a
// tela mostrar onde corrigir; o roteador traduz ErroValidacao para o
// envelope { erro: { codigo: 'validacao', mensagem, campo } }.

/** Erro de validação nomeando o campo, para a tela mostrar onde corrigir. */
export class ErroValidacao extends Error {
  constructor(
    public campo: string,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroValidacao';
  }
}

export function erroValidacao(campo: string, detalhe: string): never {
  throw new ErroValidacao(campo, `Campo ${campo}: ${detalhe}`);
}

export type Registro = Record<string, unknown>;

export function comoRegistro(valor: unknown, campo = 'corpo'): Registro {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    erroValidacao(campo, 'esperado um objeto JSON.');
  }
  return valor as Registro;
}

export function texto(
  dados: Registro,
  campo: string,
  padrao = '',
  maximo = 2000,
): string {
  const valor = dados[campo];
  if (valor === undefined || valor === null) return padrao;
  if (typeof valor === 'number') return String(valor);
  if (typeof valor !== 'string') erroValidacao(campo, 'deve ser texto.');
  const limpo = (valor as string).trim();
  if (limpo.length > maximo) erroValidacao(campo, `deve ter no máximo ${maximo} caracteres.`);
  return limpo;
}

export function inteiroOuNulo(
  dados: Registro,
  campo: string,
  minimo: number,
  maximo: number,
): number | null {
  const valor = dados[campo];
  if (valor === undefined || valor === null || valor === '') return null;
  if (typeof valor !== 'number' || !Number.isInteger(valor)) {
    erroValidacao(campo, 'deve ser um número inteiro (sem centavos quebrados) ou vazio.');
  }
  const numero = valor as number;
  if (numero < minimo) erroValidacao(campo, `não pode ser menor que ${minimo}.`);
  if (numero > maximo) erroValidacao(campo, `não pode ser maior que ${maximo}.`);
  return numero;
}

/** Data válida no formato YYYY-MM-DD (ou null quando vazia). */
export function validarData(valor: unknown, campo: string): string | null {
  if (valor === undefined || valor === null || valor === '') return null;
  if (typeof valor !== 'string') erroValidacao(campo, 'deve ser uma data no formato AAAA-MM-DD.');
  const textoData = (valor as string).trim().slice(0, 10);
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(textoData);
  if (!partes) erroValidacao(campo, 'deve ser uma data no formato AAAA-MM-DD.');
  const ano = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    data.getUTCFullYear() !== ano ||
    data.getUTCMonth() !== mes - 1 ||
    data.getUTCDate() !== dia
  ) {
    erroValidacao(campo, 'não é uma data válida do calendário.');
  }
  return textoData;
}

export function umDe<T extends string>(
  dados: Registro,
  campo: string,
  opcoes: readonly T[],
  padrao: T,
): T {
  const valor = dados[campo];
  if (valor === undefined || valor === null) return padrao;
  if (typeof valor !== 'string' || !(opcoes as readonly string[]).includes(valor)) {
    erroValidacao(campo, `deve ser um destes valores: ${opcoes.map((o) => o || '(vazio)').join(', ')}.`);
  }
  return valor as T;
}

/**
 * Link de contato: vazio ou URL http/https válida (o botão abre esse link
 * direto, então javascript:/data: e texto sem protocolo são recusados).
 */
export function validarLinkContato(valor: unknown): string {
  if (valor === undefined || valor === null) return '';
  if (typeof valor !== 'string') erroValidacao('link_contato', 'deve ser texto com um link http/https ou vazio.');
  const link = (valor as string).trim();
  if (!link) return '';
  if (link.length > 2048) erroValidacao('link_contato', 'deve ter no máximo 2048 caracteres.');
  let url: URL;
  try {
    if (/\s/.test(link)) throw new Error('link com espaço');
    url = new URL(link);
  } catch {
    erroValidacao('link_contato', 'deve ser um link válido começando com http:// ou https:// (ou vazio).');
  }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) {
    erroValidacao('link_contato', 'deve ser um link válido começando com http:// ou https:// (ou vazio).');
  }
  return link;
}
