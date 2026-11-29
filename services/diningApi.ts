import { API_BASE_URL } from '../constants/api';
import { MenuItem } from '../types';
import { csrfHeaders } from './csrf';

export interface PersistedOrderItem {
  menuItemId?: number | null;
  name: string;
  price: number;
  quantity: number;
}

export interface PersistedFoodOrder {
  id: string;
  roomId: string;
  roomNumber: string;
  bookingId?: number | null;
  guestName: string;
  totalAmount: number;
  status: 'Pending' | 'Cooking' | 'Delivered' | 'Cancelled';
  statusCode: 'PENDING' | 'COOKING' | 'DELIVERED' | 'CANCELLED';
  folioPosted: boolean;
  createdAt?: string | null;
  createdBy?: string | null;
  items: PersistedOrderItem[];
}

async function parseJson<T>(res: Response, fallback: string): Promise<T> {
  if (res.status === 401 || res.status === 403) {
    throw new Error('Authentication required for Dining.');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `${fallback} (HTTP ${res.status})`);
  }
  return res.json();
}

export const getDiningMenu = async (): Promise<MenuItem[]> => {
  const res = await fetch(`${API_BASE_URL}/api/dining/menu`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return parseJson<MenuItem[]>(res, 'Failed to load menu');
};

export const createDiningMenuItem = async (item: Omit<MenuItem, 'id'>): Promise<MenuItem> => {
  const res = await fetch(`${API_BASE_URL}/api/dining/menu`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify(item),
  });
  return parseJson<MenuItem>(res, 'Failed to create menu item');
};

export const updateDiningMenuItem = async (id: string, item: Omit<MenuItem, 'id'>): Promise<MenuItem> => {
  const res = await fetch(`${API_BASE_URL}/api/dining/menu/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify(item),
  });
  return parseJson<MenuItem>(res, 'Failed to update menu item');
};

export const deleteDiningMenuItem = async (id: string): Promise<void> => {
  const res = await fetch(`${API_BASE_URL}/api/dining/menu/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { ...csrfHeaders() },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Failed to delete menu item (HTTP ${res.status})`);
  }
};

export const getDiningOrders = async (status?: string): Promise<PersistedFoodOrder[]> => {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  const res = await fetch(`${API_BASE_URL}/api/dining/orders${qs}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return parseJson<PersistedFoodOrder[]>(res, 'Failed to load dining orders');
};

export const placeDiningOrder = async (payload: {
  roomNumber?: string;
  walkIn?: boolean;
  items: { menuItemId: string; name: string; price: number; quantity: number }[];
}): Promise<PersistedFoodOrder> => {
  const res = await fetch(`${API_BASE_URL}/api/dining/orders`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify(payload),
  });
  return parseJson<PersistedFoodOrder>(res, 'Failed to place order');
};

export const updateDiningOrderStatus = async (
  orderId: string,
  status: 'PENDING' | 'COOKING' | 'DELIVERED' | 'CANCELLED'
): Promise<PersistedFoodOrder> => {
  const res = await fetch(`${API_BASE_URL}/api/dining/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify({ status }),
  });
  return parseJson<PersistedFoodOrder>(res, 'Failed to update order status');
};
