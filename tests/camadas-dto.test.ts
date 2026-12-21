/* Testes da refatoração em camadas (rotas -> services -> repositories ->
   domain, dto na borda, http no envelope):
   - DTO de entrada recusa nomeando o campo;
   - DTO de saída nunca expõe campo interno (hash de senha etc.);
   - códigos de erro estáveis no envelope { erro: { codigo, mensagem, campo? } };
   - fronteiras entre camadas conferidas nos imports reais;
   - regressão do formulário: ler FormData/valores ANTES de desabilitar os
     campos (campo desabilitado não entra no FormData e o envio ia vazio —
     erro real que travava a criação da administradora; o comportamento em
     si já é exercitado em frontend.test.ts, aqui fica a trava estrutural
     para todos os formulários que travam ao enviar). */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { lojaParaSaida, validarLoja } from '../src/dto/lojas';
import { produtoParaSaida, validarProduto } from '../src/dto/produtos';
import { analisarLogin, usuarioParaSaida } from '../src/dto/usuarios';
import { ErroValidacao } from '../src/dto/validacao';
import { CodigosErro } from '../src/http/erros';
import { criarApp } from '../src/rotas/roteador';
import { criarAdmin, criarCliente, criarDbTeste, criarParceiro, SEED_TESTE } from './ajuda';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

function campoDoErro(fn: () => unknown): string {
  try {
    fn();
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroValidacao);
    return (erro as ErroValidacao).campo;
  }
  throw new Error('esperava ErroValidacao, mas nada foi lançado');
}

describe('DTO de entrada: validação na borda nomeando o campo', () => {
  it('loja sem nome, com link inválido e com data inválida nomeia cada campo', () => {
    expect(campoDoErro(() => validarLoja({ nome: '  ' }))).toBe('nome');
    expect(campoDoErro(() => validarLoja(null))).toBe('corpo');
    expect(
      campoDoErro(() => validarLoja({ nome: 'Loja', link_contato: 'javascript:alert(1)' })),
    ).toBe('link_contato');
    expect(campoDoErro(() => validarLoja({ nome: 'Loja', dataRetorno: '2026-02-30' }))).toBe(
      'dataRetorno',
    );
    expect(campoDoErro(() => validarLoja({ nome: 'Loja', status: 'Inventado' }))).toBe('status');
  });

  it('produto com custo negativo ou margem acima do teto nomeia o campo', () => {
    expect(campoDoErro(() => validarProduto({ nome: 'Banner', precoCustoCentavos: -1 }))).toBe(
      'precoCustoCentavos',
    );
    expect(campoDoErro(() => validarProduto({ nome: 'Banner', margemBps: 10_000 }))).toBe(
      'margemBps',
    );
    // Custo zero continua sendo "não informado" (null), nunca preço definido.
    expect(validarProduto({ nome: 'Banner', precoCustoCentavos: 0 }).precoCustoCentavos).toBeNull();
  });

  it('login sem senha nomeia senha; corpo que não é objeto nomeia usuario', () => {
    expect(campoDoErro(() => analisarLogin({ usuario: 'suelen', senha: '' }))).toBe('senha');
    expect(campoDoErro(() => analisarLogin(null))).toBe('usuario');
    expect(campoDoErro(() => analisarLogin('texto'))).toBe('usuario');
  });
});

describe('DTO de saída: só o contrato, sem campo interno', () => {
  it('usuarioParaSaida descarta hash/token mesmo se vierem no objeto', () => {
    const saida = usuarioParaSaida({
      id: 1,
      nome: 'Suelen',
      usuario: 'suelen',
      papel: 'admin',
      criadoEm: '2026-12-16T00:00:00.000Z',
      // Campos internos que nunca podem ir para a tela:
      senha_hash: 'pbkdf2$100000$segredo',
      senhaHash: 'pbkdf2$100000$segredo',
      token_hash: 'abc',
    } as never);
    expect(Object.keys(saida).sort()).toEqual(['criadoEm', 'id', 'nome', 'papel', 'usuario']);
    expect(JSON.stringify(saida)).not.toContain('pbkdf2');
  });

  it('lojaParaSaida e produtoParaSaida têm exatamente as chaves do contrato', () => {
    const loja = lojaParaSaida({
      id: 1, chaveOrigem: 'loja-1', numero: 1, nome: 'Loja', categoria: '', origem: '',
      detalhe: '', telefone: '', link_contato: '', instagram: '', tipo: 'WhatsApp',
      mensagem: '', status: 'Não contatado', dataContato: null, observacoes: '',
      responsavel: '', dataRetorno: null, criadoEm: 'x', atualizadoEm: 'y',
      interno: 'não sai',
    } as never);
    expect(Object.keys(loja)).not.toContain('interno');
    expect(loja.link_contato).toBe('');

    const produto = produtoParaSaida({
      id: 1, chaveOrigem: null, nome: 'Banner', categoria: '', descricao: '',
      quantidade: '', fornecedor: '', contatoFornecedor: '', precoCustoCentavos: 6000,
      margemBps: 4000, precoVendaCentavos: 10000, lucroCentavos: 4000, prazo: '',
      observacoes: '', criadoEm: 'x', atualizadoEm: 'y', preco_custo_centavos: 6000,
    } as never);
    expect(Object.keys(produto)).not.toContain('preco_custo_centavos');
    expect(produto.precoVendaCentavos).toBe(10000);
  });

  it('API nunca devolve hash: criar-admin, login, eu e listar usuários', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const eu = await cliente.chamar('GET', '/api/auth/eu', { cookie: admin });
    const lista = await cliente.chamar('GET', '/api/usuarios', { cookie: admin });
    const login = await cliente.chamar('POST', '/api/auth/login', {
      corpo: { usuario: 'suelen', senha: 'senha-de-teste-1' },
    });
    for (const resposta of [eu, lista, login]) {
      const texto = JSON.stringify(resposta.json);
      expect(texto).not.toContain('senha_hash');
      expect(texto).not.toContain('senhaHash');
      expect(texto).not.toContain('pbkdf2');
    }
    expect(Object.keys(eu.json.data.usuario).sort()).toEqual([
      'criadoEm', 'id', 'nome', 'papel', 'usuario',
    ]);
  });
});

describe('códigos de erro estáveis no envelope', () => {
  it('sem login é 401 nao_autenticado; parceiro em área de admin é 403 sem_permissao', async () => {
    const cliente = criarCliente();
    const semLogin = await cliente.chamar('GET', '/api/lojas');
    expect(semLogin.status).toBe(401);
    expect(semLogin.json.erro.codigo).toBe(CodigosErro.NAO_AUTENTICADO);
    expect(semLogin.json.erro.mensagem).toContain('entrar');
    expect(semLogin.json.erro.campo).toBeUndefined();

    const admin = await criarAdmin(cliente);
    const parceiro = await criarParceiro(cliente, admin);
    const proibido = await cliente.chamar('GET', '/api/usuarios', { cookie: parceiro.cookie });
    expect(proibido.status).toBe(403);
    expect(proibido.json.erro.codigo).toBe(CodigosErro.SEM_PERMISSAO);
  });

  it('inexistente é 404 nao_encontrado e validação é 400 validacao com campo', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const loja = await cliente.chamar('GET', '/api/lojas/9999', { cookie: admin });
    expect(loja.status).toBe(404);
    expect(loja.json.erro.codigo).toBe(CodigosErro.NAO_ENCONTRADO);

    const invalida = await cliente.chamar('POST', '/api/lojas', {
      cookie: admin,
      corpo: { nome: '' },
    });
    expect(invalida.status).toBe(400);
    expect(invalida.json.erro.codigo).toBe(CodigosErro.VALIDACAO);
    expect(invalida.json.erro.campo).toBe('nome');
    expect(invalida.json.erro.mensagem).toContain('nome');
  });

  it('atualizar inexistente com corpo inválido continua 404 (ordem de sempre)', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const resposta = await cliente.chamar('PUT', '/api/lojas/9999', {
      cookie: admin,
      corpo: { nome: '' },
    });
    expect(resposta.status).toBe(404);
    expect(resposta.json.erro.codigo).toBe(CodigosErro.NAO_ENCONTRADO);
  });

  it('rota desconhecida é 404 rota_nao_encontrada e JSON quebrado é 400 campo corpo', async () => {
    const cliente = criarCliente();
    const rota = await cliente.chamar('GET', '/api/nao-existe');
    expect(rota.status).toBe(404);
    expect(rota.json.erro.codigo).toBe(CodigosErro.ROTA_NAO_ENCONTRADA);

    const app = criarApp({ db: criarDbTeste(), seed: SEED_TESTE, iteracoesPbkdf2: 1000 });
    const quebrada = await app(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{json quebrado',
      }),
    );
    expect(quebrada.status).toBe(400);
    const json = (await quebrada.json()) as { erro: { codigo: string; campo: string } };
    expect(json.erro.codigo).toBe(CodigosErro.VALIDACAO);
    expect(json.erro.campo).toBe('corpo');
  });
});

describe('fronteiras entre camadas', () => {
  function arquivosTs(pasta: string): string[] {
    return readdirSync(pasta).flatMap((nome) => {
      const caminho = join(pasta, nome);
      return statSync(caminho).isDirectory()
        ? arquivosTs(caminho)
        : nome.endsWith('.ts')
          ? [caminho]
          : [];
    });
  }

  // Camada -> camadas que ela pode importar (relativo a src/).
  const PERMITIDO: Record<string, string[]> = {
    domain: ['domain'],
    dto: ['domain', 'dto'],
    http: ['http'],
    seguranca: ['seguranca'],
    repositories: ['domain', 'repositories'],
    services: ['domain', 'dto', 'http', 'repositories', 'seguranca', 'services'],
    rotas: ['domain', 'dto', 'http', 'repositories', 'seguranca', 'services', 'rotas'],
  };

  it('imports respeitam rotas -> services -> repositories -> domain (+ dto/http)', () => {
    const src = join(raiz, 'src');
    const violacoes: string[] = [];
    for (const arquivo of arquivosTs(src)) {
      const relativo = relative(src, arquivo);
      const camada = relativo.split('/')[0] ?? '';
      if (!(camada in PERMITIDO)) continue; // index.ts e seed-planilha.d.ts
      const codigo = readFileSync(arquivo, 'utf8');
      for (const achado of codigo.matchAll(/from\s+'(\.[^']+)'/g)) {
        const destino = achado[1] ?? '';
        // Resolve ../ e ./ a partir da pasta do arquivo, sem tocar o disco.
        const partes = relativo.split('/').slice(0, -1);
        for (const parte of destino.split('/')) {
          if (parte === '..') partes.pop();
          else if (parte !== '.') partes.push(parte);
        }
        const camadaDestino = partes[0] ?? '';
        if (!PERMITIDO[camada]?.includes(camadaDestino)) {
          violacoes.push(`${relativo} importa ${destino} (${camadaDestino})`);
        }
      }
    }
    expect(violacoes).toEqual([]);
  });

  it('estrutura em camadas existe e os arquivos planos antigos sumiram', () => {
    for (const pasta of ['rotas', 'services', 'repositories', 'domain', 'dto', 'http']) {
      expect(readdirSync(join(raiz, 'src', pasta)).length).toBeGreaterThan(0);
    }
    const raizSrc = readdirSync(join(raiz, 'src')).filter((n) => n.endsWith('.ts'));
    expect(raizSrc.sort()).toEqual(['index.ts', 'seed-planilha.d.ts']);
  });

  it('seed real só é importado na entrada do Worker e continua no .gitignore', () => {
    const src = join(raiz, 'src');
    const importadores = arquivosTs(src)
      .filter((arquivo) => readFileSync(arquivo, 'utf8').includes("from '../seed-planilha.json'"))
      .map((arquivo) => relative(src, arquivo));
    expect(importadores).toEqual(['index.ts']);
    expect(readFileSync(join(raiz, '.gitignore'), 'utf8')).toContain('seed-planilha.json');
  });
});

describe('regressão do formulário: ler antes de desabilitar os campos', () => {
  const appJs = readFileSync(join(raiz, 'public', 'app.js'), 'utf8');

  function trecho(marcador: string, tamanho = 4000): string {
    const inicio = appJs.indexOf(marcador);
    expect(inicio, `marcador não encontrado em public/app.js: ${marcador}`).toBeGreaterThan(-1);
    return appJs.slice(inicio, inicio + tamanho);
  }

  it('ligarFormAuth lê o FormData antes de travar o formulário', () => {
    const funcao = trecho('function ligarFormAuth', 900);
    const leitura = funcao.indexOf('new FormData(form)');
    const trava = funcao.indexOf('travarFormulario(form, true)');
    expect(leitura).toBeGreaterThan(-1);
    expect(trava).toBeGreaterThan(leitura);
  });

  it('loja, produto e gerar convite montam o corpo antes de travar', () => {
    const casos: Array<[string, string]> = [
      ["$('form-loja')", 'const corpo = {'],
      ["$('form-produto')", 'const corpo = {'],
      ["$('form-gerar-convite')", 'const usuario ='],
    ];
    for (const [marcador, leitura] of casos) {
      const handler = trecho(marcador + ".addEventListener('submit'", 2500);
      const trava = handler.indexOf('travarFormulario(form, true)');
      expect(trava, `${marcador} deveria travar ao enviar`).toBeGreaterThan(-1);
      // Os valores digitados são lidos antes da trava: desabilitar antes
      // faria o envio ir vazio, como no erro real.
      const posicaoLeitura = handler.indexOf(leitura);
      expect(posicaoLeitura, `${marcador} deveria ler os valores`).toBeGreaterThan(-1);
      expect(posicaoLeitura).toBeLessThan(trava);
    }
  });

  it('textoForm nunca devolve o texto "null" para campo ausente', () => {
    const funcao = trecho('function textoForm', 300);
    expect(funcao).toContain("valor == null ? ''");
  });
});
