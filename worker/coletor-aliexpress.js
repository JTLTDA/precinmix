// ============================================================
//  PrecinMix — coletor AliExpress (sem API)
//  A página de busca do AliExpress traz os produtos em JSON
//  embutido. Extraímos título, preço, imagem e id de lá.
//  Roda no Cloudflare Worker: /api/buscar?q=termo
//  Se algo quebrar, o site cai no fallback e não fica sem resposta.
// ============================================================

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Busca produtos no AliExpress e devolve ofertas comparáveis.
 * @param {string} termo
 * @param {{sk:string, affPlatform:string, terminalId:string}} chaves
 * @returns {Promise<Array>}
 */
async function buscarAliExpress(termo, chaves = {}) {
  const slug = termo.trim().toLowerCase()
    .replace(/[^\wÀ-ÿ\s-]/g, '')
    .replace(/\s+/g, '-');

  const url = 'https://pt.aliexpress.com/w/wholesale-' +
    encodeURIComponent(slug) + '.html';

  const r = await fetch(url, {
    headers: {
      'user-agent': UA,
      'accept': 'text/html,application/xhtml+xml',
      'accept-language': 'pt-BR,pt;q=0.9'
    },
    cf: { cacheTtl: 900 }      // cache 15 min: economiza e acelera
  });
  if (!r.ok) throw new Error('aliexpress ' + r.status);

  const html = await r.text();
  return extrairProdutos(html, chaves);
}

/** Extrai os cartões de produto do JSON embutido na página. */
function extrairProdutos(html, chaves) {
  const re = new RegExp(
    '"productId":"(\\d+)","lunchTime":"[^"]*",' +
    '"image":\\{"imgUrl":"([^"]+)"' +
    '.*?"displayTitle":"((?:[^"\\\\]|\\\\.)*)"' +
    '.*?"minPrice":([\\d.]+),"formattedPrice":"([^"]+)"',
    'g'
  );

  const vistos = new Set();
  const out = [];

  let m;
  while ((m = re.exec(html)) !== null) {
    const [, id, img, tituloBruto, precoBruto, precoFmt] = m;
    if (vistos.has(id)) continue;
    vistos.add(id);

    const preco = parseFloat(precoBruto);
    if (!isFinite(preco) || preco <= 0) continue;

    out.push({
      loja: 'aliexpress',
      nome: 'AliExpress',
      produtoId: id,
      titulo: decodificar(tituloBruto).slice(0, 140),
      preco: preco,
      precoTexto: precoFmt,
      moeda: 'BRL',
      imagem: img.startsWith('//') ? 'https:' + img : img,
      url: linkProduto(id, chaves)
    });

    if (out.length >= 40) break;
  }

  return out;
}

/** Monta o link de afiliado do produto com a chave pública. */
function linkProduto(id, chaves = {}) {
  const p = new URLSearchParams();
  if (chaves.sk) p.set('sk', chaves.sk);
  if (chaves.affPlatform) p.set('aff_platform', chaves.affPlatform);
  if (chaves.terminalId) p.set('terminal_id', chaves.terminalId);
  return 'https://pt.aliexpress.com/item/' + id + '.html?' + p.toString();
}

/** Desescapa \uXXXX e entidades HTML básicas. */
function decodificar(s) {
  if (!s) return '';
  try {
    return JSON.parse('"' + s.replace(/"/g, '\\"') + '"')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  } catch {
    return s.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) =>
      String.fromCharCode(parseInt(h, 16)));
  }
}

export { buscarAliExpress, extrairProdutos, linkProduto };
