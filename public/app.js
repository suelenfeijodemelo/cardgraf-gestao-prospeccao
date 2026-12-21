'use strict';
/* CardGraf SG — gestão (resumo, prospecção, produtos, usuários).
   HTML/CSS/JS puro. Sessão em cookie httpOnly: nenhum token guardado aqui. */

const STATUS_LOJA = ['Não contatado', 'Mensagem enviada', 'Respondeu', 'Pediu orçamento', 'Fechou pedido', 'Sem interesse'];
const RESPONSAVEIS = ['', 'Suelen', 'Parceiro'];
const TAMANHO_PAGINA = 50;

const estado = {
  usuario: null,
  aba: 'resumo',
  lojas: { pagina: 1, paginas: 1, total: 0, categorias: [] },
  produtos: [],
  usuarios: [],
};

const $ = (id) => document.getElementById(id);
/* Contrato: papel 'administradora'; aceita 'admin' por segurança. */
function ehAdministradora(u) { return !!u && (u.papel === 'administradora' || u.papel === 'admin'); }

/* ---------- utilidades ---------- */
function esc(valor) {
  return String(valor == null ? '' : valor)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function formatarReais(centavos) {
  /* null/vazio = valor ainda não definido: mostra "—", nunca "R$ 0,00"
     (Number(null) e Number('') valeriam 0). */
  if (centavos == null || (typeof centavos === 'string' && centavos.trim() === '')) return '—';
  const n = Number(centavos);
  if (!Number.isFinite(n)) return '—';
  return (n / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
/* Custo/venda zerados também significam "ainda não definido"
   (o servidor devolve null nesses casos): "—", nunca "R$ 0,00". */
function formatarValorProduto(centavos) {
  if (centavos == null || (typeof centavos === 'string' && centavos.trim() === '') || Number(centavos) === 0) return '—';
  return formatarReais(centavos);
}
function centavosParaTexto(centavos) {
  const n = Number(centavos);
  if (!Number.isFinite(n) || n === 0) return '';
  return (n / 100).toFixed(2).replace('.', ',');
}
/* Aceita "12", "12,50", "12.50" e "1.234,56". Retorna centavos ou null. */
function reaisParaCentavos(texto) {
  let t = String(texto == null ? '' : texto).trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (t === '') return 0;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}
function margemTextoParaBps(texto) {
  const t = String(texto == null ? '' : texto).trim().replace('%', '').replace(',', '.');
  if (t === '') return 0;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n >= 100) return null;
  return Math.round(n * 100);
}
function bpsParaTexto(bps) {
  /* Sem margem (null/vazio) = campo vazio; margem 0% digitada continua "0". */
  if (bps == null || (typeof bps === 'string' && bps.trim() === '')) return '';
  const n = Number(bps);
  if (!Number.isFinite(n)) return '';
  if (n === 0) return '0';
  const pct = n / 100;
  return (Number.isInteger(pct) ? String(pct) : pct.toFixed(2).replace('.', ',').replace(/0$/, ''));
}
/* Margem para exibição: sem margem mostra "—" (não "0%"). */
function formatarMargem(bps) {
  const texto = bpsParaTexto(bps);
  return texto === '' ? '—' : texto + '%';
}
function hojeISO() {
  const d = new Date();
  const p = (x) => String(x).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function formatarData(iso) {
  if (!iso) return '';
  const partes = String(iso).slice(0, 10).split('-');
  if (partes.length !== 3) return String(iso);
  return partes[2] + '/' + partes[1] + '/' + partes[0];
}
function soDigitos(texto) { return String(texto == null ? '' : texto).replace(/\D/g, ''); }

let toastTimer = null;
function toast(mensagem, ehErro) {
  const el = $('toast');
  el.textContent = mensagem;
  el.className = 'toast' + (ehErro ? ' erro' : '');
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ehErro ? 7000 : 4000);
}
/* Some com o aviso anterior ao tentar de novo, para um erro velho não
   parecer resposta da tentativa nova. */
function esconderToast() {
  clearTimeout(toastTimer);
  $('toast').hidden = true;
}

async function copiarTexto(texto, mensagemOk) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto);
    } else {
      const ta = document.createElement('textarea');
      ta.value = texto;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (!ok) throw new Error('copiar');
    }
    toast(mensagemOk || 'Copiado!');
    return true;
  } catch (e) {
    toast('Não consegui copiar automaticamente. Toque e segure no texto para copiar.', true);
    return false;
  }
}

/* ---------- API ---------- */
async function api(caminho, opcoes) {
  const opts = Object.assign({ headers: {} }, opcoes || {});
  if (opts.body != null && typeof opts.body !== 'string') {
    opts.body = JSON.stringify(opts.body);
    opts.headers['Content-Type'] = 'application/json';
  }
  let resposta;
  try {
    resposta = await fetch(caminho, opts);
  } catch (e) {
    throw new Error('Sem conexão com o servidor. Confira a internet e tente de novo.');
  }
  let corpo = null;
  try { corpo = await resposta.json(); } catch (e) { /* resposta sem JSON */ }
  if (!resposta.ok) {
    const msg = corpo && corpo.erro && corpo.erro.mensagem
      ? corpo.erro.mensagem
      : 'Algo deu errado (erro ' + resposta.status + '). Tente de novo.';
    const erro = new Error(msg);
    erro.status = resposta.status;
    throw erro;
  }
  return corpo ? corpo.data : null;
}
function tratarErro(erro) {
  if (erro && erro.status === 401 && estado.usuario) {
    estado.usuario = null;
    mostrarAuth(false);
    toast('Sua sessão terminou. Entre de novo.', true);
    return;
  }
  toast(erro && erro.message ? erro.message : 'Algo deu errado. Tente de novo.', true);
}

/* ---------- modal ---------- */
let ultimoFoco = null;
function abrirModal(titulo, htmlCorpo) {
  ultimoFoco = document.activeElement;
  $('modal-titulo').textContent = titulo;
  $('modal-corpo').innerHTML = htmlCorpo;
  $('modal-fundo').hidden = false;
  const primeiro = $('modal-corpo').querySelector('input,select,textarea,button');
  if (primeiro) primeiro.focus();
}
function fecharModal() {
  $('modal-fundo').hidden = true;
  $('modal-corpo').innerHTML = '';
  if (ultimoFoco && ultimoFoco.focus) ultimoFoco.focus();
}
$('modal-fechar').addEventListener('click', fecharModal);
$('modal-fundo').addEventListener('click', (e) => { if (e.target === e.currentTarget) fecharModal(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('modal-fundo').hidden) fecharModal();
});

/* Confirmação nomeando o item; resolve true/false. */
function confirmar(titulo, texto, rotuloBotao) {
  return new Promise((resolve) => {
    abrirModal(titulo,
      '<p>' + esc(texto) + '</p>' +
      '<div class="acoes">' +
      '<button type="button" class="btn btn-claro" id="conf-cancelar">Cancelar</button>' +
      '<button type="button" class="btn btn-perigo" id="conf-sim">' + esc(rotuloBotao || 'Excluir') + '</button>' +
      '</div>');
    $('conf-cancelar').addEventListener('click', () => { fecharModal(); resolve(false); });
    $('conf-sim').addEventListener('click', () => { fecharModal(); resolve(true); });
  });
}

/* ---------- autenticação ---------- */
function mostrarAuth(precisaCriarAdmin) {
  $('carregando').hidden = true;
  $('tela-app').hidden = true;
  $('topo-usuario').hidden = true;
  $('tela-auth').hidden = false;
  $('form-criar-admin').hidden = !precisaCriarAdmin;
  $('form-login').hidden = !!precisaCriarAdmin;
  $('form-convite').hidden = true;
  $('auth-titulo').textContent = precisaCriarAdmin ? 'Criar acesso da administradora' : 'Entrar';
  $('auth-descricao').textContent = precisaCriarAdmin
    ? 'Primeiro acesso: crie o usuário da administradora. Depois, dentro do site, você gera o convite do parceiro.'
    : 'Entre com seu usuário e senha.';
}
function mostrarApp() {
  $('carregando').hidden = true;
  $('tela-auth').hidden = true;
  $('tela-app').hidden = false;
  $('topo-usuario').hidden = false;
  $('nome-usuario').textContent = estado.usuario.nome + ' (' + estado.usuario.usuario + ')';
  $('aba-usuarios').hidden = !ehAdministradora(estado.usuario);
  trocarAba('resumo');
}
async function verificarSessao() {
  try {
    const dados = await api('/api/auth/status');
    if (dados && dados.usuario) {
      estado.usuario = dados.usuario;
      mostrarApp();
    } else {
      mostrarAuth(!!(dados && dados.precisaCriarAdmin));
    }
  } catch (e) {
    $('carregando').hidden = true;
    mostrarAuth(false);
    tratarErro(e);
  }
}
function travarFormulario(form, travar) {
  form.querySelectorAll('button,input,select,textarea').forEach((el) => { el.disabled = travar; });
}
/* Texto de um campo do FormData; campo ausente vira '' (nunca o texto
   "null", que já foi enviado como se fosse a senha digitada). */
function textoForm(fd, nome) {
  const valor = fd.get(nome);
  return valor == null ? '' : String(valor);
}
/* Dica sob o campo de senha nova: conta os caracteres na hora, sem
   guardar nem registrar a senha em lugar nenhum. */
function dicaSenha(senha, confirmacao) {
  const total = String(senha == null ? '' : senha).length;
  if (total === 0) return 'A senha precisa de pelo menos 8 caracteres.';
  if (total < 8) {
    const faltam = 8 - total;
    return faltam === 1
      ? 'Falta 1 caractere para o mínimo de 8 (você digitou ' + total + ').'
      : 'Faltam ' + faltam + ' caracteres para o mínimo de 8 (você digitou ' + total + ').';
  }
  if (confirmacao && senha !== confirmacao) {
    return 'Senha com ' + total + ' caracteres, mas as senhas não são iguais.';
  }
  return 'Pronto: senha com ' + total + ' caracteres.';
}
function atualizarDicaSenha(idSenha, idConfirmacao, idDica) {
  const dica = $(idDica);
  if (!dica) return;
  const senha = $(idSenha).value;
  const confirmacao = $(idConfirmacao).value;
  dica.textContent = dicaSenha(senha, confirmacao);
  dica.className = 'dica-campo' + (senha.length >= 8 && (!confirmacao || senha === confirmacao) ? ' ok' : '');
}
function ligarDicaSenha(idSenha, idConfirmacao, idDica) {
  [idSenha, idConfirmacao].forEach((id) => {
    $(id).addEventListener('input', () => {
      esconderToast();
      atualizarDicaSenha(idSenha, idConfirmacao, idDica);
    });
  });
  atualizarDicaSenha(idSenha, idConfirmacao, idDica);
}
/* Mostrar/ocultar para conferir o que foi digitado, sem sair da tela. */
function alternarVisibilidadeSenha(input, botao) {
  const mostrar = input.type === 'password';
  input.type = mostrar ? 'text' : 'password';
  botao.textContent = mostrar ? 'Ocultar' : 'Mostrar';
  botao.setAttribute('aria-pressed', mostrar ? 'true' : 'false');
  botao.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
}
document.querySelectorAll('.btn-mostrar-senha').forEach((botao) => {
  botao.addEventListener('click', () => {
    const input = $(botao.dataset.alvo);
    if (input) alternarVisibilidadeSenha(input, botao);
  });
});
ligarDicaSenha('criar-senha', 'criar-senha2', 'criar-senha-dica');
ligarDicaSenha('convite-senha', 'convite-senha2', 'convite-senha-dica');
/* Barra senha curta/diferente na própria tela, nomeando o problema,
   antes de qualquer envio ao servidor. */
function validarSenhaNova(fd, idDica) {
  const senha = textoForm(fd, 'senha');
  const confirmacao = textoForm(fd, 'senha2');
  if (idDica && $(idDica)) {
    $(idDica).textContent = dicaSenha(senha, confirmacao);
  }
  if (senha.length < 8) {
    throw new Error('Campo senha: deve ter pelo menos 8 caracteres. ' + dicaSenha(senha, confirmacao));
  }
  if (senha !== confirmacao) throw new Error('As senhas não são iguais. Confira e tente de novo.');
  return senha;
}
function ligarFormAuth(idForm, aoEnviar) {
  const form = $(idForm);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    esconderToast();
    /* Ler os campos ANTES de travar o formulário: campo desabilitado
       não entra no FormData, então travar primeiro fazia nome, usuário
       e senha chegarem vazios ("null") ao servidor. */
    const dadosFormulario = new FormData(form);
    travarFormulario(form, true);
    try { await aoEnviar(dadosFormulario); }
    catch (erro) { tratarErro(erro); }
    finally { travarFormulario(form, false); }
  });
}
ligarFormAuth('form-criar-admin', async (fd) => {
  const senha = validarSenhaNova(fd, 'criar-senha-dica');
  const dados = await api('/api/auth/criar-admin', {
    method: 'POST',
    body: { nome: textoForm(fd, 'nome').trim(), usuario: textoForm(fd, 'usuario').trim(), senha },
  });
  estado.usuario = (dados && dados.usuario) || null;
  if (estado.usuario) { toast('Acesso criado. Bem-vinda!'); mostrarApp(); }
  else await verificarSessao();
});
ligarFormAuth('form-login', async (fd) => {
  const dados = await api('/api/auth/login', {
    method: 'POST',
    body: { usuario: textoForm(fd, 'usuario').trim(), senha: textoForm(fd, 'senha') },
  });
  estado.usuario = (dados && dados.usuario) || null;
  if (estado.usuario) mostrarApp(); else await verificarSessao();
});
ligarFormAuth('form-convite', async (fd) => {
  const senha = validarSenhaNova(fd, 'convite-senha-dica');
  const dados = await api('/api/auth/aceitar-convite', {
    method: 'POST',
    body: { usuario: textoForm(fd, 'usuario').trim(), codigo: textoForm(fd, 'codigo').trim(), senha },
  });
  estado.usuario = (dados && dados.usuario) || null;
  toast('Convite aceito. Bem-vindo(a)!');
  if (estado.usuario) mostrarApp(); else await verificarSessao();
});
$('btn-tenho-convite').addEventListener('click', () => {
  $('form-login').hidden = true;
  $('form-convite').hidden = false;
  $('auth-titulo').textContent = 'Aceitar convite';
  $('auth-descricao').textContent = 'Use o usuário e o código que a administradora gerou, e crie sua senha.';
  $('convite-usuario').focus();
});
$('btn-voltar-login').addEventListener('click', () => mostrarAuth(false));
$('btn-sair').addEventListener('click', async () => {
  try { await api('/api/auth/sair', { method: 'POST' }); }
  catch (e) { tratarErro(e); return; }
  estado.usuario = null;
  mostrarAuth(false);
  toast('Você saiu.');
});

/* ---------- abas ---------- */
function trocarAba(aba) {
  if (aba === 'usuarios' && !ehAdministradora(estado.usuario)) aba = 'resumo';
  estado.aba = aba;
  document.querySelectorAll('.aba').forEach((btn) => {
    if (btn.dataset.aba === aba) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  ['resumo', 'prospeccao', 'produtos', 'usuarios'].forEach((nome) => {
    $('secao-' + nome).hidden = nome !== aba;
  });
  if (aba === 'resumo') carregarResumo();
  if (aba === 'prospeccao') carregarLojas();
  if (aba === 'produtos') carregarProdutos();
  if (aba === 'usuarios') carregarUsuarios();
}
document.querySelectorAll('.aba').forEach((btn) => {
  btn.addEventListener('click', () => trocarAba(btn.dataset.aba));
});

/* ---------- resumo ---------- */
async function carregarResumo() {
  try {
    const r = await api('/api/resumo');
    const min = Number(r.metaDiaMin) || 10;
    const max = Number(r.metaDiaMax) || 15;
    const hoje = Number(r.contatosHoje) || 0;
    const pct = Math.min(100, Math.round((hoje / max) * 100));
    const metaTexto = hoje >= max
      ? 'Meta do dia batida. Parabéns!'
      : hoje >= min
        ? 'Meta mínima batida. Se der, siga até ' + max + '.'
        : 'Faltam ' + (min - hoje) + ' para a meta mínima de hoje.';
    $('meta-dia').innerHTML =
      '<h2>Meta do dia</h2>' +
      '<p class="meta-destaque"><strong>' + esc(hoje) + '</strong> de ' + esc(min) + '–' + esc(max) + ' contatos hoje</p>' +
      '<div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="' + esc(max) + '" aria-valuenow="' + esc(Math.min(hoje, max)) + '" aria-label="Contatos de hoje">' +
      '<div class="barra-preenchida" style="width:' + pct + '%"></div></div>' +
      '<p class="texto-suave">' + esc(metaTexto) + '</p>';

    const contadores = [
      ['Lojas no total', r.totalLojas],
      ['Com WhatsApp', r.whatsapp],
      ['Só DM', r.dm],
      ['Não contatadas', r.naoContatadas],
      ['Com responsável', r.comResponsavel],
      ['Retornos agendados', r.retornosAgendados],
      ['Produtos', r.totalProdutos],
      ['Produtos com preço', r.produtosComPreco],
    ];
    $('contadores').innerHTML = contadores.map(([rotulo, valor]) =>
      '<div class="contador"><strong>' + esc(valor == null ? 0 : valor) + '</strong><span>' + esc(rotulo) + '</span></div>'
    ).join('');

    const porStatus = r.porStatus || {};
    $('resumo-status').innerHTML = STATUS_LOJA.map((s) =>
      '<li><span>' + esc(s) + '</span><strong>' + esc(porStatus[s] == null ? 0 : porStatus[s]) + '</strong></li>'
    ).join('');
  } catch (e) { tratarErro(e); }
}

/* ---------- prospecção ---------- */
function preencherFiltroStatus() {
  $('filtro-status').innerHTML = '<option value="">Todas</option>' +
    STATUS_LOJA.map((s) => '<option value="' + esc(s) + '">' + esc(s) + '</option>').join('');
}
function atualizarCategorias(categorias) {
  const select = $('filtro-categoria');
  const atual = select.value;
  const lista = Array.isArray(categorias) ? categorias : [];
  select.innerHTML = '<option value="">Todas</option>' +
    lista.map((c) => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
  if (lista.includes(atual)) select.value = atual;
}
/* Link de contato guardado na loja (ex.: link curto wa.me/message/... das
   lojas sem telefone). Só aceita http(s); sem esquema, completa com https://
   quando começa com wa.me/, ig.me/ ou www. Outro valor é ignorado e cai
   para telefone/Instagram, para nenhuma loja ficar sem botão de contato. */
function normalizarLinkContato(valor) {
  const link = String(valor == null ? '' : valor).trim();
  if (!link || /\s/.test(link)) return '';
  if (/^https?:\/\//i.test(link)) return link;
  if (/^(wa\.me|ig\.me)\//i.test(link) || /^www\./i.test(link)) return 'https://' + link;
  return '';
}
function linkContatoLoja(loja) {
  /* Ordem: link_contato guardado; senão wa.me/<telefone> com a mensagem
     pré-preenchida; senão DM no Instagram (ig.me). */
  const direto = normalizarLinkContato(loja.link_contato || loja.linkContato);
  if (direto) return direto;
  if (loja.tipo === 'WhatsApp') {
    const tel = soDigitos(loja.telefone);
    if (!tel) return null;
    return 'https://wa.me/' + tel + '?text=' + encodeURIComponent(loja.mensagem || '');
  }
  const insta = String(loja.instagram || '').replace(/^@+/, '').trim();
  if (!insta) return null;
  return 'https://ig.me/m/' + encodeURIComponent(insta);
}
/* "Copiar mensagem" aparece quando a mensagem NÃO vai pré-preenchida:
   link curto (link_contato), DM (ig.me) ou loja ainda sem contato direto.
   No wa.me/<telefone>?text=... a mensagem já vai pronta, sem precisar copiar. */
function precisaCopiarMensagem(loja) {
  if (normalizarLinkContato(loja.link_contato || loja.linkContato)) return true;
  if (loja.tipo === 'WhatsApp') return !soDigitos(loja.telefone);
  return true;
}
function cardLoja(loja) {
  const link = linkContatoLoja(loja);
  const rotuloContato = loja.tipo === 'WhatsApp' ? 'Chamar no WhatsApp' : 'Enviar DM';
  const classeContato = loja.tipo === 'WhatsApp' ? 'btn-verde' : 'btn-azul';
  const retorno = loja.dataRetorno ? '<p>Retorno: <strong>' + esc(formatarData(loja.dataRetorno)) + '</strong></p>' : '';
  const contato = loja.tipo === 'WhatsApp'
    ? (loja.telefone
      ? '<p>WhatsApp: ' + esc(loja.telefone) + '</p>'
      : (normalizarLinkContato(loja.link_contato || loja.linkContato)
        ? '<p>WhatsApp: link de contato (copie a mensagem e cole na conversa)</p>' : ''))
    : (loja.instagram ? '<p>Instagram: ' + esc(loja.instagram) + '</p>' : '');
  return '<article class="item-card" data-loja-id="' + esc(loja.id) + '">' +
    '<h3>' + esc(loja.nome) + '</h3>' +
    (loja.categoria ? '<p>' + esc(loja.categoria) + '</p>' : '') +
    (loja.detalhe ? '<p class="texto-suave">' + esc(loja.detalhe) + '</p>' : '') +
    contato + retorno +
    '<div class="selos">' +
    '<span class="selo selo-tipo">' + esc(loja.tipo) + '</span>' +
    '<span class="selo selo-status">' + esc(loja.status) + '</span>' +
    (loja.responsavel ? '<span class="selo selo-responsavel">' + esc(loja.responsavel) + '</span>' : '') +
    '</div>' +
    '<div class="acoes">' +
    (link
      ? '<a class="btn ' + classeContato + '" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + rotuloContato + '</a>'
      : '<button type="button" class="btn ' + classeContato + '" disabled>' + rotuloContato + ' (sem contato)</button>') +
    (precisaCopiarMensagem(loja)
      ? '<button type="button" class="btn btn-amarelo" data-acao="copiar">Copiar mensagem</button>' : '') +
    '<button type="button" class="btn btn-claro" data-acao="editar">Abrir / editar</button>' +
    '</div></article>';
}
async function carregarLojas() {
  const params = new URLSearchParams();
  const busca = $('busca-loja').value.trim();
  if (busca) params.set('busca', busca);
  if ($('filtro-tipo').value) params.set('tipo', $('filtro-tipo').value);
  if ($('filtro-categoria').value) params.set('categoria', $('filtro-categoria').value);
  if ($('filtro-status').value) params.set('status', $('filtro-status').value);
  if ($('filtro-responsavel').value) params.set('responsavel', $('filtro-responsavel').value);
  params.set('pagina', String(estado.lojas.pagina));
  params.set('tamanho', String(TAMANHO_PAGINA));
  try {
    const dados = await api('/api/lojas?' + params.toString());
    const itens = (dados && dados.itens) || [];
    estado.lojas.total = Number(dados.total) || 0;
    estado.lojas.pagina = Number(dados.pagina) || 1;
    estado.lojas.paginas = Number(dados.paginas) || 1;
    atualizarCategorias(dados.categorias);
    $('lojas-total').textContent = estado.lojas.total === 1
      ? '1 loja encontrada.'
      : estado.lojas.total + ' lojas encontradas.';
    $('lista-lojas').innerHTML = itens.length
      ? itens.map(cardLoja).join('')
      : '<p class="vazio">Nenhuma loja com esses filtros.</p>';
    // Guarda os itens para abrir o detalhe sem nova chamada.
    estado.lojas.itens = {};
    itens.forEach((loja) => { estado.lojas.itens[String(loja.id)] = loja; });
    $('lojas-pagina').textContent = 'Página ' + estado.lojas.pagina + ' de ' + estado.lojas.paginas;
    $('lojas-anterior').disabled = estado.lojas.pagina <= 1;
    $('lojas-proxima').disabled = estado.lojas.pagina >= estado.lojas.paginas;
  } catch (e) { tratarErro(e); }
}
let buscaLojaTimer = null;
$('busca-loja').addEventListener('input', () => {
  clearTimeout(buscaLojaTimer);
  buscaLojaTimer = setTimeout(() => { estado.lojas.pagina = 1; carregarLojas(); }, 350);
});
['filtro-tipo', 'filtro-categoria', 'filtro-status', 'filtro-responsavel'].forEach((id) => {
  $(id).addEventListener('change', () => { estado.lojas.pagina = 1; carregarLojas(); });
});
$('filtros-lojas').addEventListener('submit', (e) => e.preventDefault());
$('lojas-anterior').addEventListener('click', () => {
  if (estado.lojas.pagina > 1) { estado.lojas.pagina--; carregarLojas(); window.scrollTo(0, 0); }
});
$('lojas-proxima').addEventListener('click', () => {
  if (estado.lojas.pagina < estado.lojas.paginas) { estado.lojas.pagina++; carregarLojas(); window.scrollTo(0, 0); }
});
$('lista-lojas').addEventListener('click', (e) => {
  const card = e.target.closest('[data-loja-id]');
  if (!card) return;
  const loja = estado.lojas.itens && estado.lojas.itens[card.dataset.lojaId];
  if (!loja) return;
  const botao = e.target.closest('[data-acao]');
  if (botao && botao.dataset.acao === 'copiar') {
    copiarTexto(loja.mensagem || '', 'Mensagem copiada!');
    return;
  }
  if (e.target.closest('a')) return; // link de WhatsApp/DM abre normalmente
  abrirDetalheLoja(loja);
});

function campoTexto(id, rotulo, valor, extras) {
  return '<div class="campo"><label for="' + id + '">' + esc(rotulo) + '</label>' +
    '<input id="' + id + '" type="text" value="' + esc(valor == null ? '' : valor) + '" ' + (extras || '') + '></div>';
}
function campoSelect(id, rotulo, opcoes, valorAtual, rotulos) {
  return '<div class="campo"><label for="' + id + '">' + esc(rotulo) + '</label><select id="' + id + '">' +
    opcoes.map((op, i) => '<option value="' + esc(op) + '"' + (op === valorAtual ? ' selected' : '') + '>' +
      esc(rotulos ? rotulos[i] : op) + '</option>').join('') +
    '</select></div>';
}
function abrirDetalheLoja(lojaOriginal) {
  const nova = !lojaOriginal;
  const loja = Object.assign({
    numero: '', nome: '', categoria: '', origem: '', detalhe: '', telefone: '', instagram: '', link_contato: '',
    tipo: 'WhatsApp', mensagem: 'Olá! Sou da CardGraf SG, gráfica aqui da região. Trabalhamos com sacolas personalizadas, cartões de visita, tags e brindes para lojas. Posso te passar os valores?',
    status: 'Não contatado', dataContato: '', observacoes: '', responsavel: '', dataRetorno: '',
  }, lojaOriginal || {});
  abrirModal(nova ? 'Nova loja' : loja.nome,
    '<form id="form-loja" novalidate><div class="grade-form">' +
    campoTexto('loja-nome', 'Nome da loja *', loja.nome, 'required') +
    campoTexto('loja-numero', 'Número', loja.numero, 'inputmode="numeric"') +
    campoTexto('loja-categoria', 'Categoria', loja.categoria) +
    campoSelect('loja-tipo', 'Tipo de contato', ['WhatsApp', 'DM'], loja.tipo) +
    campoTexto('loja-telefone', 'Telefone / WhatsApp', loja.telefone, 'inputmode="tel" autocomplete="off"') +
    campoTexto('loja-instagram', 'Instagram', loja.instagram, 'autocapitalize="none" autocomplete="off"') +
    campoTexto('loja-link-contato', 'Link de contato', loja.link_contato || loja.linkContato || '',
      'inputmode="url" autocapitalize="none" autocomplete="off" placeholder="Ex.: https://wa.me/message/..."') +
    campoTexto('loja-origem', 'Origem', loja.origem) +
    '<div class="campo campo-largo"><label for="loja-detalhe">Detalhe</label>' +
    '<input id="loja-detalhe" type="text" value="' + esc(loja.detalhe) + '"></div>' +
    '<div class="campo campo-largo"><label for="loja-mensagem">Mensagem</label>' +
    '<textarea id="loja-mensagem">' + esc(loja.mensagem) + '</textarea></div>' +
    campoSelect('loja-status', 'Situação', STATUS_LOJA, loja.status) +
    campoSelect('loja-responsavel', 'Responsável', RESPONSAVEIS, loja.responsavel || '', ['Ninguém ainda', 'Suelen', 'Parceiro']) +
    '<div class="campo"><label for="loja-data-contato">Data do contato</label>' +
    '<input id="loja-data-contato" type="date" value="' + esc(String(loja.dataContato || '').slice(0, 10)) + '"></div>' +
    '<div class="campo"><label for="loja-data-retorno">Data de retorno</label>' +
    '<input id="loja-data-retorno" type="date" value="' + esc(String(loja.dataRetorno || '').slice(0, 10)) + '"></div>' +
    '<div class="campo campo-largo"><label for="loja-observacoes">Observações</label>' +
    '<textarea id="loja-observacoes">' + esc(loja.observacoes) + '</textarea></div>' +
    '</div>' +
    '<button type="submit" class="btn btn-rosa btn-grande">' + (nova ? 'Adicionar loja' : 'Salvar') + '</button>' +
    (nova ? '' : '<div class="acoes"><button type="button" class="btn btn-perigo" id="loja-excluir">Excluir loja</button></div>') +
    '</form>');

  // Ao marcar como contatada sem data, preenche hoje (dá para mudar).
  $('loja-status').addEventListener('change', () => {
    if ($('loja-status').value !== 'Não contatado' && !$('loja-data-contato').value) {
      $('loja-data-contato').value = hojeISO();
    }
  });

  $('form-loja').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = $('loja-nome').value.trim();
    if (!nome) { toast('Escreva o nome da loja.', true); $('loja-nome').focus(); return; }
    let dataContato = $('loja-data-contato').value;
    if ($('loja-status').value !== 'Não contatado' && !dataContato) dataContato = hojeISO();
    const numeroTexto = $('loja-numero').value.trim();
    const corpo = {
      numero: numeroTexto === '' ? null : Number(numeroTexto),
      nome,
      categoria: $('loja-categoria').value.trim(),
      origem: $('loja-origem').value.trim(),
      detalhe: $('loja-detalhe').value.trim(),
      telefone: $('loja-telefone').value.trim(),
      instagram: $('loja-instagram').value.trim(),
      link_contato: $('loja-link-contato').value.trim(),
      tipo: $('loja-tipo').value,
      mensagem: $('loja-mensagem').value.trim(),
      status: $('loja-status').value,
      dataContato: dataContato || null,
      observacoes: $('loja-observacoes').value.trim(),
      responsavel: $('loja-responsavel').value,
      dataRetorno: $('loja-data-retorno').value || null,
    };
    const form = $('form-loja');
    travarFormulario(form, true);
    try {
      if (nova) await api('/api/lojas', { method: 'POST', body: corpo });
      else await api('/api/lojas/' + encodeURIComponent(loja.id), { method: 'PUT', body: corpo });
      fecharModal();
      toast(nova ? 'Loja adicionada.' : 'Loja salva.');
      carregarLojas();
    } catch (erro) {
      travarFormulario(form, false);
      tratarErro(erro);
    }
  });

  if (!nova) {
    $('loja-excluir').addEventListener('click', async () => {
      const ok = await confirmar('Excluir loja',
        'Excluir a loja "' + loja.nome + '"? Isso apaga a loja da lista e não tem volta.', 'Excluir "' + loja.nome + '"');
      if (!ok) return;
      try {
        await api('/api/lojas/' + encodeURIComponent(loja.id), { method: 'DELETE' });
        toast('Loja excluída.');
        carregarLojas();
      } catch (e) { tratarErro(e); }
    });
  }
}
$('btn-nova-loja').addEventListener('click', () => abrirDetalheLoja(null));

/* ---------- produtos ---------- */
function cardProduto(p) {
  /* Sem custo/margem, venda e lucro vêm vazios/nulos: mostra "—",
     nunca "R$ 0,00" fingindo preço definido. */
  const semPreco = p.precoVendaCentavos == null ||
    (typeof p.precoVendaCentavos === 'string' && p.precoVendaCentavos.trim() === '') ||
    Number(p.precoVendaCentavos) === 0;
  return '<article class="item-card" data-produto-id="' + esc(p.id) + '">' +
    '<h3>' + esc(p.nome) + '</h3>' +
    (p.categoria ? '<p>' + esc(p.categoria) + '</p>' : '') +
    (p.fornecedor ? '<p class="texto-suave">Fornecedor: ' + esc(p.fornecedor) +
      (p.contatoFornecedor ? ' · ' + esc(p.contatoFornecedor) : '') + '</p>' : '') +
    (p.quantidade ? '<p class="texto-suave">Quantidade: ' + esc(p.quantidade) + '</p>' : '') +
    '<div class="valores">' +
    '<div><span>Custo</span><strong>' + esc(formatarValorProduto(p.precoCustoCentavos)) + '</strong></div>' +
    '<div><span>Margem</span><strong>' + esc(formatarMargem(p.margemBps)) + '</strong></div>' +
    '<div><span>Venda</span><strong>' + esc(semPreco ? '—' : formatarReais(p.precoVendaCentavos)) + '</strong></div>' +
    '<div><span>Lucro</span><strong>' + esc(semPreco ? '—' : formatarReais(p.lucroCentavos)) + '</strong></div>' +
    '</div>' +
    (p.prazo ? '<p>Prazo: ' + esc(p.prazo) + '</p>' : '') +
    '<div class="acoes"><button type="button" class="btn btn-claro" data-acao="editar">Abrir / editar</button></div>' +
    '</article>';
}
async function carregarProdutos() {
  const busca = $('busca-produto').value.trim();
  const caminho = '/api/produtos' + (busca ? '?busca=' + encodeURIComponent(busca) : '');
  try {
    const dados = await api(caminho);
    const itens = Array.isArray(dados) ? dados : ((dados && dados.itens) || []);
    estado.produtos = itens;
    $('produtos-total').textContent = itens.length === 1 ? '1 produto.' : itens.length + ' produtos.';
    $('lista-produtos').innerHTML = itens.length
      ? itens.map(cardProduto).join('')
      : '<p class="vazio">Nenhum produto encontrado.</p>';
  } catch (e) { tratarErro(e); }
}
let buscaProdutoTimer = null;
$('busca-produto').addEventListener('input', () => {
  clearTimeout(buscaProdutoTimer);
  buscaProdutoTimer = setTimeout(carregarProdutos, 350);
});
$('filtros-produtos').addEventListener('submit', (e) => e.preventDefault());
$('lista-produtos').addEventListener('click', (e) => {
  const card = e.target.closest('[data-produto-id]');
  if (!card) return;
  const produto = estado.produtos.find((p) => String(p.id) === card.dataset.produtoId);
  if (produto) abrirDetalheProduto(produto);
});

function previaProduto() {
  const custoTexto = $('produto-custo').value.trim();
  const margemTexto = $('produto-margem').value.trim();
  const custo = reaisParaCentavos(custoTexto);
  const bps = margemTextoParaBps(margemTexto);
  const caixa = $('produto-previa');
  if (custo === null || bps === null) {
    caixa.innerHTML = '<p><strong>Confira os valores:</strong> custo em reais (ex.: 12,50) e margem menor que 100% (ex.: 40).</p>' +
      '<p class="texto-suave">Fórmula: venda = custo ÷ (1 − margem)</p>';
    return;
  }
  /* Custo vazio/zerado ou margem vazia = ainda sem preço: venda e lucro
     mostram "—", nunca "R$ 0,00". Margem "0" digitada é 0% de verdade. */
  if (custoTexto === '' || custo === 0 || margemTexto === '') {
    caixa.innerHTML =
      '<p><strong>Prévia do cálculo</strong></p>' +
      '<p class="texto-suave">Fórmula: venda = custo ÷ (1 − margem)</p>' +
      '<p>Custo ' + esc(custo ? formatarReais(custo) : '—') +
      ' · Margem ' + esc(margemTexto === '' ? '—' : formatarMargem(bps)) + '</p>' +
      '<p>Venda: <strong>—</strong> · Lucro: <strong>—</strong></p>' +
      '<p class="texto-suave">Preencha custo e margem para calcular o preço de venda.</p>';
    return;
  }
  const venda = bps >= 10000 ? 0 : Math.round(custo / (1 - bps / 10000));
  const lucro = venda - custo;
  caixa.innerHTML =
    '<p><strong>Prévia do cálculo</strong></p>' +
    '<p class="texto-suave">Fórmula: venda = custo ÷ (1 − margem)</p>' +
    '<p>Custo ' + esc(formatarReais(custo)) + ' · Margem ' + esc(formatarMargem(bps)) + '</p>' +
    '<p>Venda: <strong>' + esc(formatarReais(venda)) + '</strong> · Lucro: <strong>' + esc(formatarReais(lucro)) + '</strong></p>';
}
function abrirDetalheProduto(produtoOriginal) {
  const novo = !produtoOriginal;
  const p = Object.assign({
    nome: '', categoria: '', descricao: '', quantidade: '', fornecedor: '', contatoFornecedor: '',
    precoCustoCentavos: 0, margemBps: 4000, prazo: '', observacoes: '',
  }, produtoOriginal || {});
  abrirModal(novo ? 'Novo produto' : p.nome,
    '<form id="form-produto" novalidate><div class="grade-form">' +
    campoTexto('produto-nome', 'Nome do produto *', p.nome, 'required') +
    campoTexto('produto-categoria', 'Categoria', p.categoria) +
    '<div class="campo campo-largo"><label for="produto-descricao">Descrição</label>' +
    '<textarea id="produto-descricao">' + esc(p.descricao) + '</textarea></div>' +
    campoTexto('produto-quantidade', 'Quantidade', p.quantidade) +
    campoTexto('produto-fornecedor', 'Fornecedor', p.fornecedor) +
    campoTexto('produto-contato', 'Contato do fornecedor', p.contatoFornecedor) +
    '<div class="campo"><label for="produto-custo">Preço de custo (R$)</label>' +
    '<input id="produto-custo" type="text" inputmode="decimal" placeholder="Ex.: 12,50" value="' + esc(centavosParaTexto(p.precoCustoCentavos)) + '"></div>' +
    '<div class="campo"><label for="produto-margem">Margem sobre a venda (%)</label>' +
    '<input id="produto-margem" type="text" inputmode="decimal" placeholder="Ex.: 40" value="' + esc(bpsParaTexto(p.margemBps)) + '"></div>' +
    campoTexto('produto-prazo', 'Prazo', p.prazo) +
    '<div class="campo campo-largo"><label for="produto-observacoes">Observações</label>' +
    '<textarea id="produto-observacoes">' + esc(p.observacoes) + '</textarea></div>' +
    '</div>' +
    '<div class="previa" id="produto-previa" aria-live="polite"></div>' +
    '<button type="submit" class="btn btn-rosa btn-grande">' + (novo ? 'Adicionar produto' : 'Salvar') + '</button>' +
    (novo ? '' : '<div class="acoes"><button type="button" class="btn btn-perigo" id="produto-excluir">Excluir produto</button></div>') +
    '</form>');
  previaProduto();
  $('produto-custo').addEventListener('input', previaProduto);
  $('produto-margem').addEventListener('input', previaProduto);

  $('form-produto').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = $('produto-nome').value.trim();
    if (!nome) { toast('Escreva o nome do produto.', true); $('produto-nome').focus(); return; }
    const custo = reaisParaCentavos($('produto-custo').value);
    if (custo === null) { toast('Preço de custo inválido. Use reais, ex.: 12,50.', true); $('produto-custo').focus(); return; }
    const bps = margemTextoParaBps($('produto-margem').value);
    if (bps === null) { toast('Margem inválida. Use um número menor que 100, ex.: 40.', true); $('produto-margem').focus(); return; }
    const corpo = {
      nome,
      categoria: $('produto-categoria').value.trim(),
      descricao: $('produto-descricao').value.trim(),
      quantidade: $('produto-quantidade').value.trim(),
      fornecedor: $('produto-fornecedor').value.trim(),
      contatoFornecedor: $('produto-contato').value.trim(),
      precoCustoCentavos: custo,
      /* Margem vazia = sem margem (null), para não virar 0% ao salvar. */
      margemBps: $('produto-margem').value.trim() === '' ? null : bps,
      prazo: $('produto-prazo').value.trim(),
      observacoes: $('produto-observacoes').value.trim(),
    };
    const form = $('form-produto');
    travarFormulario(form, true);
    try {
      if (novo) await api('/api/produtos', { method: 'POST', body: corpo });
      else await api('/api/produtos/' + encodeURIComponent(p.id), { method: 'PUT', body: corpo });
      fecharModal();
      toast(novo ? 'Produto adicionado.' : 'Produto salvo.');
      carregarProdutos();
    } catch (erro) {
      travarFormulario(form, false);
      tratarErro(erro);
    }
  });

  if (!novo) {
    $('produto-excluir').addEventListener('click', async () => {
      const ok = await confirmar('Excluir produto',
        'Excluir o produto "' + p.nome + '"? Isso apaga o produto da lista e não tem volta.', 'Excluir "' + p.nome + '"');
      if (!ok) return;
      try {
        await api('/api/produtos/' + encodeURIComponent(p.id), { method: 'DELETE' });
        toast('Produto excluído.');
        carregarProdutos();
      } catch (e) { tratarErro(e); }
    });
  }
}
$('btn-novo-produto').addEventListener('click', () => abrirDetalheProduto(null));

/* ---------- usuários (só administradora) ---------- */
function cardUsuario(u) {
  const euMesma = estado.usuario && String(u.id) === String(estado.usuario.id);
  return '<article class="item-card" data-usuario-id="' + esc(u.id) + '">' +
    '<h3>' + esc(u.nome) + (euMesma ? ' (você)' : '') + '</h3>' +
    '<p class="texto-suave">Usuário: ' + esc(u.usuario) + '</p>' +
    '<div class="selos"><span class="selo selo-responsavel">' +
    esc(ehAdministradora(u) ? 'Administradora' : 'Parceiro') + '</span></div>' +
    '<div class="acoes">' +
    '<button type="button" class="btn btn-claro" data-acao="revogar">Desconectar aparelhos</button>' +
    (euMesma ? '' : '<button type="button" class="btn btn-perigo" data-acao="excluir">Excluir usuário</button>') +
    '</div></article>';
}
async function carregarUsuarios() {
  try {
    const dados = await api('/api/usuarios');
    const itens = Array.isArray(dados) ? dados : ((dados && dados.itens) || []);
    estado.usuarios = itens;
    $('lista-usuarios').innerHTML = itens.length
      ? itens.map(cardUsuario).join('')
      : '<p class="vazio">Nenhum usuário ainda.</p>';
  } catch (e) { tratarErro(e); }
}
$('form-gerar-convite').addEventListener('submit', async (e) => {
  e.preventDefault();
  const nome = $('novo-nome').value.trim();
  const usuario = $('novo-usuario').value.trim();
  if (!nome || !usuario) { toast('Preencha nome e usuário da pessoa.', true); return; }
  const form = $('form-gerar-convite');
  travarFormulario(form, true);
  try {
    const dados = await api('/api/usuarios/convite', { method: 'POST', body: { nome, usuario } });
    const codigo = dados && dados.codigo ? String(dados.codigo) : '';
    const validade = dados && dados.expiraEm
      ? 'Vale até ' + formatarData(dados.expiraEm) + (String(dados.expiraEm).length > 10 ? ' (' + String(dados.expiraEm).slice(11, 16) + ')' : '') + '.'
      : '';
    $('convite-gerado').hidden = false;
    $('convite-gerado').innerHTML =
      '<p><strong>Código de convite de ' + esc(nome) + '</strong> — copie agora, ele só aparece desta vez:</p>' +
      '<p class="codigo-convite">' + esc(codigo) + '</p>' +
      (validade ? '<p class="texto-suave">' + esc(validade) + '</p>' : '') +
      '<p class="texto-suave">Passe para a pessoa o usuário <strong>' + esc(usuario) + '</strong> e este código. ' +
      'Ela entra no site, toca em “Tenho um convite” e cria a própria senha.</p>' +
      '<div class="acoes"><button type="button" class="btn btn-amarelo" id="btn-copiar-codigo">Copiar código</button></div>';
    $('btn-copiar-codigo').addEventListener('click', () => copiarTexto(codigo, 'Código copiado!'));
    form.reset();
    carregarUsuarios();
  } catch (erro) { tratarErro(erro); }
  finally { travarFormulario(form, false); }
});
$('lista-usuarios').addEventListener('click', async (e) => {
  const botao = e.target.closest('[data-acao]');
  const card = e.target.closest('[data-usuario-id]');
  if (!botao || !card) return;
  const u = estado.usuarios.find((x) => String(x.id) === card.dataset.usuarioId);
  if (!u) return;
  if (botao.dataset.acao === 'revogar') {
    const ok = await confirmar('Desconectar aparelhos',
      'Desconectar "' + u.nome + '" de todos os aparelhos? A pessoa vai precisar entrar de novo com a senha.',
      'Desconectar "' + u.nome + '"');
    if (!ok) return;
    try {
      await api('/api/usuarios/' + encodeURIComponent(u.id) + '/revogar-sessoes', { method: 'POST' });
      toast('Aparelhos de ' + u.nome + ' desconectados.');
    } catch (erro) { tratarErro(erro); }
  }
  if (botao.dataset.acao === 'excluir') {
    const ok = await confirmar('Excluir usuário',
      'Excluir o usuário "' + u.nome + '" (' + u.usuario + ')? A pessoa perde o acesso ao site.',
      'Excluir "' + u.nome + '"');
    if (!ok) return;
    try {
      await api('/api/usuarios/' + encodeURIComponent(u.id), { method: 'DELETE' });
      toast('Usuário excluído.');
      carregarUsuarios();
    } catch (erro) { tratarErro(erro); }
  }
});

/* ---------- início ---------- */
preencherFiltroStatus();
verificarSessao();
