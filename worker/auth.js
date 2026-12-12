// ============================================================
//  PrecinMix — login opcional (Cloudflare KV)
//  Usuário + senha (mínimo 4 caracteres). E-mail é opcional e
//  serve só para recuperar a senha.
//
//  Segurança:
//   - a senha NUNCA é guardada: SHA-256 + salt aleatório
//   - sessão: token aleatório de 32 bytes em cookie HttpOnly
//   - cada usuário só lê os próprios dados (chave por id)
// ============================================================

const DIAS_SESSAO = 30;
const MAX_FAV = 200;
const MAX_BUSCAS = 50;

/* ---------------- criptografia ---------------- */

async function hashSenha(senha, saltHex) {
  const salt = saltHex || hexAleatorio(16);
  const dados = new TextEncoder().encode(salt + '|' + senha + '|precinmix');
  const buf = await crypto.subtle.digest('SHA-256', dados);
  return salt + ':' + paraHex(new Uint8Array(buf));
}

async function conferirSenha(senha, guardado) {
  const salt = String(guardado || '').split(':')[0];
  const tentativa = await hashSenha(senha, salt);
  return tempoIgual(tentativa, String(guardado || ''));
}

function tempoIgual(a, b) {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

function hexAleatorio(bytes) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return paraHex(a);
}

function paraHex(arr) {
  return [...arr].map(b => b.toString(16).padStart(2, '0')).join('');
}

/* ---------------- validação ---------------- */

function normalizarUsuario(u) {
  return String(u || '').trim().toLowerCase();
}

function usuarioValido(u) {
  return /^[a-z0-9._-]{3,24}$/.test(u);
}

function lerCookie(req, nome) {
  const c = req.headers.get('cookie') || '';
  const m = c.match(new RegExp('(?:^|; )' + nome + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : null;
}

function cookieSessao(token, maxAge) {
  return 'pm_sess=' + encodeURIComponent(token) +
    '; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=' + maxAge;
}

/* ---------------- chaves do KV ---------------- */

const K = {
  usuario: u => 'usuario:' + u,          // -> { id, senha, email, criado }
  idUsuario: u => 'iduser:' + u,         // usuario -> id
  sessao: t => 'sessao:' + t,            // -> { usuarioId, expira }
  perfil: id => 'perfil:' + id,          // -> { usuario, email, criado }
  favoritos: id => 'fav:' + id,          // -> array
  buscas: id => 'busca:' + id            // -> array
};

/* ---------------- rotas ---------------- */

export async function registrar(req, env) {
  const body = await lerJson(req);
  const usuario = normalizarUsuario(body.usuario);
  const senha = String(body.senha || '');
  const email = String(body.email || '').trim().toLowerCase();

  if (!usuarioValido(usuario)) {
    return erro('Usuário precisa ter de 3 a 24 caracteres (letras, números, . _ -)');
  }
  if (senha.length < 4) {
    return erro('A senha precisa ter no mínimo 4 caracteres');
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return erro('E-mail inválido');
  }

  if (await env.PRECINMIX_KV.get(K.usuario(usuario))) {
    return erro('Este usuário já existe');
  }

  // e-mail é único (só quando informado)
  if (email) {
    const dono = await env.PRECINMIX_KV.get('email:' + email);
    if (dono) return erro('Este e-mail já está em uso');
  }

  const id = hexAleatorio(8);
  const agora = new Date().toISOString();

  await env.PRECINMIX_KV.put(K.usuario(usuario), JSON.stringify({
    id, senha: await hashSenha(senha), email: email || null, criado: agora
  }));
  await env.PRECINMIX_KV.put(K.perfil(id), JSON.stringify({
    usuario, email: email || null, criado: agora
  }));
  if (email) await env.PRECINMIX_KV.put('email:' + email, usuario);

  const token = await criarSessao(env, id, usuario);
  return json({ ok: true, usuario: { nome: usuario, email: email || null } }, 200,
    { 'set-cookie': cookieSessao(token, DIAS_SESSAO * 86400) });
}

export async function entrar(req, env) {
  const body = await lerJson(req);
  const usuario = normalizarUsuario(body.usuario);
  const senha = String(body.senha || '');

  const reg = await env.PRECINMIX_KV.get(K.usuario(usuario));
  if (!reg) return erro('Usuário ou senha incorretos', 401);

  const dados = JSON.parse(reg);
  if (!(await conferirSenha(senha, dados.senha))) {
    return erro('Usuário ou senha incorretos', 401);
  }

  const token = await criarSessao(env, dados.id, usuario);
  return json({ ok: true, usuario: { nome: usuario, email: dados.email } }, 200,
    { 'set-cookie': cookieSessao(token, DIAS_SESSAO * 86400) });
}

export async function sair(req, env) {
  const token = lerCookie(req, 'pm_sess');
  if (token) await env.PRECINMIX_KV.delete(K.sessao(token));
  return json({ ok: true }, 200, { 'set-cookie': cookieSessao('', 0) });
}

export async function quemSou(req, env) {
  const u = await usuarioDaSessao(req, env);
  if (!u) return json({ ok: false, usuario: null, favoritos: 0 });
  const favs = await lerLista(env, K.favoritos(u.id));
  return json({
    ok: true,
    usuario: { nome: u.usuario, email: u.email },
    favoritos: favs.length
  });
}

/* ---------------- sessão ---------------- */

async function criarSessao(env, id, usuario) {
  const token = hexAleatorio(32);
  const expira = Date.now() + DIAS_SESSAO * 86400000;
  await env.PRECINMIX_KV.put(
    K.sessao(token),
    JSON.stringify({ usuarioId: id, usuario, expira }),
    { expirationTtl: DIAS_SESSAO * 86400 }
  );
  return token;
}

export async function usuarioDaSessao(req, env) {
  const token = lerCookie(req, 'pm_sess');
  if (!token) return null;

  const bruto = await env.PRECINMIX_KV.get(K.sessao(token));
  if (!bruto) return null;

  const s = JSON.parse(bruto);
  if (!s.expira || s.expira < Date.now()) {
    await env.PRECINMIX_KV.delete(K.sessao(token));
    return null;
  }

  const perfil = await env.PRECINMIX_KV.get(K.perfil(s.usuarioId));
  const p = perfil ? JSON.parse(perfil) : { usuario: s.usuario, email: null };
  return { id: s.usuarioId, usuario: p.usuario, email: p.email };
}

/* ---------------- favoritos ---------------- */

export async function listarFavoritos(req, env) {
  const u = await usuarioDaSessao(req, env);
  if (!u) return erro('Entre na sua conta', 401);
  return json({ ok: true, favoritos: await lerLista(env, K.favoritos(u.id)) });
}

export async function alternarFavorito(req, env) {
  const u = await usuarioDaSessao(req, env);
  if (!u) return erro('Entre na sua conta para favoritar', 401);

  const b = await lerJson(req);
  const loja = String(b.loja || '');
  const produtoId = String(b.produtoId || '');
  if (!loja || !produtoId) return erro('Informe loja e produtoId');

  const lista = await lerLista(env, K.favoritos(u.id));
  const pos = lista.findIndex(f => f.loja === loja && f.produtoId === produtoId);

  if (pos > -1) {
    lista.splice(pos, 1);
    await gravarLista(env, K.favoritos(u.id), lista);
    return json({ ok: true, favoritado: false, total: lista.length });
  }

  lista.unshift({
    loja,
    produtoId,
    titulo: String(b.titulo || '').slice(0, 200),
    preco: b.preco == null ? null : Number(b.preco),
    imagem: String(b.imagem || '').slice(0, 500),
    url: String(b.url || '').slice(0, 800),
    criado: new Date().toISOString()
  });

  await gravarLista(env, K.favoritos(u.id), lista.slice(0, MAX_FAV));
  return json({ ok: true, favoritado: true, total: Math.min(lista.length, MAX_FAV) });
}

/* ---------------- histórico de buscas ---------------- */

export async function listarBuscas(req, env) {
  const u = await usuarioDaSessao(req, env);
  if (!u) return json({ ok: true, buscas: [] });
  return json({ ok: true, buscas: await lerLista(env, K.buscas(u.id)) });
}

export async function salvarBusca(req, env) {
  const u = await usuarioDaSessao(req, env);
  if (!u) return json({ ok: false });

  const b = await lerJson(req);
  const termo = String(b.termo || '').trim().slice(0, 80);
  if (!termo) return erro('Informe o termo');

  const lista = await lerLista(env, K.buscas(u.id));
  // não duplica seguidas
  if (lista[0] && lista[0].termo.toLowerCase() === termo.toLowerCase()) {
    return json({ ok: true, buscas: lista });
  }
  lista.unshift({ termo, criado: new Date().toISOString() });
  const cortada = lista.slice(0, MAX_BUSCAS);
  await gravarLista(env, K.buscas(u.id), cortada);
  return json({ ok: true, buscas: cortada });
}

export async function apagarBusca(req, env) {
  const u = await usuarioDaSessao(req, env);
  if (!u) return erro('Entre na sua conta', 401);
  await env.PRECINMIX_KV.delete(K.buscas(u.id));
  return json({ ok: true, buscas: [] });
}

/* ---------------- utilitários ---------------- */

async function lerLista(env, chave) {
  const bruto = await env.PRECINMIX_KV.get(chave);
  if (!bruto) return [];
  try {
    const v = JSON.parse(bruto);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

async function gravarLista(env, chave, lista) {
  await env.PRECINMIX_KV.put(chave, JSON.stringify(lista));
}

async function lerJson(req) {
  try { return await req.json(); } catch { return {}; }
}

function json(d, status = 200, headers = {}) {
  return new Response(JSON.stringify(d), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers }
  });
}

function erro(msg, status = 400) {
  return json({ ok: false, erro: msg }, status);
}
