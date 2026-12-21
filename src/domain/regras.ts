// Domínio — regras puras do site de gestão (sem banco, sem rede, sem tela).
//
// Funções determinísticas que qualquer camada pode chamar e que os testes
// conferem isoladas. Validação de entrada bruta NÃO mora aqui: é borda,
// fica em dto/. Aqui só entra valor já tipado.

/**
 * Margem sobre a venda: venda = custo / (1 - margem).
 * Ex.: custo 6000 centavos e margem 4000 bps (40%) -> venda 10000, lucro 4000.
 * Sem custo ou sem margem, preço e lucro ficam null (nunca zerados como se
 * já estivessem definidos).
 */
export function calcularPreco(
  precoCustoCentavos: number | null,
  margemBps: number | null,
): { precoVendaCentavos: number | null; lucroCentavos: number | null } {
  if (precoCustoCentavos === null || margemBps === null) {
    return { precoVendaCentavos: null, lucroCentavos: null };
  }
  const venda = Math.round(precoCustoCentavos / (1 - margemBps / 10_000));
  return { precoVendaCentavos: venda, lucroCentavos: venda - precoCustoCentavos };
}

/** Hoje (YYYY-MM-DD) no fuso America/Recife, independente do fuso do servidor. */
export function hojeRecife(agora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Recife',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(agora);
  const pegar = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  return `${pegar('year')}-${pegar('month')}-${pegar('day')}`;
}
