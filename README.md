<h1 align="center">Mobile Center</h1>

<p align="center">
  A full-stack electronics storefront for discovering phones, tablets, and smartwatches.
</p>

<p align="center">
  <img src="./frontend/public/images/tech-hero.jpg" alt="Mobile Center storefront banner featuring a smartphone, laptop, and wireless headphones" width="760" />
</p>

## 🛍️ The storefront

Mobile Center is a portfolio project that brings the full shopping flow together. Shoppers can find a device, compare its specifications, save it to their favorites, and follow an order from cart to payment confirmation.

| Feature | What shoppers can do |
| --- | --- |
| 🔎 **Search and filter** | Browse by category, search by product name, and narrow results by brand, price, availability, or specifications. |
| 📱 **Explore products** | View specs, check stock, and discover related products on dedicated product pages. |
| 🛒 **Manage the cart** | Add items as a guest, adjust quantities, and carry the cart over after signing in. |
| ♡ **Save favorites** | Sign in to keep a shortlist of products and revisit it later. |
| 💳 **Try checkout** | Complete a Stripe test payment and see the order update after the payment is confirmed. |

## 🛠️ Behind the build

I migrated the storefront from EJS to React and rebuilt the layout around reusable components, with a hamburger menu and collapsible filters on smaller screens. Catalog filters are stored in the URL so shoppers can share or reopen a filtered view.

The backend checks stock and prices before creating a checkout session. It also handles repeated checkout requests and marks orders as paid after verifying a signed Stripe webhook.

**Frontend** · React, React Router, Vite, CSS  
**Backend** · Express, Node.js, MongoDB  
**Payments** · Stripe Checkout in test mode
