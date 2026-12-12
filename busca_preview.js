// ============================================================
//  PrecinMix — motor de busca
//  1) Consulta /api/buscar (Cloudflare Worker) e traz produto real
//     com preço, foto e link de afiliado.
//  2) Se a API falhar, cai no fallback: 1 link por loja já
//     filtrado com o termo pesquisado.
// ============================================================

/**
 * Busca ofertas e devolve { ofertas, menor, comPreco, ms }.
 * @param {string} termo
 */
async function buscarOfertas(termo) {
  const t = (termo || '').trim();
  if (!t) return { ofertas: [], menor: null, comPreco: 0, ms: 0 };

  const t0 = Date.now();

  try {
    const r = await fetch('https://precinmix.jtltda-dev.workers.dev/api/buscar?q=' + encodeURIComponent(t), {
      headers: { accept: 'application/json' }
    });
    if (r.ok) {
      const d = await r.json();
      if (Array.isArray(d.ofertas) && d.ofertas.length) {
        return {
          ofertas: d.ofertas,
          menor: d.menor || null,
          comPreco: d.comPreco || 0,
          ms: d.gastoMs || Date.now() - t0
        };
      }
    }
  } catch (e) { /* segue para o fallback */ }

  const ofertas = ofertasLocais(t);
  const comPreco = ofertas.filter(o => o.preco != null);
  return {
    ofertas,
    menor: comPreco.length ? comPreco[0] : null,
    comPreco: comPreco.length,
    ms: Date.now() - t0
  };
}

/**
 * Fallback sem servidor: 1 link por loja, já filtrado pelo termo.
 * Nunca abre um produto fixo — sempre a listagem da busca.
 */
function ofertasLocais(termo) {
  const enc = encodeURIComponent(termo);
  const encPlus = encodeURIComponent(termo.replace(/\s+/g, '+'));
  const cfg = (window.PrecinMix && window.PrecinMix.AFILIADOS) || {};
  const out = [];

  if (cfg.mercadolivre) {
    out.push({
      loja: 'mercadolivre', nome: 'Mercado Livre', preco: null,
      titulo: 'Todos os resultados para "' + termo + '"',
      url: 'https://lista.mercadolivre.com.br/' +
           termo.trim().replace(/\s+/g, '-') +
           '?matt_word=' + cfg.mercadolivre.matt_word +
           '&matt_tool=' + cfg.mercadolivre.matt_tool,
      nota: 'lista completa filtrada'
    });
  }

  if (cfg.shopee) {
    const curto = linkShopeeConhecido(termo);
    out.push({
      loja: 'shopee', nome: 'Shopee', preco: null,
      titulo: curto ? 'Seleção Shopee: ' + termo : 'Resultados para "' + termo + '"',
      url: curto || ('https://shopee.com.br/search?keyword=' + encPlus +
           '&utm_source=an_18357560194&utm_medium=affiliates&utm_content=precinmix'),
      nota: curto ? 'link oficial' : 'lista completa filtrada'
    });
  }

  if (cfg.amazon) {
    out.push({
      loja: 'amazon', nome: 'Amazon', preco: null,
      titulo: 'Resultados para "' + termo + '"',
      url: 'https://www.amazon.com.br/s?k=' + encPlus + '&tag=' + cfg.amazon.tag,
      nota: 'lista completa filtrada'
    });
  }

  if (cfg.aliexpress) {
    out.push({
      loja: 'aliexpress', nome: 'AliExpress', preco: null,
      titulo: 'Resultados para "' + termo + '"',
      url: 'https://pt.aliexpress.com/w/wholesale-' +
           termo.trim().replace(/\s+/g, '-') + '.html' +
           '?sk=' + cfg.aliexpress.sk +
           '&aff_platform=' + cfg.aliexpress.aff_platform,
      nota: 'lista completa filtrada'
    });
  }

  return out;
}

/** Reaproveita um link personalizado da Shopee quando o termo bate. */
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

/** Formata 655.72 -> "R$ 655,72" */
function precoBR(n) {
  if (n == null || !isFinite(n)) return '';
  return 'R$ ' + n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

window.BuscaPrecinMix = { buscarOfertas, ofertasLocais, precoBR, linkShopeeConhecido };
