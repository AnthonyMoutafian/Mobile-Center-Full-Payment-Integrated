const { createHash } = require('node:crypto');
const seedProducts = require('./data/products.json');
const seedCategories = require('./data/categories.json');

function publicProduct({ _id, slug, title, brand, categorySlug, price, image, inStock, rating, isNew, params }) {
  return {
    _id: String(_id), slug, title, brand, categorySlug, price: Number(price), image,
    inStock: Number(inStock) || 0, rating, isNew: Boolean(isNew), params: params ?? [],
  };
}

const sampleProducts = seedProducts.map((product) => publicProduct({
  ...product,
  _id: createHash('sha256').update(product.slug).digest('hex').slice(0, 24),
}));

function createCatalog(database) {
  async function read() {
    if (database.configured) {
      try {
        const db = await database.get();
        const [categories, products] = await Promise.all([
          db.collection('categories').find({}, { projection: { title: 1, slug: 1, image: 1 } }).toArray(),
          db.collection('products').find({}).toArray(),
        ]);
        if (categories.length && products.length) {
          return {
            categories: categories.map(({ title, slug, image }) => ({ title, slug, image })),
            products: products.map(publicProduct),
          };
        }
      } catch (error) {
        console.error('Catalog database unavailable:', error.name);
      }
    }
    return { categories: seedCategories, products: sampleProducts };
  }

  return { read };
}

module.exports = { createCatalog };
