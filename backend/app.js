const { createReadStream, statSync } = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { createDatabase } = require('./db');
const { createCatalog } = require('./catalog');
const { createAccounts, fail } = require('./account');
const { setLine, updateCart } = require('./cart');
const { createPayments } = require('./payment');

const frontend = path.join(__dirname, 'dist');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

function sessionView(user) {
  return {
    user: user ? { name: user.name, email: user.email } : null,
    cart: user?.cart ?? [],
    favorites: user?.favorites ?? [],
  };
}

function json(res, status, info) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(info));
}

async function readBody(req, limit) {
  if (Number(req.headers['content-length']) > limit) fail(413, 'Request body is too large.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) {
      req.resume();
      fail(413, 'Request body is too large.');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function sendFrontend(req, res, pathname) {
  if (!['GET', 'HEAD'].includes(req.method)) return json(res, 405, { message: 'Method not allowed.' });
  const candidate = /^\/(?:assets|images)\/[a-zA-Z0-9_.-]+$/.test(pathname) ? pathname.slice(1) : 'index.html';
  if (candidate === 'index.html' && /\.[^/]+$/.test(pathname) && pathname !== '/index.html') {
    return json(res, 404, { message: 'File not found.' });
  }
  const file = path.join(frontend, candidate);
  const stat = statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile()) return json(res, 404, { message: 'File not found. Build the frontend before starting the production server.' });
  res.writeHead(200, {
    'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': candidate.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') return res.end();
  await pipeline(createReadStream(file), res);
}

function createApp(env = process.env) {
  const database = createDatabase(env.MONGODB_URI, env.MONGODB_DB || 'MobileCenterDB');
  const catalog = createCatalog(database);
  const accounts = createAccounts(database);
  const payments = createPayments(database, accounts, catalog, {
    stripeKey: env.STRIPE_SECRET_KEY,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    siteUrl: env.SITE_URL,
  });

  const routes = [
    ['GET', /^\/catalog$/, async () => ({ ...await catalog.read(), checkoutAvailable: payments.enabled })],
    ['GET', /^\/session$/, async (req) => sessionView(await accounts.current(req))],
    ['POST', /^\/login$/, async (req, res) => sessionView(await accounts.login(req, res))],
    ['POST', /^\/register$/, async (req, res) => sessionView(await accounts.register(req, res))],
    ['POST', /^\/logout$/, accounts.logout],
    ['POST', /^\/cart\/merge$/, mergeCart],
    ['PATCH', /^\/cart\/([^/]+)$/, changeCart],
    ['PUT', /^\/favorites\/([^/]+)$/, changeFavorite],
    ['GET', /^\/orders$/, getOrders],
    ['POST', /^\/create-checkout-session$/, payments.checkout],
  ];

  async function mergeCart(req) {
    const user = await accounts.required(req);
    if (!Array.isArray(req.body?.items) || req.body.items.length > 100) fail(400, 'Invalid cart.');
    const users = (await database.get()).collection('users');
    const { products } = await catalog.read();
    const cart = await updateCart(users, user._id, (current) => {
      return req.body.items.reduce((next, item) => {
        const product = products.find((entry) => entry._id === item?._id || entry.slug === item?.slug);
        if (!product || product.inStock < 1 || !Number.isSafeInteger(item.quantity) || item.quantity < 1) return next;
        const existing = next.find((line) => String(line._id) === product._id);
        return setLine(next, product, Math.max(existing?.quantity ?? 0, Math.min(item.quantity, product.inStock)));
      }, current);
    });
    return { cart };
  }

  async function changeCart(req, res, id) {
    const user = await accounts.required(req);
    const action = req.body?.action;
    if (!['add', 'decrease', 'remove'].includes(action)) fail(400, 'Invalid cart action.');
    const users = (await database.get()).collection('users');
    const { products } = action === 'add' ? await catalog.read() : { products: [] };
    const cart = await updateCart(users, user._id, (current) => {
      const existing = current.find((item) => String(item._id) === id);
      if (action === 'remove') return current.filter((item) => String(item._id) !== id);
      if (action === 'decrease') return existing ? setLine(current, existing, Math.max(existing.quantity - 1, 1)) : current;
      const product = products.find((item) => item._id === id);
      if (!product) fail(404, 'Product not found.');
      const quantity = (existing?.quantity ?? 0) + 1;
      if (quantity > product.inStock) fail(409, 'The available stock is already in your cart.');
      return setLine(current, product, quantity);
    });
    return { cart };
  }

  async function changeFavorite(req, res, id) {
    const user = await accounts.required(req);
    if (typeof req.body?.saved !== 'boolean') fail(400, 'Invalid favorites action.');
    const users = (await database.get()).collection('users');
    const existing = (user.favorites ?? []).find((item) => String(item._id) === id);

    if (req.body.saved && !existing) {
      const { products } = await catalog.read();
      const product = products.find((item) => item._id === id);
      if (!product) fail(404, 'Product not found.');
      await users.updateOne({ _id: user._id, 'favorites._id': { $ne: id } }, { $push: { favorites: product } });
    }
    if (!req.body.saved && existing) {
      await users.updateOne({ _id: user._id }, { $pull: { favorites: { _id: existing._id } } });
    }
    const fresh = await users.findOne({ _id: user._id });
    return { favorites: fresh?.favorites ?? [] };
  }

  async function getOrders(req) {
    const user = await accounts.required(req);
    const requested = req.query.get('order');
    const orders = user.orders ?? [];
    const list = orders.filter((order) => order.paid || order.id === requested).map((order) => ({
      id: order.id, products: order.products, totalAll: order.totalAll,
      paid: order.paid, createdAt: order.createdAt,
    })).reverse();
    return { orders: list, cart: user.cart ?? [] };
  }

  return async function handle(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const url = new URL(req.url, 'http://localhost');
      if (!/^\/api(?:\/|$)/.test(url.pathname)) return await sendFrontend(req, res, url.pathname);

      res.setHeader('Cache-Control', 'no-store');
      const target = url.pathname.slice(4).replace(/\/$/, '');
      if (req.method === 'POST' && target === '/webhook') {
        const body = await readBody(req, 256 * 1024);
        await payments.webhook({ body, headers: req.headers });
        return json(res, 200, { ok: true });
      }
      if (['GET', 'HEAD'].includes(req.method) && ['/login', '/register'].includes(target)) {
        res.writeHead(308, { Location: target });
        return res.end();
      }
      const method = req.method === 'HEAD' ? 'GET' : req.method;
      const route = routes.find(([verb, match]) => verb === method && match.test(target));
      if (!route) return json(res, 404, { message: 'API endpoint not found.' });

      const secure = Boolean(req.socket.encrypted || (env.VERCEL && req.headers['x-forwarded-proto'] === 'https'));
      const request = { headers: req.headers, secure, query: url.searchParams };
      if (method !== 'GET') {
        const origin = req.headers.origin;
        const local = (secure ? 'https://' : 'http://') + req.headers.host;
        const site = env.SITE_URL ? new URL(env.SITE_URL).origin : '';
        const vercel = env.VERCEL_URL ? 'https://' + env.VERCEL_URL : '';
        if ((origin && ![local, site, vercel, env.DEV_ORIGIN].includes(origin)) ||
            req.headers['sec-fetch-site'] === 'cross-site') fail(403, 'Request origin is not allowed.');
        const raw = await readBody(req, 40 * 1024);
        if (raw.length) {
          if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) fail(415, 'Use a JSON request body.');
          try { request.body = JSON.parse(raw); } catch { fail(400, 'Invalid JSON request body.'); }
        }
      }
      const [, expression, handler] = route;
      const id = expression.exec(target)[1];
      const result = await handler(request, res, id);
      return json(res, 200, result ?? { ok: true });
    } catch (error) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      const status = error.status || (error.name?.startsWith('Mongo') ? 503 : 500);
      if (status >= 500) console.error('Request failed:', error.name, error.code ?? '');
      const message = status === 503 && !error.status ? 'The database is temporarily unavailable.'
        : status === 500 ? 'Something went wrong. Please try again.' : error.message;
      return json(res, status, { message });
    }
  };
}

module.exports = { createApp };
