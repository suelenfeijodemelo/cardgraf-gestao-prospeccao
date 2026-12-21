// Services — importação inicial (seed) da planilha: lojas da prospecção e
// produtos. Normaliza os dois formatos aceitos e decide quando aplicar;
// a gravação (SQL, lotes, flags) é de repositories/seed.ts.
//
// Dois formatos são aceitos e normalizados para o mesmo formato interno:
// 1) Contrato: { lojas: [...campos da API...], produtos: [...] }
// 2) Extração bruta da planilha: { prospeccao: [...], produtos: [...] }
//    com nomes de coluna da planilha (loja, data_contato, preco_custo...).
//
// Regras: seed aplicado uma única vez (flag em config) — loja apagada
// depois não volta e edição feita no site nunca é sobrescrita. Exceção
// única e também com flag própria (seed_link_contato_v1): banco que já
// tinha recebido o seed antes de existir link_contato ganha o link curto
// das lojas de WhatsApp sem telefone, só onde o link ainda está vazio.

import type { LojaEntrada, ProdutoEntrada } from '../domain/tipos';
import { validarLoja } from '../dto/lojas';
import { validarProduto } from '../dto/produtos';
import type { Db } from '../repositories/db';
import {
  CHAVE_CONFIG_SEED,
  CHAVE_CONFIG_SEED_LINK_CONTATO,
  criarRepositorioSeed,
} from '../repositories/seed';


type Registro = Record<string, unknown>;

function registro(valor: unknown): Registro {
  return valor && typeof valor === 'object' && !Array.isArray(valor)
    ? (valor as Registro)
    : {};
}

function lista(valor: unknown): Registro[] {
  return Array.isArray(valor) ? valor.map(registro) : [];
}

function textoOuVazio(valor: unknown): string {
  return typeof valor === 'string' ? valor : valor == null ? '' : String(valor);
}

/** Extrai o @ do Instagram de um link ig.me/m/<usuario>. */
function instagramDoLink(link: string): string {
  const achado = /ig\.me\/m\/([A-Za-z0-9._]+)/.exec(link);
  return achado ? `@${achado[1]}` : '';
}

/** Extrai o telefone de um link wa.me/<digitos> (links wa.me/message/... não têm número). */
function telefoneDoLink(link: string): string {
  const achado = /wa\.me\/(\d{10,15})(?:[?/]|$)/.exec(link);
  return achado?.[1] ?? '';
}

/** Telefone utilizável para montar wa.me/<digitos>: 10 a 15 dígitos. */
function telefoneUtilizavel(telefone: string): boolean {
  const digitos = telefone.replace(/\D/g, '');
  return digitos.length >= 10 && digitos.length <= 15;
}

/**
 * Link de contato vindo do link_botao da planilha: só para loja de WhatsApp
 * sem telefone utilizável (ex.: link curto wa.me/message/..., que não tem
 * número). Com telefone, o botão monta wa.me/<telefone> com a mensagem; em
 * loja DM, o botão usa o Instagram — nesses casos não grava link nenhum.
 * Link inválido vira '' aqui para não derrubar o seed inteiro; a validação
 * de link_contato continua valendo para o que a tela manda.
 */
function linkContatoDoBotao(tipo: unknown, telefone: string, link: string): string {
  if (tipo !== 'WhatsApp' || telefoneUtilizavel(telefone) || !link.trim()) return '';
  try {
    const url = new URL(link.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? link.trim() : '';
  } catch {
    return '';
  }
}

function normalizarLojaBruta(bruta: Registro): LojaEntrada {
  // Formato do contrato já vem com os nomes da API.
  if ('nome' in bruta || 'chaveOrigem' in bruta) {
    const loja = validarLoja(bruta);
    if (!loja.chaveOrigem) {
      loja.chaveOrigem = loja.numero != null ? `loja-${loja.numero}` : null;
    }
    if (!loja.link_contato) {
      loja.link_contato = linkContatoDoBotao(
        loja.tipo,
        loja.telefone,
        textoOuVazio(bruta['link_botao']),
      );
    }
    return loja;
  }
  // Formato bruto da planilha.
  const link = textoOuVazio(bruta['link_botao']);
  const numero = typeof bruta['id'] === 'number' ? bruta['id'] : null;
  const telefone =
    textoOuVazio(bruta['telefone']) ||
    textoOuVazio(bruta['telefone_planilha']) ||
    telefoneDoLink(link);
  return validarLoja({
    chaveOrigem: numero != null ? `loja-${numero}` : null,
    numero,
    nome: bruta['loja'],
    categoria: bruta['categoria'],
    origem: bruta['origem'],
    detalhe: bruta['detalhe'],
    telefone,
    link_contato: linkContatoDoBotao(bruta['tipo'], telefone, link),
    instagram: instagramDoLink(link),
    tipo: bruta['tipo'],
    mensagem: bruta['mensagem'],
    status: bruta['status'] ?? undefined,
    dataContato: bruta['data_contato'] ?? null,
    observacoes: bruta['observacoes'] ?? '',
    responsavel: bruta['responsavel'] ?? '',
    dataRetorno: bruta['data_retorno'] ?? null,
  });
}

function slug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function normalizarProdutoBruto(bruto: Registro): ProdutoEntrada {
  if ('nome' in bruto || 'chaveOrigem' in bruto) {
    const produto = validarProduto(bruto);
    if (!produto.chaveOrigem) produto.chaveOrigem = `produto-${slug(produto.nome)}`;
    return produto;
  }
  // Formato bruto: preco_custo em reais e margem como fração (0,4) ou
  // percentual (40); converte para centavos e pontos-base.
  const custoReais = bruto['preco_custo'];
  const margem = bruto['margem_sobre_venda'];
  return validarProduto({
    chaveOrigem: `produto-${slug(textoOuVazio(bruto['produto']))}`,
    nome: bruto['produto'],
    categoria: bruto['categoria'],
    descricao: bruto['descricao'],
    quantidade: bruto['quantidade_minima_ou_lote'] ?? '',
    fornecedor: bruto['fornecedor'] ?? '',
    contatoFornecedor: bruto['contato_fornecedor'] ?? '',
    precoCustoCentavos:
      typeof custoReais === 'number' ? Math.round(custoReais * 100) : null,
    margemBps:
      typeof margem === 'number'
        ? Math.round(margem <= 1 ? margem * 10_000 : margem * 100)
        : null,
    prazo: bruto['prazo'] ?? '',
    observacoes: bruto['observacoes'] ?? '',
  });
}

export interface SeedNormalizado {
  lojas: LojaEntrada[];
  produtos: ProdutoEntrada[];
}

export function normalizarSeed(bruto: unknown): SeedNormalizado {
  const raiz = registro(bruto);
  const lojasBrutas = lista(raiz['lojas']).length
    ? lista(raiz['lojas'])
    : lista(raiz['prospeccao']);
  return {
    lojas: lojasBrutas.map(normalizarLojaBruta),
    produtos: lista(raiz['produtos']).map(normalizarProdutoBruto),
  };
}


export interface ResultadoSeed {
  aplicado: boolean;
  lojas: number;
  produtos: number;
}

/**
 * Aplica o seed uma única vez (flag em config). Seed vazio não grava a
 * flag, para o seed real ainda poder entrar numa subida seguinte.
 *
 * Banco que já tinha o seed (flag antiga) mas ainda não passou pelo
 * preenchimento do link_contato recebe só esse preenchimento, uma vez:
 * nesse caso `lojas` no resultado é quantas lojas tinham link para
 * preencher (o UPDATE em si só toca onde o link ainda está vazio).
 */
export async function aplicarSeed(
  db: Db,
  bruto: unknown,
  agoraIso: string,
): Promise<ResultadoSeed> {
  const repositorio = criarRepositorioSeed(db);
  const flags = await repositorio.lerFlags();
  if (flags.seedAplicado && flags.linkPreenchido) {
    return { aplicado: false, lojas: 0, produtos: 0 };
  }

  const seed = normalizarSeed(bruto);
  if (seed.lojas.length === 0 && seed.produtos.length === 0) {
    return { aplicado: false, lojas: 0, produtos: 0 };
  }

  if (flags.seedAplicado) {
    // Só o preenchimento do link_contato; nenhuma loja/produto é reinserido.
    const preenchidas = await repositorio.preencherLinksContato(seed.lojas);
    await repositorio.gravarFlag(CHAVE_CONFIG_SEED_LINK_CONTATO, agoraIso);
    return { aplicado: true, lojas: preenchidas, produtos: 0 };
  }

  await repositorio.gravarSeed(seed.lojas, seed.produtos, agoraIso);
  await repositorio.gravarFlag(CHAVE_CONFIG_SEED, agoraIso);
  await repositorio.gravarFlag(CHAVE_CONFIG_SEED_LINK_CONTATO, agoraIso);
  return { aplicado: true, lojas: seed.lojas.length, produtos: seed.produtos.length };
}
