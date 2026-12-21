// Repositories — erros que nascem do banco e o service traduz.
//
// O repositório não conhece HTTP nem código de erro da API: ele sinaliza o
// fato (ex.: chave de origem duplicada) e o service decide status/código.

/** INSERT/UPDATE esbarrou no UNIQUE de chave_origem. */
export class ErroChaveOrigemDuplicada extends Error {
  constructor() {
    super('chave_origem duplicada');
    this.name = 'ErroChaveOrigemDuplicada';
  }
}

/** Traduz violação de UNIQUE do SQLite/D1; qualquer outro erro sobe igual. */
export function traduzirErroDeBanco(erro: unknown): never {
  if (String(erro).includes('UNIQUE')) throw new ErroChaveOrigemDuplicada();
  throw erro;
}
