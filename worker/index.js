// ============================================================
//  PrecinMix — Cloudflare Worker
//  Serve o site estático (./public) e a API de busca.
//
//  GET /api/buscar?q=termo  -> preço real (AliExpress + Amazon)
//  GET /api/buscar?q=termo&loja=amazon  -> só uma loja
//
//  Mercado Livre e Shopee bloqueiam leitura (captcha), então
//  entram como "ver na busca" — o cliente cai na listagem já
//  com o filtro pesquisado, nunca num produto fixo.
//
//  A chave "sk" do AliExpress é pública (aparece em todo link).
//  Segredos de verdade (Shopee Secret) iriam em `wrangler secret put`.
// ============================================================

import { buscarAliExpress } from './coletor-aliexpress.js';
import { buscarAmazon } from './coletor-amazon.js';

// ---- chaves públicas de afiliado (não são senha) ----
const CHAVES = {
  aliexpress: {
    sk: '_c4CZQEWd',
    affPlatform: 'portals-billboard-hd',
    terminalId: '7a15b050487243adb253f83d26697d1f'
  }
};

const LIMITE = 36;          // ofertas que o site mostra no total

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/buscar') {
      return buscar(url);
    }

    return env.ASSETS.fetch(request);
  }
};

async function buscar(url) {
  const termo = (url.searchParams.get('q') || '').trim();
  const soLoja = (url.searchParams.get('loja') || '').trim().toLowerCase();

  if (!termo) {
    return json({ erro: 'informe ?q=termo' }, 400);
  }
  if (termo.length > 80) {
    return json({ erro: 'termo muito longo' }, 400);
  }

  const t0 = Date.now();
  const quer = (loja) => !soLoja || soLoja === 'todas' || soLoja === loja;

  // as duas lojas com preço real rodam em paralelo
  const tarefas = [];

  if (quer('aliexpress')) {
    tarefas.push(
      buscarAliExpress(termo, CHAVES.aliexpress)
        .then(p => filtrarRelevantesCom(p, termo))
        .catch(() => [])
    );
  }
  if (quer('amazon')) {
    tarefas.push(
      buscarAmazon(termo)
        .then(p => filtrarRelevantesCom(p, termo))
        .catch(() => [])
    );
  }

  const resultados = await Promise.all(tarefas);
  const ofertas = [];
  for (const lista of resultados) ofertas.push(...(lista || []));

  // ordena: menor preço primeiro
  ofertas.sort((a, b) => {
    const pa = a.preco == null ? Infinity : a.preco;
    const pb = b.preco == null ? Infinity : b.preco;
    return pa - pb;
  });

  // lojas sem leitura: entram como atalho de busca.
  // Com filtro de loja, só a loja pedida; sem filtro, as duas.
  for (const o of lojasRedirecionamento(termo)) {
    if (!soLoja || soLoja === 'todas' || soLoja === o.loja) ofertas.push(o);
  }

  const comPreco = ofertas.filter(o => o.preco != null);
  const menor = comPreco.length ? comPreco[0] : null;

  // quantas ofertas por loja (para o filtro mostrar os números)
  const porLoja = {};
  for (const o of ofertas) porLoja[o.loja] = (porLoja[o.loja] || 0) + 1;

  return json({
    termo,
    total: ofertas.length,
    comPreco: comPreco.length,
    porLoja,
    menor: menor
      ? { loja: menor.nome, preco: menor.preco, titulo: menor.titulo, url: menor.url }
      : null,
    ofertas: ofertas.slice(0, LIMITE),
    gastoMs: Date.now() - t0
  }, 200, {
    'cache-control': 'public, max-age=300'
  });
}

/**
 * O site às vezes devolve "recomendados" que ignoram o termo.
 * Ficamos só com o que realmente cita as palavras pesquisadas.
 */
function filtrarRelevantesCom(ofertas, termo) {
  const STOP = new Set(['de', 'da', 'do', 'com', 'para', 'e', 'a', 'o', 'em']);
  const palavras = termo.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(p => p.length >= 2 && !STOP.has(p));

  if (!palavras.length) return [];

  return ofertas.filter(o => {
    const titulo = o.titulo.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const minimo = Math.max(1, Math.ceil(palavras.length / 2));
    const bateu = palavras.filter(p => titulo.indexOf(p) > -1).length;
    return bateu >= minimo;
  });
}

/**
 * Mercado Livre e Shopee não permitem leitura (captcha), então
 * entram como "ver na busca" — a listagem já vem filtrada.
 */
function lojasRedirecionamento(termo) {
  const encPlus = encodeURIComponent(termo.replace(/\s+/g, '+'));

  return [
    {
      loja: 'mercadolivre',
      nome: 'Mercado Livre',
      titulo: 'Todos os resultados para "' + termo + '"',
      preco: null,
      escopo: 'busca',
      url: 'https://lista.mercadolivre.com.br/' +
           termo.trim().replace(/\s+/g, '-') + '?matt_word=jtulho&matt_tool=39266522',
      nota: 'lista completa filtrada'
    },
    {
      loja: 'shopee',
      nome: 'Shopee',
      titulo: 'Todos os resultados para "' + termo + '"',
      preco: null,
      escopo: 'busca',
      url: 'https://shopee.com.br/search?keyword=' + encPlus +
           '&utm_source=an_18357560194&utm_medium=affiliates&utm_content=precinmix',
      nota: 'lista completa filtrada'
    }
  ];
}

function json(dados, status = 200, headers = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      ...headers
    }
  });
}
