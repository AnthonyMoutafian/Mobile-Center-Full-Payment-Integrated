const { fail } = require('./account');

function cartLine(product, quantity) {
  const { _id, slug, categorySlug, brand, title, price, image } = product;
  return { _id, slug, categorySlug, brand, title, price, image, quantity, total: price * quantity };
}

function versionFilter(user) {
  return {
    _id: user._id,
    cartVersion: user.cartVersion ?? { $exists: false },
  };
}

async function updateCart(users, id, update) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const user = await users.findOne({ _id: id });
    if (!user) fail(401, 'Please log in to continue.');
    const cart = update(user.cart ?? []);
    const result = await users.updateOne(versionFilter(user), {
      $set: { cart }, $inc: { cartVersion: 1 },
    });
    if (result.matchedCount) return cart;
  }
  fail(409, 'The cart changed in another tab. Try again.');
}

function setLine(cart, product, quantity) {
  const remaining = cart.filter((item) => String(item._id) !== String(product._id));
  if (!quantity) return remaining;
  const index = cart.findIndex((item) => String(item._id) === String(product._id));
  remaining.splice(index === -1 ? remaining.length : index, 0, cartLine(product, quantity));
  return remaining;
}

module.exports = { cartLine, versionFilter, updateCart, setLine };
