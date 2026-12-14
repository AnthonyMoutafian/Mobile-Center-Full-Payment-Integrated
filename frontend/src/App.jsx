import { useEffect } from 'react';
import { Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useStore } from './store.jsx';
import { Footer, Header } from './ui.jsx';
import { CategoryPage, Home, NotFound, ProductPage, SearchPage } from './catalog.jsx';
import { AccountPage, CartPage, FavoritesPage, OrdersPage, RequireAccount } from './account-pages.jsx';

function CategoryRoute() {
  const { slug } = useParams();
  return <CategoryPage key={slug} slug={slug} />;
}

function ProductRoute() {
  const { slug } = useParams();
  return <ProductPage key={slug} slug={slug} />;
}

function PageTitle() {
  const { pathname, hash } = useLocation();
  const { categories, products } = useStore();

  useEffect(() => {
    const parts = pathname.split('/');
    const page = {
      cart: 'Cart', search: 'Search', login: 'Login', register: 'Register', orders: 'My Orders', favorites: 'My Favorites',
    }[parts[1]];
    const title = page ?? (parts[1] === 'product' ? products : categories).find((item) => item.slug === parts[2])?.title;
    document.title = title ? title + ' | Mobile Center' : 'Mobile Center';
  }, [pathname, categories, products]);

  useEffect(() => {
    if (hash === '#catalog') document.getElementById('catalog')?.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, hash]);

  return null;
}

export function App() {
  const { notice } = useStore();
  return <>
    <PageTitle />
    <a className="skip-link" href="#main-content">Skip to content</a>
    <Header />
    <main className="container site-main" id="main-content" tabIndex={-1}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/category/:slug" element={<CategoryRoute />} />
        <Route path="/product/:slug" element={<ProductRoute />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/login" element={<AccountPage key="login" mode="login" />} />
        <Route path="/register" element={<AccountPage key="register" mode="register" />} />
        <Route path="/favorites" element={<RequireAccount><FavoritesPage /></RequireAccount>} />
        <Route path="/orders" element={<RequireAccount><OrdersPage /></RequireAccount>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </main>
    <Footer />
    {notice && <div className={'toast ' + notice.type} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.message}</div>}
  </>;
}
