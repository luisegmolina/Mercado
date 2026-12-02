import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CartDrawer } from './CartDrawer';
import { ProductCard } from './ProductCard';
import { SafeImage } from './SafeImage';
import { CartProvider, useCart } from '../context/CartContext';
import type { Product } from '../types';

const mockProduct: Product = {
  id: 'prod-test-1',
  store_id: 'store-test-1',
  name: 'Café Cubano Tueste Oscuro 500g',
  description: 'Café arábica de la Sierra Maestra',
  price_cup: 14500,
  price_usd: 36,
  category: 'Alimentos',
  stock: 8,
  images: ['/src/assets/images/product_cuban_coffee_1796175699105.jpg'],
  featured_until: new Date(Date.now() + 86_400_000).toISOString(),
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  store_name: 'Tostadero Finca La Habana',
  store_slug: 'finca-la-habana',
  store_whatsapp: '5352481920',
  store_verified: true,
  province_name: 'La Habana',
};

describe('ProductCard UI Component', () => {
  it('renders product metadata, prices, and fires add-to-cart and favorite handlers', async () => {
    const user = userEvent.setup();
    const onFav = vi.fn();
    const onSelect = vi.fn();
    const onAdd = vi.fn();

    render(
      <ProductCard
        product={mockProduct}
        isFavorite={false}
        onToggleFavorite={onFav}
        onSelect={onSelect}
        onAddToCart={onAdd}
      />,
    );

    expect(screen.getByText('Café Cubano Tueste Oscuro 500g')).toBeInTheDocument();
    expect(screen.getByText(/36 USD/)).toBeInTheDocument();
    expect(screen.getByText('Destacado')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Guardar en favoritos/i }));
    expect(onFav).toHaveBeenCalledWith('prod-test-1');

    await user.click(screen.getByRole('button', { name: /Agregar/i }));
    expect(onAdd).toHaveBeenCalledWith(mockProduct);
  });

  it('disables quick-add button when stock is 0', () => {
    render(
      <ProductCard
        product={{ ...mockProduct, stock: 0 }}
        isFavorite={false}
        onToggleFavorite={() => {}}
        onSelect={() => {}}
        onAddToCart={() => {}}
      />,
    );

    const outBtn = screen.getByRole('button', { name: /Agotado/i });
    expect(outBtn).toBeDisabled();
  });
});

describe('SafeImage resilience', () => {
  it('renders accessible fallback container for unsafe javascript: URLs', () => {
    render(<SafeImage src="javascript:alert(1)" alt="Producto seguro" fallbackLabel="Alimentos" />);
    expect(screen.getByRole('img', { name: 'Producto seguro' })).toBeInTheDocument();
    expect(screen.getByText('Alimentos')).toBeInTheDocument();
  });
});

describe('CartDrawer multi-item WhatsApp order workflow', () => {
  const Harness: React.FC = () => {
    const { addItem, openCart } = useCart();
    return (
      <div>
        <button
          type="button"
          onClick={() => {
            addItem(mockProduct, 2);
            openCart();
          }}
        >
          Agregar y abrir
        </button>
        <CartDrawer />
      </div>
    );
  };

  it('groups items by store, computes CUP/USD totals, updates quantity, and builds wa.me link', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CartProvider>
          <Harness />
        </CartProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Agregar y abrir' }));

    expect(screen.getByText('Tostadero Finca La Habana')).toBeInTheDocument();
    expect(screen.getByText(/72 USD/)).toBeInTheDocument();

    const waAnchor = screen.getByRole('link', { name: /Enviar pedido por WhatsApp/i });
    expect(waAnchor.getAttribute('href')).toContain('https://wa.me/5352481920?text=');
    expect(waAnchor.getAttribute('href')).toContain('2%C3%97');

    await user.click(screen.getByRole('button', { name: 'Sumar uno' }));
    expect(screen.getByText(/108 USD/)).toBeInTheDocument();
  });
});

describe('API & Legacy Payload Resilience (Regression)', () => {
  it('renders ProductCard safely even when legacy API returns undefined or JSON-string images', () => {
    const legacyProduct = {
      ...mockProduct,
      images: undefined as unknown as string[],
      image: '["https://res.cloudinary.com/fzeuvndq/image/upload/v1/sample.jpg"]',
    };
    render(
      <ProductCard
        product={legacyProduct}
        isFavorite={false}
        onToggleFavorite={() => {}}
        onSelect={() => {}}
        onAddToCart={() => {}}
      />,
    );
    expect(screen.getByText('Café Cubano Tueste Oscuro 500g')).toBeInTheDocument();
  });

  it('rejects 200 OK HTML SPA fallback responses in apiFetch instead of returning invalid objects', async () => {
    const { apiFetch, clearApiCache } = await import('../utils/api');
    clearApiCache();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    await expect(apiFetch('/public/landing')).rejects.toThrow(/No se pudo conectar con la API/i);
    fetchSpy.mockRestore();
  });
});

