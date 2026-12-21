// DTO — produtos: entrada validada, busca da listagem e saída explícita.
//
// Preço de venda e lucro NÃO entram pelo corpo: são calculados no servidor
// (domain/regras.ts) a partir de custo + margem. A saída lista campo a
// campo o que a tela recebe, sem linha crua do banco.

import type { Produto, ProdutoEntrada } from '../domain/tipos';
import {
  comoRegistro,
  erroValidacao,
  inteiroOuNulo,
  texto,
  type Registro,
} from './validacao';

/**
 * Valida e normaliza um produto recebido da tela ou do seed.
 * `atual` permite PUT parcial: campo omitido mantém o valor guardado.
 */
export function validarProduto(bruto: unknown, atual?: Produto): ProdutoEntrada {
  const dados = comoRegistro(bruto);
  const mesclado: Registro = atual
    ? { ...(atual as unknown as Registro), ...dados }
    : dados;
  const nome = texto(mesclado, 'nome', '', 200);
  if (!nome) erroValidacao('nome', 'é obrigatório; informe o nome do produto.');
  const chave = texto(mesclado, 'chaveOrigem', '', 200);
  // Custo negativo é recusado nomeando o campo (mínimo 0). Custo zero é
  // tratado como "não informado" (null): a tela manda 0 com o campo vazio
  // e preço zerado fingiria um preço já definido.
  const custo = inteiroOuNulo(mesclado, 'precoCustoCentavos', 0, 1_000_000_000);
  return {
    chaveOrigem: chave || null,
    nome,
    categoria: texto(mesclado, 'categoria', '', 120),
    descricao: texto(mesclado, 'descricao', '', 2000),
    quantidade: texto(mesclado, 'quantidade', '', 200),
    fornecedor: texto(mesclado, 'fornecedor', '', 200),
    contatoFornecedor: texto(mesclado, 'contatoFornecedor', '', 200),
    precoCustoCentavos: custo === 0 ? null : custo,
    // Margem sobre a venda em pontos-base: 4000 = 40%. Teto 9900 (99%).
    margemBps: inteiroOuNulo(mesclado, 'margemBps', 0, 9900),
    prazo: texto(mesclado, 'prazo', '', 200),
    observacoes: texto(mesclado, 'observacoes', '', 4000),
  };
}

/** Busca da listagem de produtos (query string), já aparada. */
export function analisarConsultaProdutos(url: URL): { busca: string } {
  return { busca: url.searchParams.get('busca')?.trim() ?? '' };
}

/** Saída do produto para a tela: só os campos do contrato, na ordem de sempre. */
export function produtoParaSaida(produto: Produto): Produto {
  return {
    id: produto.id,
    chaveOrigem: produto.chaveOrigem,
    nome: produto.nome,
    categoria: produto.categoria,
    descricao: produto.descricao,
    quantidade: produto.quantidade,
    fornecedor: produto.fornecedor,
    contatoFornecedor: produto.contatoFornecedor,
    precoCustoCentavos: produto.precoCustoCentavos,
    margemBps: produto.margemBps,
    precoVendaCentavos: produto.precoVendaCentavos,
    lucroCentavos: produto.lucroCentavos,
    prazo: produto.prazo,
    observacoes: produto.observacoes,
    criadoEm: produto.criadoEm,
    atualizadoEm: produto.atualizadoEm,
  };
}
