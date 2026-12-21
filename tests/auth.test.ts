import { describe, expect, it } from 'vitest';
import { gerarHashSenha, verificarSenha } from '../src/seguranca/auth';
import { criarAdmin, criarCliente, criarParceiro } from './ajuda';

describe('autenticação', () => {
  it('saúde e status inicial pedem criar a administradora', async () => {
    const cliente = criarCliente();
    const saude = await cliente.chamar('GET', '/api/saude');
    expect(saude.status).toBe(200);
    expect(saude.json).toEqual({ data: { ok: true } });
    const status = await cliente.chamar('GET', '/api/auth/status');
    expect(status.json.data).toEqual({ precisaCriarAdmin: true, usuario: null });
  });

  it('cria a administradora uma única vez, com cookie seguro de sessão', async () => {
    const cliente = criarCliente();
    const criada = await cliente.chamar('POST', '/api/auth/criar-admin', {
      corpo: { nome: 'Suelen', usuario: 'suelen', senha: 'senha-de-teste-1' },
    });
    expect(criada.status).toBe(201);
    expect(criada.json.data.usuario).toMatchObject({ nome: 'Suelen', papel: 'admin' });
    expect(criada.setCookie).toContain('HttpOnly');
    expect(criada.setCookie).toContain('SameSite=Lax');
    expect(criada.setCookie).toContain('Secure');
    expect(criada.setCookie).toContain('Path=/');

    const status = await cliente.chamar('GET', '/api/auth/status', { cookie: criada.cookie });
    expect(status.json.data.precisaCriarAdmin).toBe(false);
    expect(status.json.data.usuario.usuario).toBe('suelen');

    const segunda = await cliente.chamar('POST', '/api/auth/criar-admin', {
      corpo: { nome: 'Outra', usuario: 'outra', senha: 'senha-de-teste-9' },
    });
    expect(segunda.status).toBe(409);
    expect(segunda.json.erro.codigo).toBe('admin_ja_existe');
  });

  it('recusa senha curta nomeando o campo senha', async () => {
    const cliente = criarCliente();
    const resposta = await cliente.chamar('POST', '/api/auth/criar-admin', {
      corpo: { nome: 'Suelen', usuario: 'suelen', senha: 'curta' },
    });
    expect(resposta.status).toBe(400);
    expect(resposta.json.erro.campo).toBe('senha');
    expect(resposta.json.erro.mensagem).toContain('senha');
  });

  it('login certo entra, login errado não, e sair revoga a sessão', async () => {
    const cliente = criarCliente();
    await criarAdmin(cliente);
    const errado = await cliente.chamar('POST', '/api/auth/login', {
      corpo: { usuario: 'suelen', senha: 'senha-errada' },
    });
    expect(errado.status).toBe(401);
    expect(errado.json.erro.mensagem).toBe('Usuário ou senha incorretos.');

    const certo = await cliente.chamar('POST', '/api/auth/login', {
      corpo: { usuario: 'suelen', senha: 'senha-de-teste-1' },
    });
    expect(certo.status).toBe(200);
    const eu = await cliente.chamar('GET', '/api/auth/eu', { cookie: certo.cookie });
    expect(eu.json.data.usuario.papel).toBe('admin');

    await cliente.chamar('POST', '/api/auth/sair', { cookie: certo.cookie });
    const depois = await cliente.chamar('GET', '/api/auth/eu', { cookie: certo.cookie });
    expect(depois.status).toBe(401);
  });

  it('bloqueia após 5 falhas de login em 15 minutos (usuário + IP)', async () => {
    const cliente = criarCliente();
    await criarAdmin(cliente);
    for (let i = 0; i < 5; i++) {
      const tentativa = await cliente.chamar('POST', '/api/auth/login', {
        corpo: { usuario: 'suelen', senha: 'senha-errada' },
        ip: '203.0.113.10',
      });
      expect(tentativa.status).toBe(401);
    }
    const bloqueado = await cliente.chamar('POST', '/api/auth/login', {
      corpo: { usuario: 'suelen', senha: 'senha-de-teste-1' },
      ip: '203.0.113.10',
    });
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.json.erro.mensagem).toContain('Aguarde 15 minutos');
    // De outro IP, a senha certa continua entrando.
    const outroIp = await cliente.chamar('POST', '/api/auth/login', {
      corpo: { usuario: 'suelen', senha: 'senha-de-teste-1' },
      ip: '203.0.113.11',
    });
    expect(outroIp.status).toBe(200);
  });

  it('convite cria o parceiro uma única vez', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const convite = await cliente.chamar('POST', '/api/usuarios/convite', {
      cookie: admin,
      corpo: { nome: 'Parceiro', usuario: 'parceiro' },
    });
    expect(convite.status).toBe(201);
    expect(convite.json.data.codigo).toBeTruthy();
    expect(convite.json.data.expiraEm).toBeTruthy();

    const aceite = await cliente.chamar('POST', '/api/auth/aceitar-convite', {
      corpo: { usuario: 'parceiro', codigo: convite.json.data.codigo, senha: 'senha-de-teste-2' },
    });
    expect(aceite.status).toBe(201);
    expect(aceite.json.data.usuario.papel).toBe('parceiro');

    const reuso = await cliente.chamar('POST', '/api/auth/aceitar-convite', {
      corpo: { usuario: 'parceiro', codigo: convite.json.data.codigo, senha: 'senha-de-teste-3' },
    });
    expect(reuso.status).toBe(400);
    expect(reuso.json.erro.codigo).toBe('convite_usado');
  });

  it('convite expirado é recusado', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const convite = await cliente.chamar('POST', '/api/usuarios/convite', {
      cookie: admin,
      corpo: { nome: 'Parceiro', usuario: 'parceiro' },
    });
    cliente.avancarRelogio(8 * 24 * 60 * 60 * 1000); // validade é 7 dias
    const aceite = await cliente.chamar('POST', '/api/auth/aceitar-convite', {
      corpo: { usuario: 'parceiro', codigo: convite.json.data.codigo, senha: 'senha-de-teste-2' },
    });
    expect(aceite.status).toBe(400);
    expect(aceite.json.erro.codigo).toBe('convite_expirado');
  });

  it('parceiro não acessa a gestão de usuários', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const parceiro = await criarParceiro(cliente, admin);
    for (const [metodo, caminho, corpo] of [
      ['GET', '/api/usuarios', undefined],
      ['POST', '/api/usuarios/convite', { nome: 'X', usuario: 'xxx' }],
      ['DELETE', `/api/usuarios/${parceiro.id}`, undefined],
      ['POST', `/api/usuarios/${parceiro.id}/revogar-sessoes`, undefined],
    ] as const) {
      const resposta = await cliente.chamar(metodo, caminho, { cookie: parceiro.cookie, corpo });
      expect(resposta.status).toBe(403);
    }
    const lista = await cliente.chamar('GET', '/api/usuarios', { cookie: admin });
    expect(lista.json.data.itens.map((u: { usuario: string }) => u.usuario)).toEqual([
      'suelen',
      'parceiro',
    ]);
  });

  it('revogar sessões derruba o acesso do parceiro', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const parceiro = await criarParceiro(cliente, admin);
    const antes = await cliente.chamar('GET', '/api/auth/eu', { cookie: parceiro.cookie });
    expect(antes.status).toBe(200);
    const revogar = await cliente.chamar(
      'POST',
      `/api/usuarios/${parceiro.id}/revogar-sessoes`,
      { cookie: admin },
    );
    expect(revogar.status).toBe(200);
    const depois = await cliente.chamar('GET', '/api/auth/eu', { cookie: parceiro.cookie });
    expect(depois.status).toBe(401);
  });

  it('administradora não exclui a si mesma; excluir parceiro revoga o acesso dele', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const parceiro = await criarParceiro(cliente, admin);
    const eu = await cliente.chamar('GET', '/api/auth/eu', { cookie: admin });
    const siMesma = await cliente.chamar('DELETE', `/api/usuarios/${eu.json.data.usuario.id}`, {
      cookie: admin,
    });
    expect(siMesma.status).toBe(400);

    const exclusao = await cliente.chamar('DELETE', `/api/usuarios/${parceiro.id}`, {
      cookie: admin,
    });
    expect(exclusao.status).toBe(200);
    const acesso = await cliente.chamar('GET', '/api/resumo', { cookie: parceiro.cookie });
    expect(acesso.status).toBe(401);
  });

  it('sem login, resumo/lojas/produtos respondem 401', async () => {
    const cliente = criarCliente();
    await criarAdmin(cliente);
    for (const caminho of ['/api/resumo', '/api/lojas', '/api/produtos']) {
      const resposta = await cliente.chamar('GET', caminho);
      expect(resposta.status).toBe(401);
    }
  });

  it('hash padrão é PBKDF2 com 100 mil iterações registradas', async () => {
    const inicio = performance.now();
    const hash = await gerarHashSenha('senha-de-teste-1');
    const duracaoMs = performance.now() - inicio;
    console.info(`PBKDF2 100 mil iterações (Node local): ${duracaoMs.toFixed(1)} ms`);
    expect(hash.startsWith('pbkdf2$100000$')).toBe(true);
    expect(await verificarSenha('senha-de-teste-1', hash)).toBe(true);
    expect(await verificarSenha('senha-errada', hash)).toBe(false);
  });
});
