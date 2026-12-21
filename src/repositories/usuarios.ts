// Repositories — usuários, sessões, convites e tentativas de login (SQL).
//
// Linha crua do banco não sai daqui: cada consulta já devolve o tipo do
// domínio. A única exceção é buscarPorLogin, que devolve o hash junto
// porque conferir a senha é trabalho do service — e esse objeto nunca vai
// para a tela (a saída passa por dto/usuarios.ts: usuarioParaSaida).

import type { Papel, Usuario } from '../domain/tipos';
import type { Db } from './db';

interface LinhaUsuario {
  id: number;
  nome: string;
  usuario: string;
  papel: Papel;
  criado_em: string;
}

const paraUsuario = (linha: LinhaUsuario): Usuario => ({
  id: linha.id,
  nome: linha.nome,
  usuario: linha.usuario,
  papel: linha.papel,
  criadoEm: linha.criado_em,
});

/** Usuário + hash guardado, só para o service conferir a senha no login. */
export interface UsuarioComHash {
  usuario: Usuario;
  senhaHash: string;
}

export interface Convite {
  id: number;
  nome: string;
  usuario: string;
  expiraEm: string;
  usadoEm: string | null;
}

export interface RepositorioUsuarios {
  contarUsuarios(): Promise<number>;
  contarAdministradoras(): Promise<number>;
  buscarPorLogin(usuario: string): Promise<UsuarioComHash | null>;
  buscarPorId(id: number): Promise<Usuario | null>;
  listar(): Promise<Usuario[]>;
  inserir(dados: {
    nome: string;
    usuario: string;
    senhaHash: string;
    papel: Papel;
    criadoEm: string;
  }): Promise<number>;
  excluirComSessoes(id: number): Promise<void>;
  buscarUsuarioDaSessao(tokenHash: string, agoraIso: string): Promise<Usuario | null>;
  inserirSessao(usuarioId: number, tokenHash: string, criadoEm: string, expiraEm: string): Promise<void>;
  revogarSessao(tokenHash: string, revogadaEm: string): Promise<void>;
  excluirSessoesDoUsuario(usuarioId: number): Promise<void>;
  contarFalhasLogin(usuario: string, ip: string, desdeIso: string): Promise<number>;
  registrarFalhaLogin(usuario: string, ip: string, criadoEm: string): Promise<void>;
  limparTentativasLogin(usuario: string, ip: string): Promise<void>;
  buscarConvitePorCodigoHash(codigoHash: string): Promise<Convite | null>;
  /** Marca usado só se ainda não usado; devolve quantas linhas mudaram. */
  marcarConviteUsado(id: number, usadoEm: string): Promise<number>;
  /** Invalida convites pendentes do usuário e grava o novo, em lote. */
  substituirConvite(dados: {
    nome: string;
    usuario: string;
    codigoHash: string;
    criadoPor: number;
    criadoEm: string;
    expiraEm: string;
  }): Promise<void>;
}

export function criarRepositorioUsuarios(db: Db): RepositorioUsuarios {
  const contar = async (sql: string): Promise<number> =>
    (await db.get<{ total: number }>(sql))?.total ?? 0;

  return {
    contarUsuarios: () => contar('SELECT COUNT(*) AS total FROM usuarios'),
    contarAdministradoras: () =>
      contar("SELECT COUNT(*) AS total FROM usuarios WHERE papel = 'admin'"),

    async buscarPorLogin(usuario) {
      const linha = await db.get<LinhaUsuario & { senha_hash: string }>(
        'SELECT id, nome, usuario, papel, criado_em, senha_hash FROM usuarios WHERE usuario = ?',
        [usuario],
      );
      return linha ? { usuario: paraUsuario(linha), senhaHash: linha.senha_hash } : null;
    },

    async buscarPorId(id) {
      const linha = await db.get<LinhaUsuario>(
        'SELECT id, nome, usuario, papel, criado_em FROM usuarios WHERE id = ?',
        [id],
      );
      return linha ? paraUsuario(linha) : null;
    },

    async listar() {
      const linhas = await db.all<LinhaUsuario>(
        'SELECT id, nome, usuario, papel, criado_em FROM usuarios ORDER BY id',
      );
      return linhas.map(paraUsuario);
    },

    async inserir(dados) {
      const resultado = await db.run(
        'INSERT INTO usuarios (nome, usuario, senha_hash, papel, criado_em) VALUES (?, ?, ?, ?, ?)',
        [dados.nome, dados.usuario, dados.senhaHash, dados.papel, dados.criadoEm],
      );
      return resultado.ultimoId ?? 0;
    },

    async excluirComSessoes(id) {
      await db.batch([
        { sql: 'DELETE FROM sessoes WHERE usuario_id = ?', params: [id] },
        { sql: 'DELETE FROM usuarios WHERE id = ?', params: [id] },
      ]);
    },

    async buscarUsuarioDaSessao(tokenHash, agoraIso) {
      const linha = await db.get<LinhaUsuario>(
        `SELECT u.id, u.nome, u.usuario, u.papel, u.criado_em
           FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
          WHERE s.token_hash = ? AND s.revogada_em IS NULL AND s.expira_em > ?`,
        [tokenHash, agoraIso],
      );
      return linha ? paraUsuario(linha) : null;
    },

    async inserirSessao(usuarioId, tokenHash, criadoEm, expiraEm) {
      await db.run(
        'INSERT INTO sessoes (usuario_id, token_hash, criado_em, expira_em) VALUES (?, ?, ?, ?)',
        [usuarioId, tokenHash, criadoEm, expiraEm],
      );
    },

    async revogarSessao(tokenHash, revogadaEm) {
      await db.run('UPDATE sessoes SET revogada_em = ? WHERE token_hash = ?', [
        revogadaEm,
        tokenHash,
      ]);
    },

    async excluirSessoesDoUsuario(usuarioId) {
      await db.run('DELETE FROM sessoes WHERE usuario_id = ?', [usuarioId]);
    },

    async contarFalhasLogin(usuario, ip, desdeIso) {
      const falhas = await db.get<{ total: number }>(
        `SELECT COUNT(*) AS total FROM tentativas_login
          WHERE usuario = ? AND ip = ? AND sucesso = 0 AND criado_em > ?`,
        [usuario, ip, desdeIso],
      );
      return falhas?.total ?? 0;
    },

    async registrarFalhaLogin(usuario, ip, criadoEm) {
      await db.run(
        'INSERT INTO tentativas_login (usuario, ip, sucesso, criado_em) VALUES (?, ?, 0, ?)',
        [usuario, ip, criadoEm],
      );
    },

    async limparTentativasLogin(usuario, ip) {
      await db.run('DELETE FROM tentativas_login WHERE usuario = ? AND ip = ?', [usuario, ip]);
    },

    async buscarConvitePorCodigoHash(codigoHash) {
      const linha = await db.get<{
        id: number;
        nome: string;
        usuario: string;
        expira_em: string;
        usado_em: string | null;
      }>('SELECT id, nome, usuario, expira_em, usado_em FROM convites WHERE codigo_hash = ?', [
        codigoHash,
      ]);
      return linha
        ? {
            id: linha.id,
            nome: linha.nome,
            usuario: linha.usuario,
            expiraEm: linha.expira_em,
            usadoEm: linha.usado_em,
          }
        : null;
    },

    async marcarConviteUsado(id, usadoEm) {
      // UPDATE condicional: uso único mesmo com duas chamadas simultâneas
      // (só uma consegue mudar a linha ainda não usada).
      const marcacao = await db.run(
        'UPDATE convites SET usado_em = ? WHERE id = ? AND usado_em IS NULL',
        [usadoEm, id],
      );
      return marcacao.changes;
    },

    async substituirConvite(dados) {
      // Convite novo invalida convites anteriores ainda não usados do
      // mesmo usuário. No banco fica só o hash do código.
      await db.batch([
        {
          sql: 'UPDATE convites SET usado_em = ? WHERE usuario = ? AND usado_em IS NULL',
          params: [dados.criadoEm, dados.usuario],
        },
        {
          sql: `INSERT INTO convites (nome, usuario, codigo_hash, criado_por, criado_em, expira_em)
                VALUES (?, ?, ?, ?, ?, ?)`,
          params: [
            dados.nome,
            dados.usuario,
            dados.codigoHash,
            dados.criadoPor,
            dados.criadoEm,
            dados.expiraEm,
          ],
        },
      ]);
    },
  };
}
