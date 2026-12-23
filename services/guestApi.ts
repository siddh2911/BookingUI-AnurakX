import { API_BASE_URL } from '../constants/api';
import { csrfHeaders } from './csrf';

export interface GuestSummary {
  id: number;
  fullName: string;
  mobile: string;
  email?: string | null;
  stays: number;
  nights: number;
  lifetimeNetPaid?: number | null;
  lastStay?: string | null;
  nextStay?: string | null;
  tags: string[];
  vip: boolean;
  preferredLanguage?: string | null;
  notes?: string | null;
  createdAt?: string | null;
}

export interface GuestStayHistoryItem {
  bookingId: number;
  roomNumber: string;
  checkInDate?: string | null;
  checkOutDate?: string | null;
  nights: number;
  status: string;
  source?: string | null;
  totalAmount?: number | null;
  totalPaid?: number | null;
}

export interface GuestProfile extends GuestSummary {
  stayHistory: GuestStayHistoryItem[];
}

export interface GuestPageResponse {
  content: GuestSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface GuestLookupResponse extends Partial<GuestSummary> {
  found: boolean;
}

async function parseJson<T>(res: Response, fallback: string): Promise<T> {
  if (res.status === 401 || res.status === 403) {
    throw new Error('Authentication required to view guests.');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `${fallback} (HTTP ${res.status})`);
  }
  return res.json();
}

export const listGuests = async (search = '', page = 0, size = 25): Promise<GuestPageResponse> => {
  const qs = new URLSearchParams();
  if (search.trim()) qs.set('search', search.trim());
  qs.set('page', String(page));
  qs.set('size', String(size));
  const res = await fetch(`${API_BASE_URL}/api/guests?${qs.toString()}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return parseJson<GuestPageResponse>(res, 'Failed to load guests');
};

export const getGuestProfile = async (id: number): Promise<GuestProfile> => {
  const res = await fetch(`${API_BASE_URL}/api/guests/${id}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return parseJson<GuestProfile>(res, 'Failed to load guest profile');
};

export const updateGuestProfile = async (
  id: number,
  payload: { notes?: string; tags?: string[]; vip?: boolean; preferredLanguage?: string }
): Promise<GuestProfile> => {
  const res = await fetch(`${API_BASE_URL}/api/guests/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify(payload),
  });
  return parseJson<GuestProfile>(res, 'Failed to update guest profile');
};

export const lookupGuestByMobile = async (mobile: string): Promise<GuestLookupResponse> => {
  const res = await fetch(`${API_BASE_URL}/api/guests/lookup?mobile=${encodeURIComponent(mobile)}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) return { found: false };
  return res.json();
};

export const deleteGuest = async (
  id: number
): Promise<{ deleted: boolean; guestId: number; deletedBookings: number }> => {
  const res = await fetch(`${API_BASE_URL}/api/guests/${id}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { ...csrfHeaders() },
  });
  return parseJson(res, 'Failed to delete guest data');
};
