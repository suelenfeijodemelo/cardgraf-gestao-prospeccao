// DTO — lojas: entrada validada, consulta da listagem e saída explícita.
//
// Entrada: validarLoja transforma o corpo bruto em LojaEntrada (domínio),
// recusando campo inválido pelo nome. Saída: lojaParaSaida lista campo a
// campo o que a tela recebe — nunca devolve linha crua do banco nem campo
// interno que venha a existir na entidade.

import {
  RESPONSAVEIS,
  STATUS_LOJA,
  TIPOS_LOJA,
  type Loja,
  type LojaEntrada,
} from '../domain/tipos';
import {
  comoRegistro,
  erroValidacao,
  inteiroOuNulo,
  texto,
  umDe,
  validarData,
  validarLinkContato,
  type Registro,
} from './validacao';

/**
 * Valida e normaliza uma loja recebida da tela ou do seed.
 * `atual` permite PUT parcial: campo omitido mantém o valor guardado.
 */
export function validarLoja(bruto: unknown, atual?: Loja): LojaEntrada {
  const dados = comoRegistro(bruto);
  const mesclado: Registro = atual
    ? { ...(atual as unknown as Registro), ...dados }
    : dados;
  const nome = texto(mesclado, 'nome', '', 200);
  if (!nome) erroValidacao('nome', 'é obrigatório; informe o nome da loja.');
  const chave = texto(mesclado, 'chaveOrigem', '', 200);
  return {
    chaveOrigem: chave || null,
    numero: inteiroOuNulo(mesclado, 'numero', 0, 1_000_000),
    nome,
    categoria: texto(mesclado, 'categoria', '', 120),
    origem: texto(mesclado, 'origem', '', 120),
    detalhe: texto(mesclado, 'detalhe', '', 500),
    telefone: texto(mesclado, 'telefone', '', 40),
    // Nome do contrato: link_contato. linkContato é aceito como apelido na
    // entrada, mas a saída é sempre link_contato. Num PUT parcial, o que
    // veio no corpo manda; sem nada no corpo, mantém o valor guardado.
    link_contato: validarLinkContato(
      'link_contato' in dados
        ? dados['link_contato']
        : 'linkContato' in dados
          ? dados['linkContato']
          : mesclado['link_contato'],
    ),
    instagram: texto(mesclado, 'instagram', '', 120),
    tipo: umDe(mesclado, 'tipo', TIPOS_LOJA, 'WhatsApp'),
    mensagem: texto(mesclado, 'mensagem', '', 4000),
    status: umDe(mesclado, 'status', STATUS_LOJA, 'Não contatado'),
    dataContato: validarData(mesclado['dataContato'], 'dataContato'),
    observacoes: texto(mesclado, 'observacoes', '', 4000),
    responsavel: umDe(mesclado, 'responsavel', RESPONSAVEIS, ''),
    dataRetorno: validarData(mesclado['dataRetorno'], 'dataRetorno'),
  };
}

/** Filtros/paginação da listagem de lojas, já normalizados da query string. */
export interface ConsultaLojas {
  busca: string;
  tipo?: string;
  categoria?: string;
  status?: string;
  responsavel?: string;
  pagina: number;
  tamanho: number;
}

/**
 * Query string da listagem: parâmetro ausente/vazio não filtra; página
 * inválida volta para 1 e tamanho é limitado a 100 (comportamento atual
 * da tela, que nunca manda valor fora disso).
 */
export function analisarConsultaLojas(url: URL): ConsultaLojas {
  const filtro = (parametro: string): string | undefined => {
    const valor = url.searchParams.get(parametro);
    return valor !== null && valor !== '' ? valor : undefined;
  };
  const paginaBruta = Number(url.searchParams.get('pagina') ?? '1');
  const tamanhoBruto = Number(url.searchParams.get('tamanho') ?? '50');
  return {
    busca: url.searchParams.get('busca')?.trim() ?? '',
    tipo: filtro('tipo'),
    categoria: filtro('categoria'),
    status: filtro('status'),
    responsavel: filtro('responsavel'),
    pagina: Number.isInteger(paginaBruta) && paginaBruta > 0 ? paginaBruta : 1,
    tamanho:
      Number.isInteger(tamanhoBruto) && tamanhoBruto > 0
        ? Math.min(tamanhoBruto, 100)
        : 50,
  };
}

/** Saída da loja para a tela: só os campos do contrato, na ordem de sempre. */
export function lojaParaSaida(loja: Loja): Loja {
  return {
    id: loja.id,
    chaveOrigem: loja.chaveOrigem,
    numero: loja.numero,
    nome: loja.nome,
    categoria: loja.categoria,
    origem: loja.origem,
    detalhe: loja.detalhe,
    telefone: loja.telefone,
    link_contato: loja.link_contato ?? '',
    instagram: loja.instagram,
    tipo: loja.tipo,
    mensagem: loja.mensagem,
    status: loja.status,
    dataContato: loja.dataContato,
    observacoes: loja.observacoes,
    responsavel: loja.responsavel,
    dataRetorno: loja.dataRetorno,
    criadoEm: loja.criadoEm,
    atualizadoEm: loja.atualizadoEm,
  };
}
