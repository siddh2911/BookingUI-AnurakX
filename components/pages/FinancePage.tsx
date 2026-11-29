import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Receipt,
  AlertCircle,
  Plus,
  Download,
  FileSpreadsheet,
  Pencil,
  Trash2,
  RefreshCw,
  Percent,
  Check,
  X,
} from 'lucide-react';
import { Room } from '../../types';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  ExpenseCategory,
  ExpensePayload,
  ExpenseRecord,
  MonthlyPnlReport,
  getMonthlyPnl,
  createExpense,
  updateExpense,
  deleteExpense,
  updateOtaCommissionRates,
  getPnlCsvUrl,
} from '../../services/financeApi';
import { generateOwnerStatementPdf } from '../../services/pdfGenerator';

interface FinancePageProps {
  rooms?: Room[];
}

const DONUT_COLORS = ['#0f172a', '#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];

const formatINR = (value: number) =>
  `₹${Math.round(Number(value || 0)).toLocaleString('en-IN')}`;

const getCurrentMonthStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const getTodayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export default function FinancePage({ rooms = [] }: FinancePageProps) {
  const [month, setMonth] = useState<string>(getCurrentMonthStr);
  const [pnl, setPnl] = useState<MonthlyPnlReport | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Expense form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formDate, setFormDate] = useState<string>(getTodayStr);
  const [formCategory, setFormCategory] = useState<ExpenseCategory>('LAUNDRY');
  const [formAmount, setFormAmount] = useState<string>('');
  const [formMethod, setFormMethod] = useState<string>('UPI');
  const [formRoom, setFormRoom] = useState<string>('');
  const [formNotes, setFormNotes] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // OTA commission editor
  const [editingRates, setEditingRates] = useState<boolean>(false);
  const [ratesDraft, setRatesDraft] = useState<Record<string, string>>({});

  const loadPnl = useCallback(async (targetMonth: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getMonthlyPnl(targetMonth);
      setPnl(data);
      const draft: Record<string, string> = {};
      Object.entries(data.otaCommissionRates || {}).forEach(([k, v]) => {
        draft[k] = String(v);
      });
      setRatesDraft(draft);
    } catch (err: any) {
      setError(err?.message || 'Failed to load financial statement.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPnl(month);
  }, [month, loadPnl]);

  const resetForm = () => {
    setEditingId(null);
    setFormDate(getTodayStr());
    setFormCategory('LAUNDRY');
    setFormAmount('');
    setFormMethod('UPI');
    setFormRoom('');
    setFormNotes('');
  };

  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = parseFloat(formAmount);
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      setError('Please enter a valid expense amount greater than 0.');
      return;
    }
    setIsSaving(true);
    setError(null);
    setFeedback(null);
    const payload: ExpensePayload = {
      date: formDate,
      category: formCategory,
      amount: numericAmt,
      method: formMethod,
      roomNumber: formRoom || undefined,
      notes: formNotes.trim() || undefined,
    };
    try {
      if (editingId != null) {
        await updateExpense(editingId, payload);
        setFeedback('Expense updated.');
      } else {
        await createExpense(payload);
        setFeedback('Expense logged.');
      }
      resetForm();
      await loadPnl(month);
    } catch (err: any) {
      setError(err?.message || 'Failed to save expense.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditClick = (exp: ExpenseRecord) => {
    setEditingId(exp.id);
    setFormDate(exp.date);
    setFormCategory(exp.category);
    setFormAmount(String(exp.amount));
    setFormMethod(exp.method || 'Cash');
    setFormRoom(exp.roomNumber || '');
    setFormNotes(exp.notes || '');
  };

  const handleDeleteClick = async (exp: ExpenseRecord) => {
    if (!window.confirm(`Delete ${exp.category} expense of ${formatINR(exp.amount)}?`)) return;
    setError(null);
    try {
      await deleteExpense(exp.id);
      setFeedback('Expense deleted.');
      await loadPnl(month);
    } catch (err: any) {
      setError(err?.message || 'Failed to delete expense.');
    }
  };

  const handleSaveRates = async () => {
    const parsed: Record<string, number> = {};
    Object.entries(ratesDraft).forEach(([k, v]) => {
      const num = parseFloat(v);
      if (Number.isFinite(num) && num >= 0) parsed[k] = num;
    });
    try {
      await updateOtaCommissionRates(parsed);
      setEditingRates(false);
      setFeedback('OTA commission rates updated.');
      await loadPnl(month);
    } catch (err: any) {
      setError(err?.message || 'Failed to save commission rates.');
    }
  };

  const cashDonutData = useMemo(() => {
    if (!pnl?.cashByMethod) return [];
    return Object.entries(pnl.cashByMethod)
      .filter(([, val]) => Number(val) > 0)
      .map(([name, value]) => ({ name, value: Number(value) }));
  }, [pnl]);

  const expenseCategoryData = useMemo(() => {
    if (!pnl?.expensesByCategory) return [];
    return Object.entries(pnl.expensesByCategory).map(([category, amount]) => ({
      category: category.replace('_', ' '),
      amount: Number(amount),
    }));
  }, [pnl]);

  const channelEntries = useMemo(() => {
    if (!pnl?.revenueByChannel) return [];
    return Object.entries(pnl.revenueByChannel).map(([channel, revenue]) => ({
      channel,
      revenue: Number(revenue),
      commission: Number(pnl.estimatedCommissionByChannel?.[channel] || 0),
    }));
  }, [pnl]);

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-500">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">
            Finance &amp; Owner Statement
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Cash collected, accrued channel revenue, operating expenses, and monthly P&amp;L.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
            aria-label="Select statement month"
          />
          <button
            type="button"
            onClick={() => loadPnl(month)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-sm"
          >
            <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <a
            href={getPnlCsvUrl(month)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-sm"
          >
            <FileSpreadsheet size={15} />
            Export CSV
          </a>
          <button
            type="button"
            disabled={!pnl}
            onClick={() => pnl && generateOwnerStatementPdf(pnl)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 shadow-sm"
          >
            <Download size={15} />
            Owner Statement (PDF)
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-emerald-600 hover:text-emerald-800">
            <X size={15} />
          </button>
        </div>
      )}

      {/* 5 KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Collected (Cash)</span>
            <Wallet size={16} className="text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {pnl ? formatINR(pnl.collectedTotal) : '—'}
          </div>
          <p className="text-xs text-slate-400 mt-1">Payments minus refunds</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Accrued Revenue</span>
            <TrendingUp size={16} className="text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {pnl ? formatINR(pnl.accruedTotal) : '—'}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Est. OTA Comm: {pnl ? formatINR(pnl.estimatedOtaCommissionTotal) : '—'}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Expenses</span>
            <TrendingDown size={16} className="text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {pnl ? formatINR(pnl.expensesTotal) : '—'}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {pnl?.expenses?.length || 0} entries in {month}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Net Cash</span>
            <Receipt size={16} className="text-indigo-600" />
          </div>
          <div className={`mt-2 text-2xl font-bold ${(pnl?.netCash || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            {pnl ? formatINR(pnl.netCash) : '—'}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Net Accrual: {pnl ? formatINR(pnl.netAccrual) : '—'}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Receivables</span>
            <AlertCircle size={16} className="text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-700">
            {pnl ? formatINR(pnl.outstandingReceivables) : '—'}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {pnl?.receivableBookings?.length || 0} checked-out unpaid
          </p>
        </div>
      </div>

      {/* Charts Row: Cash-by-Method Donut + Expenses by Category */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-1">Cash Collected by Payment Method</h2>
          <p className="text-xs text-slate-500 mb-4">UPI vs. Cash vs. Card &amp; Bank Transfer</p>
          {cashDonutData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">
              No positive cash inflows recorded in {month}.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={cashDonutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {cashDonutData.map((entry, idx) => (
                        <Cell key={entry.name} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: any) => formatINR(Number(v))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2">
                {cashDonutData.map((entry, idx) => (
                  <div key={entry.name} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-slate-700">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                      />
                      {entry.name}
                    </span>
                    <span className="font-semibold text-slate-900">{formatINR(entry.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-1">Expenses by Category</h2>
          <p className="text-xs text-slate-500 mb-4">Operating cost breakdown for {month}</p>
          {expenseCategoryData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">
              No expenses recorded in {month}.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={expenseCategoryData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip formatter={(v: any) => formatINR(Number(v))} />
                  <Bar dataKey="amount" fill="#0f172a" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Channel Revenue + Estimated OTA Commissions */}
      <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Accrued Revenue &amp; Estimated OTA Commissions</h2>
            <p className="text-xs text-slate-500">Prorated room nights within {month} (Asia/Kolkata)</p>
          </div>
          {!editingRates ? (
            <button
              type="button"
              onClick={() => setEditingRates(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <Percent size={13} /> Edit OTA % Rates
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveRates}
                className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-900 text-white"
              >
                <Check size={13} /> Save Rates
              </button>
              <button
                type="button"
                onClick={() => setEditingRates(false)}
                className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {editingRates && (
          <div className="mb-4 p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {Object.entries(ratesDraft).map(([channel, pct]) => (
              <label key={channel} className="block text-xs">
                <span className="font-semibold text-slate-700">{channel} (%)</span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  value={pct}
                  onChange={(e) => setRatesDraft((prev) => ({ ...prev, [channel]: e.target.value }))}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-sm"
                />
              </label>
            ))}
          </div>
        )}

        {channelEntries.length === 0 ? (
          <p className="text-sm text-slate-400">No accrued room revenue recorded for {month}.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase text-slate-400">
                  <th className="py-2.5 pr-4">Channel</th>
                  <th className="py-2.5 px-4 text-right">Accrued Revenue</th>
                  <th className="py-2.5 pl-4 text-right">Est. OTA Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {channelEntries.map((row) => (
                  <tr key={row.channel}>
                    <td className="py-2.5 pr-4 font-medium text-slate-800">{row.channel}</td>
                    <td className="py-2.5 px-4 text-right font-semibold text-slate-900">{formatINR(row.revenue)}</td>
                    <td className="py-2.5 pl-4 text-right text-rose-600 font-medium">
                      {row.commission > 0 ? formatINR(row.commission) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Expense Entry Form + Expense Ledger Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmitExpense}
          className="lg:col-span-4 bg-white rounded-2xl p-6 border border-slate-100 shadow-sm space-y-4 h-fit"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              {editingId != null ? 'Edit Expense' : 'Log Operating Expense'}
            </h2>
            {editingId != null && (
              <button type="button" onClick={resetForm} className="text-xs text-slate-500 hover:text-slate-800">
                Cancel edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
              <input
                type="date"
                required
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (₹)</label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                placeholder="e.g. 1200"
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Method</label>
              <select
                value={formMethod}
                onChange={(e) => setFormMethod(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Room (Optional)</label>
            <select
              value={formRoom}
              onChange={(e) => setFormRoom(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="">Whole Property</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.number}>Room {r.number}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
            <textarea
              rows={2}
              placeholder="Vendor, invoice #, description..."
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
          >
            <Plus size={16} />
            {isSaving ? 'Saving...' : editingId != null ? 'Update Expense' : 'Add Expense'}
          </button>
        </form>

        <div className="lg:col-span-8 bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-4">Expenses Ledger ({month})</h2>
          {!pnl || pnl.expenses.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No operating expenses logged for {month} yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase text-slate-400">
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Scope</th>
                    <th className="py-2.5 px-3">Method</th>
                    <th className="py-2.5 px-3">Notes</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pnl.expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 whitespace-nowrap text-slate-600">{exp.date}</td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                          {exp.category.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {exp.roomNumber ? `Room ${exp.roomNumber}` : 'Property'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{exp.method}</td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-[200px] truncate" title={exp.notes || ''}>
                        {exp.notes || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                        {formatINR(exp.amount)}
                      </td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleEditClick(exp)}
                          className="p-1.5 text-slate-500 hover:text-slate-900"
                          title="Edit"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClick(exp)}
                          className="p-1.5 text-slate-400 hover:text-rose-600"
                          title="Delete"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Outstanding Receivables Table (Checked-Out with Unpaid Balance) */}
      {pnl && pnl.receivableBookings && pnl.receivableBookings.length > 0 && (
        <div className="bg-white rounded-2xl p-6 border border-amber-200/70 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-3">
            Outstanding Receivables (Checked-Out Guests)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase text-slate-400">
                  <th className="py-2 pr-4">Guest</th>
                  <th className="py-2 px-4">Room</th>
                  <th className="py-2 px-4">Checked Out</th>
                  <th className="py-2 pl-4 text-right">Unpaid Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pnl.receivableBookings.map((rec) => (
                  <tr key={rec.bookingId}>
                    <td className="py-2.5 pr-4 font-medium text-slate-800">{rec.guestName}</td>
                    <td className="py-2.5 px-4 text-slate-600">Room {rec.roomNumber}</td>
                    <td className="py-2.5 px-4 text-slate-600">{rec.checkOutDate}</td>
                    <td className="py-2.5 pl-4 text-right font-bold text-amber-700">{formatINR(rec.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
