import { API_BASE_URL } from '../constants/api';
import { csrfHeaders } from './csrf';

export type GuestIdType = 'AADHAAR' | 'PASSPORT' | 'DL' | 'VOTER';

export interface GuestRegistrationRecord {
  id?: number;
  bookingId?: number;
  adultIndex?: number;
  fullName: string;
  nationality: string;
  foreignGuest?: boolean;
  idType: GuestIdType | string;
  idNumber?: string; // Input field (masked on backend for Aadhaar)
  idNumberMasked: string;
  passportNo: string;
  visaNo: string;
  visaType: string;
  arrivedFrom: string;
  nextDestination: string;
  purpose: string;
  formCSubmittedAt?: string | null;
  formCReference: string;
  markFormCSubmitted?: boolean;
  hasIdPhoto?: boolean;
  updatedAt?: string | null;
}

export interface RegistrationSummary {
  bookingId: number;
  totalRegistered: number;
  withValidId: number;
  foreignFormCPending: number;
}

export interface FormCDueItem {
  registrationId: number;
  bookingId: number;
  roomNumber: string;
  guestName: string;
  nationality: string;
  passportNo: string;
  checkInDate: string | null;
  hoursElapsed: number;
  hoursRemaining: number;
  overdue: boolean;
}

export interface GuestRegisterEntry extends GuestRegistrationRecord {
  roomNumber: string;
  checkInDate: string;
  checkOutDate: string;
  bookingStatus: string;
  mobileNumber: string;
}

async function handleJson<T>(res: Response, fallbackMsg: string): Promise<T> {
  if (res.type === 'opaqueredirect' || res.status === 0 || res.status === 302 || res.status === 401) {
    throw new Error('AUTH_EXPIRED');
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: fallbackMsg }));
    throw new Error(err?.message || fallbackMsg);
  }
  return res.json();
}

export async function getBookingRegistrations(bookingId: string | number): Promise<GuestRegistrationRecord[]> {
  const res = await fetch(`${API_BASE_URL}/api/bookings/${encodeURIComponent(String(bookingId))}/registration`, {
    credentials: 'include',
    redirect: 'manual',
  });
  return handleJson<GuestRegistrationRecord[]>(res, 'Failed to load guest registrations');
}

export async function getBookingRegistrationSummary(bookingId: string | number): Promise<RegistrationSummary> {
  const res = await fetch(`${API_BASE_URL}/api/bookings/${encodeURIComponent(String(bookingId))}/registration/summary`, {
    credentials: 'include',
    redirect: 'manual',
  });
  return handleJson<RegistrationSummary>(res, 'Failed to check registration summary');
}

export async function saveBookingRegistrations(
  bookingId: string | number,
  adults: GuestRegistrationRecord[]
): Promise<GuestRegistrationRecord[]> {
  const res = await fetch(`${API_BASE_URL}/api/bookings/${encodeURIComponent(String(bookingId))}/registration`, {
    method: 'PUT',
    headers: csrfHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    redirect: 'manual',
    body: JSON.stringify(adults),
  });
  return handleJson<GuestRegistrationRecord[]>(res, 'Failed to save guest registration');
}

export async function uploadRegistrationIdPhoto(
  bookingId: string | number,
  regId: number,
  file: File
): Promise<GuestRegistrationRecord> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(
    `${API_BASE_URL}/api/bookings/${encodeURIComponent(String(bookingId))}/registration/${regId}/photo`,
    {
      method: 'POST',
      headers: csrfHeaders(),
      credentials: 'include',
      redirect: 'manual',
      body: form,
    }
  );
  return handleJson<GuestRegistrationRecord>(res, 'Failed to upload encrypted ID photo');
}

export async function fetchDecryptedIdPhotoBlobUrl(bookingId: string | number, regId: number): Promise<string> {
  const res = await fetch(
    `${API_BASE_URL}/api/bookings/${encodeURIComponent(String(bookingId))}/registration/${regId}/photo`,
    {
      credentials: 'include',
      redirect: 'manual',
    }
  );
  if (!res.ok) {
    throw new Error('Could not load encrypted ID photo');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function getFormCDue(): Promise<FormCDueItem[]> {
  const res = await fetch(`${API_BASE_URL}/api/compliance/form-c-due`, {
    credentials: 'include',
    redirect: 'manual',
  });
  return handleJson<FormCDueItem[]>(res, 'Failed to load Form C alerts');
}

export async function getGuestRegisterEntries(from: string, to: string): Promise<GuestRegisterEntry[]> {
  const qs = new URLSearchParams();
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  const res = await fetch(`${API_BASE_URL}/api/compliance/register?${qs.toString()}`, {
    credentials: 'include',
    redirect: 'manual',
  });
  return handleJson<GuestRegisterEntry[]>(res, 'Failed to load guest register');
}
