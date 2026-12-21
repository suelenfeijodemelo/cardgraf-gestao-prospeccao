// O seed-planilha.json fica fora do Git (contém telefones). Esta declaração
// permite o typecheck num clone sem o arquivo; o deploy exige o arquivo real
// na raiz do projeto (ver MANUAL.md).
declare module '*seed-planilha.json' {
  const seed: unknown;
  export default seed;
}
