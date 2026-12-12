// ============================================================
//  PrecinMix — navegação por abas
//  Abas: Início · Comparar · Pesquisar em uma loja · Categorias · Sobre
//  "Sobre" e "Categorias" têm menu no hover; clicar abre a aba.
// ============================================================

const ABAS = ['inicio', 'comparar', 'loja', 'categorias', 'sobre'];

const CATEGORIAS = [
  { id: 'eletronicos',  emoji: '📱', nome: 'Eletrônicos & Celular',   ex: 'fones, smartwatch, TV' },
  { id: 'casa',         emoji: '🏠', nome: 'Casa & Cozinha',          ex: 'air fryer, panela, café' },
  { id: 'informatica',  emoji: '💻', nome: 'Informática & Setup',     ex: 'SSD, placa de vídeo, teclado' },
  { id: 'games',        emoji: '🎮', nome: 'Games',                   ex: 'console, cadeira, periférico' },
  { id: 'moda',         emoji: '👟', nome: 'Moda & Calçados',         ex: 'tênis, camiseta, bolsa' },
  { id: 'beleza',       emoji: '💄', nome: 'Beleza & Cuidados',       ex: 'perfume, skincare, cabelo' },
  { id: 'pet',          emoji: '🐶', nome: 'Pet',                     ex: 'ração, areia, brinquedo' },
  { id: 'ferramentas',  emoji: '🔧', nome: 'Ferramentas & Automotivo', ex: 'furadeira, pneu, som' }
];

/** Termo que representa a categoria na hora de buscar. */
const TERMO_CATEGORIA = {
  eletronicos: 'fone bluetooth',
  casa: 'air fryer',
  informatica: 'ssd 1tb',
  games: 'controle gamer',
  moda: 'tenis corrida',
  beleza: 'perfume feminino',
  pet: 'racao cachorro',
  ferramentas: 'kit ferramentas'
};

/* ---------------- roteador ---------------- */

function abaAtual() {
  const h = (location.hash || '#inicio').replace('#', '').split('?')[0];
  return ABAS.indexOf(h) > -1 ? h : 'inicio';
}

function irPara(aba, opcoes) {
  const o = opcoes || {};
  location.hash = aba;
  if (o.loja) lojaEscolhida = o.loja;
  if (o.termo) termoEscolhido = o.termo;
  mostrarAba();
}

function mostrarAba() {
  const atual = abaAtual();

  document.querySelectorAll('[data-view]').forEach(v => {
    v.hidden = v.dataset.view !== atual;
  });

  document.querySelectorAll('.links > a, .links > .menu > a').forEach(a => {
    a.classList.toggle('atual', a.dataset.aba === atual);
  });

  document.body.dataset.aba = atual;
  window.scrollTo({ top: 0, behavior: 'auto' });

  if (atual === 'inicio') montarInicio();
  if (atual === 'loja') prepararAbaLoja();
  if (atual === 'categorias') montarCategorias();
}

window.addEventListener('hashchange', mostrarAba);

/* ---------------- estado das abas ---------------- */

let lojaEscolhida = 'todas';
let termoEscolhido = '';

/* ---------------- INÍCIO: mais vendidos ---------------- */

let inicioCarregado = {};

async function montarInicio() {
  const alvo = document.getElementById('inicioGrade');
  if (!alvo) return;

  const CHIPS = [
    { t: 'Mais vendidos', q: 'mais vendidos', ico: '🔥' },
    { t: 'Air fryer',     q: 'air fryer' },
    { t: 'Fone bluetooth',q: 'fone bluetooth' },
    { t: 'SSD',           q: 'ssd 1tb' },
    { t: 'Smartwatch',    q: 'smartwatch' },
    { t: 'Câmera',        q: 'camera wifi' },
    { t: 'Robô aspirador',q: 'robo aspirador' },
    { t: 'Segurança',     q: 'camera seguranca' },
    { t: 'Led RGB',       q: 'led rgb' }
  ];

  const chipBox = document.getElementById('inicioChips');
  if (chipBox && !chipBox.dataset.pronto) {
    chipBox.innerHTML = CHIPS.map((c, i) =>
      '<button type="button" class="ichip' + (i === 0 ? ' ativo' : '') +
      '" data-q="' + c.q + '">' + (c.ico ? '<span>' + c.ico + '</span>' : '') + c.t + '</button>'
    ).join('');
    chipBox.dataset.pronto = '1';
    chipBox.addEventListener('click', e => {
      const b = e.target.closest('[data-q]');
      if (!b) return;
      chipBox.querySelectorAll('.ichip').forEach(x => x.classList.remove('ativo'));
      b.classList.add('ativo');
      montarInicioCom(b.dataset.q);
    });
  }

  const primeiro = document.querySelector('#inicioChips .ichip.ativo');
  await montarInicioCom(primeiro ? primeiro.dataset.q : 'mais vendidos');
}

async function montarInicioCom(termo) {
  const alvo = document.getElementById('inicioGrade');
  const cont = document.getElementById('inicioCont');
  if (!alvo) return;

  alvo.innerHTML = '<div class="card skel-card"></div>'.repeat(12);
  if (cont) cont.textContent = 'carregando as melhores ofertas…';

  let res;
  try {
    res = await BuscaPrecinMix.buscarOfertas(termo, 'todas');
  } catch (e) {
    res = { ofertas: [] };
  }

  const ofertas = (res.ofertas || []).filter(o => o.preco != null);
  inicioCarregado[termo] = ofertas;

  if (cont) {
    cont.textContent = ofertas.length
      ? ofertas.length + ' ofertas de ' +
        [...new Set(ofertas.map(o => o.nome))].join(' + ')
      : 'sem ofertas agora';
  }

  if (!ofertas.length) {
    alvo.innerHTML = '<div class="vazio">Nada encontrado agora. Tente outra categoria.</div>';
    return;
  }

    alvo.innerHTML = ofertas.slice(0, 24).map((o, i) => {
    const melhor = i === 0;
    return '' +
    '<a class="card' + (melhor ? ' melhor' : '') + '" href="' + esc(o.url) + '" ' +
      'target="_blank" rel="noopener nofollow sponsored">' +
      '<div class="foto">' +
        (o.imagem ? '<img src="' + esc(o.imagem) + '" alt="" loading="lazy" ' +
          'onerror="this.parentNode.classList.add(\'vazia\')">' : '') +
        ((window.ContaPrecinMix && o.produtoId) ? window.ContaPrecinMix.botaoFavorito(o) : '') +
        (melhor ? '<span class="selo">menor</span>' : '') +
      '</div>' +
      '<div class="corpo">' +
        '<span class="loja-chipe">' + esc(o.nome) + '</span>' +
        '<span class="nome">' + esc(o.titulo) + '</span>' +
        '<span class="preco">' + esc(BuscaPrecinMix.precoBR(o.preco)) + '</span>' +
      '</div>' +
    '</a>';
  }).join('');
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ---------------- CATEGORIAS ---------------- */

function montarCategorias() {
  const alvo = document.getElementById('catsGrade');
  if (!alvo || alvo.dataset.pronto) return;

  alvo.innerHTML = CATEGORIAS.map(c =>
    '<button type="button" class="cat" data-cat="' + c.id + '">' +
      '<span class="g">' + c.emoji + '</span>' +
      '<span class="t">' + c.nome + '</span>' +
      '<span class="c">' + c.ex + '</span>' +
    '</button>'
  ).join('');

  alvo.dataset.pronto = '1';
  alvo.addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    buscaDaCategoria(b.dataset.cat);
  });
}

function buscaDaCategoria(cat) {
  const termo = TERMO_CATEGORIA[cat] || cat;
  const nome = (CATEGORIAS.find(c => c.id === cat) || {}).nome || cat;

  const alvo = document.getElementById('catsResultado');
  if (alvo) {
    alvo.innerHTML = '<div class="vazio">carregando “' + esc(nome) + '”…</div>';
    BuscaPrecinMix.buscarOfertas(termo, 'todas').then(res => {
      const ofertas = (res.ofertas || []).filter(o => o.preco != null).slice(0, 18);
      if (!ofertas.length) {
        alvo.innerHTML = '<div class="vazio">Sem ofertas para ' + esc(nome) + '.</div>';
        return;
      }
      alvo.innerHTML = ofertas.map((o, i) => cardSimples(o, i === 0)).join('');
    });
  }
}

function cardSimples(o, melhor) {
  const fav = (window.ContaPrecinMix && o.produtoId)
    ? window.ContaPrecinMix.botaoFavorito(o) : '';
  return '' +
  '<a class="card' + (melhor ? ' melhor' : '') + '" href="' + esc(o.url) + '" ' +
    'target="_blank" rel="noopener nofollow sponsored">' +
    '<div class="foto">' +
      (o.imagem ? '<img src="' + esc(o.imagem) + '" alt="" loading="lazy" ' +
        'onerror="this.parentNode.classList.add(\'vazia\')">' : '') +
      fav +
      (melhor ? '<span class="selo">menor</span>' : '') +
    '</div>' +
    '<div class="corpo">' +
      '<span class="loja-chipe">' + esc(o.nome) + '</span>' +
      '<span class="nome">' + esc(o.titulo) + '</span>' +
      '<span class="preco">' + esc(BuscaPrecinMix.precoBR(o.preco)) + '</span>' +
    '</div>' +
  '</a>';
}

/* ---------------- PESQUISAR EM UMA LOJA ---------------- */

function prepararAbaLoja() {
  const box = document.getElementById('lojaOpcoes');
  if (!box) return;

  const opcoes = BuscaPrecinMix.LOJAS.filter(l => l.id !== 'todas');
  const SEM_PRECO = ['mercadolivre', 'shopee'];

  box.innerHTML = opcoes.map(l => {
    const dps = SEM_PRECO.indexOf(l.id) > -1;
    return '<button type="button" class="loja-opt' +
      (lojaEscolhida === l.id ? ' ativo' : '') + '" data-loja-aba="' + l.id + '">' +
      '<span class="lo">' + l.nome + '</span>' +
      '<span class="st">' + (dps ? 'abre a busca na loja' : 'preço real comparável') + '</span>' +
    '</button>';
  }).join('');

  box.querySelectorAll('[data-loja-aba]').forEach(b => {
    b.addEventListener('click', () => {
      lojaEscolhida = b.dataset.lojaAba;
      box.querySelectorAll('.loja-opt').forEach(x => x.classList.remove('ativo'));
      b.classList.add('ativo');
      rodarBuscaLoja();
    });
  });

  const inp = document.getElementById('qLoja');
  if (inp && !inp.dataset.pronto) {
    inp.dataset.pronto = '1';
    inp.value = termoEscolhido;
    document.getElementById('fLoja').addEventListener('submit', e => {
      e.preventDefault();
      termoEscolhido = inp.value.trim();
      rodarBuscaLoja();
    });
  }
  if (inp && termoEscolhido) inp.value = termoEscolhido;
}

async function rodarBuscaLoja() {
  const inp = document.getElementById('qLoja');
  const termo = (inp ? inp.value : '').trim() || termoEscolhido;
  const alvo = document.getElementById('lojaResultado');
  const cont = document.getElementById('lojaCont');
  if (!alvo) return;

  if (!termo) {
    alvo.innerHTML = '<div class="vazio">Digite o produto para pesquisar nesta loja.</div>';
    return;
  }
  termoEscolhido = termo;

  alvo.innerHTML = '<div class="card skel-card"></div>'.repeat(6);
  if (cont) cont.textContent = 'procurando em ' + lojaEscolhida + '…';

  let res;
  try {
    res = await BuscaPrecinMix.buscarOfertas(termo, lojaEscolhida);
  } catch (e) {
    res = { ofertas: BuscaPrecinMix.ofertasLocais(termo, lojaEscolhida) };
  }

  const ofertas = res.ofertas || [];
  const comPreco = ofertas.filter(o => o.preco != null);

  if (cont) {
    cont.textContent = comPreco.length
      ? comPreco.length + ' produto' + (comPreco.length === 1 ? '' : 's') + ' com preço'
      : 'esta loja abre a busca no site dela';
  }

  // loja sem leitura -> atalho direto para a busca
  const atalho = BuscaPrecinMix.linkBuscaLoja(lojaEscolhida, termo);
  const nomeLoja = (BuscaPrecinMix.LOJAS.find(l => l.id === lojaEscolhida) || {}).nome || '';

  if (!comPreco.length) {
    alvo.innerHTML =
      '<div class="sem-preco-box">' +
        '<p>A <strong>' + esc(nomeLoja) + '</strong> não permite leitura automática de preços.</p>' +
        '<a class="btn-primary" href="' + esc(atalho) + '" target="_blank" ' +
        'rel="noopener nofollow sponsored">Ver todos os resultados de “' + esc(termo) +
        '” na ' + esc(nomeLoja) + ' →</a>' +
      '</div>';
    return;
  }

  alvo.innerHTML = comPreco.slice(0, 24).map((o, i) => cardSimples(o, i === 0)).join('') +
    '<div class="vazio" style="grid-column:1/-1">' +
      '<a href="' + esc(atalho) + '" target="_blank" rel="noopener nofollow sponsored">' +
      'Ver tudo na ' + esc(nomeLoja) + ' →</a></div>';
}

/* ---------------- categorias no menu ---------------- */

function montarMenuCategorias() {
  const box = document.getElementById('menuCats');
  if (!box) return;
  box.innerHTML = CATEGORIAS.map(c =>
    '<a class="mcat" href="#categorias" data-cat-menu="' + c.id + '">' +
      '<span class="g">' + c.emoji + '</span>' +
      '<span class="tx"><span class="t">' + c.nome + '</span>' +
      '<span class="c">' + c.ex + '</span></span>' +
    '</a>'
  ).join('');

  box.addEventListener('click', e => {
    const a = e.target.closest('[data-cat-menu]');
    if (!a) return;
    setTimeout(() => buscaDaCategoria(a.dataset.catMenu), 60);
  });
}

function montarMenuLoja() {
  const box = document.getElementById('menuLojas');
  if (!box) return;
  box.innerHTML = BuscaPrecinMix.LOJAS.filter(l => l.id !== 'todas').map(l =>
    '<a class="mloja" href="#loja" data-loja-menu="' + l.id + '">' +
      '<span class="t">Pesquisar só na ' + l.nome + '</span>' +
    '</a>'
  ).join('');

  box.addEventListener('click', e => {
    const a = e.target.closest('[data-loja-menu]');
    if (!a) return;
    lojaEscolhida = a.dataset.lojaMenu;
    setTimeout(prepararAbaLoja, 60);
  });
}

/* ---------------- links internos ---------------- */

document.addEventListener('click', e => {
  const a = e.target.closest('[data-aba]');
  if (!a) return;
  e.preventDefault();
  irPara(a.dataset.aba, { loja: a.dataset.abaLoja, termo: a.dataset.abaTermo });
});

window.NavPrecinMix = {
  ABAS, CATEGORIAS, irPara, mostrarAba, montarInicio, abaAtual
};

document.addEventListener('DOMContentLoaded', () => {
  montarMenuCategorias();
  montarMenuLoja();
  mostrarAba();
});
