import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { amd, useStore } from './store.jsx';

const paths = {
  search: 'm21 21-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  cart: 'M3 3h2l2.7 12h11L21 7H6m3 13h.01m8 0h.01M10 20a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm8 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  heart: 'M20.8 4.9a5.2 5.2 0 0 0-7.4 0L12 6.3l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 21l8.8-8.7a5.2 5.2 0 0 0 0-7.4Z',
  person: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  logout: 'M10 17l5-5-5-5m5 5H2m10-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7',
  menu: 'M3 6h18M3 12h18M3 18h18',
  close: 'm6 6 12 12M18 6 6 18',
  phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm4 16h2',
  tablet: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm14 7h.01',
  watch: 'M8 6l1-4h6l1 4m-8 12 1 4h6l1-4M8 6h8a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Zm4 3v3l2 2',
  grid: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  chevron: 'm6 9 6 6 6-6',
  filter: 'M4 6h16M7 12h10m-7 6h4',
  star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z',
};
const categoryIcons = { phones: 'phone', tablets: 'tablet', watches: 'watch' };

export function Icon({ name, filled = false }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

export function SearchForm({ onSearch }) {
  const navigate = useNavigate();
  const { search, pathname } = useLocation();
  const query = pathname === '/search' ? new URLSearchParams(search).get('search') ?? '' : '';
  const [value, setValue] = useState(query);
  useEffect(() => setValue(query), [query]);

  function submit(event) {
    event.preventDefault();
    const term = value.trim();
    const params = new URLSearchParams(term ? { search: term } : {});
    navigate('/search' + (term ? '?' + params : ''));
    onSearch?.();
  }

  return <form role="search" className="search-form" onSubmit={submit}>
    <input type="search" placeholder="Search" aria-label="Search products" value={value}
      maxLength={100} onChange={(event) => setValue(event.target.value)} />
    <button aria-label="Search"><Icon name="search" /></button>
  </form>;
}

function CategoryLink({ category, onClick }) {
  return <NavLink to={'/category/' + category.slug} onClick={onClick}>
    <Icon name={categoryIcons[category.slug] ?? 'grid'} /><span>{category.title}</span>
  </NavLink>;
}

export function Header() {
  const { categories, user, cart, logout, busy } = useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef(null);
  const drawer = useRef(null);
  const location = useLocation();
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    if (!menuOpen) return;
    const dialog = drawer.current;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, [menuOpen]);

  useEffect(() => setMenuOpen(false), [location.key]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 901px)');
    const closeOnDesktop = (event) => { if (event.matches) setMenuOpen(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  function closeMenu() {
    setMenuOpen(false);
    menuButton.current?.focus();
  }

  async function signOut() {
    await logout();
    setMenuOpen(false);
  }

  const cartLink = <Link className="nav-icon cart-link" to="/cart" aria-label={'Cart, ' + count + ' items'}>
    <Icon name="cart" /><span className="cart-count">{count}</span>
  </Link>;

  return <>
    <header className="navigation">
      <div className="container nav-box">
        <button ref={menuButton} className="nav-icon menu-toggle" type="button" aria-label="Open menu"
          aria-expanded={menuOpen} aria-haspopup="dialog" aria-controls="mobile-menu" onClick={() => setMenuOpen(true)}>
          <Icon name="menu" />
        </button>
        <Link className="nav-left" to="/" aria-label="Mobile Center home">
          <img src="/images/mobilecenterlogo.png" alt="Mobile Center" />
        </Link>
        <div className="nav-center"><SearchForm /></div>
        <nav className="nav-right" aria-label="Account and cart">
          <div className="desktop-account">
            {user ? <>
              <NavLink to="/orders">Orders</NavLink>
              <NavLink className="nav-icon" to="/favorites" aria-label="Favorites"><Icon name="heart" /></NavLink>
              <button className="nav-icon" type="button" onClick={signOut} disabled={busy} aria-label="Log out"><Icon name="logout" /></button>
            </> : <Link className="nav-icon" to="/login" aria-label="Log in"><Icon name="person" /></Link>}
          </div>
          {cartLink}
        </nav>
      </div>
    </header>
    <nav className="container categories" aria-label="Categories">
      {categories.map((category) => <CategoryLink category={category} key={category.slug} />)}
    </nav>
    <dialog ref={drawer} id="mobile-menu" className="mobile-menu" aria-labelledby="menu-title"
      onCancel={(event) => { event.preventDefault(); closeMenu(); }}
      onClick={(event) => { if (event.target === event.currentTarget) closeMenu(); }}>
      <div className="menu-panel">
        <div className="menu-top"><h2 id="menu-title">Menu</h2>
          <button type="button" className="icon-button" aria-label="Close menu" onClick={closeMenu}><Icon name="close" /></button>
        </div>
        <SearchForm onSearch={closeMenu} />
        <nav className="mobile-links" aria-label="Mobile navigation">
          <NavLink to="/" onClick={closeMenu}><Icon name="grid" /> Home</NavLink>
          {categories.map((category) => <CategoryLink category={category} key={category.slug} onClick={closeMenu} />)}
          <NavLink to="/cart" onClick={closeMenu}><Icon name="cart" /> Cart ({count})</NavLink>
          {user ? <>
            <NavLink to="/favorites" onClick={closeMenu}><Icon name="heart" /> Favorites</NavLink>
            <NavLink to="/orders" onClick={closeMenu}><Icon name="grid" /> Orders</NavLink>
            <button type="button" onClick={signOut} disabled={busy}><Icon name="logout" /> Log out</button>
          </> : <NavLink to="/login" onClick={closeMenu}><Icon name="person" /> Log in</NavLink>}
        </nav>
      </div>
    </dialog>
  </>;
}

export function Footer() {
  return <footer className="footer"><div className="container footer-box">
    <Link to="/">Mobile Center</Link><span>Portfolio storefront · Stripe test checkout</span>
  </div></footer>;
}

export function Status({ children, error = false, action }) {
  return <div className="status-box" role={error ? 'alert' : 'status'}>
    <p>{children}</p>{action}
  </div>;
}

export function ProductImage({ product, eager = false }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [product.image]);
  const icon = categoryIcons[product.categorySlug] ?? 'grid';
  return !product.image || failed
    ? <span className="image-placeholder" role="img" aria-label={product.title}><Icon name={icon} /></span>
    : <img src={product.image} alt={product.title} loading={eager ? 'eager' : 'lazy'}
      decoding="async" onError={() => setFailed(true)} />;
}

export function Stock({ available, large = false }) {
  return <span className={'stock ' + (available ? 'stock-in' : 'stock-out') + (large ? ' stock-large' : '')}>
    {available ? 'Available' : 'Out of stock'}
  </span>;
}

export function FavoriteButton({ product }) {
  const { user, favorites, busy, toggleFavorite } = useStore();
  if (!user) return null;
  const saved = favorites.some((item) => item._id === product._id);
  return <button className={'icon-button heart-button' + (saved ? ' saved' : '')} type="button" aria-pressed={saved}
    aria-label={'Favorite ' + product.title} disabled={busy} onClick={() => toggleFavorite(product)}>
    <Icon name="heart" filled={saved} />
  </button>;
}

export function BuyButton({ product }) {
  const { busy, sessionPending, changeCart } = useStore();
  return product.inStock > 0
    ? <button className="buy-button" type="button" onClick={() => changeCart(product, 'add')}
      disabled={busy || sessionPending}>Buy</button>
    : <button className="buy-button unavailable" type="button" disabled>Not Available</button>;
}

export function ProductGrid({ products, variant = '' }) {
  return <div className={'products ' + variant}>
    {products.map((product) => <article className="product" key={product._id}>
      <div className="product-top"><Stock available={product.inStock > 0} /><FavoriteButton product={product} /></div>
      <Link className="product-card-image" to={'/product/' + product.slug}><ProductImage product={product} /></Link>
      <h3><Link to={'/product/' + product.slug}>{product.title}</Link></h3>
      <p className="price">{amd(product.price)}</p>
      <BuyButton product={product} />
    </article>)}
  </div>;
}
