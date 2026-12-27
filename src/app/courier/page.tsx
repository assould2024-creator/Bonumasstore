'use client';

import { useEffect, useState } from 'react';
import { MapPin, Truck } from 'lucide-react';
import { apiFetch, getTelegramWebApp } from '@/lib/client-api';
import { formatPrice } from '@/lib/format';

interface DeliveryItem {
  id: string;
  orderId: string;
  orderNumber?: string;
  customerName?: string;
  customerPhone?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  totalAmount?: number;
  status: string;
}

export default function CourierPage() {
  const [items, setItems] = useState<DeliveryItem[]>([]);
  const [authorized, setAuthorized] = useState(true);

  const load = async () => {
    const res = await apiFetch<{ ok: boolean; assignments?: DeliveryItem[] }>('/api/admin/delivery');
    if (!res.ok) {
      setAuthorized(false);
      return;
    }
    setItems(res.assignments || []);
  };

  useEffect(() => {
    getTelegramWebApp()?.ready?.();
    load();
  }, []);

  if (!authorized) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-center text-sm">
        Courier Dashboard requires verified Delivery/Manager Telegram authentication.
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-screen max-w-xl space-y-4 p-4">
      <header className="flex items-center gap-2 border-b border-[var(--border-color)] pb-3">
        <Truck className="h-5 w-5 text-[#b89550]" />
        <h1 className="font-editorial text-xl font-bold">COURIER DISPATCH</h1>
      </header>

      {items.length === 0 ? (
        <p className="py-12 text-center text-sm text-[var(--text-muted)]">No active deliveries.</p>
      ) : (
        items.map((d) => (
          <div key={d.id} className="space-y-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 text-xs">
            <div className="flex justify-between font-bold">
              <span>#{d.orderNumber} — {d.customerName}</span>
              <span className="text-[#b89550]">{formatPrice(d.totalAmount || 0)}</span>
            </div>
            <p className="text-[var(--text-muted)]">{d.customerPhone} • {d.address}</p>
            <div className="flex items-center justify-between pt-2">
              {d.latitude && d.longitude ? (
                <a
                  href={`https://maps.google.com/?q=${d.latitude},${d.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-[#b89550]"
                >
                  <MapPin className="h-3.5 w-3.5" /> Navigate
                </a>
              ) : <span />}
              <select
                value={d.status}
                onChange={async (e) => {
                  await apiFetch('/api/admin/delivery', {
                    method: 'PATCH',
                    body: JSON.stringify({ assignmentId: d.id, status: e.target.value }),
                  });
                  load();
                }}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-1.5"
              >
                {['assigned', 'picked_up', 'in_transit', 'delivered', 'failed'].map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
