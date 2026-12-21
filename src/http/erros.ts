// HTTP — erros da API com código estável.
//
// Toda falha que chega à tela sai no envelope { erro: { codigo, mensagem,
// campo? } } (ver http/envelope.ts). O `codigo` é contrato: a tela e os
// testes podem confiar nele, então ele não muda sem combinar. Os valores
// no fio são os de sempre (minúsculas com underline); as constantes abaixo
// dão nome único a cada um para ninguém digitar o texto solto pelo código.
// A `mensagem` é para a pessoa ler, em português, nomeando o campo quando
// o problema é um campo (campo também vai separado em `campo`).

export const CodigosErro = {
  VALIDACAO: 'validacao',
  NAO_AUTENTICADO: 'nao_autenticado',
  SEM_PERMISSAO: 'sem_permissao',
  NAO_ENCONTRADO: 'nao_encontrado',
  ROTA_NAO_ENCONTRADA: 'rota_nao_encontrada',
  ADMIN_JA_EXISTE: 'admin_ja_existe',
  CREDENCIAIS_INVALIDAS: 'credenciais_invalidas',
  MUITAS_TENTATIVAS: 'muitas_tentativas',
  CONVITE_INVALIDO: 'convite_invalido',
  CONVITE_USADO: 'convite_usado',
  CONVITE_EXPIRADO: 'convite_expirado',
  USUARIO_EM_USO: 'usuario_em_uso',
  CHAVE_ORIGEM_EM_USO: 'chave_origem_em_uso',
  EXCLUIR_A_SI: 'excluir_a_si',
  ULTIMA_ADMINISTRADORA: 'ultima_administradora',
  ERRO_INTERNO: 'erro_interno',
} as const;

export type CodigoErro = (typeof CodigosErro)[keyof typeof CodigosErro];

/**
 * Erro de aplicação já com status HTTP e código estável. Services lançam;
 * o roteador (rotas/roteador.ts) é quem transforma em resposta. Assim a
 * regra de negócio não monta Response, mas também não inventa código novo
 * fora da tabela acima.
 */
export class ErroApi extends Error {
  constructor(
    public status: number,
    public codigo: CodigoErro,
    mensagem: string,
    public campo?: string,
  ) {
    super(mensagem);
    this.name = 'ErroApi';
  }
}

export const naoAutenticado = () =>
  new ErroApi(401, CodigosErro.NAO_AUTENTICADO, 'Você precisa entrar para acessar esta área.');

export const semPermissao = () =>
  new ErroApi(403, CodigosErro.SEM_PERMISSAO, 'Seu perfil não tem permissão para esta ação.');

export const naoEncontrado = (oQue: string) =>
  new ErroApi(404, CodigosErro.NAO_ENCONTRADO, `${oQue} não encontrado(a).`);
