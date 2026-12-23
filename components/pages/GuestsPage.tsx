import React, { useState, useEffect, useCallback } from 'react';
import { GUEST_LANGUAGE_OPTIONS } from '../../translations';
import {
  Search,
  Crown,
  Users,
  Calendar,
  Phone,
  Mail,
  Tag,
  Plus,
  X,
  Save,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  GuestSummary,
  GuestProfile,
  listGuests,
  getGuestProfile,
  updateGuestProfile,
  deleteGuest,
} from '../../services/guestApi';

interface GuestsPageProps {
  isAdmin?: boolean;
  onNewBookingForGuest?: (guest: { fullName: string; mobile: string; email?: string | null }) => void;
  onGuestDeleted?: () => void;
}

const formatINR = (val?: number | null) =>
  val == null ? '—' : `₹${Math.round(Number(val)).toLocaleString('en-IN')}`;

export default function GuestsPage({ isAdmin = false, onNewBookingForGuest, onGuestDeleted }: GuestsPageProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(0);
  const [guests, setGuests] = useState<GuestSummary[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Profile drawer state
  const [selectedProfile, setSelectedProfile] = useState<GuestProfile | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  const [editNotes, setEditNotes] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editVip, setEditVip] = useState(false);
  const [editLang, setEditLang] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [guestToDelete, setGuestToDelete] = useState<{ id: number; fullName: string; stays: number } | null>(null);
  const [isDeletingGuest, setIsDeletingGuest] = useState(false);

  const handleConfirmDeleteGuest = async () => {
    if (!guestToDelete || !isAdmin) return;
    setIsDeletingGuest(true);
    setError(null);
    try {
      await deleteGuest(guestToDelete.id);
      if (selectedProfile?.id === guestToDelete.id) {
        setSelectedProfile(null);
      }
      setGuestToDelete(null);
      await loadGuests();
      onGuestDeleted?.();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete guest data.');
    } finally {
      setIsDeletingGuest(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadGuests = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await listGuests(debouncedSearch, page, 25);
      setGuests(data.content || []);
      setTotalElements(data.totalElements || 0);
      setTotalPages(data.totalPages || 0);
    } catch (err: any) {
      setError(err?.message || 'Failed to load guests.');
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, page]);

  useEffect(() => {
    loadGuests();
  }, [loadGuests]);

  const openProfile = async (guestId: number) => {
    setIsLoadingProfile(true);
    setSaveMessage(null);
    try {
      const profile = await getGuestProfile(guestId);
      setSelectedProfile(profile);
      setEditNotes(profile.notes || '');
      setEditTags((profile.tags || []).join(', '));
      setEditVip(Boolean(profile.vip));
      setEditLang(profile.preferredLanguage || '');
    } catch (err: any) {
      setError(err?.message || 'Failed to load guest profile.');
    } finally {
      setIsLoadingProfile(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProfile || !isAdmin) return;
    setIsSavingProfile(true);
    setSaveMessage(null);
    try {
      const parsedTags = editTags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await updateGuestProfile(selectedProfile.id, {
        notes: editNotes,
        tags: parsedTags,
        vip: editVip,
        preferredLanguage: editLang,
      });
      setSelectedProfile(updated);
      setSaveMessage('Guest profile updated.');
      await loadGuests();
    } catch (err: any) {
      setError(err?.message || 'Failed to save guest profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">Guest CRM</h1>
          <p className="text-sm text-slate-500 mt-1">
            Repeat guests, stay history, preferences, and VIP profiles ({totalElements} total)
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative w-full md:w-72">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search guest name, phone, email, tags..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-white text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear guest search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={loadGuests}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-sm"
          >
            <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Guests Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="py-16 text-center text-sm text-slate-400">Loading guest directory...</div>
        ) : guests.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400">
            <Users size={32} className="mx-auto mb-2 text-slate-300" />
            No guests found{debouncedSearch ? ` matching "${debouncedSearch}"` : ''}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-100 text-xs uppercase text-slate-500">
                  <th className="px-4 py-3">Guest</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3 text-center">Stays / Nights</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Lifetime Paid</th>}
                  <th className="px-4 py-3">Last / Next Stay</th>
                  <th className="px-4 py-3">Tags</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {guests.map((g) => (
                  <tr
                    key={g.id}
                    onClick={() => openProfile(g.id)}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{g.fullName || 'Guest'}</span>
                        {g.vip && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            <Crown size={10} /> VIP
                          </span>
                        )}
                        {g.stays >= 2 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            <Sparkles size={10} /> Repeat
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="font-mono">{g.mobile || '—'}</div>
                      {g.email && <div className="text-slate-400 truncate max-w-[200px]">{g.email}</div>}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-slate-800">
                      {g.stays} <span className="text-slate-400 font-normal">/ {g.nights}n</span>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right font-bold text-emerald-700">
                        {formatINR(g.lifetimeNetPaid)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>Last: {g.lastStay || '—'}</div>
                      {g.nextStay && <div className="text-blue-600 font-semibold">Next: {g.nextStay}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {(g.tags || []).slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setGuestToDelete({ id: g.id, fullName: g.fullName || 'Guest', stays: g.stays });
                          }}
                          title="Delete guest data"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 bg-slate-50/40 text-xs text-slate-600">
            <span>
              Page {page + 1} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage(0)}
                title="First page"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronsLeft size={14} /> First
              </button>
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                Next <ChevronRight size={14} />
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage(totalPages - 1)}
                title="Last page"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                Last <ChevronsRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Guest Profile Drawer */}
      {(selectedProfile || isLoadingProfile) && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs"
          onClick={() => setSelectedProfile(null)}
        >
          <div
            className="w-full max-w-lg bg-white h-full shadow-2xl overflow-y-auto p-6 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            {isLoadingProfile || !selectedProfile ? (
              <div className="py-20 text-center text-sm text-slate-400">Loading profile...</div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold text-slate-900">{selectedProfile.fullName}</h2>
                      {selectedProfile.vip && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                          <Crown size={12} /> VIP
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 space-y-0.5 text-xs text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <Phone size={12} /> <span className="font-mono">{selectedProfile.mobile}</span>
                      </div>
                      {selectedProfile.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail size={12} /> <span>{selectedProfile.email}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProfile(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Quick Stats */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-center">
                    <div className="text-[11px] uppercase font-bold text-slate-400">Stays</div>
                    <div className="text-lg font-bold text-slate-900">{selectedProfile.stays}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-center">
                    <div className="text-[11px] uppercase font-bold text-slate-400">Nights</div>
                    <div className="text-lg font-bold text-slate-900">{selectedProfile.nights}</div>
                  </div>
                  {isAdmin && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100 text-center">
                      <div className="text-[11px] uppercase font-bold text-emerald-700">Lifetime Paid</div>
                      <div className="text-lg font-bold text-emerald-800">
                        {formatINR(selectedProfile.lifetimeNetPaid)}
                      </div>
                    </div>
                  )}
                </div>

                {isAdmin && onNewBookingForGuest && (
                  <button
                    type="button"
                    onClick={() => {
                      onNewBookingForGuest({
                        fullName: selectedProfile.fullName,
                        mobile: selectedProfile.mobile,
                        email: selectedProfile.email,
                      });
                      setSelectedProfile(null);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 shadow-sm"
                  >
                    <Plus size={16} /> New Booking for this Guest
                  </button>
                )}

                {/* Editable CRM Notes & Tags (Admin only) */}
                {isAdmin && (
                  <form onSubmit={handleSaveProfile} className="space-y-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                        Preferences &amp; CRM Notes
                      </h3>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editVip}
                          onChange={(e) => setEditVip(e.target.checked)}
                          className="rounded accent-amber-600"
                        />
                        Mark as VIP
                      </label>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1 flex items-center gap-1">
                        <Tag size={12} /> Tags (comma-separated)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Vegetarian, Early Check-In, Family"
                        value={editTags}
                        onChange={(e) => setEditTags(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Preferred Language (TV &amp; Messages)</label>
                      <select
                        value={editLang || 'en'}
                        onChange={(e) => setEditLang(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                      >
                        {GUEST_LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Staff Notes</label>
                      <textarea
                        rows={3}
                        placeholder="Allergies, pillow preference, early check-in, airport pickup..."
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                      />
                    </div>

                    {saveMessage && (
                      <p className="text-xs text-emerald-700 font-semibold">{saveMessage}</p>
                    )}

                    <button
                      type="submit"
                      disabled={isSavingProfile}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
                    >
                      <Save size={15} /> {isSavingProfile ? 'Saving...' : 'Save Guest Profile'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setGuestToDelete({
                          id: selectedProfile.id,
                          fullName: selectedProfile.fullName || 'Guest',
                          stays: selectedProfile.stays,
                        })
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-semibold transition"
                    >
                      <Trash2 size={15} /> Delete Guest Data
                    </button>
                  </form>
                )}

                {/* Stay Timeline */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                    <Calendar size={14} /> Stay Timeline ({selectedProfile.stayHistory?.length || 0})
                  </h3>
                  <div className="space-y-2.5">
                    {(selectedProfile.stayHistory || []).map((stay) => (
                      <div
                        key={stay.bookingId}
                        className="p-3.5 rounded-xl border border-slate-200/80 bg-white flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-slate-900">
                            Room {stay.roomNumber} · {stay.nights} night{stay.nights === 1 ? '' : 's'}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {stay.checkInDate} → {stay.checkOutDate}
                            {stay.source ? ` · ${stay.source}` : ''}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                            {stay.status}
                          </span>
                          {isAdmin && stay.totalAmount != null && (
                            <div className="text-xs font-semibold text-slate-700 mt-1">
                              {formatINR(stay.totalPaid)} / {formatINR(stay.totalAmount)}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Delete Guest Confirmation Modal */}
      {isAdmin && guestToDelete && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => !isDeletingGuest && setGuestToDelete(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-100 text-rose-600 shrink-0">
                <Trash2 size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Guest Data?</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  This will permanently delete <b>{guestToDelete.fullName}</b>
                  {guestToDelete.stays > 0
                    ? ` along with ${guestToDelete.stays} linked booking(s), payments, and ID registrations`
                    : ' and all associated profile records'}
                  . This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeletingGuest}
                onClick={() => setGuestToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingGuest}
                onClick={handleConfirmDeleteGuest}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {isDeletingGuest ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
