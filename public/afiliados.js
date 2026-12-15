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
    tag: 'precinmix-20'
  },
  shopee: {
    nome: 'Shopee',
    // Links personalizados gerados no painel da Shopee (Link personalizado -> Obter Link).
    // O link curto s.shopee.com.br ja carrega o ID de afiliado (an_18357560194),
    // o sub_id (precinmix) e a busca original. Nao precisa de API.
    // Chave = termo de busca em minusculas; valor = link curto oficial.
    ativo: true,
    id: 'an_18357560194',
    links: {
      'air fryer':        'https://s.shopee.com.br/3g5xGdDW1r',
      'fone bluetooth':   'https://s.shopee.com.br/2qWqH6Ggii',
      'smartwatch':       'https://s.shopee.com.br/2gDQ4nHK3h',
      'aspirador robo':   'https://s.shopee.com.br/3B9gfiFQ2o',
      'panela de pressao':'https://s.shopee.com.br/30qGTPG3Nn'
    }
  },
  aliexpress: {
    nome: 'AliExpress',
    // Chave publica de afiliado ("sk"), extraida de um link official do Portal de Afiliados.
    // Nao e senha: ela aparece em todo link de afiliado, como o matt_word do Mercado Livre.
    // Testado: o AliExpress aceita o sk em QUALQUER produto (HTTP 200). Nao precisa de API.
    ativo: true,
    sk: '_c4CZQEWd',
    aff_platform: 'portals-billboard-hd',
    terminal_id: '7a15b050487243adb253f83d26697d1f',
    // Produtos que voce destacou (link direto com rastreamento completo)
    produtos: {
      'gamesir g7 pro': 'https://s.click.aliexpress.com/e/_c4CZQEWd'
    }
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

    case 'shopee': {
      // Shopee sem API: usa os links personalizados do painel.
      // 1) Se a busca bate exatamente com um termo conhecido -> link curto oficial.
      // 2) Senão, devolve a URL com o ID de afiliado + sub_id (melhor esforço).
      if (!/(^|\.)shopee\.com(\.br)?$/.test(u.hostname)) return null;

      var termo = (u.searchParams.get('keyword') || '').trim().toLowerCase()
                    .replace(/\+/g, ' ')
                    .replace(/\s+/g, ' ');

      if (cfg.links && termo) {
        // acha o link conhecido (match exato)
        var chave = Object.keys(cfg.links).filter(function (k) { return k === termo; })[0];
        if (!chave) {
          // tenta match parcial: "air fryer 5l" -> "air fryer"
          chave = Object.keys(cfg.links).filter(function (k) {
            return termo.indexOf(k) === 0 || k.indexOf(termo) === 0;
          })[0];
        }
        if (chave) return cfg.links[chave];
      }

      // fallback: mesma URL com a marcação de afiliado REAL da Shopee.
      // mmp_pid é o identificador que a Shopee lê para pagar comissão.
      // (utm_source sozinho NÃO paga — é só rótulo de marketing.)
      u.searchParams.set('mmp_pid', cfg.id);
      u.searchParams.set('utm_source', cfg.id);
      u.searchParams.set('utm_medium', 'affiliates');
      u.searchParams.set('utm_content', 'precinmix');
      return u.toString();
    }

    case 'aliexpress': {
      // AliExpress sem API: acrescenta o "sk" (chave publica do Portal de Afiliados)
      // + aff_platform + terminal_id. Testado em produto real: HTTP 200, rastreia.
      if (!/(^|\.)aliexpress\.com$/.test(u.hostname)) return null;

      // 1) produto destacado -> link direto oficial (rastreamento completo)
      if (cfg.produtos) {
        var termoP = (u.searchParams.get('keyword') || '').toLowerCase();
        var chaveP = Object.keys(cfg.produtos).filter(function (k) {
          return termoP && (termoP.indexOf(k) > -1 || k.indexOf(termoP) > -1);
        })[0];
        if (chaveP) return cfg.produtos[chaveP];
      }

      // 2) qualquer produto/pagina -> acrescenta a chave
      u.searchParams.set('sk', cfg.sk);
      u.searchParams.set('aff_platform', cfg.aff_platform);
      if (cfg.terminal_id) u.searchParams.set('terminal_id', cfg.terminal_id);
      return u.toString();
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

/**
 * CONVERSOR DE LINK: recebe QUALQUER link de produto da loja
 * (o link que a pessoa copia da barra do navegador) e devolve
 * o mesmo link com a marcação de afiliado.
 *
 * Regras por loja:
 *  Mercado Livre -> ?matt_word=jtulho&matt_tool=39266522
 *  Amazon        -> ?tag=precinmix-20
 *  AliExpress    -> ?sk=...&aff_platform=...&terminal_id=...
 *  Shopee        -> ?mmp_pid=an_18357560194&utm_source=...&utm_content=precinmix
 *                   (mmp_pid é o identificador que a Shopee usa para pagar)
 *
 * @param {string} linkBruto  link copiado pelo usuário
 * @returns {{ok:boolean, loja:string, destino:string, motivo:string}}
 */
function converterLink(linkBruto) {
  const resposta = { ok: false, loja: '', destino: '', motivo: '' };

  if (!linkBruto || typeof linkBruto !== 'string') {
    resposta.motivo = 'Cole um link primeiro.';
    return resposta;
  }

  let txt = linkBruto.trim();

  // aceita link sem https:// (a pessoa cola "shopee.com.br/...")
  if (!/^https?:\/\//i.test(txt)) txt = 'https://' + txt;

  let u;
  try { u = new URL(txt); } catch (e) {
    resposta.motivo = 'Esse link não parece válido.';
    return resposta;
  }

  const loja = detectarLoja(u.toString());
  if (!loja) {
    resposta.motivo =
      'Só consigo converter Mercado Livre, Shopee, Amazon e AliExpress.';
    return resposta;
  }

  const cfg = AFILIADOS[loja];

  // links curtos da Shopee (s.shopee.com.br/xxxx) já SÃO de afiliado:
  // não dá para "desmontar" o código, então devolvemos como está.
  if (loja === 'shopee' && /(^|\.)s\.shopee\.com\.br$/.test(u.hostname)) {
    resposta.ok = true;
    resposta.loja = 'shopee';
    resposta.destino = u.toString();
    resposta.motivo = 'Este já é um link curto de afiliado da Shopee. Pode usar como está.';
    return resposta;
  }

  const destino = gerarLinkAfiliado(loja, u.toString());

  if (!destino) {
    resposta.motivo = 'Não consegui montar o link de afiliado desta loja.';
    return resposta;
  }

  resposta.ok = true;
  resposta.loja = loja;
  resposta.destino = destino;
  resposta.motivo =
    loja === 'shopee'
      ? 'Link marcado com mmp_pid. Confirme no painel da Shopee na primeira venda.'
      : 'Link de afiliado gerado.';
  return resposta;
}

// expõe para o resto da página
window.PrecinMix = { AFILIADOS, gerarLinkAfiliado, detectarLoja, abrirOferta, converterLink };
