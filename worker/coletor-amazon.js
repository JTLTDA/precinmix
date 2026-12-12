// ============================================================
//  PrecinMix — coletor Amazon
//  A página de busca da Amazon traz os produtos no HTML
//  (classe a-offscreen com o preço já formatado).
//  Roda no Cloudflare Worker junto com o coletor AliExpress.
// ============================================================

const UA_AMZ =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const TAG_AMZ = 'precinmix-20';

/**
 * Busca produtos na Amazon e devolve ofertas comparáveis.
 * @param {string} termo
 * @returns {Promise<Array>}
 */
async function buscarAmazon(termo) {
  const url = 'https://www.amazon.com.br/s?k=' +
    encodeURIComponent(termo.trim().replace(/\s+/g, '+'));

  const r = await fetch(url, {
    headers: {
      'user-agent': UA_AMZ,
      'accept': 'text/html,application/xhtml+xml',
      'accept-language': 'pt-BR,pt;q=0.9,en;q=0.8'
    },
    cf: { cacheTtl: 900 }
  });
  if (!r.ok) throw new Error('amazon ' + r.status);

  const html = await r.text();

  // captcha -> desiste sem quebrar a busca
  if (/Digite os caracteres|api-services-support@amazon/.test(html)) {
    throw new Error('amazon captcha');
  }

  return extrair(html);
}

/**
 * Cada cartão da Amazon é um <div data-asin="XXXXXXXXXX" ...>
 * com o título e um <span class="a-offscreen">R$ 1.329,90</span>.
 */
function extrair(html) {
  const blocos = html.split('data-asin="');
  const vistos = new Set();
  const out = [];

  for (let i = 1; i < blocos.length; i++) {
    const bloco = blocos[i].slice(0, 12000);        // janela do cartão
    const id = bloco.slice(0, 10);

    if (!/^[A-Z0-9]{10}$/.test(id)) continue;
    if (vistos.has(id)) continue;

    // título
    const t = bloco.match(
      /<h2[^>]*>[\s\S]*?<span[^>]*>([^<]{10,200})<\/span>/
    ) || bloco.match(/aria-label="([^"]{20,200})"/);
    if (!t) continue;
    const titulo = decodificar(t[1]).trim();
    if (titulo.length < 8) continue;

    // preço — pega o primeiro a-offscreen que seja R$
    const precos = [...bloco.matchAll(
      /<span class="a-offscreen">R\$\s*([\d.]+),(\d{2})<\/span>/g
    )];
    if (!precos.length) continue;

    const bruto = precos[0];
    const preco = parseFloat(bruto[1].replace(/\./g, '') + '.' + bruto[2]);
    if (!isFinite(preco) || preco <= 0) continue;

    // imagem
    const img = bloco.match(/<img[^>]+src="(https:\/\/m\.media-amazon\.com[^"]+)"/);

    vistos.add(id);
    out.push({
      loja: 'amazon',
      nome: 'Amazon',
      produtoId: id,
      titulo: titulo.slice(0, 140),
      preco,
      precoTexto: 'R$ ' + bruto[1] + ',' + bruto[2],
      moeda: 'BRL',
      imagem: img ? img[1] : null,
      url: 'https://www.amazon.com.br/dp/' + id + '?tag=' + TAG_AMZ,
      nota: 'Prime · devolução em 30 dias'
    });

    if (out.length >= 40) break;
  }

  return out;
}

function decodificar(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#x2F;/g, '/')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&aacute;/g, 'á').replace(/&eacute;/g, 'é')
    .replace(/&iacute;/g, 'í').replace(/&oacute;/g, 'ó')
    .replace(/&uacute;/g, 'ú').replace(/&atilde;/g, 'ã')
    .replace(/&otilde;/g, 'õ').replace(/&ccedil;/g, 'ç')
    .replace(/&acirc;/g, 'â').replace(/&ecirc;/g, 'ê')
    .replace(/&ocirc;/g, 'ô').replace(/&Aacute;/g, 'Á')
    .replace(/&Eacute;/g, 'É').replace(/&Ccedil;/g, 'Ç');
}

export { buscarAmazon, extrair };
