// Services — dependências compartilhadas dos casos de uso.
//
// Services recebem repositórios prontos + relógio + iterações do PBKDF2,
// montados uma única vez no roteador (rotas/roteador.ts, a raiz de
// composição). Relógio e iterações são injetáveis para os testes rodarem
// rápido e com data fixa, sem mudar o comportamento de produção.

import type { RepositorioLojas } from '../repositories/lojas';
import type { RepositorioProdutos } from '../repositories/produtos';
import type { RepositorioResumo } from '../repositories/resumo';
import type { RepositorioSeed } from '../repositories/seed';
import type { RepositorioUsuarios } from '../repositories/usuarios';

export interface Contexto {
  usuarios: RepositorioUsuarios;
  lojas: RepositorioLojas;
  produtos: RepositorioProdutos;
  resumo: RepositorioResumo;
  seed: RepositorioSeed;
  agora: () => Date;
  iteracoesPbkdf2: number;
}
