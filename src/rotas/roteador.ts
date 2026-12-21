// Rotas — roteador e raiz de composição da API (/api/*).
//
// criarApp monta as camadas (repositories -> services -> controllers) uma
// única vez e devolve o handler HTTP. É o único lugar que conhece todas as
// peças; cada camada só conhece a de baixo. Também é aqui que erro vira
// envelope: ErroValidacao (dto) -> 400 'validacao' nomeando o campo,
// ErroApi -> status/código dele, qualquer outro -> 500 'erro_interno' sem
// vazar detalhe interno para a tela.

import { ErroValidacao } from '../dto/validacao';
import { falha, sucesso } from '../http/envelope';
import { CodigosErro, ErroApi } from '../http/erros';
import { garantirSchema, type Db } from '../repositories/db';
import { criarRepositorioLojas } from '../repositories/lojas';
import { criarRepositorioProdutos } from '../repositories/produtos';
import { criarRepositorioResumo } from '../repositories/resumo';
import { criarRepositorioSeed } from '../repositories/seed';
import { criarRepositorioUsuarios } from '../repositories/usuarios';
import { ITERACOES_PBKDF2 } from '../seguranca/auth';
import { criarServicoAutenticacao } from '../services/autenticacao';
import type { Contexto } from '../services/contexto';
import { criarServicoLojas } from '../services/lojas';
import { criarServicoProdutos } from '../services/produtos';
import { criarServicoResumo } from '../services/resumo';
import { aplicarSeed } from '../services/seed';
import { criarServicoUsuarios } from '../services/usuarios';
import { criarRotasAutenticacao } from './autenticacao';
import { criarRotasLojas } from './lojas';
import { criarRotasProdutos } from './produtos';
import { criarRotasResumo } from './resumo';
import { criarRotasUsuarios } from './usuarios';

export interface OpcoesApp {
  db: Db;
  /** Seed bruto (seed-planilha.json); aplicado uma única vez. */
  seed?: unknown;
  /** Relógio injetável para testes. */
  agora?: () => Date;
  /** Iterações do PBKDF2 (testes usam menos para rodar rápido). */
  iteracoesPbkdf2?: number;
}

export function criarApp(opcoes: OpcoesApp): (request: Request) => Promise<Response> {
  const db = opcoes.db;
  const agora = opcoes.agora ?? (() => new Date());

  const contexto: Contexto = {
    usuarios: criarRepositorioUsuarios(db),
    lojas: criarRepositorioLojas(db),
    produtos: criarRepositorioProdutos(db),
    resumo: criarRepositorioResumo(db),
    seed: criarRepositorioSeed(db),
    agora,
    iteracoesPbkdf2: opcoes.iteracoesPbkdf2 ?? ITERACOES_PBKDF2,
  };

  const autenticacao = criarServicoAutenticacao(contexto);
  const rotasAuth = criarRotasAutenticacao(autenticacao);
  const rotasUsuarios = criarRotasUsuarios(autenticacao, criarServicoUsuarios(contexto));
  const rotasResumo = criarRotasResumo(autenticacao, criarServicoResumo(contexto));
  const rotasLojas = criarRotasLojas(autenticacao, criarServicoLojas(contexto));
  const rotasProdutos = criarRotasProdutos(autenticacao, criarServicoProdutos(contexto));

  let preparacao: Promise<void> | null = null;

  // Primeira chamada garante schema + seed (uma vez por instância do Worker;
  // a flag no banco impede reaplicar o seed em instâncias seguintes).
  function preparar(): Promise<void> {
    preparacao ??= (async () => {
      await garantirSchema(db);
      if (opcoes.seed !== undefined) {
        await aplicarSeed(db, opcoes.seed, agora().toISOString());
      }
    })().catch((erro) => {
      preparacao = null; // permite tentar de novo na próxima requisição
      throw erro;
    });
    return preparacao;
  }

  return async (request: Request): Promise<Response> => {
    try {
      await preparar();
      const url = new URL(request.url);
      const caminho = url.pathname.replace(/\/+$/, '') || '/';
      const metodo = request.method.toUpperCase();
      const idDe = (padrao: RegExp): number | null => {
        const achado = padrao.exec(caminho);
        return achado ? Number(achado[1]) : null;
      };

      if (metodo === 'GET' && caminho === '/api/saude') return sucesso({ ok: true });
      if (metodo === 'GET' && caminho === '/api/auth/status') return await rotasAuth.status(request);
      if (metodo === 'POST' && caminho === '/api/auth/criar-admin') return await rotasAuth.criarAdmin(request);
      if (metodo === 'POST' && caminho === '/api/auth/login') return await rotasAuth.login(request);
      if (metodo === 'POST' && caminho === '/api/auth/sair') return await rotasAuth.sair(request);
      if (metodo === 'GET' && caminho === '/api/auth/eu') return await rotasAuth.eu(request);
      if (metodo === 'POST' && caminho === '/api/auth/aceitar-convite') {
        return await rotasAuth.aceitarConvite(request);
      }
      if (metodo === 'GET' && caminho === '/api/usuarios') return await rotasUsuarios.listar(request);
      if (metodo === 'POST' && caminho === '/api/usuarios/convite') {
        return await rotasUsuarios.criarConvite(request);
      }
      const idRevogar = idDe(/^\/api\/usuarios\/(\d+)\/revogar-sessoes$/);
      if (metodo === 'POST' && idRevogar !== null) return await rotasUsuarios.revogarSessoes(request, idRevogar);
      const idUsuario = idDe(/^\/api\/usuarios\/(\d+)$/);
      if (metodo === 'DELETE' && idUsuario !== null) return await rotasUsuarios.excluir(request, idUsuario);

      if (metodo === 'GET' && caminho === '/api/resumo') return await rotasResumo.resumo(request);

      if (metodo === 'GET' && caminho === '/api/lojas') return await rotasLojas.listar(request, url);
      if (metodo === 'POST' && caminho === '/api/lojas') return await rotasLojas.criar(request);
      const idLoja = idDe(/^\/api\/lojas\/(\d+)$/);
      if (metodo === 'GET' && idLoja !== null) return await rotasLojas.detalhe(request, idLoja);
      if (metodo === 'PUT' && idLoja !== null) return await rotasLojas.atualizar(request, idLoja);
      if (metodo === 'DELETE' && idLoja !== null) return await rotasLojas.excluir(request, idLoja);

      if (metodo === 'GET' && caminho === '/api/produtos') {
        return await rotasProdutos.listar(request, url);
      }
      if (metodo === 'POST' && caminho === '/api/produtos') return await rotasProdutos.criar(request);
      const idProduto = idDe(/^\/api\/produtos\/(\d+)$/);
      if (metodo === 'PUT' && idProduto !== null) return await rotasProdutos.atualizar(request, idProduto);
      if (metodo === 'DELETE' && idProduto !== null) return await rotasProdutos.excluir(request, idProduto);

      throw new ErroApi(
        404,
        CodigosErro.ROTA_NAO_ENCONTRADA,
        `Rota ${metodo} ${caminho} não encontrada.`,
      );
    } catch (erro) {
      if (erro instanceof ErroValidacao) {
        return falha(new ErroApi(400, CodigosErro.VALIDACAO, erro.message, erro.campo));
      }
      if (erro instanceof ErroApi) return falha(erro);
      console.error('Erro interno na API de gestão:', erro);
      return falha(
        new ErroApi(500, CodigosErro.ERRO_INTERNO, 'Algo deu errado no servidor. Tente de novo.'),
      );
    }
  };
}
