import { describe, expect, it } from 'vitest';
import { criarAdmin, criarCliente, criarParceiro } from './ajuda';

describe('lojas e produtos', () => {
  it('resumo conta lojas, canais, status e produtos do seed', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const resumo = await cliente.chamar('GET', '/api/resumo', { cookie: admin });
    expect(resumo.json.data).toMatchObject({
      totalLojas: 3,
      whatsapp: 2,
      dm: 1,
      naoContatadas: 3,
      comResponsavel: 0,
      retornosAgendados: 0,
      contatosHoje: 0,
      hoje: '2026-12-16',
      metaDiaMin: 10,
      metaDiaMax: 15,
      totalProdutos: 2,
      produtosComPreco: 1,
    });
    expect(resumo.json.data.porStatus['Não contatado']).toBe(3);
  });

  it('lista lojas com busca, filtros, categorias e paginação (teto 100)', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const todas = await cliente.chamar('GET', '/api/lojas?tamanho=500', { cookie: admin });
    expect(todas.json.data.total).toBe(3);
    expect(todas.json.data.itens).toHaveLength(3);
    expect(todas.json.data.categorias).toEqual(['Calçados', 'Roupas']);

    const busca = await cliente.chamar('GET', '/api/lojas?busca=lojadois', { cookie: admin });
    expect(busca.json.data.itens.map((l: { nome: string }) => l.nome)).toEqual(['Loja Dois']);

    const filtro = await cliente.chamar('GET', '/api/lojas?tipo=DM&categoria=Calçados', {
      cookie: admin,
    });
    expect(filtro.json.data.total).toBe(1);

    const pagina = await cliente.chamar('GET', '/api/lojas?tamanho=2&pagina=2', {
      cookie: admin,
    });
    expect(pagina.json.data.itens).toHaveLength(1);
    expect(pagina.json.data.paginas).toBe(2);
  });

  it('administradora e parceiro fazem CRUD de lojas', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const parceiro = await criarParceiro(cliente, admin);

    const criada = await cliente.chamar('POST', '/api/lojas', {
      cookie: parceiro.cookie,
      corpo: { nome: 'Loja Nova', categoria: 'Bijuterias e joias', tipo: 'DM', instagram: '@lojanova' },
    });
    expect(criada.status).toBe(201);
    expect(criada.json.data.status).toBe('Não contatado');
    const id = criada.json.data.id;

    const atualizada = await cliente.chamar('PUT', `/api/lojas/${id}`, {
      cookie: admin,
      corpo: {
        status: 'Mensagem enviada',
        responsavel: 'Parceiro',
        dataContato: '2026-12-16',
        dataRetorno: '2026-12-20',
      },
    });
    expect(atualizada.status).toBe(200);
    expect(atualizada.json.data).toMatchObject({
      nome: 'Loja Nova',
      status: 'Mensagem enviada',
      responsavel: 'Parceiro',
      dataContato: '2026-12-16',
    });

    const resumo = await cliente.chamar('GET', '/api/resumo', { cookie: parceiro.cookie });
    expect(resumo.json.data.contatosHoje).toBe(1);
    expect(resumo.json.data.comResponsavel).toBe(1);
    expect(resumo.json.data.retornosAgendados).toBe(1);

    const exclusao = await cliente.chamar('DELETE', `/api/lojas/${id}`, {
      cookie: parceiro.cookie,
    });
    expect(exclusao.status).toBe(200);
  });

  it('loja excluída some da lista, da busca e do resumo', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const lista = await cliente.chamar('GET', '/api/lojas?busca=Loja Um', { cookie: admin });
    const id = lista.json.data.itens[0].id;
    await cliente.chamar('DELETE', `/api/lojas/${id}`, { cookie: admin });

    const busca = await cliente.chamar('GET', '/api/lojas?busca=Loja Um', { cookie: admin });
    expect(busca.json.data.total).toBe(0);
    const resumo = await cliente.chamar('GET', '/api/resumo', { cookie: admin });
    expect(resumo.json.data.totalLojas).toBe(2);
    expect(resumo.json.data.whatsapp).toBe(1);
  });

  it('validação de loja nomeia o campo (nome, tipo, status, responsavel, datas)', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const casos: [Record<string, unknown>, string][] = [
      [{ nome: '  ' }, 'nome'],
      [{ nome: 'X', tipo: 'E-mail' }, 'tipo'],
      [{ nome: 'X', status: 'Talvez' }, 'status'],
      [{ nome: 'X', responsavel: 'Fulano' }, 'responsavel'],
      [{ nome: 'X', dataContato: '16/12/2026' }, 'dataContato'],
      [{ nome: 'X', dataRetorno: '2026-02-30' }, 'dataRetorno'],
    ];
    for (const [corpo, campo] of casos) {
      const resposta = await cliente.chamar('POST', '/api/lojas', { cookie: admin, corpo });
      expect(resposta.status).toBe(400);
      expect(resposta.json.erro.campo).toBe(campo);
      expect(resposta.json.erro.mensagem).toContain(campo);
    }
  });

  it('link_contato: criar, detalhe, lista e editar expõem o campo; limpar volta a vazio', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);

    const criada = await cliente.chamar('POST', '/api/lojas', {
      cookie: admin,
      corpo: {
        nome: 'Loja Só Link Curto',
        tipo: 'WhatsApp',
        telefone: '',
        link_contato: 'https://wa.me/message/EXEMPLOCRIAR',
        mensagem: 'Olá! Posso te enviar um orçamento sem compromisso?',
      },
    });
    expect(criada.status).toBe(201);
    expect(criada.json.data.link_contato).toBe('https://wa.me/message/EXEMPLOCRIAR');
    const id = criada.json.data.id;

    const detalhe = await cliente.chamar('GET', `/api/lojas/${id}`, { cookie: admin });
    expect(detalhe.status).toBe(200);
    expect(detalhe.json.data.link_contato).toBe('https://wa.me/message/EXEMPLOCRIAR');

    const lista = await cliente.chamar('GET', '/api/lojas?busca=EXEMPLOCRIAR', {
      cookie: admin,
    });
    expect(lista.json.data.itens.map((l: { id: number }) => l.id)).toEqual([id]);
    // Lojas do seed sem link expõem o campo vazio, nunca ausente.
    const todas = await cliente.chamar('GET', '/api/lojas?tamanho=100', { cookie: admin });
    for (const loja of todas.json.data.itens) {
      expect(typeof loja.link_contato).toBe('string');
    }

    const editada = await cliente.chamar('PUT', `/api/lojas/${id}`, {
      cookie: admin,
      corpo: { link_contato: 'https://wa.me/message/EXEMPLOEDITAR' },
    });
    expect(editada.status).toBe(200);
    expect(editada.json.data.link_contato).toBe('https://wa.me/message/EXEMPLOEDITAR');
    expect(editada.json.data.nome).toBe('Loja Só Link Curto');

    // PUT parcial sem link_contato mantém o guardado; com '' limpa.
    const parcial = await cliente.chamar('PUT', `/api/lojas/${id}`, {
      cookie: admin,
      corpo: { status: 'Respondeu' },
    });
    expect(parcial.json.data.link_contato).toBe('https://wa.me/message/EXEMPLOEDITAR');
    const limpa = await cliente.chamar('PUT', `/api/lojas/${id}`, {
      cookie: admin,
      corpo: { link_contato: '' },
    });
    expect(limpa.json.data.link_contato).toBe('');
  });

  it('link_contato inválido é recusado nomeando o campo, ao criar e ao editar', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const invalidos = [
      'wa.me/message/SEM_PROTOCOLO',
      'javascript:alert(1)',
      'ftp://exemplo.com/loja',
      'https://',
      'https://wa.me/message/COM ESPACO',
      12345,
    ];
    for (const link_contato of invalidos) {
      const resposta = await cliente.chamar('POST', '/api/lojas', {
        cookie: admin,
        corpo: { nome: 'Loja Link Ruim', tipo: 'WhatsApp', link_contato },
      });
      expect(resposta.status).toBe(400);
      expect(resposta.json.erro.campo).toBe('link_contato');
      expect(resposta.json.erro.mensagem).toContain('link_contato');
    }

    const criada = await cliente.chamar('POST', '/api/lojas', {
      cookie: admin,
      corpo: {
        nome: 'Loja Link Bom',
        tipo: 'WhatsApp',
        link_contato: 'https://wa.me/message/EXEMPLOBOM',
      },
    });
    const id = criada.json.data.id;
    const edicaoRuim = await cliente.chamar('PUT', `/api/lojas/${id}`, {
      cookie: admin,
      corpo: { link_contato: 'nao-e-link' },
    });
    expect(edicaoRuim.status).toBe(400);
    expect(edicaoRuim.json.erro.campo).toBe('link_contato');
    const detalhe = await cliente.chamar('GET', `/api/lojas/${id}`, { cookie: admin });
    expect(detalhe.json.data.link_contato).toBe('https://wa.me/message/EXEMPLOBOM');
  });

  it('loja só com link curto excluída some da lista, da busca e do detalhe', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const criada = await cliente.chamar('POST', '/api/lojas', {
      cookie: admin,
      corpo: {
        nome: 'Loja Link Para Excluir',
        tipo: 'WhatsApp',
        telefone: '',
        link_contato: 'https://wa.me/message/EXEMPLOEXCLUIR',
      },
    });
    const id = criada.json.data.id;
    await cliente.chamar('DELETE', `/api/lojas/${id}`, { cookie: admin });

    const buscaNome = await cliente.chamar('GET', '/api/lojas?busca=Loja Link Para Excluir', {
      cookie: admin,
    });
    expect(buscaNome.json.data.total).toBe(0);
    const buscaLink = await cliente.chamar('GET', '/api/lojas?busca=EXEMPLOEXCLUIR', {
      cookie: admin,
    });
    expect(buscaLink.json.data.total).toBe(0);
    const detalhe = await cliente.chamar('GET', `/api/lojas/${id}`, { cookie: admin });
    expect(detalhe.status).toBe(404);
  });

  it('margem sobre a venda: custo 6000 e margem 4000 bps viram venda 10000 e lucro 4000', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const lista = await cliente.chamar('GET', '/api/produtos?busca=Cartões', { cookie: admin });
    expect(lista.json.data.itens[0]).toMatchObject({
      precoCustoCentavos: 6000,
      margemBps: 4000,
      precoVendaCentavos: 10000,
      lucroCentavos: 4000,
    });
    // Sem custo/margem, preço e lucro são null (nunca zero fingindo definido).
    const semPreco = await cliente.chamar('GET', '/api/produtos?busca=Sacola', { cookie: admin });
    expect(semPreco.json.data.itens[0].precoVendaCentavos).toBeNull();
    expect(semPreco.json.data.itens[0].lucroCentavos).toBeNull();
  });

  it('administradora e parceiro fazem CRUD de produtos, com preço calculado no servidor', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const parceiro = await criarParceiro(cliente, admin);

    const criado = await cliente.chamar('POST', '/api/produtos', {
      cookie: parceiro.cookie,
      corpo: {
        nome: 'Banner',
        categoria: 'Comunicação visual',
        precoCustoCentavos: 5000,
        margemBps: 5000,
        // Tentativa de mandar preço pronto é ignorada: o servidor calcula.
        precoVendaCentavos: 1,
      },
    });
    expect(criado.status).toBe(201);
    expect(criado.json.data.precoVendaCentavos).toBe(10000);
    expect(criado.json.data.lucroCentavos).toBe(5000);
    const id = criado.json.data.id;

    const atualizado = await cliente.chamar('PUT', `/api/produtos/${id}`, {
      cookie: admin,
      corpo: { margemBps: null },
    });
    expect(atualizado.json.data.precoVendaCentavos).toBeNull();
    expect(atualizado.json.data.lucroCentavos).toBeNull();

    const exclusao = await cliente.chamar('DELETE', `/api/produtos/${id}`, {
      cookie: parceiro.cookie,
    });
    expect(exclusao.status).toBe(200);
    const lista = await cliente.chamar('GET', '/api/produtos?busca=Banner', { cookie: admin });
    expect(lista.json.data.total).toBe(0);
    const resumo = await cliente.chamar('GET', '/api/resumo', { cookie: admin });
    expect(resumo.json.data.totalProdutos).toBe(2);
  });

  it('custo zero (campo vazio na tela) vira null e não gera preço zerado', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const criado = await cliente.chamar('POST', '/api/produtos', {
      cookie: admin,
      corpo: { nome: 'Sem custo ainda', precoCustoCentavos: 0, margemBps: 4000 },
    });
    expect(criado.json.data.precoCustoCentavos).toBeNull();
    expect(criado.json.data.precoVendaCentavos).toBeNull();
    expect(criado.json.data.lucroCentavos).toBeNull();
  });

  it('validação de produto nomeia o campo (nome, custo negativo, margem fora da faixa)', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    const casos: [Record<string, unknown>, string][] = [
      [{ nome: '' }, 'nome'],
      [{ nome: 'X', precoCustoCentavos: -100 }, 'precoCustoCentavos'],
      [{ nome: 'X', precoCustoCentavos: 10.5 }, 'precoCustoCentavos'],
      [{ nome: 'X', margemBps: 10000 }, 'margemBps'],
      [{ nome: 'X', margemBps: -1 }, 'margemBps'],
    ];
    for (const [corpo, campo] of casos) {
      const resposta = await cliente.chamar('POST', '/api/produtos', { cookie: admin, corpo });
      expect(resposta.status).toBe(400);
      expect(resposta.json.erro.campo).toBe(campo);
      expect(resposta.json.erro.mensagem).toContain(campo);
    }
  });

  it('editar ou excluir id inexistente responde 404', async () => {
    const cliente = criarCliente();
    const admin = await criarAdmin(cliente);
    expect((await cliente.chamar('PUT', '/api/lojas/9999', { cookie: admin, corpo: { nome: 'X' } })).status).toBe(404);
    expect((await cliente.chamar('DELETE', '/api/produtos/9999', { cookie: admin })).status).toBe(404);
  });
});
