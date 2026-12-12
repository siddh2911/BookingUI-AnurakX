import { API_BASE_URL } from '../constants/api';
import { csrfHeaders } from './csrf';

export interface AffectedBoatAddon {
  bookingId: number;
  roomNumber: string;
  guestName: string;
  checkInDate: string;
  description: string;
}

export interface GangaAirConditions {
  live: boolean;
  floodLive?: boolean;
  aqiLive?: boolean;
  riverState: 'NORMAL' | 'HIGH' | 'FLOOD' | string;
  riverDischarge?: number | null;
  riverDischargeMedian?: number | null;
  riverDischargeMax7d?: number | null;
  riverRatio?: number | null;
  usAqi?: number | null;
  pm25?: number | null;
  pm10?: number | null;
  aqiBand?: 'GOOD' | 'MODERATE' | 'SENSITIVE' | 'POOR' | 'VERY_POOR' | 'HAZARDOUS' | string;
  aqiTip?: string;
  boatsRunning: boolean;
  aartiVenue: 'Ghat' | 'Rooftop' | string;
  manualOverrideActive?: boolean;
  manualNote?: string;
  overrideUpdatedAt?: string | null;
  fetchedAt?: string;
  boatAddonsAffectedCount?: number;
  boatAddonsAffected?: AffectedBoatAddon[];
}

export async function getMarketConditions(refresh = false): Promise<GangaAirConditions> {
  const res = await fetch(`${API_BASE_URL}/api/market/conditions${refresh ? '?refresh=true' : ''}`, {
    credentials: 'include',
    redirect: 'manual',
  });
  if (!res.ok) {
    throw new Error('Failed to load Ganga & Air conditions');
  }
  return res.json();
}

export async function updateGhatStatus(payload: {
  boatsRunning?: boolean | null;
  aartiVenue?: 'Ghat' | 'Rooftop' | null;
  note?: string;
  clearOverride?: boolean;
}): Promise<GangaAirConditions> {
  const res = await fetch(`${API_BASE_URL}/api/hotel/ghat-status`, {
    method: 'PUT',
    headers: csrfHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    redirect: 'manual',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: 'Failed to update ghat status' }));
    throw new Error(err?.message || 'Failed to update ghat status');
  }
  return res.json();
}
