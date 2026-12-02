import React, { useEffect, useState } from 'react';
import { ShieldCheck, Download, RefreshCw, AlertTriangle, Globe, CheckCircle2, Clock } from 'lucide-react';
import {
  FormCDueItem,
  GuestRegisterEntry,
  getFormCDue,
  getGuestRegisterEntries,
} from '../../services/complianceApi';
import { generateGuestRegisterPdf } from '../../services/pdfGenerator';

const isoDateOffset = (daysOffset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
};

const GuestRegisterPage: React.FC = () => {
  const [fromDate, setFromDate] = useState(() => isoDateOffset(-30));
  const [toDate, setToDate] = useState(() => isoDateOffset(1));
  const [entries, setEntries] = useState<GuestRegisterEntry[]>([]);
  const [formCDue, setFormCDue] = useState<FormCDueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [regRows, dueRows] = await Promise.all([
        getGuestRegisterEntries(fromDate, toDate),
        getFormCDue(),
      ]);
      setEntries(regRows);
      setFormCDue(dueRows);
    } catch (err: any) {
      setError(err?.message || 'Failed to load guest register.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [fromDate, toDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-700">
            <ShieldCheck size={14} /> Compliance · Police Register &amp; FRRO Form C
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1" style={{ fontFamily: '"Playfair Display", serif' }}>
            Guest Register &amp; Form C
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Aadhaar numbers are strictly masked to the last 4 digits. Every view/export is audit-logged.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => generateGuestRegisterPdf(entries, fromDate, toDate)}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 shadow-sm"
          >
            <Download size={14} /> Download Register PDF
          </button>
        </div>
      </div>

      {/* Form C Pending 24h Alert Strip */}
      {formCDue.length > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-4 space-y-3">
          <div className="flex items-center gap-2 text-rose-800 font-bold text-sm">
            <AlertTriangle size={16} />
            FRRO Form C Pending ({formCDue.length} foreign {formCDue.length === 1 ? 'guest' : 'guests'} — must be submitted within 24h of arrival)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {formCDue.map((item) => (
              <div key={item.registrationId} className="bg-white rounded-xl border border-rose-200 p-3 flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900">{item.guestName}</div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Room {item.roomNumber} · {item.nationality}
                    {item.passportNo ? ` · Passport ${item.passportNo}` : ''}
                  </div>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold ${
                    item.overdue ? 'bg-rose-600 text-white' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <Clock size={11} />
                  {item.overdue ? 'OVERDUE' : `Due in ${item.hoursRemaining}h`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Date Range Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">From Check-in Date</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">To Check-in Date</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        <div className="text-xs text-slate-500 ml-auto">
          Showing <span className="font-bold text-slate-800">{entries.length}</span> registered adult(s)
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Register Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Room</th>
                <th className="py-3 px-4">Stay Dates</th>
                <th className="py-3 px-4">Guest Name</th>
                <th className="py-3 px-4">Nationality</th>
                <th className="py-3 px-4">ID Type &amp; Masked No.</th>
                <th className="py-3 px-4">Route &amp; Purpose</th>
                <th className="py-3 px-4">FRRO Form C</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    {loading ? 'Loading register entries...' : 'No guest ID registrations recorded in this date range.'}
                  </td>
                </tr>
              ) : (
                entries.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold text-slate-900">Room {e.roomNumber || '-'}</td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {e.checkInDate} → {e.checkOutDate}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{e.fullName || '-'}</div>
                      {e.mobileNumber && <div className="text-[11px] text-slate-400">{e.mobileNumber}</div>}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                        {e.foreignGuest && <Globe size={12} className="text-rose-500" />}
                        {e.nationality || 'India'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-700">
                      <span className="font-sans font-semibold text-slate-500 mr-1.5">{e.idType || '-'}</span>
                      {e.foreignGuest && e.passportNo ? e.passportNo : (e.idNumberMasked || '-')}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <div>{e.arrivedFrom || '-'} → {e.nextDestination || '-'}</div>
                      {e.purpose && <div className="text-[11px] text-slate-400">{e.purpose}</div>}
                    </td>
                    <td className="py-3 px-4">
                      {!e.foreignGuest ? (
                        <span className="text-slate-400">Domestic</span>
                      ) : e.formCSubmittedAt ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                          <CheckCircle2 size={11} /> {e.formCReference || 'Submitted'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold">
                          <AlertTriangle size={11} /> Pending
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default GuestRegisterPage;
