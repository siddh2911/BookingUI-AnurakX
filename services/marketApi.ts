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
  publishedAt: string;
  demandSignal: 'HIGH_SURGE' | 'MODERATE_DEMAND' | 'INFO' | string;
  suggestedBoostPct: number;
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
