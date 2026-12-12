// ============================================================
//  PrecinMix — motor de busca
//  Traz produtos reais com preço (AliExpress + Amazon) e, para
//  as lojas que bloqueiam leitura, atalhos para a listagem já
//  filtrada com o termo pesquisado.
// ============================================================

const API = 'https://precinmix.jtltda-dev.workers.dev/api/buscar';

/**
 * @param {string} termo
 * @param {string} loja  '' | 'todas' | 'mercadolivre' | 'shopee' | 'amazon' | 'aliexpress'
 */
async function buscarOfertas(termo, loja) {
  const t = (termo || '').trim();
  if (!t) return { ofertas: [], menor: null, comPreco: 0, ms: 0, porLoja: {} };

  const t0 = Date.now();
  const qs = '?q=' + encodeURIComponent(t) +
             (loja && loja !== 'todas' ? '&loja=' + encodeURIComponent(loja) : '');

  try {
    const r = await fetch(API + qs, { headers: { accept: 'application/json' } });
    if (r.ok) {
      const d = await r.json();
      if (Array.isArray(d.ofertas) && d.ofertas.length) {
        return {
          ofertas: d.ofertas,
          menor: d.menor || null,
          comPreco: d.comPreco || 0,
          porLoja: d.porLoja || {},
          ms: d.gastoMs || Date.now() - t0
        };
      }
    }
  } catch (e) { /* segue para o fallback */ }

  const ofertas = ofertasLocais(t, loja);
  const comPreco = ofertas.filter(o => o.preco != null);
  return {
    ofertas,
    menor: comPreco.length ? comPreco[0] : null,
    comPreco: comPreco.length,
    porLoja: {},
    ms: Date.now() - t0
  };
}

/**
 * Fallback sem servidor: um atalho por loja, já com o termo.
 * NUNCA aponta para um produto fixo — sempre a busca da loja.
 */
function ofertasLocais(termo, loja) {
  const encPlus = encodeURIComponent(termo.replace(/\s+/g, '+'));
  const cfg = (window.PrecinMix && window.PrecinMix.AFILIADOS) || {};
  const out = [];
  const quer = l => !loja || loja === 'todas' || loja === l;

  if (quer('mercadolivre') && cfg.mercadolivre) {
    out.push({
      loja: 'mercadolivre', nome: 'Mercado Livre', preco: null, escopo: 'busca',
      titulo: 'Todos os resultados para "' + termo + '"',
      url: 'https://lista.mercadolivre.com.br/' +
           termo.trim().replace(/\s+/g, '-') +
           '?matt_word=' + cfg.mercadolivre.matt_word +
           '&matt_tool=' + cfg.mercadolivre.matt_tool,
      nota: 'lista completa filtrada'
    });
  }

  if (quer('shopee') && cfg.shopee) {
    out.push({
      loja: 'shopee', nome: 'Shopee', preco: null, escopo: 'busca',
      titulo: 'Todos os resultados para "' + termo + '"',
      url: 'https://shopee.com.br/search?keyword=' + encPlus +
           '&utm_source=an_18357560194&utm_media=affiliates&utm_content=precinmix',
      nota: 'lista completa filtrada'
    });
  }

  if (quer('amazon') && cfg.amazon) {
    out.push({
      loja: 'amazon', nome: 'Amazon', preco: null, escopo: 'busca',
      titulo: 'Todos os resultados para "' + termo + '"',
      url: 'https://www.amazon.com.br/s?k=' + encPlus + '&tag=' + cfg.amazon.tag,
      nota: 'lista completa filtrada'
    });
  }

  if (quer('aliexpress') && cfg.aliexpress) {
    out.push({
      loja: 'aliexpress', nome: 'AliExpress', preco: null, escopo: 'busca',
      titulo: 'Todos os resultados para "' + termo + '"',
      url: 'https://pt.aliexpress.com/w/wholesale-' +
           termo.trim().replace(/\s+/g, '-') + '.html' +
           '?sk=' + cfg.aliexpress.sk,
      nota: 'lista completa filtrada'
    });
  }

  return out;
}

/**
 * Monta o atalho "ver todos os resultados" de uma loja, com o termo.
 * Usado no botão de cada coluna do filtro.
 */
function linkBuscaLoja(loja, termo) {
  const cfg = (window.PrecinMix && window.PrecinMix.AFILIADOS) || {};
  const encPlus = encodeURIComponent(termo.replace(/\s+/g, '+'));
  const enc = encodeURIComponent(termo);

  switch (loja) {
    case 'mercadolivre':
      return 'https://lista.mercadolivre.com.br/' +
        termo.trim().replace(/\s+/g, '-') +
        (cfg.mercadolivre ? '?matt_word=' + cfg.mercadolivre.matt_word +
          '&matt_tool=' + cfg.mercadolivre.matt_tool : '');
    case 'shopee':
      return 'https://shopee.com.br/search?keyword=' + (encPlus || enc) +
        '&utm_source=an_18357560194&utm_medium=affiliates&utm_content=precinmix';
    case 'amazon':
      return 'https://www.amazon.com.br/s?k=' + encPlus +
        (cfg.amazon ? '&tag=' + cfg.amazon.tag : '');
    case 'aliexpress':
      return 'https://pt.aliexpress.com/w/wholesale-' +
        termo.trim().replace(/\s+/g, '-') + '.html' +
        (cfg.aliexpress ? '?sk=' + cfg.aliexpress.sk : '');
    default:
      return '#';
  }
}

/** Formata 655.72 -> "R$ 655,72" */
function precoBR(n) {
  if (n == null || !isFinite(n)) return '';
  return 'R$ ' + n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

const LOJAS = [
  { id: 'todas',        nome: 'Comparar todas' },
  { id: 'mercadolivre', nome: 'Mercado Livre' },
  { id: 'shopee',       nome: 'Shopee' },
  { id: 'amazon',       nome: 'Amazon' },
  { id: 'aliexpress',   nome: 'AliExpress' }
];

window.BuscaPrecinMix = { buscarOfertas, ofertasLocais, linkBuscaLoja, precoBR, LOJAS };
