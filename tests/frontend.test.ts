/* Testes do frontend (public/app.js) sem navegador: o arquivo é carregado
   num contexto vm com um DOM mínimo, e as funções puras de contato/preço
   e os HTMLs gerados (card da loja, card do produto, prévia, formulários)
   são conferidos diretamente. Nenhuma dependência nova. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

type ElementoFalso = Record<string, any>;

function novoElemento(): ElementoFalso {
  const el: ElementoFalso = {
    handlers: {} as Record<string, (e: any) => any>,
    hidden: false,
    innerHTML: '',
    textContent: '',
    value: '',
    dataset: {},
    style: {},
    disabled: false,
    name: '',
    type: '',
    campos: undefined as ElementoFalso[] | undefined,
    atributos: {} as Record<string, string>,
    addEventListener(tipo: string, fn: (e: any) => any) { el.handlers[tipo] = fn; },
    querySelector: () => null,
    querySelectorAll: () => el.campos || [],
    focus() {},
    setAttribute(nome: string, valor: string) { el.atributos[nome] = valor; },
    getAttribute(nome: string) { return el.atributos[nome] ?? null; },
    remove() {},
  };
  return el;
}

function carregarApp() {
  const elementos = new Map<string, ElementoFalso>();
  const chamadasFetch: Array<{ caminho: string; opcoes: any }> = [];
  const documento = {
    getElementById(id: string) {
      if (!elementos.has(id)) elementos.set(id, novoElemento());
      return elementos.get(id);
    },
    querySelectorAll: () => [],
    addEventListener() {},
    createElement: () => novoElemento(),
    body: novoElemento(),
    activeElement: null,
  };
  /* FormData de navegador: campo DESABILITADO não entra nos dados do
     formulário (é exatamente o defeito que travava a criação da
     administradora). O falso abaixo reproduz essa regra. */
  class FormDataFalso {
    mapa = new Map<string, string>();
    constructor(form: ElementoFalso) {
      (form.campos || []).forEach((campo: ElementoFalso) => {
        if (!campo.disabled && campo.name) this.mapa.set(campo.name, campo.value);
      });
    }
    get(nome: string) { return this.mapa.has(nome) ? this.mapa.get(nome) : null; }
  }
  const contexto = vm.createContext({
    document: documento,
    FormData: FormDataFalso,
    window: { isSecureContext: true },
    navigator: {},
    console,
    setTimeout,
    clearTimeout,
    URLSearchParams,
    fetch: async (caminho: string, opcoes: any) => {
      chamadasFetch.push({ caminho, opcoes });
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: { itens: [], total: 0, pagina: 1, paginas: 1, categorias: [] } }),
      };
    },
  });
  const caminhoApp = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'app.js');
  const codigo = readFileSync(caminhoApp, 'utf8');
  vm.runInContext(codigo, contexto);
  const definir = (id: string, valor: string) => { documento.getElementById(id)!.value = valor; };
  return { app: contexto as Record<string, any>, elementos, chamadasFetch, definir };
}

/* toLocaleString('pt-BR') usa espaço não separável depois de "R$". */
const normalizar = (texto: string) => texto.replace(/\u00a0/g, ' ');

const LOJA_LINK_CURTO = {
  id: 7,
  nome: 'Loja Link Curto',
  categoria: 'Roupas',
  tipo: 'WhatsApp',
  telefone: '',
  instagram: '',
  link_contato: 'https://wa.me/message/ABC123XYZ',
  mensagem: 'Olá! Sou da CardGraf SG. Posso te passar os valores?',
  status: 'Não contatado',
  responsavel: '',
  dataRetorno: null,
};

describe('frontend: botão de contato da loja', () => {
  it('loja só com link curto wa.me/message/... ganha botão de chamar e de copiar', () => {
    const { app } = carregarApp();
    expect(app.linkContatoLoja(LOJA_LINK_CURTO)).toBe('https://wa.me/message/ABC123XYZ');
    expect(app.precisaCopiarMensagem(LOJA_LINK_CURTO)).toBe(true);
    const card = app.cardLoja(LOJA_LINK_CURTO);
    expect(card).toContain('href="https://wa.me/message/ABC123XYZ"');
    expect(card).toContain('Chamar no WhatsApp');
    expect(card).toContain('Copiar mensagem');
    expect(card).not.toContain('disabled');
  });

  it('link_contato tem prioridade sobre o telefone', () => {
    const { app } = carregarApp();
    const loja = { ...LOJA_LINK_CURTO, telefone: '5581999990000' };
    expect(app.linkContatoLoja(loja)).toBe('https://wa.me/message/ABC123XYZ');
    expect(app.precisaCopiarMensagem(loja)).toBe(true);
  });

  it('sem link_contato, WhatsApp usa wa.me/<telefone> com mensagem codificada, sem precisar copiar', () => {
    const { app } = carregarApp();
    const loja = { ...LOJA_LINK_CURTO, link_contato: '', telefone: '+55 (81) 99999-0000' };
    expect(app.linkContatoLoja(loja)).toBe(
      'https://wa.me/5581999990000?text=' + encodeURIComponent(loja.mensagem),
    );
    expect(app.precisaCopiarMensagem(loja)).toBe(false);
    expect(app.cardLoja(loja)).not.toContain('Copiar mensagem');
  });

  it('DM usa ig.me e mostra Copiar mensagem (DM não pré-preenche)', () => {
    const { app } = carregarApp();
    const loja = { ...LOJA_LINK_CURTO, tipo: 'DM', link_contato: '', instagram: '@lojinha.recife' };
    expect(app.linkContatoLoja(loja)).toBe('https://ig.me/m/lojinha.recife');
    expect(app.precisaCopiarMensagem(loja)).toBe(true);
    const card = app.cardLoja(loja);
    expect(card).toContain('Enviar DM');
    expect(card).toContain('Copiar mensagem');
  });

  it('nenhuma loja fica sem botão de contato, mesmo sem telefone/Instagram/link', () => {
    const { app } = carregarApp();
    const loja = { ...LOJA_LINK_CURTO, link_contato: '' };
    expect(app.linkContatoLoja(loja)).toBeNull();
    const card = app.cardLoja(loja);
    expect(card).toContain('Chamar no WhatsApp (sem contato)');
    expect(card).toContain('Copiar mensagem');
  });

  it('link_contato inválido é ignorado e sem esquema ganha https://', () => {
    const { app } = carregarApp();
    const comTelefone = { ...LOJA_LINK_CURTO, telefone: '5581999990000', link_contato: 'javascript:alert(1)' };
    expect(app.linkContatoLoja(comTelefone)).toContain('https://wa.me/5581999990000?text=');
    const semEsquema = { ...LOJA_LINK_CURTO, link_contato: 'wa.me/message/ABC123XYZ' };
    expect(app.linkContatoLoja(semEsquema)).toBe('https://wa.me/message/ABC123XYZ');
  });

  it('formulário da loja tem campo Link de contato e envia link_contato ao salvar', async () => {
    const { app, elementos, chamadasFetch, definir } = carregarApp();
    app.abrirDetalheLoja(LOJA_LINK_CURTO);
    const html = elementos.get('modal-corpo')!.innerHTML;
    expect(html).toContain('Link de contato');
    expect(html).toContain('id="loja-link-contato"');
    expect(html).toContain('value="https://wa.me/message/ABC123XYZ"');

    definir('loja-nome', 'Loja Link Curto');
    definir('loja-numero', '');
    definir('loja-categoria', 'Roupas');
    definir('loja-tipo', 'WhatsApp');
    definir('loja-telefone', '');
    definir('loja-instagram', '');
    definir('loja-link-contato', 'https://wa.me/message/NOVO456');
    definir('loja-origem', '');
    definir('loja-detalhe', '');
    definir('loja-mensagem', LOJA_LINK_CURTO.mensagem);
    definir('loja-status', 'Não contatado');
    definir('loja-responsavel', '');
    definir('loja-data-contato', '');
    definir('loja-data-retorno', '');
    definir('loja-observacoes', '');
    await elementos.get('form-loja')!.handlers.submit({ preventDefault() {} });

    const salvamento = chamadasFetch.find((c) => c.caminho === '/api/lojas/7');
    expect(salvamento?.opcoes.method).toBe('PUT');
    expect(JSON.parse(salvamento!.opcoes.body).link_contato).toBe('https://wa.me/message/NOVO456');
    // Mensagem de prospecção nunca oferece enviar fotos.
    expect(JSON.parse(salvamento!.opcoes.body).mensagem.toLowerCase()).not.toContain('foto');
  });
});

describe('frontend: produto sem custo/margem mostra "—", nunca "R$ 0,00"', () => {
  it('formatadores tratam null/vazio como indefinido', () => {
    const { app } = carregarApp();
    expect(app.formatarReais(null)).toBe('—');
    expect(app.formatarReais('')).toBe('—');
    expect(app.formatarReais(undefined)).toBe('—');
    expect(normalizar(app.formatarReais(0))).toBe('R$ 0,00'); // lucro zero legítimo continua zero
    expect(app.formatarValorProduto(null)).toBe('—');
    expect(app.formatarValorProduto('')).toBe('—');
    expect(app.formatarValorProduto(0)).toBe('—');
    expect(normalizar(app.formatarValorProduto(6000))).toBe('R$ 60,00');
    expect(app.formatarMargem(null)).toBe('—');
    expect(app.formatarMargem('')).toBe('—');
    expect(app.formatarMargem(0)).toBe('0%');
    expect(app.formatarMargem(4000)).toBe('40%');
    expect(app.bpsParaTexto(null)).toBe('');
    expect(app.bpsParaTexto(0)).toBe('0');
  });

  it('card do produto sem custo/margem (venda/lucro nulos) não mostra R$ 0,00 nem 0%', () => {
    const { app } = carregarApp();
    const card = normalizar(app.cardProduto({
      id: 1, nome: 'Sacola kraft', categoria: 'Sacolas', fornecedor: '', quantidade: '',
      precoCustoCentavos: null, margemBps: null, precoVendaCentavos: null, lucroCentavos: null, prazo: '',
    }));
    expect(card).not.toContain('R$ 0,00');
    expect(card).not.toContain('0%');
    expect(card).toContain('<span>Custo</span><strong>—</strong>');
    expect(card).toContain('<span>Margem</span><strong>—</strong>');
    expect(card).toContain('<span>Venda</span><strong>—</strong>');
    expect(card).toContain('<span>Lucro</span><strong>—</strong>');
  });

  it('card com custo mas sem margem mostra custo e "—" em venda/lucro', () => {
    const { app } = carregarApp();
    const card = normalizar(app.cardProduto({
      id: 2, nome: 'Banner', categoria: '', fornecedor: '', quantidade: '',
      precoCustoCentavos: 6000, margemBps: null, precoVendaCentavos: null, lucroCentavos: null, prazo: '',
    }));
    expect(card).toContain('<span>Custo</span><strong>R$ 60,00</strong>');
    expect(card).toContain('<span>Venda</span><strong>—</strong>');
    expect(card).toContain('<span>Lucro</span><strong>—</strong>');
    expect(card).not.toContain('R$ 0,00');
  });

  it('card completo e margem 0% explícita continuam mostrando os valores reais', () => {
    const { app } = carregarApp();
    const completo = normalizar(app.cardProduto({
      id: 3, nome: 'Cartões', categoria: '', fornecedor: '', quantidade: '',
      precoCustoCentavos: 6000, margemBps: 4000, precoVendaCentavos: 10000, lucroCentavos: 4000, prazo: '',
    }));
    expect(completo).toContain('<span>Venda</span><strong>R$ 100,00</strong>');
    expect(completo).toContain('<span>Lucro</span><strong>R$ 40,00</strong>');
    const margemZero = normalizar(app.cardProduto({
      id: 4, nome: 'Cartões', categoria: '', fornecedor: '', quantidade: '',
      precoCustoCentavos: 6000, margemBps: 0, precoVendaCentavos: 6000, lucroCentavos: 0, prazo: '',
    }));
    expect(margemZero).toContain('<span>Margem</span><strong>0%</strong>');
    expect(margemZero).toContain('<span>Lucro</span><strong>R$ 0,00</strong>');
  });

  it('prévia sem custo ou sem margem mostra "—" em venda/lucro', () => {
    const { app, elementos, definir } = carregarApp();
    const previa = () => normalizar(elementos.get('produto-previa')!.innerHTML);

    definir('produto-custo', '');
    definir('produto-margem', '40');
    app.previaProduto();
    expect(previa()).toContain('Venda: <strong>—</strong>');
    expect(previa()).toContain('Lucro: <strong>—</strong>');
    expect(previa()).not.toContain('R$ 0,00');

    definir('produto-custo', '60,00');
    definir('produto-margem', '');
    app.previaProduto();
    expect(previa()).toContain('Custo R$ 60,00 · Margem —');
    expect(previa()).toContain('Venda: <strong>—</strong>');
    expect(previa()).not.toContain('R$ 0,00');

    definir('produto-custo', '60,00');
    definir('produto-margem', '40');
    app.previaProduto();
    expect(previa()).toContain('Venda: <strong>R$ 100,00</strong>');
    expect(previa()).toContain('Lucro: <strong>R$ 40,00</strong>');

    definir('produto-margem', '0');
    app.previaProduto();
    expect(previa()).toContain('Venda: <strong>R$ 60,00</strong>');
    expect(previa()).toContain('Lucro: <strong>R$ 0,00</strong>');
  });

  it('salvar produto com margem vazia envia margemBps null (não vira 0%)', async () => {
    const { app, elementos, chamadasFetch, definir } = carregarApp();
    app.abrirDetalheProduto({
      id: 9, nome: 'Sacola kraft', categoria: '', descricao: '', quantidade: '',
      fornecedor: '', contatoFornecedor: '', precoCustoCentavos: 6000, margemBps: null,
      prazo: '', observacoes: '',
    });
    definir('produto-nome', 'Sacola kraft');
    definir('produto-categoria', '');
    definir('produto-descricao', '');
    definir('produto-quantidade', '');
    definir('produto-fornecedor', '');
    definir('produto-contato', '');
    definir('produto-custo', '60,00');
    definir('produto-margem', '');
    definir('produto-prazo', '');
    definir('produto-observacoes', '');
    await elementos.get('form-produto')!.handlers.submit({ preventDefault() {} });
    const salvamento = chamadasFetch.find((c) => c.caminho === '/api/produtos/9');
    expect(salvamento?.opcoes.method).toBe('PUT');
    expect(JSON.parse(salvamento!.opcoes.body).margemBps).toBeNull();
  });
});

describe('frontend: formulários de acesso enviam o que foi digitado', () => {
  function campo(nome: string, valor: string): ElementoFalso {
    const el = novoElemento();
    el.name = nome;
    el.value = valor;
    return el;
  }

  it('criar administradora: senha de 11 caracteres digitada chega ao servidor (regressão do FormData após desabilitar)', async () => {
    const { elementos, chamadasFetch } = carregarApp();
    const form = elementos.get('form-criar-admin')!;
    form.campos = [
      campo('nome', 'Teste'),
      campo('usuario', 'teste'),
      campo('senha', 'teste-12345'),
      campo('senha2', 'teste-12345'),
      campo('', ''),
    ];
    await form.handlers.submit({ preventDefault() {} });
    const envio = chamadasFetch.find((c) => c.caminho === '/api/auth/criar-admin');
    expect(envio?.opcoes.method).toBe('POST');
    expect(JSON.parse(envio!.opcoes.body)).toEqual({
      nome: 'Teste',
      usuario: 'teste',
      senha: 'teste-12345',
    });
    // Formulário destravado ao final, para tentar de novo se precisar.
    expect(form.campos!.every((c: ElementoFalso) => !c.disabled)).toBe(true);
  });

  it('login e convite usam o mesmo caminho e também enviam o digitado', async () => {
    const { elementos, chamadasFetch } = carregarApp();
    const login = elementos.get('form-login')!;
    login.campos = [campo('usuario', 'teste'), campo('senha', 'teste123')];
    await login.handlers.submit({ preventDefault() {} });
    const envioLogin = chamadasFetch.find((c) => c.caminho === '/api/auth/login');
    expect(JSON.parse(envioLogin!.opcoes.body)).toEqual({ usuario: 'teste', senha: 'teste123' });

    const convite = elementos.get('form-convite')!;
    convite.campos = [
      campo('usuario', 'parceiro'),
      campo('codigo', 'CODIGO123'),
      campo('senha', 'teste123'),
      campo('senha2', 'teste123'),
    ];
    await convite.handlers.submit({ preventDefault() {} });
    const envioConvite = chamadasFetch.find((c) => c.caminho === '/api/auth/aceitar-convite');
    expect(JSON.parse(envioConvite!.opcoes.body)).toEqual({
      usuario: 'parceiro',
      codigo: 'CODIGO123',
      senha: 'teste123',
    });
  });

  it('senha curta é barrada na tela, com dica sob o campo e sem enviar ao servidor', async () => {
    const { app, elementos, chamadasFetch } = carregarApp();
    app.toast('erro antigo', true);
    const toast = elementos.get('toast')!;
    const form = elementos.get('form-criar-admin')!;
    form.campos = [
      campo('nome', 'Teste'),
      campo('usuario', 'teste'),
      campo('senha', 'curta'),
      campo('senha2', 'curta'),
    ];
    await form.handlers.submit({ preventDefault() {} });
    expect(chamadasFetch.find((c) => c.caminho === '/api/auth/criar-admin')).toBeUndefined();
    expect(elementos.get('criar-senha-dica')!.textContent).toContain('Faltam 3 caracteres');
    expect(toast.textContent).not.toBe('erro antigo');
    expect(toast.textContent).toContain('pelo menos 8');
  });

  it('dica da senha conta caracteres, faltas e confirmação diferente', () => {
    const { app } = carregarApp();
    expect(app.dicaSenha('', '')).toContain('pelo menos 8');
    expect(app.dicaSenha('abc', 'abc')).toContain('Faltam 5 caracteres');
    expect(app.dicaSenha('teste12', 'teste12')).toContain('Falta 1 caractere');
    expect(app.dicaSenha('teste123', 'teste124')).toContain('não são iguais');
    expect(app.dicaSenha('teste123', 'teste123')).toContain('8 caracteres');
  });

  it('botão mostrar/ocultar alterna o tipo do campo e o rótulo', () => {
    const { app } = carregarApp();
    const input = novoElemento();
    input.type = 'password';
    const botao = novoElemento();
    botao.textContent = 'Mostrar';
    app.alternarVisibilidadeSenha(input, botao);
    expect(input.type).toBe('text');
    expect(botao.textContent).toBe('Ocultar');
    expect(botao.atributos['aria-pressed']).toBe('true');
    app.alternarVisibilidadeSenha(input, botao);
    expect(input.type).toBe('password');
    expect(botao.textContent).toBe('Mostrar');
    expect(botao.atributos['aria-pressed']).toBe('false');
  });
});
