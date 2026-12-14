import { createContext, useContext, useEffect, useRef, useState } from 'react';

const Store = createContext(null);
const CART_KEY = 'mobile-center-guest-cart';
const money = new Intl.NumberFormat('en-US');
export const amd = (value) => money.format(value) + ' AMD';
export const usd = (value) => new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD',
}).format(value / 100);
export const estimateUsdCents = (price) => Math.round(price / 380 * 100);

export async function api(path, { method = 'GET', body, signal } = {}) {
  const response = await fetch('/api' + path, {
    method, signal,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(json.message || 'Unable to complete this request.'), { status: response.status });
  return json;
}

function storedCart() {
  try {
    const entries = JSON.parse(localStorage.getItem(CART_KEY) ?? '[]');
    return Array.isArray(entries) ? entries.filter((item) => typeof item?._id === 'string' &&
      Number.isFinite(item.price) && Number.isSafeInteger(item.quantity) && item.quantity > 0) : [];
  } catch {
    return [];
  }
}

function persistGuest(cart) {
  try {
    if (cart.length) localStorage.setItem(CART_KEY, JSON.stringify(cart));
    else localStorage.removeItem(CART_KEY);
  } catch {
    // The cart stays usable when browser storage is blocked.
  }
}

export function StoreProvider({ children }) {
  const [catalog, setCatalog] = useState({ categories: [], products: [], checkoutAvailable: false });
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [sessionPending, setSessionPending] = useState(true);
  const [session, setSession] = useState({ user: null, cart: [], favorites: [] });
  const [guest, setGuest] = useState(storedCart);
  const guestRef = useRef(guest);
  const actions = useRef(false);
  const noticeTimer = useRef();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  function notify(message, type = 'status') {
    window.clearTimeout(noticeTimer.current);
    setNotice({ message, type });
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4000);
  }

  async function loadCatalog(signal) {
    setLoading(true);
    setCatalogError('');
    try {
      setCatalog(await api('/catalog', { signal }));
    } catch (error) {
      if (error.name !== 'AbortError') setCatalogError(error.message);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  function setGuestCart(next) {
    guestRef.current = next;
    setGuest(next);
    persistGuest(next);
  }

  async function mergeGuest() {
    if (!guestRef.current.length) return;
    try {
      const { cart } = await api('/cart/merge', { method: 'POST', body: { items: guestRef.current } });
      setSession((current) => ({ ...current, cart }));
      setGuestCart([]);
    } catch (error) {
      notify('Guest cart transfer failed. ' + error.message, 'error');
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    loadCatalog(controller.signal);
    api('/session', { signal: controller.signal }).then((current) => {
      setSession(current);
      if (current.user) return mergeGuest();
    }).catch((error) => {
      if (error.name !== 'AbortError') notify(error.message, 'error');
    }).finally(() => {
      if (!controller.signal.aborted) setSessionPending(false);
    });
    return () => {
      controller.abort();
      window.clearTimeout(noticeTimer.current);
    };
  }, []);

  async function runAction(action) {
    if (actions.current) return;
    actions.current = true;
    setBusy(true);
    try {
      return await action();
    } finally {
      actions.current = false;
      setBusy(false);
    }
  }

  async function changeCart(product, action) {
    return runAction(async () => {
      try {
        if (session.user) {
          const { cart } = await api('/cart/' + encodeURIComponent(product._id), { method: 'PATCH', body: { action } });
          setSession((current) => ({ ...current, cart }));
        } else {
          const current = guestRef.current;
          const existing = current.find((line) => line._id === product._id);
          if (action === 'remove') {
            setGuestCart(current.filter((line) => line._id !== product._id));
          } else {
            const quantity = action === 'add' ? (existing?.quantity ?? 0) + 1 : Math.max((existing?.quantity ?? 1) - 1, 1);
            const live = catalog.products.find((item) => item._id === product._id);
            if (action === 'add' && quantity > (live?.inStock ?? 0)) {
              throw new Error('The available stock is already in your cart.');
            }
            const line = { ...(live ?? product), quantity, total: quantity * (live ?? product).price };
            setGuestCart(existing ? current.map((item) => item._id === existing._id ? line : item) : [...current, line]);
          }
        }
        if (action === 'add') notify((product.title ?? 'Product') + ' added to your cart.');
        if (action === 'remove') notify('Item removed from your cart.');
      } catch (error) {
        notify(error.message, 'error');
      }
    });
  }

  async function toggleFavorite(product) {
    return runAction(async () => {
      try {
        const saved = !session.favorites.some((item) => item._id === product._id);
        const { favorites } = await api('/favorites/' + encodeURIComponent(product._id), { method: 'PUT', body: { saved } });
        setSession((current) => ({ ...current, favorites }));
        notify(saved ? 'Saved to favorites.' : 'Removed from favorites.');
      } catch (error) {
        notify(error.message, 'error');
      }
    });
  }

  async function authenticate(mode, values) {
    return runAction(async () => {
      const current = await api('/' + mode, { method: 'POST', body: values });
      setSession(current);
      await mergeGuest();
      return current.user;
    });
  }

  function logout() {
    return runAction(async () => {
      try {
        await api('/logout', { method: 'POST' });
        setSession({ user: null, cart: [], favorites: [] });
        notify('You’re signed out.');
      } catch (error) {
        notify(error.message, 'error');
      }
    });
  }

  return (
    <Store.Provider value={{
      ...catalog, loading, catalogError, retryCatalog: () => loadCatalog(),
      ...session, cart: session.user ? session.cart : guest, sessionPending,
      busy, notice, changeCart, toggleFavorite, authenticate, logout,
      refreshCart: (cart) => setSession((current) => ({ ...current, cart })),
    }}>
      {children}
    </Store.Provider>
  );
}

export const useStore = () => useContext(Store);
