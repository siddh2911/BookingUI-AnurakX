import { API_BASE_URL } from '../constants/api';
import { csrfHeaders } from './csrf';

export type FestivalDateStatus = 'VERIFIED' | 'MISMATCH' | 'UNCHECKED';

export interface VaranasiUpcomingEvent {
  festivalKey?: string;
  festivalYear?: number;
  name: string;
  startDate: string;
  endDate: string;
  daysAway: number;
  ongoing: boolean;
  impactLevel: 'EXTREME' | 'HIGH' | 'MEDIUM' | string;
  suggestedBoostPct: number;
  pricingTip: string;
  dateStatus?: FestivalDateStatus;
  icsDate?: string | null;
}

export interface VaranasiNewsItem {
  title: string;
  link: string;
  source: string;
  topic?: string;
  category?: 'SPORTS' | string;
  publishedAt: string;
  demandSignal: 'HIGH_SURGE' | 'MODERATE_DEMAND' | 'INFO' | string;
  suggestedBoostPct: number;
  nearProperty?: boolean;
}

export interface DemandEventChecklist {
  priceReview: boolean;
  cabBooking: boolean;
  lateThali: boolean;
  quietHours: boolean;
}

export interface DemandEvent {
  id: number;
  kind: 'SPORTS' | 'FESTIVAL' | 'EXAM' | 'CRUISE' | 'CUSTOM' | string;
  title: string;
  startsAt: string;
  endsAt: string;
  venue?: string | null;
  confidence: 'RUMOURED' | 'CONFIRMED';
  boostPct: number;
  suggestedBoostPct: number;
  canSuggestPrice: boolean;
  sourceUrl?: string | null;
  checklist: DemandEventChecklist;
  updatedAt?: string | null;
}

export interface WeeklyVaranasiEvent {
  title: string;
  eventDate: string;
  source: string;
  origin: 'CALENDAR' | 'NEWS' | string;
  topic?: string;
  link?: string | null;
  impactLevel: string;
  suggestedBoostPct: number;
  note?: string;
}

export interface VaranasiEventsResponse {
  city: string;
  area: string;
  fetchedAt: string;
  feedLive: boolean;
  thisWeekEvents?: WeeklyVaranasiEvent[];
  nextWeekEvents?: WeeklyVaranasiEvent[];
  upcomingEvents: VaranasiUpcomingEvent[];
  demandEvents?: DemandEvent[];
  newsFeed: VaranasiNewsItem[];
}

export const getVaranasiEvents = async (refresh = false): Promise<VaranasiEventsResponse> => {
  const res = await fetch(`${API_BASE_URL}/api/market/varanasi-events?refresh=${refresh}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Varanasi events (HTTP ${res.status})`);
  }
  return res.json();
};

export const updateRoomNightlyPrice = async (
  roomNumber: string,
  pricePerNight: number
): Promise<any[]> => {
  const res = await fetch(`${API_BASE_URL}/api/rooms/${encodeURIComponent(roomNumber)}/price`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify({ pricePerNight }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Failed to update room rate (HTTP ${res.status})`);
  }
  return res.json();
};

export const saveFestivalDateOverride = async (
  festivalKey: string,
  year: number,
  startDate: string,
  endDate: string
): Promise<{
  festivalKey: string;
  year: number;
  startDate: string;
  endDate: string;
  dateStatus: FestivalDateStatus;
}> => {
  const res = await fetch(`${API_BASE_URL}/api/market/festival-override`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify({ festivalKey, year, startDate, endDate }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Failed to save festival date override (HTTP ${res.status})`);
  }
  return res.json();
};

export const getDemandEvents = async (): Promise<DemandEvent[]> => {
  const res = await fetch(`${API_BASE_URL}/api/market/demand-events`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch demand events (HTTP ${res.status})`);
  }
  return res.json();
};

export const createDemandEvent = async (payload: {
  kind?: string;
  title: string;
  startsAt: string;
  endsAt: string;
  venue?: string;
  confidence: 'RUMOURED' | 'CONFIRMED';
  boostPct: number;
  sourceUrl?: string;
}): Promise<DemandEvent> => {
  const res = await fetch(`${API_BASE_URL}/api/market/demand-events`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Failed to create demand event (HTTP ${res.status})`);
  }
  return res.json();
};

export const updateDemandEvent = async (
  id: number,
  payload: Partial<{
    kind: string;
    title: string;
    startsAt: string;
    endsAt: string;
    venue: string;
    confidence: 'RUMOURED' | 'CONFIRMED';
    boostPct: number;
    sourceUrl: string;
    checklist: DemandEventChecklist;
  }>
): Promise<DemandEvent> => {
  const res = await fetch(`${API_BASE_URL}/api/market/demand-events/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Failed to update demand event (HTTP ${res.status})`);
  }
  return res.json();
};

export const deleteDemandEvent = async (id: number): Promise<void> => {
  const res = await fetch(`${API_BASE_URL}/api/market/demand-events/${id}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { ...csrfHeaders() },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Failed to delete demand event (HTTP ${res.status})`);
  }
};
