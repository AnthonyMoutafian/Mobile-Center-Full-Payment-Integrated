const Stripe = require('stripe');
const { ObjectId } = require('mongodb');
const { createHash } = require('node:crypto');
const { fail } = require('./account');
const { cartLine, versionFilter } = require('./cart');

const AMD_PER_USD = 380;
const usdCents = (price) => Math.round(price / AMD_PER_USD * 100);
const testKey = (key) => /^(sk|rk)_test_/.test(key ?? '');

function checkoutOrigin(req, configured) {
  const origin = configured || (process.env.VERCEL_URL && 'https://' + process.env.VERCEL_URL)
    || (req.secure ? 'https://' : 'http://') + req.headers.host;
  return new URL(origin).origin;
}

function createPayments(database, accounts, catalog, config) {
  let stripe;
  const enabled = database.configured && testKey(config.stripeKey) && Boolean(config.webhookSecret);

  function client() {
    if (!enabled) fail(503, 'Stripe test checkout is unavailable.');
    return stripe ??= new Stripe(config.stripeKey, { timeout: 10000, maxNetworkRetries: 1 });
  }

  async function checkout(req) {
    const stripe = client();
    const user = await accounts.required(req);
    const input = req.body;
    if (typeof input?.attempt !== 'string' || !/^[a-f0-9-]{36}$/.test(input.attempt)) {
      fail(400, 'Invalid checkout attempt.');
    }
    const shipping = {};
    for (const [field, limit] of Object.entries({ name: 100, email: 254, city: 100, address: 250, additionalInfo: 500 })) {
      const value = typeof input[field] === 'string' ? input[field].trim() : '';
      if ((field !== 'additionalInfo' && !value) || value.length > limit) fail(400, 'Check your shipping details.');
      shipping[field] = value;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(shipping.email)) fail(400, 'Enter a valid shipping email.');

    const id = createHash('sha256').update(String(user._id) + ':' + input.attempt).digest('hex').slice(0, 32);
    const users = (await database.get()).collection('users');
    let order = (user.orders ?? []).find((entry) => entry.id === id);

    if (!order) {
      if (!user.cart?.length) fail(400, 'Your cart is empty.');
      const { products } = await catalog.read();
      const snapshot = user.cart.map((item) => {
        const product = products.find((product) => product._id === String(item._id) || product.slug === item.slug);
        if (!product || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > product.inStock ||
            !Number.isFinite(product.price) || usdCents(product.price) < 1) {
          fail(409, item.title + ' is no longer available in that quantity.');
        }
        return cartLine(product, item.quantity);
      });

      order = {
        id,
        products: snapshot,
        shipping,
        totalAll: snapshot.reduce((sum, item) => sum + item.total, 0),
        totalUsdCents: snapshot.reduce((sum, item) => sum + usdCents(item.price) * item.quantity, 0),
        cartVersion: user.cartVersion ?? null,
        paid: false,
        createdAt: new Date(),
      };
      const result = await users.updateOne(
        { ...versionFilter(user), 'orders.id': { $ne: id } },
        { $push: { orders: order } },
      );
      if (!result.modifiedCount) {
        const updated = await users.findOne({ _id: user._id, 'orders.id': id }, { projection: { 'orders.$': 1 } });
        order = updated?.orders[0];
        if (!order) fail(409, 'Your cart changed. Review it before checking out.');
      }
    }

    if (order.paid) return { url: '/orders?order=' + id };
    if (Date.now() - new Date(order.createdAt).getTime() > 23 * 60 * 60 * 1000) {
      fail(410, 'This checkout has expired. Try checkout again.');
    }
    const origin = checkoutOrigin(req, config.siteUrl);
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: order.shipping.email,
      line_items: order.products.map((item) => ({
        quantity: item.quantity,
        price_data: { currency: 'usd', unit_amount: usdCents(item.price), product_data: { name: item.title } },
      })),
      metadata: { userId: String(user._id), orderId: id },
      success_url: origin + '/orders?order=' + id,
      cancel_url: origin + '/cart?checkout=canceled',
    }, { idempotencyKey: 'mobile-center-' + id });
    if (session.livemode !== false || !session.url) {
      if (session.status === 'complete') return { url: '/orders?order=' + id };
      fail(502, 'Unable to start a Stripe test session.');
    }
    return { url: session.url };
  }

  async function webhook(req) {
    const stripe = client();
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], config.webhookSecret);
    } catch {
      fail(400, 'Invalid Stripe webhook signature.');
    }
    if (event.livemode !== false) fail(400, 'Only Stripe test events are accepted.');
    if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) return;
    const session = event.data.object;
    const { userId, orderId } = session.metadata ?? {};
    if (session.payment_status !== 'paid' || session.livemode !== false || session.currency !== 'usd' ||
        !ObjectId.isValid(userId) || !/^[a-f0-9]{32}$/.test(orderId ?? '')) return;
    const users = (await database.get()).collection('users');
    const user = await users.findOne({ _id: new ObjectId(userId), 'orders.id': orderId });
    const order = user?.orders.find((item) => item.id === orderId);
    if (!order || order.paid || order.totalUsdCents !== session.amount_total) return;

    const pending = { _id: user._id, orders: { $elemMatch: { id: orderId, paid: false } } };
    const payment = { 'orders.$.paid': true, 'orders.$.paidAt': new Date(), 'orders.$.stripeSessionId': session.id };
    const sameCart = { ...pending, cartVersion: order.cartVersion ?? { $exists: false } };
    const cleared = await users.updateOne(sameCart, {
      $set: { ...payment, cart: [] }, $inc: { cartVersion: 1 },
    });
    if (!cleared.modifiedCount) await users.updateOne(pending, { $set: payment });
  }

  return { enabled, checkout, webhook };
}

module.exports = { createPayments, usdCents };
