// ============================================================
//  PrecinMix — Cloudflare Worker
//  Serve o site estático (./public) e a API de busca.
//
//  GET /api/buscar?q=termo
//    -> { termo, total, menor, ofertas: [...], gastoMs }
//
//  As ofertas vêm com preço real, foto e link de afiliado.
//  A chave "sk" do AliExpress é pública (aparece em todo link),
//  por isso pode ficar aqui sem problema. Segredos de verdade
//  (Shopee Secret) iriam em `wrangler secret put`, nunca neste arquivo.
// ============================================================

import { buscarAliExpress } from './coletor-aliexpress.js';

// ---- chaves públicas de afiliado (não são senha) ----
const CHAVES = {
  aliexpress: {
    sk: '_c4CZQEWd',
    affPlatform: 'portals-billboard-hd',
    terminalId: '7a15b050487243adb253f83d26697d1f'
  }
};

const LIMITE = 12;          // ofertas que o site mostra

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/buscar') {
      return buscar(url);
    }

    // tudo o mais: arquivos estáticos de ./public
    return env.ASSETS.fetch(request);
  }
};

async function buscar(url) {
  const termo = (url.searchParams.get('q') || '').trim();

  if (!termo) {
    return json({ erro: 'informe ?q=termo' }, 400);
  }
  if (termo.length > 80) {
    return json({ erro: 'termo muito longo' }, 400);
  }

  const t0 = Date.now();
  const ofertas = [];

  // ---- AliExpress: único com preço real hoje ----
  try {
    const achados = await buscarAliExpress(termo, CHAVES.aliexpress);
    ofertas.push(...filtrarRelevantes(achados, termo));
  } catch (e) {
    // não derruba a busca: a Shopee/ML/Amazon entram como redirecionamento
  }

  // ---- as outras 4 lojas entram como redirecionamento ----
  // (sem preço; o site completa com os links de afiliado)
  ofertas.push(...lojasRedirecionamento(termo));

  // ordena: menor preço primeiro, quem não tem preço vai para o fim
  ofertas.sort((a, b) => {
    const pa = a.preco == null ? Infinity : a.preco;
    const pb = b.preco == null ? Infinity : b.preco;
    return pa - pb;
  });

  const comPreco = ofertas.filter(o => o.preco != null);
  const menor = comPreco.length ? comPreco[0] : null;

  return json({
    termo,
    total: ofertas.length,
    comPreco: comPreco.length,
    menor: menor ? { loja: menor.nome, preco: menor.preco, titulo: menor.titulo } : null,
    ofertas: ofertas.slice(0, LIMITE + 4),
    gastoMs: Date.now() - t0
  }, 200, {
    // o navegador pode reaproveitar por 5 min
    'cache-control': 'public, max-age=300'
  });
}

/**
 * O AliExpress às vezes ignora o termo e devolve "recomendados" (lixo).
 * Ficamos só com o que realmente cita as palavras pesquisadas.
 * Se nada citar, devolvemos vazio — melhor nada que preço errado.
 */
function filtrarRelevantes(ofertas, termo) {
  const STOP = new Set(['de', 'da', 'do', 'com', 'para', 'e', 'a', 'o', 'em']);
  const palavras = termo.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')   // tira acento
    .split(/[^a-z0-9]+/)
    .filter(p => p.length >= 2 && !STOP.has(p));

  if (!palavras.length) return [];   // termo sem palavras úteis: não arrisca

  return ofertas.filter(o => {
    const titulo = o.titulo.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    // exige pelo menos metade das palavras (nunca menos de 1)
    const minimo = Math.max(1, Math.ceil(palavras.length / 2));
    const bateu = palavras.filter(p => titulo.indexOf(p) > -1).length;
    return bateu >= minimo;
  });
}

/**
 * As lojas sem API entram como "ver na busca" — o cliente cai
 * na listagem já com o filtro pesquisado, não num produto fixo.
 */
function lojasRedirecionamento(termo) {
  const enc = encodeURIComponent(termo);
  const encPlus = encodeURIComponent(termo.replace(/\s+/g, '+'));

  return [
    {
      loja: 'mercadolivre',
      nome: 'Mercado Livre',
      titulo: 'Todos os resultados para "' + termo + '"',
      preco: null,
      url: 'https://lista.mercadolivre.com.br/' +
           termo.trim().replace(/\s+/g, '-') +
           '?matt_word=jtulho&matt_tool=39266522',
      nota: 'lista completa filtrada'
    },
    {
      loja: 'shopee',
      nome: 'Shopee',
      titulo: 'Resultados para "' + termo + '"',
      preco: null,
      url: 'https://shopee.com.br/search?keyword=' + encPlus +
           '&utm_source=an_18357560194&utm_medium=affiliates&utm_content=precinmix',
      nota: 'lista completa filtrada'
    },
    {
      loja: 'amazon',
      nome: 'Amazon',
      titulo: 'Resultados para "' + termo + '"',
      preco: null,
      url: 'https://www.amazon.com.br/s?k=' + encPlus + '&tag=precinmix-20',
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
