// HTTP — envelope das respostas e leitura do corpo JSON.
//
// Contrato único da API: sucesso é { data }, erro é
// { erro: { codigo, mensagem, campo? } }. Só os controllers (rotas/) e o
// roteador montam Response; services devolvem dados e lançam ErroApi.

import { CodigosErro, ErroApi } from './erros';

function respostaJson(status: number, corpo: unknown, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

export function sucesso(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return respostaJson(status, { data }, headers);
}

export function falha(erro: ErroApi): Response {
  return respostaJson(erro.status, {
    erro: {
      codigo: erro.codigo,
      mensagem: erro.message,
      // campo só aparece quando há um campo para a tela destacar.
      ...(erro.campo ? { campo: erro.campo } : {}),
    },
  });
}

/**
 * Lê o corpo como JSON. Corpo que não é JSON é erro de validação nomeando
 * o "campo" corpo, igual a qualquer outro campo inválido.
 */
export async function lerCorpoJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ErroApi(400, CodigosErro.VALIDACAO, 'Campo corpo: envie um JSON válido.', 'corpo');
  }
}
