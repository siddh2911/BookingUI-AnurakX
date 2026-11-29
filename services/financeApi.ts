import { API_BASE_URL } from '../constants/api';
import { csrfHeaders } from './csrf';

export type ExpenseCategory =
  | 'LAUNDRY'
  | 'STAFF'
  | 'UTILITIES'
  | 'MAINTENANCE'
  | 'SUPPLIES'
  | 'OTA_COMMISSION'
  | 'OTHER';

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: 'LAUNDRY', label: 'Laundry' },
  { value: 'STAFF', label: 'Staff' },
  { value: 'UTILITIES', label: 'Utilities' },
  { value: 'MAINTENANCE', label: 'Maintenance' },
  { value: 'SUPPLIES', label: 'Supplies' },
  { value: 'OTA_COMMISSION', label: 'OTA Commission' },
  { value: 'OTHER', label: 'Other' },
];

export const PAYMENT_METHODS = ['UPI', 'Cash', 'Bank Transfer', 'Credit Card', 'Online Gateway'];

export interface ExpenseRecord {
  id: number;
  date: string;
  category: ExpenseCategory;
  amount: number;
  method: string;
  roomNumber?: string | null;
  maintenanceTaskId?: string | null;
  notes?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
}

export interface ExpensePayload {
  date: string;
  category: ExpenseCategory;
  amount: number;
  method: string;
  roomNumber?: string;
  maintenanceTaskId?: string;
  notes?: string;
}

export interface ReceivableBooking {
  bookingId: number;
  guestName: string;
  roomNumber: string;
  checkOutDate: string;
  balance: number;
}

export interface MonthlyPnlReport {
  month: string;
  hotelName: string;
  collectedTotal: number;
  accruedTotal: number;
  expensesTotal: number;
  estimatedOtaCommissionTotal: number;
  netCash: number;
  netAccrual: number;
  outstandingReceivables: number;
  cashByMethod: Record<string, number>;
  revenueByChannel: Record<string, number>;
  estimatedCommissionByChannel: Record<string, number>;
  expensesByCategory: Record<string, number>;
  otaCommissionRates: Record<string, number>;
  receivableBookings: ReceivableBooking[];
  expenses: ExpenseRecord[];
}

async function handleJson<T>(res: Response, fallbackMsg: string): Promise<T> {
  if (res.status === 401 || res.status === 403) {
    throw new Error('Admin authentication required for Finance.');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `${fallbackMsg} (HTTP ${res.status})`);
  }
  return res.json();
}

export const getMonthlyPnl = async (month: string): Promise<MonthlyPnlReport> => {
  const res = await fetch(`${API_BASE_URL}/api/finance/pnl?month=${encodeURIComponent(month)}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return handleJson<MonthlyPnlReport>(res, 'Failed to load monthly P&L');
};

export const createExpense = async (payload: ExpensePayload): Promise<ExpenseRecord> => {
  const res = await fetch(`${API_BASE_URL}/api/finance/expenses`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify(payload),
  });
  return handleJson<ExpenseRecord>(res, 'Failed to create expense');
};

export const updateExpense = async (id: number, payload: ExpensePayload): Promise<ExpenseRecord> => {
  const res = await fetch(`${API_BASE_URL}/api/finance/expenses/${id}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify(payload),
  });
  return handleJson<ExpenseRecord>(res, 'Failed to update expense');
};

export const deleteExpense = async (id: number): Promise<void> => {
  const res = await fetch(`${API_BASE_URL}/api/finance/expenses/${id}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { ...csrfHeaders() },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('Admin authentication required for Finance.');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Failed to delete expense (HTTP ${res.status})`);
  }
};

export const updateOtaCommissionRates = async (rates: Record<string, number>): Promise<Record<string, number>> => {
  const res = await fetch(`${API_BASE_URL}/api/finance/ota-commissions`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify(rates),
  });
  return handleJson<Record<string, number>>(res, 'Failed to update OTA commission rates');
};

export const getPnlCsvUrl = (month: string): string =>
  `${API_BASE_URL}/api/finance/pnl.csv?month=${encodeURIComponent(month)}`;
