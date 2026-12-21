// DTO — usuários/autenticação: entrada validada e saída sem segredo.
//
// A saída (usuarioParaSaida) lista campo a campo o que a tela recebe:
// hash de senha, token e código de convite nunca aparecem, mesmo que o
// objeto de origem um dia carregue esses campos internos.

import type { Usuario } from '../domain/tipos';
import { comoRegistro, erroValidacao, texto, type Registro } from './validacao';

// Login/convite sempre responderam nomeando o primeiro campo faltante
// (usuario/nome), mesmo com corpo que não é objeto — por isso aqui o corpo
// não passa por comoRegistro (que nomearia o campo corpo).
const comoDados = (bruto: unknown): Registro => (bruto ?? {}) as Registro;

export function validarUsuario(valor: unknown): string {
  if (typeof valor !== 'string' || !valor.trim()) {
    erroValidacao('usuario', 'é obrigatório; informe o nome de usuário para entrar.');
  }
  const usuario = (valor as string).trim();
  if (usuario.length < 3 || usuario.length > 60) {
    erroValidacao('usuario', 'deve ter entre 3 e 60 caracteres.');
  }
  if (/\s/.test(usuario)) erroValidacao('usuario', 'não pode ter espaços.');
  return usuario;
}

export function validarSenha(valor: unknown): string {
  if (typeof valor !== 'string' || valor.length < 8) {
    erroValidacao('senha', 'deve ter pelo menos 8 caracteres.');
  }
  if ((valor as string).length > 200) erroValidacao('senha', 'deve ter no máximo 200 caracteres.');
  return valor as string;
}

/** Corpo de criar a administradora: nome + usuário + senha nova. */
export function validarNomeUsuarioSenha(bruto: unknown): {
  nome: string;
  usuario: string;
  senha: string;
} {
  const dados = comoRegistro(bruto);
  const nome = texto(dados, 'nome', '', 120);
  if (!nome) erroValidacao('nome', 'é obrigatório; informe o nome da pessoa.');
  const usuario = validarUsuario(dados['usuario']);
  const senha = validarSenha(dados['senha']);
  return { nome, usuario, senha };
}

/** Corpo do login: usuário válido e senha presente (quem confere é o service). */
export function analisarLogin(bruto: unknown): { usuario: string; senha: string } {
  const dados = comoDados(bruto);
  const usuario = validarUsuario(dados['usuario']);
  const senha = typeof dados['senha'] === 'string' ? (dados['senha'] as string) : '';
  if (!senha) erroValidacao('senha', 'informe a senha.');
  return { usuario, senha };
}

/** Corpo de aceitar convite: usuário + código + senha nova, nesta ordem. */
export function analisarAceitarConvite(bruto: unknown): {
  usuario: string;
  codigo: string;
  senha: string;
} {
  const dados = comoDados(bruto);
  const usuario = validarUsuario(dados['usuario']);
  const codigo = typeof dados['codigo'] === 'string' ? dados['codigo'].trim() : '';
  if (!codigo) erroValidacao('codigo', 'informe o código do convite.');
  const senha = validarSenha(dados['senha']);
  return { usuario, codigo, senha };
}

/** Corpo de gerar convite (administradora): nome + usuário da pessoa. */
export function analisarCriarConvite(bruto: unknown): { nome: string; usuario: string } {
  const dados = comoDados(bruto);
  const nome = typeof dados['nome'] === 'string' ? dados['nome'].trim() : '';
  if (!nome) erroValidacao('nome', 'informe o nome da pessoa convidada.');
  const usuario = validarUsuario(dados['usuario']);
  return { nome, usuario };
}

/** Saída do usuário para a tela: só os campos do contrato, sem hash. */
export function usuarioParaSaida(usuario: Usuario): Usuario {
  return {
    id: usuario.id,
    nome: usuario.nome,
    usuario: usuario.usuario,
    papel: usuario.papel,
    criadoEm: usuario.criadoEm,
  };
}
