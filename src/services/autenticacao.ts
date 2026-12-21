// Services — autenticação: status, criar administradora, login, sair,
// aceitar convite e as guardas de acesso (exigirUsuario/exigirAdmin).
//
// Regras que moram aqui: administradora só nasce uma vez, login tem trava
// de tentativas, convite é de uso único e expira. Criptografia e cookie
// vêm de seguranca/auth.ts; SQL, de repositories/usuarios.ts. Os services
// devolvem dados + cookie pronto; quem monta a Response é rotas/.

import type { Usuario } from '../domain/tipos';
import { usuarioParaSaida } from '../dto/usuarios';
import { CodigosErro, ErroApi, naoAutenticado, semPermissao } from '../http/erros';
import {
  SESSAO_DIAS,
  cookieSair,
  cookieSessao,
  gerarHashSenha,
  gerarTokenAleatorio,
  hashFicticio,
  hashToken,
  lerCookieSessao,
  verificarSenha,
} from '../seguranca/auth';
import type { Contexto } from './contexto';

export interface SessaoCriada {
  usuario: Usuario;
  /** Cabeçalho Set-Cookie da sessão nova. */
  cookie: string;
}

export interface ServicoAutenticacao {
  status(request: Request): Promise<{ precisaCriarAdmin: boolean; usuario: Usuario | null }>;
  criarAdmin(dados: { nome: string; usuario: string; senha: string }): Promise<SessaoCriada>;
  login(
    dados: { usuario: string; senha: string },
    ip: string,
  ): Promise<SessaoCriada>;
  sair(request: Request): Promise<{ cookie: string }>;
  aceitarConvite(dados: {
    usuario: string;
    codigo: string;
    senha: string;
  }): Promise<SessaoCriada>;
  usuarioDaSessao(request: Request): Promise<Usuario | null>;
  exigirUsuario(request: Request): Promise<Usuario>;
  exigirAdmin(request: Request): Promise<Usuario>;
}

export function criarServicoAutenticacao(ctx: Contexto): ServicoAutenticacao {
  async function usuarioDaSessao(request: Request): Promise<Usuario | null> {
    const token = lerCookieSessao(request);
    if (!token) return null;
    const usuario = await ctx.usuarios.buscarUsuarioDaSessao(
      await hashToken(token),
      ctx.agora().toISOString(),
    );
    return usuario ? usuarioParaSaida(usuario) : null;
  }

  async function exigirUsuario(request: Request): Promise<Usuario> {
    const usuario = await usuarioDaSessao(request);
    if (!usuario) throw naoAutenticado();
    return usuario;
  }

  async function exigirAdmin(request: Request): Promise<Usuario> {
    const usuario = await exigirUsuario(request);
    if (usuario.papel !== 'admin') throw semPermissao();
    return usuario;
  }

  async function criarSessao(usuarioId: number): Promise<string> {
    const token = gerarTokenAleatorio(32);
    const inicio = ctx.agora();
    const expira = new Date(inicio.getTime() + SESSAO_DIAS * 24 * 60 * 60 * 1000);
    await ctx.usuarios.inserirSessao(
      usuarioId,
      await hashToken(token),
      inicio.toISOString(),
      expira.toISOString(),
    );
    return cookieSessao(token);
  }

  return {
    usuarioDaSessao,
    exigirUsuario,
    exigirAdmin,

    async status(request) {
      const total = await ctx.usuarios.contarUsuarios();
      return {
        precisaCriarAdmin: total === 0,
        usuario: await usuarioDaSessao(request),
      };
    },

    async criarAdmin({ nome, usuario, senha }) {
      const total = await ctx.usuarios.contarUsuarios();
      if (total > 0) {
        throw new ErroApi(
          409,
          CodigosErro.ADMIN_JA_EXISTE,
          'A administradora já foi criada; entre com o usuário e a senha dela.',
        );
      }
      const criadoEm = ctx.agora().toISOString();
      const id = await ctx.usuarios.inserir({
        nome,
        usuario,
        senhaHash: await gerarHashSenha(senha, ctx.iteracoesPbkdf2),
        papel: 'admin',
        criadoEm,
      });
      return {
        usuario: usuarioParaSaida({ id, nome, usuario, papel: 'admin', criadoEm }),
        cookie: await criarSessao(id),
      };
    },

    async login({ usuario, senha }, ip) {
      // Rate limit simples: 5 falhas em 15 minutos (usuário + IP) bloqueia.
      const limite = new Date(ctx.agora().getTime() - 15 * 60 * 1000).toISOString();
      const falhas = await ctx.usuarios.contarFalhasLogin(usuario, ip, limite);
      if (falhas >= 5) {
        throw new ErroApi(
          429,
          CodigosErro.MUITAS_TENTATIVAS,
          `Muitas tentativas de login para o usuário ${usuario}. Aguarde 15 minutos e tente de novo.`,
        );
      }
      const encontrado = await ctx.usuarios.buscarPorLogin(usuario);
      // Hash fictício quando o usuário não existe: mesmo tempo de resposta,
      // sem revelar pela demora se o usuário está cadastrado.
      const senhaConfere = await verificarSenha(
        senha,
        encontrado?.senhaHash ?? hashFicticio(ctx.iteracoesPbkdf2),
      );
      if (!encontrado || !senhaConfere) {
        await ctx.usuarios.registrarFalhaLogin(usuario, ip, ctx.agora().toISOString());
        throw new ErroApi(
          401,
          CodigosErro.CREDENCIAIS_INVALIDAS,
          'Usuário ou senha incorretos.',
        );
      }
      await ctx.usuarios.limparTentativasLogin(usuario, ip);
      return {
        usuario: usuarioParaSaida(encontrado.usuario),
        cookie: await criarSessao(encontrado.usuario.id),
      };
    },

    async sair(request) {
      const token = lerCookieSessao(request);
      if (token) {
        await ctx.usuarios.revogarSessao(
          await hashToken(token),
          ctx.agora().toISOString(),
        );
      }
      return { cookie: cookieSair() };
    },

    async aceitarConvite({ usuario, codigo, senha }) {
      const convite = await ctx.usuarios.buscarConvitePorCodigoHash(await hashToken(codigo));
      if (!convite || convite.usuario.toLowerCase() !== usuario.toLowerCase()) {
        throw new ErroApi(
          400,
          CodigosErro.CONVITE_INVALIDO,
          'Campo codigo: código de convite inválido para este usuário.',
          'codigo',
        );
      }
      if (convite.usadoEm) {
        throw new ErroApi(
          400,
          CodigosErro.CONVITE_USADO,
          'Campo codigo: este convite já foi usado; peça um novo convite à administradora.',
          'codigo',
        );
      }
      if (convite.expiraEm <= ctx.agora().toISOString()) {
        throw new ErroApi(
          400,
          CodigosErro.CONVITE_EXPIRADO,
          'Campo codigo: este convite expirou; peça um novo convite à administradora.',
          'codigo',
        );
      }
      if (await ctx.usuarios.buscarPorLogin(usuario)) {
        throw new ErroApi(
          409,
          CodigosErro.USUARIO_EM_USO,
          `Campo usuario: o usuário ${usuario} já está em uso.`,
          'usuario',
        );
      }
      const criadoEm = ctx.agora().toISOString();
      // Marca o convite como usado antes de criar, para uso único mesmo com
      // duas chamadas simultâneas (só uma consegue o UPDATE condicional).
      const marcacao = await ctx.usuarios.marcarConviteUsado(convite.id, criadoEm);
      if (marcacao === 0) {
        throw new ErroApi(
          400,
          CodigosErro.CONVITE_USADO,
          'Campo codigo: este convite já foi usado.',
          'codigo',
        );
      }
      const id = await ctx.usuarios.inserir({
        nome: convite.nome,
        usuario,
        senhaHash: await gerarHashSenha(senha, ctx.iteracoesPbkdf2),
        papel: 'parceiro',
        criadoEm,
      });
      return {
        usuario: usuarioParaSaida({
          id,
          nome: convite.nome,
          usuario,
          papel: 'parceiro',
          criadoEm,
        }),
        cookie: await criarSessao(id),
      };
    },
  };
}
