import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Plus,
  Trash2,
  Upload,
  Eye,
  Save,
  AlertTriangle,
  CheckCircle2,
  Globe,
  Loader2,
} from 'lucide-react';
import { Booking } from '../../types';
import {
  GuestRegistrationRecord,
  getBookingRegistrations,
  saveBookingRegistrations,
  uploadRegistrationIdPhoto,
  fetchDecryptedIdPhotoBlobUrl,
} from '../../services/complianceApi';

interface Props {
  booking: Booking;
}

const isForeign = (nat?: string) => {
  const n = (nat || '').trim().toLowerCase();
  if (!n) return false;
  return !(n === 'india' || n === 'indian' || n === 'in' || n === 'bharat');
};

const emptyAdult = (defaultName = ''): GuestRegistrationRecord => ({
  fullName: defaultName,
  nationality: 'India',
  idType: 'AADHAAR',
  idNumber: '',
  idNumberMasked: '',
  passportNo: '',
  visaNo: '',
  visaType: '',
  arrivedFrom: '',
  nextDestination: '',
  purpose: 'Pilgrimage',
  formCReference: '',
  formCSubmittedAt: null,
  hasIdPhoto: false,
});

const GuestRegistrationTab: React.FC<Props> = ({ booking }) => {
  const [adults, setAdults] = useState<GuestRegistrationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getBookingRegistrations(booking.id)
      .then((rows) => {
        if (cancelled) return;
        if (rows.length > 0) {
          setAdults(rows.map((r) => ({ ...r, idNumber: '' })));
        } else {
          setAdults([emptyAdult(booking.guestName || '')]);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err?.message || 'Failed to load guest registrations.');
          setAdults([emptyAdult(booking.guestName || '')]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [booking.id, booking.guestName]);

  const updateRow = (idx: number, patch: Partial<GuestRegistrationRecord>) => {
    setAdults((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      const saved = await saveBookingRegistrations(booking.id, adults);
      setAdults(saved.map((r) => ({ ...r, idNumber: '' })));
      setSavedNotice('Guest registration saved securely (Aadhaar masked to last 4 digits).');
    } catch (err: any) {
      setError(err?.message || 'Failed to save guest registration.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadPhoto = async (regId: number, file: File) => {
    setUploadingId(regId);
    setError(null);
    try {
      const updated = await uploadRegistrationIdPhoto(booking.id, regId, file);
      setAdults((prev) =>
        prev.map((row) => (row.id === regId ? { ...updated, idNumber: '' } : row))
      );
      setSavedNotice('Encrypted ID photo stored in vault.');
    } catch (err: any) {
      setError(err?.message || 'Failed to upload ID photo.');
    } finally {
      setUploadingId(null);
    }
  };

  const handleViewPhoto = async (regId: number) => {
    setError(null);
    try {
      const url = await fetchDecryptedIdPhotoBlobUrl(booking.id, regId);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err: any) {
      setError(err?.message || 'Unable to open encrypted ID photo.');
    }
  };

  if (loading) {
    return (
      <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 size={16} className="animate-spin" /> Loading guest register...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
        <div className="flex items-start gap-2.5 text-xs text-slate-600">
          <ShieldCheck size={16} className="text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-slate-800">Police Guest Register &amp; FRRO Form C</p>
            <p className="mt-0.5">
              Aadhaar is strictly masked to the last 4 digits on save. Every ID view is recorded in the Audit Log.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setAdults((prev) => [...prev, emptyAdult('')])}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <Plus size={13} /> Add Adult
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 flex items-center gap-2">
          <AlertTriangle size={14} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {savedNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700 flex items-center gap-2">
          <CheckCircle2 size={14} className="shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="space-y-4 max-h-[52vh] overflow-y-auto pr-1">
        {adults.map((row, idx) => {
          const foreign = isForeign(row.nationality);
          const formCDone = Boolean(row.formCSubmittedAt);
          return (
            <div key={row.id ?? `new-${idx}`} className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Adult #{idx + 1}
                  </span>
                  {foreign && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        formCDone
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      <Globe size={10} />
                      {formCDone ? 'Form C Submitted' : 'Foreign Guest · Form C Required (24h)'}
                    </span>
                  )}
                </div>
                {adults.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setAdults((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-rose-600 p-1"
                    title="Remove adult"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Full Name (as on ID)</label>
                  <input
                    type="text"
                    value={row.fullName}
                    onChange={(e) => updateRow(idx, { fullName: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    placeholder="Full legal name"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nationality</label>
                  <input
                    type="text"
                    value={row.nationality}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateRow(idx, {
                        nationality: val,
                        idType: isForeign(val) ? 'PASSPORT' : row.idType || 'AADHAAR',
                      });
                    }}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    placeholder="India, Japan, USA..."
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">ID Type</label>
                  <select
                    value={row.idType || 'AADHAAR'}
                    onChange={(e) => updateRow(idx, { idType: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    <option value="AADHAAR">Aadhaar (last 4 stored)</option>
                    <option value="PASSPORT">Passport</option>
                    <option value="DL">Driving Licence</option>
                    <option value="VOTER">Voter ID</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    ID Number {row.idNumberMasked ? `(Saved: ${row.idNumberMasked})` : ''}
                  </label>
                  <input
                    type="text"
                    value={row.idNumber ?? ''}
                    onChange={(e) => updateRow(idx, { idNumber: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    placeholder={
                      row.idNumberMasked
                        ? `Current: ${row.idNumberMasked} (type to replace)`
                        : row.idType === 'AADHAAR'
                        ? 'Enter last 4 or 12 digits (masked on save)'
                        : 'Enter ID number'
                    }
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Arrived From</label>
                  <input
                    type="text"
                    value={row.arrivedFrom}
                    onChange={(e) => updateRow(idx, { arrivedFrom: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    placeholder="e.g. Kolkata / New Delhi"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Next Destination</label>
                  <input
                    type="text"
                    value={row.nextDestination}
                    onChange={(e) => updateRow(idx, { nextDestination: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    placeholder="e.g. Prayagraj / Ayodhya"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Purpose of Visit</label>
                  <input
                    type="text"
                    value={row.purpose}
                    onChange={(e) => updateRow(idx, { purpose: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    placeholder="Pilgrimage / Tourism / Business / Family"
                  />
                </div>
              </div>

              {foreign && (
                <div className="pt-3 border-t border-rose-100 bg-rose-50/40 -mx-4 px-4 pb-1 space-y-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                    FRRO Form C Details (Foreign National)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Passport No.</label>
                      <input
                        type="text"
                        value={row.passportNo}
                        onChange={(e) => updateRow(idx, { passportNo: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Visa No.</label>
                      <input
                        type="text"
                        value={row.visaNo}
                        onChange={(e) => updateRow(idx, { visaNo: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Visa Type</label>
                      <input
                        type="text"
                        value={row.visaType}
                        onChange={(e) => updateRow(idx, { visaType: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                        placeholder="e-Tourist / Business"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Form C Reference No.</label>
                      <input
                        type="text"
                        value={row.formCReference}
                        onChange={(e) => updateRow(idx, { formCReference: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                        placeholder="FRRO Reference ID"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(row.formCSubmittedAt || row.markFormCSubmitted)}
                        onChange={(e) =>
                          updateRow(idx, {
                            markFormCSubmitted: e.target.checked,
                            formCSubmittedAt: e.target.checked ? row.formCSubmittedAt || new Date().toISOString() : null,
                          })
                        }
                        className="rounded border-slate-300"
                      />
                      Form C submitted on FRRO portal
                    </label>
                  </div>
                </div>
              )}

              {/* Encrypted ID Photo Vault (available once adult row is saved) */}
              {row.id && (
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-500">
                    {row.hasIdPhoto ? 'Encrypted ID photo stored in vault' : 'No ID photo uploaded yet'}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                      <Upload size={12} />
                      <span>{uploadingId === row.id ? 'Encrypting...' : row.hasIdPhoto ? 'Replace Photo' : 'Upload ID Photo'}</span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        disabled={uploadingId === row.id}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file && row.id) handleUploadPhoto(row.id, file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {row.hasIdPhoto && (
                      <button
                        type="button"
                        onClick={() => row.id && handleViewPhoto(row.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800"
                      >
                        <Eye size={12} /> View ID (Audit Logged)
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="w-full flex justify-center items-center gap-2 py-3 bg-slate-900 text-white rounded-xl font-bold hover:bg-slate-800 transition disabled:opacity-50"
      >
        {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
        {saving ? 'Saving Registration...' : 'Save Guest Registration'}
      </button>
    </div>
  );
};

export default GuestRegistrationTab;
