import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { amd, useStore } from './store.jsx';
import { BuyButton, FavoriteButton, Icon, ProductGrid, ProductImage, Status, Stock } from './ui.jsx';

export function CatalogState({ children }) {
  const { loading, catalogError, retryCatalog } = useStore();
  if (loading) return <Status>Loading products…</Status>;
  if (catalogError) return <Status error action={<button className="button" onClick={retryCatalog}>Try again</button>}>{catalogError}</Status>;
  return children;
}

export function Home() {
  const { categories, products } = useStore();

  return <>
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <h1 id="hero-title">Find your next upgrade.</h1>
        <p>Explore phones, tablets, and smartwatches to find the right tech for your day.</p>
        <a className="button hero-button" href="#catalog">Shop the collection <Icon name="arrow" /></a>
      </div>
      <img className="hero-image" src="/images/tech-hero.jpg" alt="Smartphone, laptop, and wireless headphones" width="1536" height="1024"
        fetchPriority="high" />
    </section>
    <div className="home-catalog" id="catalog">
      <CatalogState>
        {categories.map((category) => {
          const entries = products.filter((item) => item.categorySlug === category.slug);
          if (!entries.length) return null;
          return <section key={category.slug} className="home-category">
            <div className="section-heading">
              <h2>{category.title}</h2>
              <Link to={'/category/' + category.slug}>View all <Icon name="arrow" /></Link>
            </div>
            <ProductGrid products={entries} />
          </section>;
        })}
      </CatalogState>
    </div>
  </>;
}

function filterInfo(products) {
  const brands = new Set();
  const specifications = new Map();
  for (const product of products) {
    if (product.brand) brands.add(product.brand);
    for (const { title, desc } of product.params ?? []) {
      if (!title || !desc) continue;
      if (!specifications.has(title)) specifications.set(title, new Set());
      specifications.get(title).add(desc);
    }
  }
  const prices = products.map(({ price }) => price);
  return { brands, specifications, min: Math.min(...prices), max: Math.max(...prices) };
}

function FilterGroup({ title, choices, selected, onToggle, initial }) {
  return <details className="filter-group" open={initial || undefined}>
    <summary>{title}<Icon name="chevron" /></summary>
    <div>
      {[...choices].map((choice) => <label key={choice}>
        <input type="checkbox" checked={selected.includes(choice)} onChange={() => onToggle(choice)} />
        {choice}
      </label>)}
    </div>
  </details>;
}

export function FilteredCatalog({ title, products }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);
  const { brands, specifications, min, max } = filterInfo(products);
  const selectedBrands = searchParams.getAll('brand');
  const availableOnly = searchParams.get('stock') === '1';
  const sort = searchParams.get('sort') ?? 'featured';
  const specifiedMin = Number(searchParams.get('min') ?? min);
  const specifiedMax = Number(searchParams.get('max') ?? max);
  const lower = Number.isFinite(specifiedMin) ? Math.max(min, Math.min(max, specifiedMin)) : min;
  const higher = Number.isFinite(specifiedMax) ? Math.max(lower, Math.min(max, specifiedMax)) : max;
  const selectedSpecs = [...specifications.keys()].map((key) => [key, searchParams.getAll('spec-' + key)]);

  const results = products.filter((item) =>
    item.price >= lower && item.price <= higher &&
    (!availableOnly || item.inStock > 0) &&
    (!selectedBrands.length || selectedBrands.includes(item.brand)) &&
    selectedSpecs.every(([name, values]) => !values.length ||
      item.params?.some(({ title, desc }) => title === name && values.includes(desc))),
  );
  if (sort === 'price-asc') results.sort((a, b) => a.price - b.price);
  if (sort === 'price-desc') results.sort((a, b) => b.price - a.price);
  if (sort === 'rating') results.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));

  function setFilter(name, values) {
    const params = new URLSearchParams(searchParams);
    params.delete(name);
    values.forEach((value) => params.append(name, value));
    setSearchParams(params, { replace: true, preventScrollReset: true });
  }

  function toggle(name, value) {
    const selected = searchParams.getAll(name);
    setFilter(name, selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  }

  function reset() {
    const term = searchParams.get('search');
    setSearchParams(term ? { search: term } : {}, { replace: true, preventScrollReset: true });
  }

  const activeFilters = selectedBrands.length + selectedSpecs.reduce((sum, [, values]) => sum + values.length, 0)
    + Number(availableOnly) + Number(lower !== min || higher !== max);

  return <>
    <h1 className="page-title">{title}</h1>
    {products.length > 0 ? <div className="category-layout">
      <aside className={'filters' + (showFilters ? ' filters-open' : '')} id="catalog-filters" aria-label="Product filters">
        <div className="filter-title"><h2>Filters</h2>
          {(activeFilters > 0 || sort !== 'featured') && <button className="text-button" onClick={reset}>Reset</button>}
        </div>
        <label className="stock-filter">
          <input type="checkbox" checked={availableOnly} onChange={(event) => setFilter('stock', event.target.checked ? ['1'] : [])} />
          In stock only
        </label>
        {min < max && <div className="filter-group price-filter">
          <h3>Price</h3>
          <label>Minimum <strong>{amd(lower)}</strong>
            <input type="range" min={min} max={max} value={lower} onChange={(event) => setFilter('min', [Math.min(higher, Number(event.target.value))])} />
          </label>
          <label>Maximum <strong>{amd(higher)}</strong>
            <input type="range" min={min} max={max} value={higher} onChange={(event) => setFilter('max', [Math.max(lower, Number(event.target.value))])} />
          </label>
        </div>}
        {brands.size > 0 && <FilterGroup title="Brands" choices={brands} selected={selectedBrands} initial
          onToggle={(value) => toggle('brand', value)} />}
        {selectedSpecs.map(([title, selected]) => <FilterGroup key={title} title={title}
          choices={specifications.get(title)} selected={selected} onToggle={(value) => toggle('spec-' + title, value)} />)}
      </aside>
      <div className="catalog-results">
        <div className="result-toolbar">
          <button className="filter-toggle" type="button" aria-expanded={showFilters} aria-controls="catalog-filters"
            onClick={() => setShowFilters(!showFilters)}><Icon name="filter" /> Filters {activeFilters > 0 && '(' + activeFilters + ')'}</button>
          <p aria-live="polite">{results.length} {results.length === 1 ? 'product' : 'products'}</p>
          <label><span className="sort-label">Sort</span>
            <select value={sort} onChange={(event) => setFilter('sort', event.target.value === 'featured' ? [] : [event.target.value])}>
              <option value="featured">Featured</option>
              <option value="price-asc">Price low to high</option>
              <option value="price-desc">Price high to low</option>
              <option value="rating">Top rated</option>
            </select>
          </label>
        </div>
        {results.length ? <ProductGrid products={results} variant="category-products" />
          : <Status action={<button className="button" onClick={reset}>Reset filters</button>}>No products match these filters.</Status>}
      </div>
    </div> : <Status>No products found.</Status>}
  </>;
}

export function CategoryPage({ slug }) {
  const { categories, products } = useStore();
  const category = categories.find((item) => item.slug === slug);
  return <CatalogState>{category
    ? <FilteredCatalog title={category.title} products={products.filter((item) => item.categorySlug === slug)} />
    : <NotFound />}</CatalogState>;
}

export function SearchPage() {
  const [params] = useSearchParams();
  const { products } = useStore();
  const query = (params.get('search') ?? '').trim();
  const words = query.toLocaleLowerCase().split(/\s+/);
  const results = products.filter((item) => {
    const haystack = [item.title, item.brand, item.categorySlug].join(' ').toLocaleLowerCase();
    return words.every((word) => haystack.includes(word));
  });
  return <CatalogState><FilteredCatalog key={query} title={query ? 'Search results for “' + query + '”' : 'All products'} products={results} /></CatalogState>;
}

export function ProductPage({ slug }) {
  const { products } = useStore();
  const product = products.find((item) => item.slug === slug);
  const related = product && products.filter((item) => item.categorySlug === product.categorySlug && item.slug !== product.slug);

  return <CatalogState>{product ? <>
    <article className="product-page">
      <div className="product-image"><ProductImage product={product} eager /></div>
      <div className="product-info">
        <div className="product-heading"><h1>{product.title}</h1><FavoriteButton product={product} /></div>
        <h2>{product.brand}</h2>
        {product.rating != null && <p className="rating"><Icon name="star" /> {product.rating}</p>}
        <p className="price">{amd(product.price)}</p>
        <div className="product-badges">
          {product.isNew && <span className="new-badge">New</span>}
          <Stock available={product.inStock > 0} large />
        </div>
        <BuyButton product={product} />
      </div>
    </article>
    {product.params.length > 0 && <section className="spec-section">
      <h2>Specifications</h2>
      <dl className="specifications">{product.params.map(({ title, desc }, index) =>
        <div className="spec" key={title + index}><dt>{title}</dt><dd>{desc}</dd></div>)}</dl>
    </section>}
    {related.length > 0 && <section className="related-section">
      <h2>Related Products</h2><ProductGrid products={related} />
    </section>}
  </> : <NotFound />}</CatalogState>;
}

export function NotFound() {
  return <Status action={<Link to="/" className="button">Back to home</Link>}>Page not found.</Status>;
}
