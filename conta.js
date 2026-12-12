// ============================================================
//  PrecinMix — conta do usuário (login OPCIONAL)
//  O site funciona 100% sem conta. Entrar serve só para:
//    - guardar favoritos
//    - guardar o histórico de buscas
//  Usuário + senha (mín. 4). E-mail é opcional (recuperação).
// ============================================================

const API_CONTA = '/api';

let estado = { usuario: null, favoritos: 0 };
let idsFavoritos = new Set();
let listaFavoritos = [];   // objetos completos, para a aba Perfil
let listaBuscas = [];      // histórico, para a aba Perfil

/* ---------------- comunicação ---------------- */

async function api(caminho, metodo, corpo) {
  const r = await fetch(API_CONTA + caminho, {
    method: metodo || 'GET',
    headers: corpo ? { 'content-type': 'application/json' } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
    credentials: 'same-origin'
  });
  let d = {};
  try { d = await r.json(); } catch { /* vazio */ }
  return { ok: r.ok && d.ok !== false, dados: d, status: r.status };
}

/* ---------------- estado inicial ---------------- */

async function carregarConta() {
  // se a rede falhar, o site segue funcionando sem conta
  let dados = {};
  try {
    const r = await api('/auth/eu');
    dados = r.dados || {};
  } catch (e) {
    dados = {};
  }
  estado.usuario = dados.usuario || null;
  estado.favoritos = dados.favoritos || 0;

  pintarCabecalho();

  if (estado.usuario) {
    try {
      const [f, b] = await Promise.all([api('/favoritos'), api('/buscas')]);
      listaFavoritos = (f.dados && f.dados.favoritos) || [];
      listaBuscas = (b.dados && b.dados.buscas) || [];
      idsFavoritos = new Set(listaFavoritos.map(x => x.loja + ':' + x.produtoId));
      marcarBotoes();
      montarPainelConta(listaFavoritos);
    } catch (e) {
      listaFavoritos = [];
      listaBuscas = [];
      montarPainelConta([]);
    }
  } else {
    listaFavoritos = [];
    listaBuscas = [];
    montarPainelDeslogado();
  }

  atualizarAbaPerfil();
}

/* ---------------- cabeçalho ---------------- */

function pintarCabecalho() {
  const btn = document.getElementById('btnConta');
  if (!btn) return;

  if (estado.usuario) {
    btn.innerHTML =
      '<span class="avatar">' + estado.usuario.nome.slice(0, 1).toUpperCase() + '</span>' +
      '<span class="u-nome">' + esc(estado.usuario.nome) + '</span>';
    btn.classList.add('logado');
    btn.setAttribute('aria-label', 'Sua conta');
  } else {
    btn.innerHTML =
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' +
      'Entrar';
    btn.classList.remove('logado');
    btn.setAttribute('aria-label', 'Entrar na conta');
  }
}

/* ---------------- aba PERFIL ---------------- */

/** Preenche a aba Perfil conforme o login. */
function atualizarAbaPerfil() {
  const guest = document.getElementById('perfilGuest');
  const user = document.getElementById('perfilUser');
  if (!guest || !user) return;

  const logado = !!estado.usuario;
  guest.hidden = logado;
  user.hidden = !logado;

  // botão Perfil do cabeçalho mostra a inicial quando logado
  const btnPerfil = document.getElementById('btnPerfil');
  if (btnPerfil) {
    const nome = btnPerfil.querySelector('.p-nome');
    if (nome) nome.textContent = logado ? estado.usuario.nome : 'Perfil';
    btnPerfil.classList.toggle('logado', logado);
  }

  if (!logado) return;

  document.getElementById('perfilAvatar').textContent =
    estado.usuario.nome.slice(0, 1).toUpperCase();
  document.getElementById('perfilNome').textContent = estado.usuario.nome;
  document.getElementById('perfilEmail').textContent =
    estado.usuario.email || 'sem e-mail (não dá para recuperar senha)';
  document.getElementById('numFavs').textContent = estado.favoritos || 0;

  desenharFavoritos();
  desenharBuscas();
}

/** Lista os favoritos em grade, reaproveitando o estilo dos cards. */
function desenharFavoritos() {
  const box = document.getElementById('perfilFavoritos');
  if (!box) return;

  const lista = listaFavoritos;

  if (!lista.length) {
    box.style.display = 'block';
    box.innerHTML =
      '<div class="pvazio"><strong>Nenhum favorito ainda.</strong><br>' +
      'Clique no coração ♡ de qualquer produto para guardar aqui.</div>';
    return;
  }
  box.style.display = '';

  box.innerHTML = lista.map(f => {
    const semFoto = !f.imagem || f.imagem === 'x';
    return '' +
    '<div class="card fav-card">' +
      '<div class="foto' + (semFoto ? ' vazia' : '') + '">' +
        (semFoto ? '' : '<img src="' + esc(f.imagem) + '" alt="" loading="lazy" ' +
          'onerror="this.parentNode.classList.add(\'vazia\')">') +
        '<button type="button" class="fav on" data-fav-remover="' + esc(f.loja + ':' + f.produtoId) + '" ' +
          'title="Remover dos favoritos">' +
          '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" stroke="currentColor" ' +
          'stroke-width="2" stroke-linejoin="round">' +
          '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>' +
        '</button>' +
      '</div>' +
      '<div class="corpo">' +
        '<span class="loja-chipe">' + esc(f.loja) + '</span>' +
        '<a class="nome" href="' + esc(f.url) + '" target="_blank" rel="noopener nofollow sponsored">' +
          esc(f.titulo) + '</a>' +
        (f.preco != null ? '<span class="preco">' + esc(BuscaPrecinMix.precoBR(f.preco)) + '</span>' : '') +
      '</div>' +
    '</div>';
  }).join('');
}

/** Histórico de buscas salvas. */
function desenharBuscas() {
  const box = document.getElementById('perfilBuscas');
  if (!box) return;

  if (!listaBuscas.length) {
    box.style.display = 'block';
    box.innerHTML = '<div class="pvazio">Suas buscas aparecem aqui depois que você procura algo logado.</div>';
    return;
  }
  box.style.display = '';

  box.innerHTML = listaBuscas.map(b =>
    '<button type="button" class="pbusca" data-busca-salva="' + esc(b.termo) + '">' +
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>' +
      esc(b.termo) +
    '</button>'
  ).join('');
}

/* ---------------- painel ---------------- */

/** Abre o painel de login. `aba` pode ser 'entrar' ou 'criar'. */
function abrirPainel(aba) {
  const p = document.getElementById('painelConta');
  if (!p) return;
  if (aba && p.dataset.aba !== aba) {
    montarPainelDeslogado(aba);
    p.dataset.aba = aba;
  }
  p.hidden = false;
  document.body.classList.add('painel-aberto');
  const primeiro = p.querySelector('input, button');
  if (primeiro) setTimeout(() => primeiro.focus(), 120);
}

function fecharPainel() {
  const p = document.getElementById('painelConta');
  if (p) p.hidden = true;
  document.body.classList.remove('painel-aberto');
}

function montarPainelDeslogado(abaInicial) {
  const p = document.getElementById('painelConta');
  if (!p) return;

  const querCriar = abaInicial === 'criar';

  p.innerHTML =
  '<div class="painel-box">' +
    '<button type="button" class="pclose" data-fechar aria-label="Fechar">&times;</button>' +

    '<div class="ptabs">' +
      '<button type="button" class="ptab' + (querCriar ? '' : ' ativo') + '" data-tab="entrar">Entrar</button>' +
      '<button type="button" class="ptab' + (querCriar ? ' ativo' : '') + '" data-tab="criar">Criar conta</button>' +
    '</div>' +

    '<p class="pnota">O login é <strong>opcional</strong>. O Precinmix funciona para todo mundo — ' +
    'entrar só serve para guardar seus <strong>favoritos</strong> e <strong>buscas</strong>.</p>' +

    // ---- entrar ----
    '<form class="pform" data-form="entrar"' + (querCriar ? ' hidden' : '') + '>' +
      '<label>Usuário<input name="usuario" required autocomplete="username" ' +
        'placeholder="seu usuário"></label>' +
      '<label>Senha<input name="senha" type="password" required minlength="4" ' +
        'autocomplete="current-password" placeholder="mínimo 4 caracteres"></label>' +
      '<button type="submit" class="pbtn">Entrar</button>' +
      '<p class="perro" data-erro="entrar" hidden></p>' +
    '</form>' +

    // ---- criar ----
    '<form class="pform" data-form="criar"' + (querCriar ? '' : ' hidden') + '>' +
      '<label>Usuário<input name="usuario" required minlength="3" maxlength="24" ' +
        'autocomplete="username" placeholder="3 a 24 caracteres"></label>' +
      '<label>Senha<input name="senha" type="password" required minlength="4" ' +
        'autocomplete="new-password" placeholder="mínimo 4 caracteres"></label>' +
      '<label class="opc">E-mail <span>(opcional — só para recuperar a senha)</span>' +
        '<input name="email" type="email" autocomplete="email" placeholder="voce@email.com"></label>' +
      '<button type="submit" class="pbtn">Criar conta</button>' +
      '<p class="perro" data-erro="criar" hidden></p>' +
    '</form>' +

    '<p class="pfine">Não pedimos CPF, cartão nem telefone.</p>' +
  '</div>';

  ligarPainel();
}

function montarPainelLogado(favoritos) {
  const p = document.getElementById('painelConta');
  if (!p) return;

  const lista = favoritos || [];

  p.innerHTML =
  '<div class="painel-box">' +
    '<button type="button" class="pclose" data-fechar aria-label="Fechar">&times;</button>' +

    '<div class="puser">' +
      '<span class="avatar g">' + esc(estado.usuario.nome.slice(0, 1).toUpperCase()) + '</span>' +
      '<div><strong>' + esc(estado.usuario.nome) + '</strong>' +
        '<span class="pemail">' + (estado.usuario.email
          ? esc(estado.usuario.email) + ' · recuperação'
          : 'sem e-mail (não dá para recuperar senha)') + '</span></div>' +
    '</div>' +

    '<div class="ptabs">' +
      '<button type="button" class="ptab ativo" data-tab="favoritos">Favoritos ' +
        '<span class="fnum">' + lista.length + '</span></button>' +
      '<button type="button" class="ptab" data-tab="buscas">Buscas</button>' +
    '</div>' +

    '<div class="ppainel" data-painel="favoritos">' + montarFavoritos(lista) + '</div>' +
    '<div class="ppainel" data-painel="buscas" hidden>' +
      '<div class="plista" id="listaBuscas"><p class="pvazio">carregando…</p></div>' +
    '</div>' +

    '<button type="button" class="psair" data-sair>Sair da conta</button>' +
  '</div>';

  ligarPainel();
  carregarBuscas();
}

function montarFavoritos(lista) {
  if (!lista.length) {
    return '<p class="pvazio">Nenhum favorito ainda.<br>' +
      'Clique no <strong>♡</strong> de qualquer produto para guardar aqui.</p>';
  }

  return '<div class="plista">' + lista.map(f =>
    '<div class="pfav">' +
      (f.imagem ? '<img src="' + esc(f.imagem) + '" alt="" loading="lazy">' : '<span class="pimg"></span>') +
      '<div class="pfav-info">' +
        '<span class="pfav-loja">' + esc(f.loja) + '</span>' +
        '<a class="pfav-tit" href="' + esc(f.url) + '" target="_blank" rel="noopener nofollow sponsored">' +
          esc(f.titulo) + '</a>' +
        (f.preco != null ? '<span class="pfav-preco">' + esc(BuscaPrecinMix.precoBR(f.preco)) + '</span>' : '') +
      '</div>' +
      '<button type="button" class="pdel" data-remover="' + esc(f.loja + ':' + f.produtoId) + '" ' +
        'aria-label="Remover">&times;</button>' +
    '</div>'
  ).join('') + '</div>';
}

async function carregarBuscas() {
  const alvo = document.getElementById('listaBuscas');
  if (!alvo) return;

  const { dados } = await api('/buscas');
  const buscas = (dados && dados.buscas) || [];

  if (!buscas.length) {
    alvo.innerHTML = '<p class="pvazio">Nenhuma busca salva ainda.<br>' +
      'Suas pesquisas aparecem aqui automaticamente.</p>';
    return;
  }

  alvo.innerHTML = buscas.map(b =>
    '<button type="button" class="pbusca" data-busca="' + esc(b.termo) + '">' +
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>' +
      esc(b.termo) +
    '</button>'
  ).join('') +
  '<button type="button" class="plimpar" data-limpar-buscas>Limpar histórico</button>';
}

/* ---------------- eventos do painel ---------------- */

function ligarPainel() {
  const p = document.getElementById('painelConta');
  if (!p) return;

  p.querySelectorAll('[data-fechar]').forEach(b =>
    b.addEventListener('click', fecharPainel));

  p.addEventListener('click', e => {
    if (e.target === p) fecharPainel();
  });

  // abas
  p.querySelectorAll('.ptab').forEach(t => {
    t.addEventListener('click', () => {
      const nome = t.dataset.tab;
      p.querySelectorAll('.ptab').forEach(x => x.classList.toggle('ativo', x === t));

      const fEntrar = p.querySelector('[data-form="entrar"]');
      const fCriar = p.querySelector('[data-form="criar"]');
      if (fEntrar && fCriar) {
        fEntrar.hidden = nome !== 'entrar';
        fCriar.hidden = nome !== 'criar';
      }
      p.querySelectorAll('[data-painel]').forEach(x =>
        x.hidden = x.dataset.painel !== nome);
    });
  });

  // salvar busca como recuperação (e-mail) — nada aqui

  // sair
  const sair = p.querySelector('[data-sair]');
  if (sair) sair.addEventListener('click', async () => {
    await api('/auth/sair', 'POST');
    estado.usuario = null;
    idsFavoritos = new Set();
    fecharPainel();
    pintarCabecalho();
    montarPainelDeslogado();
    marcarBotoes();
  });

  // remover favorito
  p.querySelectorAll('[data-remover]').forEach(b =>
    b.addEventListener('click', async () => {
      const [loja, produtoId] = b.dataset.remover.split(':');
      await api('/favoritos', 'POST', { loja, produtoId });
      await carregarConta();
    }));

  // clicar numa busca salva
  p.querySelectorAll('[data-busca]').forEach(b =>
    b.addEventListener('click', () => {
      fecharPainel();
      const q = document.getElementById('q');
      if (q) { q.value = b.dataset.busca; q.focus(); }
      location.hash = 'comparar';
      setTimeout(() => {
        const f = document.getElementById('f');
        if (f) f.dispatchEvent(new Event('submit'));
      }, 80);
    }));

  const limpar = p.querySelector('[data-limpar-buscas]');
  if (limpar) limpar.addEventListener('click', async () => {
    await api('/buscas', 'DELETE');
    carregarBuscas();
  });

  // formulários
  p.querySelectorAll('form[data-form]').forEach(form => {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const tipo = form.dataset.form;
      const fd = new FormData(form);
      const corpo = {
        usuario: fd.get('usuario'),
        senha: fd.get('senha')
      };
      if (tipo === 'criar' && fd.get('email')) corpo.email = fd.get('email');

      const r = await api('/auth/' + (tipo === 'criar' ? 'registrar' : 'entrar'), 'POST', corpo);
      const erroEl = form.querySelector('[data-erro]');

      if (!r.ok) {
        erroEl.textContent = r.dados.erro || 'Não foi possível. Tente outra vez.';
        erroEl.hidden = false;
        return;
      }

      await carregarConta();
      fecharPainel();
    });
  });
}

/* ---------------- favoritar produtos ---------------- */

/** Chamado pelos cards: alterna o favorito. */
async function alternarFavorito(dados, botao) {
  if (!estado.usuario) {
    // sem login: explica o porquê e já abre o cadastro
    mostrarAvisoLogin(dados, botao);
    abrirPainel('criar');
    return;
  }

  botao.disabled = true;
  const r = await api('/favoritos', 'POST', dados);
  botao.disabled = false;

  if (!r.ok) { abrirPainel(); return; }

  const chave = dados.loja + ':' + dados.produtoId;
  if (r.dados.favoritado) idsFavoritos.add(chave);
  else idsFavoritos.delete(chave);

  estado.favoritos = r.dados.total || idsFavoritos.size;
  marcarBotoes();
  atualizarAbaPerfil();
}

/** Toast curto explicando que favoritar precisa de conta. */
let avisoTimer = null;
function mostrarAvisoLogin(dados, botao) {
  let el = document.getElementById('toastLogin');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toastLogin';
    el.className = 'toast';
    document.body.appendChild(el);
  }
  const titulo = dados && dados.titulo ? dados.titulo.slice(0, 42) : 'este produto';
  el.innerHTML =
    '<span class="toast-ico">🔒</span>' +
    '<span><strong>Para favoritar você precisa de uma conta.</strong>' +
    'Faça login — é grátis e leva 20 segundos. Guardamos “' + esc(titulo) + '” na sua lista.</span>';

  el.classList.add('on');
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => el.classList.remove('on'), 4200);

  // pulso no botão para ficar claro qual produto
  if (botao) {
    botao.classList.add('pulso');
    setTimeout(() => botao.classList.remove('pulso'), 900);
  }
}

function marcarBotoes() {
  document.querySelectorAll('[data-fav]').forEach(b => {
    const ativo = idsFavoritos.has(b.dataset.fav);
    b.classList.toggle('on', ativo);
    b.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    b.title = ativo ? 'Remover dos favoritos' : 'Salvar nos favoritos';
  });
}

/** HTML do botão de favorito (usado dentro dos cards). */
function botaoFavorito(o) {
  const chave = o.loja + ':' + o.produtoId;
  const ativo = idsFavoritos.has(chave);
  const dados = esc(JSON.stringify({
    loja: o.loja, produtoId: o.produtoId, titulo: o.titulo,
    preco: o.preco, imagem: o.imagem, url: o.url
  }));

  return '<button type="button" class="fav' + (ativo ? ' on' : '') + '" ' +
    'data-fav="' + esc(chave) + '" data-favjson="' + dados + '" ' +
    'aria-pressed="' + (ativo ? 'true' : 'false') + '" ' +
    'title="' + (ativo ? 'Remover dos favoritos' : 'Salvar nos favoritos') + '">' +
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>' +
    '</button>';
}

/* ---------------- delegação global ---------------- */

document.addEventListener('click', e => {
  const fav = e.target.closest('[data-fav]');
  if (fav) {
    e.preventDefault();
    e.stopPropagation();
    try {
      alternarFavorito(JSON.parse(fav.dataset.favjson), fav);
    } catch { /* json inválido */ }
    return;
  }

  // remover favorito direto da aba Perfil
  const rem = e.target.closest('[data-fav-remover]');
  if (rem) {
    e.preventDefault();
    e.stopPropagation();
    const [loja, produtoId] = rem.dataset.favRemover.split(':');
    const item = listaFavoritos.find(f => f.loja === loja && f.produtoId === produtoId);
    if (item) alternarFavorito(item, rem);
    return;
  }

  // botão "criar conta" da aba Perfil
  if (e.target.closest('#btnCriarConta')) {
    abrirPainel('criar');
    return;
  }

  // sair pela aba Perfil
  if (e.target.closest('#btnSairPerfil')) {
    sair();
    return;
  }

  // abas Favoritos / Buscas dentro do Perfil
  const ptab = e.target.closest('[data-p-abas]');
  if (ptab) {
    document.querySelectorAll('.perfil-tabs .ptab').forEach(t =>
      t.classList.toggle('ativo', t === ptab));
    document.querySelectorAll('[data-p-painel]').forEach(pnl =>
      pnl.hidden = pnl.dataset.pPainel !== ptab.dataset.pAbas);
    return;
  }

  // clicar numa busca salva refaz a busca na aba Comparar
  const bs = e.target.closest('[data-busca-salva]');
  if (bs) {
    if (window.NavPrecinMix) {
      window.NavPrecinMix.irPara('comparar', { termo: bs.dataset.buscaSalva });
    }
    return;
  }

  if (e.target.closest('#btnConta')) {
    abrirPainel();
    return;
  }

  if (e.target.closest('[data-fechar-painel]')) fecharPainel();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') fecharPainel();
});

async function sair() {
  try { await api('/auth/sair', 'POST'); } catch { /* segue */ }
  estado.usuario = null;
  estado.favoritos = 0;
  idsFavoritos = new Set();
  listaFavoritos = [];
  listaBuscas = [];
  pintarCabecalho();
  marcarBotoes();
  montarPainelDeslogado();
  atualizarAbaPerfil();
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ---------------- salvar busca no histórico ---------------- */

async function registrarBuscaNoHistorico(termo) {
  if (!estado.usuario || !termo) return;
  try {
    const r = await api('/buscas', 'POST', { termo });
    if (r.ok && r.dados.buscas) {
      listaBuscas = r.dados.buscas;
      desenharBuscas();
    }
  } catch { /* histórico é opcional */ }
}

window.ContaPrecinMix = {
  carregarConta, abrirPainel, fecharPainel, alternarFavorito,
  botaoFavorito, marcarBotoes, registrarBuscaNoHistorico,
  atualizarAbaPerfil, sair,
  temUsuario: () => !!estado.usuario
};

document.addEventListener('DOMContentLoaded', carregarConta);
