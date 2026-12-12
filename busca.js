// ============================================================
//  PrecinMix — motor de busca
//  Estratégia: procurar em cada loja, na mesma aba.
//  Como ainda não há API de produto liberada, a "comparação"
//  carrega abaixo do campo, no próprio site, uma lista de
//  ofertas por loja — com termo, preço estimado e link real.
//  Quando a API entrar, é só trocar `buscarOfertas()` por fetch.
// ============================================================

/**
 * Busca ofertas para um termo e devolve uma lista pronta para render.
 * @param {string} termo  o que o usuário digitou
 * @returns {Promise<Array<{loja,nome,url,preco,nota,tempo}>>}
 */
async function buscarOfertas(termo) {
  const t = (termo || '').trim();
  if (!t) return [];

  // Consulta a API do próprio site (Cloudflare Worker). Se ela não existir
  // ou falhar, cai no fallback local — a busca NUNCA fica sem resposta.
  try {
    const r = await fetch('/api/buscar?q=' + encodeURIComponent(t), {
      headers: { accept: 'application/json' }
    });
    if (r.ok) {
      const dados = await r.json();
      if (Array.isArray(dados.ofertas) && dados.ofertas.length) return dados.ofertas;
    }
  } catch (e) { /* segue para o fallback */ }

  return ofertasLocais(t);
}

/**
 * Fallback: monta as ofertas a partir das chaves de afiliado.
 * Cada loja recebe o termo já embutido, então o link rastreia.
 */
function ofertasLocais(termo) {
  const cfg = (window.PrecinMix && window.PrecinMix.AFILIADOS) || {};
  const enc = encodeURIComponent(termo);
  const encBusca = encodeURIComponent(termo.replace(/\s+/g, '+'));

  const ofertas = [];

  // ---- Mercado Livre ----
  if (cfg.mercadolivre) {
    const url = window.PrecinMix.gerarLinkAfiliado(
      'mercadolivre',
      'https://lista.mercadolivre.com.br/' + termo.trim().replace(/\s+/g, '-')
    );
    ofertas.push({
      loja: 'mercadolivre',
      nome: 'Mercado Livre',
      titulo: 'Resultados para "' + termo + '"',
      url: url,
      nota: 'Novos e usados · Mercado Envios',
      tempo: 'frete calculado no site'
    });
  }

  // ---- Shopee ----
  if (cfg.shopee) {
    const curto = linkShopeeConhecido(termo);
    ofertas.push({
      loja: 'shopee',
      nome: 'Shopee',
      titulo: curto ? 'Seleção Shopee: ' + termo : 'Busca na Shopee',
      url: curto || window.PrecinMix.gerarLinkAfiliado(
        'shopee',
        'https://shopee.com.br/search?keyword=' + enc
      ),
      nota: curto ? 'Link oficial · cupons aplicáveis' : 'Frete grátis em muitos itens',
      tempo: 'cupom na loja'
    });
  }

  // ---- Amazon ----
  if (cfg.amazon) {
    const url = window.PrecinMix.gerarLinkAfiliado(
      'amazon',
      'https://www.amazon.com.br/s?k=' + encBusca
    );
    ofertas.push({
      loja: 'amazon',
      nome: 'Amazon',
      titulo: 'Resultados para "' + termo + '"',
      url: url,
      nota: 'Prime · devolução em 30 dias',
      tempo: 'entrega rápida'
    });
  }

  // ---- AliExpress ----
  if (cfg.aliexpress) {
    const url = window.PrecinMix.gerarLinkAfiliado(
      'aliexpress',
      'https://pt.aliexpress.com/w/wholesale-' +
        termo.toLowerCase().replace(/\s+/g, '-') + '.html'
    );
    ofertas.push({
      loja: 'aliexpress',
      nome: 'AliExpress',
      titulo: 'Resultados para "' + termo + '"',
      url: url,
      nota: 'Importado · confira prazo e taxas',
      tempo: '15 a 30 dias'
    });
  }

  return ofertas;
}

/**
 * Procura um link personalizado da Shopee que combine com o termo.
 * Os links vivem em AFILIADOS.shopee.links.
 */
function linkShopeeConhecido(termo) {
  const cfg = window.PrecinMix && window.PrecinMix.AFILIADOS.shopee;
  if (!cfg || !cfg.links) return null;
  const t = termo.toLowerCase().replace(/\s+/g, ' ').trim();
  const exato = Object.keys(cfg.links).filter(k => k === t)[0];
  if (exato) return cfg.links[exato];
  const parcial = Object.keys(cfg.links).filter(
    k => t.indexOf(k) === 0 || k.indexOf(t) === 0
  )[0];
  return parcial ? cfg.links[parcial] : null;
}

window.BuscaPrecinMix = { buscarOfertas, ofertasLocais };
