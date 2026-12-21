// Entrada do Worker: responde só /api/* (run_worker_first no wrangler.toml).
// A API segue as camadas rotas/ -> services/ -> repositories/ -> domain/,
// com dto/ validando na borda e http/ montando o envelope (ver roteador).
// A tela (public/) é servida como asset estático pela Cloudflare, sem passar
// pelo Worker. O seed da planilha é embutido no deploy a partir de
// seed-planilha.json (arquivo local, fora do Git — contém telefones) e
// aplicado uma única vez no D1, na primeira chamada à API.

import { criarDbD1 } from './repositories/db';
import { criarApp } from './rotas/roteador';
import seedPlanilha from '../seed-planilha.json';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}

let app: ((request: Request) => Promise<Response>) | null = null;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      // Reserva: com run_worker_first só /api/* chega aqui; qualquer outra
      // rota vai para os assets estáticos.
      return env.ASSETS.fetch(request);
    }
    app ??= criarApp({ db: criarDbD1(env.DB), seed: seedPlanilha });
    return app(request);
  },
} satisfies ExportedHandler<Env>;
