import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { amd, api, estimateUsdCents, usd, useStore } from './store.jsx';
import { ProductGrid, ProductImage, Status } from './ui.jsx';

export function AccountPage({ mode }) {
  const { authenticate, user, busy, sessionPending } = useStore();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState('');
  const register = mode === 'register';
  const returnTo = ['/cart', '/favorites', '/orders'].includes(params.get('next')) ? params.get('next') : '/';
  const destination = returnTo === '/' ? '' : '?next=' + returnTo;

  async function submit(event) {
    event.preventDefault();
    setError('');
    try {
      const signedIn = await authenticate(mode, Object.fromEntries(new FormData(event.currentTarget)));
      if (signedIn) navigate(returnTo, { replace: true });
    } catch (error) {
      setError(error.message);
    }
  }

  if (sessionPending) return <Status>Checking your session…</Status>;
  if (user) return <Navigate replace to={returnTo} />;

  return <div className="account-layout"><section className="account-box">
    <div className="account-heading">
      <h1>{register ? 'Register' : 'Login'}</h1>
      <Link to={(register ? '/login' : '/register') + destination}>{register ? 'Log in' : 'Create an account'}</Link>
    </div>
    <form className="account-form" onSubmit={submit}>
      {register && <label>Name<input name="name" placeholder="Enter Name" autoComplete="name" minLength={3} maxLength={60} required /></label>}
      <label>Email<input type="email" name="email" placeholder="Enter Email" autoComplete="email" maxLength={254} required /></label>
      <label>Password<input type="password" name="password" placeholder="Enter Password"
        autoComplete={register ? 'new-password' : 'current-password'} minLength={6} maxLength={72} required /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button" disabled={busy}>{busy ? 'Please wait…' : register ? 'Register' : 'Log in'}</button>
    </form>
  </section></div>;
}

export function RequireAccount({ children }) {
  const { user, sessionPending } = useStore();
  const { pathname } = useLocation();
  if (sessionPending) return <Status>Checking your session…</Status>;
  return user ? children : <Navigate to={'/login?next=' + pathname} replace />;
}

export function FavoritesPage() {
  const { favorites, products } = useStore();
  const entries = favorites.map((saved) => products.find((item) => saved._id === item._id) ?? saved);
  return <>
    <h1 className="page-title">My Favorites</h1>
    {entries.length ? <ProductGrid products={entries} />
      : <Status action={<Link className="button" to="/#catalog">Browse products</Link>}>No favorites yet.</Status>}
  </>;
}

export function CartPage() {
  const { cart, user, products, sessionPending, busy, changeCart, checkoutAvailable } = useStore();
  const [params] = useSearchParams();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const lastAttempt = useRef(null);
  const total = cart.reduce((sum, item) => sum + item.total, 0);
  const totalUsd = cart.reduce((sum, item) => sum + estimateUsdCents(item.price) * item.quantity, 0);

  async function checkout(event) {
    event.preventDefault();
    if (starting) return;
    setError('');
    setStarting(true);
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const snapshot = JSON.stringify([cart, form]);
    if (lastAttempt.current?.snapshot !== snapshot) lastAttempt.current = { snapshot, id: crypto.randomUUID() };
    try {
      const { url } = await api('/create-checkout-session', {
        method: 'POST', body: { ...form, attempt: lastAttempt.current.id },
      });
      window.location.assign(url);
    } catch (error) {
      if (error.status === 410) lastAttempt.current = null;
      setError(error.message);
      setStarting(false);
    }
  }

  return <>
    <h1 className="page-title">Cart</h1>
    {params.get('checkout') === 'canceled' && <p className="inline-notice" role="status">Checkout canceled. Your items are still in your cart.</p>}
    {sessionPending ? <Status>Loading your cart…</Status> : cart.length ? <div className="cart-layout">
      <ul className="cart-list">
        {cart.map((item) => {
          const product = products.find((entry) => entry._id === item._id);
          const slug = item.slug ?? product?.slug;
          return <li className="cart-line" key={item._id}>
            <div className="cart-product">
              <div className="cart-image"><ProductImage product={item} /></div>
              <div>{slug ? <Link to={'/product/' + slug}>{item.title}</Link> : <strong>{item.title}</strong>}<p>{amd(item.price)}</p></div>
            </div>
            <div className="cart-quantity">
              <button type="button" aria-label={'Decrease quantity of ' + item.title} disabled={busy || starting || item.quantity <= 1}
                onClick={() => changeCart(item, 'decrease')}>−</button>
              <span aria-label="Quantity">{item.quantity}</span>
              <button type="button" aria-label={'Increase quantity of ' + item.title} disabled={busy || starting || (product && item.quantity >= product.inStock)}
                onClick={() => changeCart(item, 'add')}>+</button>
            </div>
            <div className="cart-total"><strong>{amd(item.total)}</strong>
              <button type="button" className="remove-button" disabled={busy || starting}
                onClick={() => changeCart(item, 'remove')} aria-label={'Delete ' + item.title}>Delete</button>
            </div>
          </li>;
        })}
      </ul>
      <aside className="cart-summary" aria-label="Cart summary">
        <h2><span>Total</span><span>{amd(total)}</span></h2>
        {user ? <form className="shipping-info" onSubmit={checkout}>
          <h3>Shipping information</h3>
          <p>Portfolio demo. Enter sample details. Stripe test total {usd(totalUsd)}.</p>
          <label>Name<input name="name" autoComplete="name" defaultValue={user.name} maxLength={100} required /></label>
          <label>Email<input name="email" type="email" autoComplete="email" defaultValue={user.email} maxLength={254} required /></label>
          <label>City<input name="city" autoComplete="address-level2" maxLength={100} required /></label>
          <label>Address<input name="address" autoComplete="street-address" maxLength={250} required /></label>
          <label>Additional information <span>(optional)</span><textarea name="additionalInfo" rows={2} maxLength={500} /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          {!checkoutAvailable && <p role="status">Test checkout is currently unavailable.</p>}
          <button className="checkout-button" disabled={busy || starting || !checkoutAvailable}>
            {starting ? 'Opening Stripe…' : 'Test checkout'}
          </button>
        </form> : <Link className="button checkout-login" to="/login?next=/cart">Log in to check out</Link>}
      </aside>
    </div> : <Status action={<Link className="button" to="/#catalog">Browse products</Link>}>Your cart is empty.</Status>}
  </>;
}

export function OrdersPage() {
  const [params] = useSearchParams();
  const requested = params.get('order');
  const { refreshCart } = useStore();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let attempt = 0;
    setError('');
    setOrders(null);

    async function load() {
      try {
        const data = await api('/orders' + (requested ? '?order=' + encodeURIComponent(requested) : ''), { signal: controller.signal });
        if (controller.signal.aborted) return;
        setOrders(data.orders);
        refreshCart(data.cart);
        if (requested && data.orders.some((order) => order.id === requested && !order.paid) && attempt < 9) {
          attempt += 1;
          timer = window.setTimeout(load, 2000);
        }
      } catch (error) {
        if (!controller.signal.aborted) setError(error.message);
      }
    }

    load();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [requested, retry]);

  const selected = orders?.find((order) => order.id === requested);
  return <>
    <h1 className="page-title">My Orders</h1>
    {selected && <div className="inline-notice" role="status">
      {selected.paid ? 'Stripe test payment confirmed.' : <>
        Waiting for Stripe to confirm the test payment.
        <button className="text-button" onClick={() => setRetry((count) => count + 1)}>Check again</button>
      </>}
    </div>}
    {error ? <Status error action={<button className="button" onClick={() => setRetry((count) => count + 1)}>Try again</button>}>{error}</Status>
      : orders === null ? <Status>Loading your orders…</Status>
      : orders.length ? <div className="orders">{orders.map((order) => <article className="order" key={order.id}>
        <div className="order-heading">
          <h2>Order {order.id.slice(0, 8)}</h2>
          <span>{order.paid ? 'Paid' : 'Pending test payment'}</span>
        </div>
        <ul>{order.products.map((item) => <li className="order-product" key={item._id}>
          <div className="order-image"><ProductImage product={item} /></div>
          <div><h3>{item.title}</h3><span className="order-quantity">Qty {item.quantity}</span><p>{amd(item.total ?? item.price * item.quantity)}</p></div>
        </li>)}</ul>
        <p className="order-total">Total {amd(order.totalAll)}</p>
      </article>)}</div> : <Status>No orders yet.</Status>}
  </>;
}
