// ============================================================
//  PrecinMix — motor de links de afiliado
//  Gera o link afiliado na hora, no navegador do visitante.
//  SEGREDOS (Shopee Secret, AliExpress Secret) NUNCA ficam aqui:
//  eles vivem como secret no Cloudflare Worker.
// ============================================================

// --- Códigos públicos (aparecem em todo link afiliado, não são senha) ---
const AFILIADOS = {
  mercadolivre: {
    nome: 'Mercado Livre',
    matt_word: 'jtulho',
    matt_tool: '39266522'
  },
  amazon: {
    nome: 'Amazon',
    tag: null          // <-- preencher quando você mandar o Store ID / Tag
  },
  shopee: {
    nome: 'Shopee',
    ativo: false       // <-- precisa de App ID + Secret (via servidor)
  },
  aliexpress: {
    nome: 'AliExpress',
    ativo: false       // <-- precisa de App Key + Secret (via servidor)
  }
};

/**
 * Recebe a URL do produto na loja e devolve a mesma URL com a afiliação.
 * @param {string} loja  "mercadolivre" | "amazon" | "shopee" | "aliexpress"
 * @param {string} url   URL do produto, sem parâmetros de afiliado
 * @returns {string}     URL com o link de afiliado, ou null se a loja ainda não está ligada
 */
function gerarLinkAfiliado(loja, url) {
  if (!url || typeof url !== 'string') return null;

  let u;
  try { u = new URL(url, location.href); } catch (e) { return null; }

  const cfg = AFILIADOS[loja];
  if (!cfg) return null;

  switch (loja) {
    case 'mercadolivre': {
      // Mercado Livre: ?matt_word=<etiqueta>&matt_tool=<numero>
      // Só aceita os domínios oficiais — não afiliamos link espelho/fraudulento.
      if (!/(^|\.)mercadolivre\.com(\.br)?$/.test(u.hostname)) return null;
      u.searchParams.set('matt_word', cfg.matt_word);
      u.searchParams.set('matt_tool', cfg.matt_tool);
      return u.toString();
    }

    case 'amazon': {
      // Amazon: ?tag=<storeid-20>
      if (!/(^|\.)amazon\.com(\.br)?$/.test(u.hostname)) return null;
      if (!cfg.tag) return null;                  // ainda não configurado
      // remove parâmetros de tracking antigos antes de colocar o nosso
      ['tag', 'ref_', 'linkCode', 'linkId', 'camp', 'creative'].forEach(function (k) {
        u.searchParams.delete(k);
      });
      u.searchParams.set('tag', cfg.tag);
      return u.toString();
    }

    case 'shopee':
    case 'aliexpress': {
      // Essas duas exigem assinatura com SECRET no servidor.
      // O caminho é: /api/link?loja=shopee&url=...  (Cloudflare Worker)
      if (!cfg.ativo) return null;
      return '/api/link?loja=' + encodeURIComponent(loja) +
             '&url=' + encodeURIComponent(u.toString());
    }
  }
  return null;
}

/**
 * Detecta a loja a partir de uma URL.
 */
function detectarLoja(url) {
  try {
    const h = new URL(url, location.href).hostname;
    if (/mercadolivre\.com/.test(h)) return 'mercadolivre';
    if (/amazon\./.test(h))          return 'amazon';
    if (/shopee\.com/.test(h))       return 'shopee';
    if (/aliexpress\./.test(h))      return 'aliexpress';
  } catch (e) {}
  return null;
}

/**
 * Abre a oferta: usa o link de afiliado quando existe,
 * e cai no link direto da loja quando a loja ainda não está ligada.
 * Sempre abre com rel="noopener" para segurança.
 */
function abrirOferta(loja, url) {
  const destino = gerarLinkAfiliado(loja, url) || url;
  window.open(destino, '_blank', 'noopener');
  return destino;
}

// expõe para o resto da página
window.PrecinMix = { AFILIADOS, gerarLinkAfiliado, detectarLoja, abrirOferta };
