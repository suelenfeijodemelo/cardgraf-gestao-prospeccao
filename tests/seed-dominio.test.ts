import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { calcularPreco, hojeRecife } from '../src/domain/regras';
import { garantirSchema } from '../src/repositories/db';
import { aplicarSeed, normalizarSeed } from '../src/services/seed';
import { SEED_TESTE, criarAdmin, criarCliente, criarDbTeste } from './ajuda';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('domínio', () => {
  it('calcularPreco segue venda = custo / (1 - margem)', () => {
    expect(calcularPreco(6000, 4000)).toEqual({ precoVendaCentavos: 10000, lucroCentavos: 4000 });
    expect(calcularPreco(6000, null)).toEqual({ precoVendaCentavos: null, lucroCentavos: null });
    expect(calcularPreco(null, 4000)).toEqual({ precoVendaCentavos: null, lucroCentavos: null });
    expect(calcularPreco(1000, 0)).toEqual({ precoVendaCentavos: 1000, lucroCentavos: 0 });
  });

  it('hojeRecife usa o fuso America/Recife, não o do servidor', () => {
    // 02:30 UTC ainda é 23:30 do dia anterior em Recife (UTC-3).
    expect(hojeRecife(new Date('2026-12-17T02:30:00.000Z'))).toBe('2026-12-16');
    expect(hojeRecife(new Date('2026-12-17T03:30:00.000Z'))).toBe('2026-12-17');
  });
});

describe('seed', () => {
  it('é idempotente: rodar 2x não duplica nem sobrescreve edição nem ressuscita exclusão', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    // Edita uma loja do seed e apaga outra.
    const lista = await cliente.chamar('GET', '/api/lojas?tamanho=100', { cookie: admin });
    const [primeira, segunda] = lista.json.data.itens;
    await cliente.chamar('PUT', `/api/lojas/${primeira.id}`, {
      cookie: admin,
      corpo: { status: 'Respondeu', observacoes: 'editado no site' },
    });
    await cliente.chamar('DELETE', `/api/lojas/${segunda.id}`, { cookie: admin });

    // Segunda aplicação direta do seed (simula nova instância do Worker).
    const resultado = await aplicarSeed(cliente.db, SEED_TESTE, '2026-12-17T00:00:00.000Z');
    expect(resultado.aplicado).toBe(false);

    const depois = await cliente.chamar('GET', '/api/lojas?tamanho=100', { cookie: admin });
    expect(depois.json.data.total).toBe(2);
    const editada = depois.json.data.itens.find(
      (l: { id: number }) => l.id === primeira.id,
    );
    expect(editada.status).toBe('Respondeu');
    expect(editada.observacoes).toBe('editado no site');
  });

  it('INSERT OR IGNORE por chaveOrigem protege mesmo sem a flag', async () => {
    const db = criarDbTeste();
    await garantirSchema(db);
    const primeira = await aplicarSeed(db, SEED_TESTE, '2026-12-16T00:00:00.000Z');
    expect(primeira).toMatchObject({ aplicado: true, lojas: 3, produtos: 2 });
    // Apaga a flag (cenário extremo) e roda de novo: nada duplica.
    await db.run("DELETE FROM config WHERE chave = 'seed_aplicado_v1'");
    await aplicarSeed(db, SEED_TESTE, '2026-12-17T00:00:00.000Z');
    const lojas = await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM lojas');
    const produtos = await db.get<{ total: number }>('SELECT COUNT(*) AS total FROM produtos');
    expect(lojas?.total).toBe(3);
    expect(produtos?.total).toBe(2);
  });

  it('normaliza o formato bruto da planilha (prospeccao/produtos)', () => {
    const seed = normalizarSeed({
      prospeccao: [
        {
          id: 7,
          loja: 'Loja Bruta',
          categoria: 'Roupas',
          origem: 'Instagram',
          detalhe: '',
          telefone: '',
          telefone_planilha: '',
          tipo: 'DM',
          link_botao: 'https://ig.me/m/lojabruta',
          mensagem: 'Olá! Posso te enviar um orçamento sem compromisso?',
          status: 'Não contatado',
          data_contato: null,
          observacoes: null,
          responsavel: null,
          data_retorno: null,
        },
      ],
      produtos: [
        {
          produto: 'Caneca',
          categoria: 'Brindes',
          descricao: '',
          quantidade_minima_ou_lote: null,
          fornecedor: null,
          contato_fornecedor: null,
          preco_custo: 12.5,
          margem_sobre_venda: 0.4,
          prazo: null,
          observacoes: null,
        },
      ],
    });
    expect(seed.lojas[0]).toMatchObject({
      chaveOrigem: 'loja-7',
      numero: 7,
      nome: 'Loja Bruta',
      instagram: '@lojabruta',
      tipo: 'DM',
      responsavel: '',
    });
    expect(seed.produtos[0]).toMatchObject({
      nome: 'Caneca',
      precoCustoCentavos: 1250,
      margemBps: 4000,
    });
  });

  it('loja de WhatsApp só com link curto entra com link_contato (bruto e contrato)', () => {
    const bruto = normalizarSeed({
      prospeccao: [
        {
          id: 10,
          loja: 'Só Link Curto',
          categoria: 'Roupas',
          origem: 'Instagram',
          detalhe: '',
          telefone: '',
          telefone_planilha: '',
          tipo: 'WhatsApp',
          link_botao: 'https://wa.me/message/EXEMPLO1',
          mensagem: 'Olá! Posso te enviar um orçamento sem compromisso?',
          status: 'Não contatado',
        },
        {
          id: 11,
          loja: 'Com Telefone',
          categoria: 'Roupas',
          origem: 'Google',
          detalhe: '',
          telefone: '5581000000011',
          telefone_planilha: '',
          tipo: 'WhatsApp',
          link_botao: 'https://wa.me/5581000000011?text=oi',
          mensagem: 'Olá! Posso te enviar um orçamento sem compromisso?',
          status: 'Não contatado',
        },
        {
          id: 12,
          loja: 'Só DM',
          categoria: 'Calçados',
          origem: 'Instagram',
          detalhe: '',
          telefone: '',
          telefone_planilha: '',
          tipo: 'DM',
          link_botao: 'https://ig.me/m/sojadm',
          mensagem: 'Olá! Posso te enviar um orçamento sem compromisso?',
          status: 'Não contatado',
        },
      ],
      produtos: [],
    });
    expect(bruto.lojas[0]).toMatchObject({
      telefone: '',
      link_contato: 'https://wa.me/message/EXEMPLO1',
    });
    // Com telefone utilizável o botão monta wa.me/<telefone>: sem link gravado.
    expect(bruto.lojas[1]?.link_contato).toBe('');
    // DM usa o Instagram: sem link gravado.
    expect(bruto.lojas[2]).toMatchObject({ instagram: '@sojadm', link_contato: '' });

    const contrato = normalizarSeed({
      lojas: [
        {
          nome: 'Contrato Só Link',
          tipo: 'WhatsApp',
          telefone: '',
          link_botao: 'https://wa.me/message/EXEMPLO2',
          mensagem: 'Olá! Posso te enviar um orçamento sem compromisso?',
        },
        {
          nome: 'Contrato Link Explícito',
          tipo: 'WhatsApp',
          telefone: '',
          link_contato: 'https://wa.me/message/EXEMPLO3',
          mensagem: 'Olá! Posso te enviar um orçamento sem compromisso?',
        },
      ],
      produtos: [],
    });
    expect(contrato.lojas[0]?.link_contato).toBe('https://wa.me/message/EXEMPLO2');
    expect(contrato.lojas[1]?.link_contato).toBe('https://wa.me/message/EXEMPLO3');
  });

  it('seed-exemplo tem loja fictícia só com link curto', () => {
    const seed = normalizarSeed(
      JSON.parse(readFileSync(join(raiz, 'seed-exemplo.json'), 'utf8')),
    );
    const soLink = seed.lojas.filter((l) => l.link_contato);
    expect(soLink).toHaveLength(1);
    expect(soLink[0]).toMatchObject({ tipo: 'WhatsApp', telefone: '' });
    expect(soLink[0]?.link_contato).toContain('wa.me/message/');
    expect(soLink[0]?.mensagem.toLowerCase()).not.toContain('foto');
  });

  it('preenche link_contato em banco já semeado sem sobrescrever edição nem ressuscitar exclusão', async () => {
    const db = criarDbTeste();
    await garantirSchema(db);
    const loja = (numero: number, link?: string) => ({
      chaveOrigem: `loja-${numero}`,
      numero,
      nome: `Loja ${numero}`,
      tipo: 'WhatsApp',
      telefone: '',
      ...(link ? { link_contato: link } : {}),
      mensagem: 'Olá! Posso te enviar um orçamento sem compromisso?',
    });
    // Seed antigo (antes de link_contato existir): sem link nenhum.
    await aplicarSeed(db, { lojas: [loja(1), loja(2), loja(3)], produtos: [] }, '2026-12-16T00:00:00.000Z');
    // O código antigo não conhecia a flag do link; apaga para simular esse banco.
    await db.run("DELETE FROM config WHERE chave = 'seed_link_contato_v1'");
    // Edição feita no site e exclusão feita no site.
    await db.run("UPDATE lojas SET link_contato = 'https://wa.me/message/EDITADO' WHERE chave_origem = 'loja-1'");
    await db.run("DELETE FROM lojas WHERE chave_origem = 'loja-2'");

    const resultado = await aplicarSeed(
      db,
      {
        lojas: [
          loja(1, 'https://wa.me/message/ORIGINAL1'),
          loja(2, 'https://wa.me/message/ORIGINAL2'),
          loja(3, 'https://wa.me/message/ORIGINAL3'),
        ],
        produtos: [],
      },
      '2026-12-17T00:00:00.000Z',
    );
    expect(resultado).toMatchObject({ aplicado: true, lojas: 3, produtos: 0 });
    const linhas = await db.all<{ chave_origem: string; link_contato: string }>(
      'SELECT chave_origem, link_contato FROM lojas ORDER BY numero',
    );
    expect(linhas).toEqual([
      { chave_origem: 'loja-1', link_contato: 'https://wa.me/message/EDITADO' },
      { chave_origem: 'loja-3', link_contato: 'https://wa.me/message/ORIGINAL3' },
    ]);

    // Depois da passada única, limpar o link no site fica limpo em republicação.
    await db.run("UPDATE lojas SET link_contato = '' WHERE chave_origem = 'loja-3'");
    const deNovo = await aplicarSeed(
      db,
      { lojas: [loja(3, 'https://wa.me/message/ORIGINAL3')], produtos: [] },
      '2026-12-18T00:00:00.000Z',
    );
    expect(deNovo.aplicado).toBe(false);
    const limpa = await db.get<{ link_contato: string }>(
      "SELECT link_contato FROM lojas WHERE chave_origem = 'loja-3'",
    );
    expect(limpa?.link_contato).toBe('');
  });

  it('garantirSchema adiciona link_contato em banco antigo e é idempotente', async () => {
    const db = criarDbTeste();
    // Tabela lojas do formato antigo (migration 0001), sem a coluna nova.
    await db.run(
      `CREATE TABLE lojas (
         id INTEGER PRIMARY KEY AUTOINCREMENT,
         chave_origem TEXT UNIQUE,
         numero INTEGER,
         nome TEXT NOT NULL,
         categoria TEXT NOT NULL DEFAULT '',
         origem TEXT NOT NULL DEFAULT '',
         detalhe TEXT NOT NULL DEFAULT '',
         telefone TEXT NOT NULL DEFAULT '',
         instagram TEXT NOT NULL DEFAULT '',
         tipo TEXT NOT NULL DEFAULT 'WhatsApp' CHECK (tipo IN ('WhatsApp', 'DM')),
         mensagem TEXT NOT NULL DEFAULT '',
         status TEXT NOT NULL DEFAULT 'Não contatado',
         data_contato TEXT,
         observacoes TEXT NOT NULL DEFAULT '',
         responsavel TEXT NOT NULL DEFAULT '' CHECK (responsavel IN ('', 'Suelen', 'Parceiro')),
         data_retorno TEXT,
         criado_em TEXT NOT NULL,
         atualizado_em TEXT NOT NULL
       )`,
    );
    await garantirSchema(db);
    await garantirSchema(db);
    const colunas = await db.all<{ name: string }>('PRAGMA table_info(lojas)');
    expect(colunas.map((c) => c.name)).toContain('link_contato');
  });

  it('seed real (se presente): 574 lojas, 280 WhatsApp, 294 DM, 17 produtos, sem oferta de fotos', () => {
    const caminho = join(raiz, 'seed-planilha.json');
    if (!existsSync(caminho)) {
      console.info('seed-planilha.json ausente neste clone; teste do seed real pulado.');
      return;
    }
    const seed = normalizarSeed(JSON.parse(readFileSync(caminho, 'utf8')));
    expect(seed.lojas).toHaveLength(574);
    expect(seed.lojas.filter((l) => l.tipo === 'WhatsApp')).toHaveLength(280);
    expect(seed.lojas.filter((l) => l.tipo === 'DM')).toHaveLength(294);
    expect(seed.produtos).toHaveLength(17);
    for (const loja of seed.lojas) {
      expect(loja.mensagem.toLowerCase()).not.toContain('foto');
    }
    const comOrcamento = seed.lojas.filter((l) =>
      l.mensagem.toLowerCase().includes('orçamento sem compromisso'),
    );
    expect(comOrcamento.length).toBeGreaterThan(0);
    // As 29 lojas de WhatsApp só com link curto ganham link_contato;
    // nenhuma outra loja ganha, e nenhuma loja de WhatsApp fica sem
    // telefone utilizável e sem link (ou seja, sem botão).
    const comLink = seed.lojas.filter((l) => l.link_contato);
    expect(comLink).toHaveLength(29);
    for (const loja of comLink) {
      expect(loja.tipo).toBe('WhatsApp');
      expect(loja.link_contato).toContain('wa.me/message/');
    }
    const whatsappSemBotao = seed.lojas.filter(
      (l) =>
        l.tipo === 'WhatsApp' &&
        l.telefone.replace(/\D/g, '').length < 10 &&
        !l.link_contato,
    );
    expect(whatsappSemBotao).toHaveLength(0);
  });

  it('migration inicial espelha as tabelas do schema embutido', () => {
    const migration = readFileSync(join(raiz, 'migrations/0001_inicial.sql'), 'utf8');
    for (const tabela of [
      'config',
      'usuarios',
      'sessoes',
      'convites',
      'tentativas_login',
      'lojas',
      'produtos',
    ]) {
      expect(migration).toContain(`CREATE TABLE IF NOT EXISTS ${tabela}`);
    }
    const migration0002 = readFileSync(
      join(raiz, 'migrations/0002_link_contato_lojas.sql'),
      'utf8',
    );
    expect(migration0002).toContain('ALTER TABLE lojas ADD COLUMN link_contato');
  });
});
