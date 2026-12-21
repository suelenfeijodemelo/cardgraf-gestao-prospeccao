// Segurança — primitivas de autenticação: senha com PBKDF2-SHA256
// (WebCrypto), sessão com token aleatório guardado só como hash no banco.
// Sem senha padrão em lugar nenhum.
//
// Esta camada só sabe criptografia e cookie: quem decide login, convite e
// permissão é services/autenticacao.ts; quem guarda hash é repositories/.

// 100 mil iterações, como no Sistema de Pedidos dela. Atenção: no plano
// gratuito da Cloudflare o teto de CPU por invocação é baixo e o login é a
// rota mais pesada; as iterações ficam registradas no próprio hash para
// poder ajustar depois sem invalidar senhas já criadas.
export const ITERACOES_PBKDF2 = 100_000;

export const COOKIE_SESSAO = 'cg_sessao';
export const SESSAO_DIAS = 30;
export const CONVITE_DIAS = 7;

const codificador = new TextEncoder();

function paraBase64(bytes: Uint8Array): string {
  let binario = '';
  for (const byte of bytes) binario += String.fromCharCode(byte);
  return btoa(binario);
}

function deBase64(texto: string): Uint8Array {
  const binario = atob(texto);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

function paraBase64Url(bytes: Uint8Array): string {
  return paraBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function paraHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Comparação em tempo constante (não vaza onde os valores divergem). */
export function iguaisEmTempoConstante(a: Uint8Array, b: Uint8Array): boolean {
  let diferenca = a.length ^ b.length;
  const tamanho = Math.max(a.length, b.length);
  for (let i = 0; i < tamanho; i++) {
    diferenca |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diferenca === 0;
}

async function derivarPbkdf2(
  senha: string,
  salt: Uint8Array,
  iteracoes: number,
): Promise<Uint8Array> {
  const chave = await crypto.subtle.importKey(
    'raw',
    codificador.encode(senha),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iteracoes },
    chave,
    256,
  );
  return new Uint8Array(bits);
}

/** Formato guardado: pbkdf2$<iterações>$<salt base64>$<hash base64> */
export async function gerarHashSenha(
  senha: string,
  iteracoes: number = ITERACOES_PBKDF2,
): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivarPbkdf2(senha, salt, iteracoes);
  return `pbkdf2$${iteracoes}$${paraBase64(salt)}$${paraBase64(hash)}`;
}

export async function verificarSenha(senha: string, guardado: string): Promise<boolean> {
  const partes = guardado.split('$');
  if (partes.length !== 4 || partes[0] !== 'pbkdf2') return false;
  const iteracoes = Number(partes[1]);
  if (!Number.isInteger(iteracoes) || iteracoes < 1 || iteracoes > 2_000_000) return false;
  let salt: Uint8Array;
  let esperado: Uint8Array;
  try {
    salt = deBase64(partes[2] ?? '');
    esperado = deBase64(partes[3] ?? '');
  } catch {
    return false;
  }
  const calculado = await derivarPbkdf2(senha, salt, iteracoes);
  return iguaisEmTempoConstante(calculado, esperado);
}

/**
 * Hash fictício para gastar o mesmo tempo quando o usuário não existe,
 * sem revelar pela demora se o usuário está cadastrado.
 */
export function hashFicticio(iteracoes: number = ITERACOES_PBKDF2): string {
  const zeros16 = paraBase64(new Uint8Array(16));
  const zeros32 = paraBase64(new Uint8Array(32));
  return `pbkdf2$${iteracoes}$${zeros16}$${zeros32}`;
}

/** Token aleatório forte (sessão ou código de convite); só o hash vai ao banco. */
export function gerarTokenAleatorio(bytes = 32): string {
  return paraBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function hashToken(token: string): Promise<string> {
  const resumo = await crypto.subtle.digest('SHA-256', codificador.encode(token));
  return paraHex(new Uint8Array(resumo));
}

export function cookieSessao(token: string): string {
  const maxAge = SESSAO_DIAS * 24 * 60 * 60;
  return `${COOKIE_SESSAO}=${token}; HttpOnly; SameSite=Lax; Secure; Path=/; Max-Age=${maxAge}`;
}

export function cookieSair(): string {
  return `${COOKIE_SESSAO}=; HttpOnly; SameSite=Lax; Secure; Path=/; Max-Age=0`;
}

export function lerCookieSessao(request: Request): string | null {
  const cabecalho = request.headers.get('cookie');
  if (!cabecalho) return null;
  for (const parte of cabecalho.split(';')) {
    const [nome, ...resto] = parte.trim().split('=');
    if (nome === COOKIE_SESSAO) {
      const valor = resto.join('=').trim();
      return valor || null;
    }
  }
  return null;
}
