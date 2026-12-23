import React, { useState, useEffect, useCallback } from 'react';
import {
  Newspaper,
  Calendar,
  TrendingUp,
  RefreshCw,
  ExternalLink,
  Flame,
  Sparkles,
  IndianRupee,
  Check,
  MapPin,
  X,
  AlertTriangle,
  ShieldCheck,
  Pencil,
} from 'lucide-react';
import { Room } from '../../types';
import { useTheme } from '../../hooks/useTheme';
import {
  VaranasiEventsResponse,
  VaranasiUpcomingEvent,
  getVaranasiEvents,
  updateRoomNightlyPrice,
  saveFestivalDateOverride,
} from '../../services/marketApi';
import { UseVaranasiEventsResult } from '../../hooks/useVaranasiEvents';

interface VaranasiEventsCardProps {
  rooms?: Room[];
  isAdmin?: boolean;
  onRatesUpdated?: () => void;
  externalState?: UseVaranasiEventsResult;
}

export const VaranasiEventsCard: React.FC<VaranasiEventsCardProps> = ({
  rooms = [],
  isAdmin = false,
  onRatesUpdated,
  externalState,
}) => {
  const { theme } = useTheme();
  const night = theme === 'night';

  const [localData, setLocalData] = useState<VaranasiEventsResponse | null>(null);
  const [activeTab, setActiveTab] = useState<'weekly' | 'events' | 'news'>('weekly');
  const [newsTopicFilter, setNewsTopicFilter] = useState<string>('ALL');
  const [newsSearch, setNewsSearch] = useState<string>('');
  const [visibleNewsCount, setVisibleNewsCount] = useState<number>(15);
  const [localLoading, setLocalLoading] = useState<boolean>(!externalState);
  const [localError, setLocalError] = useState<string | null>(null);

  const data = externalState ? externalState.data : localData;
  const isLoading = externalState ? externalState.isLoading : localLoading;
  const error = localError || (externalState ? externalState.error : null);
  const setError = setLocalError;

  // Quick rate adjuster state
  const [showRatePanel, setShowRatePanel] = useState<boolean>(false);
  const [selectedRoom, setSelectedRoom] = useState<string>('ALL');
  const [newPrice, setNewPrice] = useState<string>('');
  const [isSavingRate, setIsSavingRate] = useState<boolean>(false);
  const [rateFeedback, setRateFeedback] = useState<string | null>(null);

  // Festival date override state
  const [editingFestivalId, setEditingFestivalId] = useState<string | null>(null);
  const [editStartDate, setEditStartDate] = useState<string>('');
  const [editEndDate, setEditEndDate] = useState<string>('');
  const [isSavingOverride, setIsSavingOverride] = useState<boolean>(false);

  const openFestivalDateEditor = (ev: VaranasiUpcomingEvent) => {
    if (!ev.festivalKey || !ev.festivalYear) return;
    setEditingFestivalId(`${ev.festivalKey}:${ev.festivalYear}`);
    setEditStartDate(ev.startDate);
    setEditEndDate(ev.endDate);
    setError(null);
  };

  const handleSaveFestivalOverride = async (ev: VaranasiUpcomingEvent) => {
    if (!ev.festivalKey || !ev.festivalYear) return;
    if (!editStartDate || !editEndDate || editEndDate < editStartDate) {
      setError('End date must be on or after start date.');
      return;
    }
    setIsSavingOverride(true);
    setError(null);
    try {
      await saveFestivalDateOverride(ev.festivalKey, ev.festivalYear, editStartDate, editEndDate);
      setEditingFestivalId(null);
      await loadData(false);
    } catch (err: any) {
      setError(err?.message || 'Failed to save festival date.');
    } finally {
      setIsSavingOverride(false);
    }
  };

  const loadData = useCallback(async (forceRefresh = false) => {
    if (externalState) {
      await externalState.refresh(forceRefresh);
      return;
    }
    setLocalLoading(true);
    setLocalError(null);
    try {
      const resp = await getVaranasiEvents(forceRefresh);
      setLocalData(resp);
    } catch (err: any) {
      setLocalError(err?.message || 'Could not load Varanasi events feed.');
    } finally {
      setLocalLoading(false);
    }
  }, [externalState]);

  useEffect(() => {
    if (!externalState) {
      loadData(false);
    }
  }, [externalState, loadData]);

  const currentBaseRate = (() => {
    if (selectedRoom === 'ALL') {
      return rooms[0]?.pricePerNight || 3500;
    }
    const found = rooms.find((r) => r.number === selectedRoom);
    return found?.pricePerNight || 3500;
  })();

  const openQuickAdjust = (boostPct?: number) => {
    setShowRatePanel(true);
    setRateFeedback(null);
    if (boostPct && boostPct > 0) {
      const suggested = Math.round((currentBaseRate * (1 + boostPct / 100)) / 50) * 50;
      setNewPrice(String(suggested));
    } else {
      setNewPrice(String(currentBaseRate));
    }
  };

  const applyBoostPct = (pct: number) => {
    const suggested = Math.round((currentBaseRate * (1 + pct / 100)) / 50) * 50;
    setNewPrice(String(suggested));
  };

  const handleSaveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseFloat(newPrice);
    if (!Number.isFinite(numeric) || numeric < 100) {
      setError('Enter a valid nightly rate (at least ₹100).');
      return;
    }
    setIsSavingRate(true);
    setError(null);
    setRateFeedback(null);
    try {
      await updateRoomNightlyPrice(selectedRoom, numeric);
      setRateFeedback(
        selectedRoom === 'ALL'
          ? `Updated ALL rooms to ₹${Math.round(numeric).toLocaleString('en-IN')}/night.`
          : `Updated Room ${selectedRoom} to ₹${Math.round(numeric).toLocaleString('en-IN')}/night.`
      );
      if (onRatesUpdated) onRatesUpdated();
    } catch (err: any) {
      setError(err?.message || 'Failed to update room rate.');
    } finally {
      setIsSavingRate(false);
    }
  };

  const surgeNewsCount = (data?.newsFeed || []).filter(
    (n) => n.demandSignal === 'HIGH_SURGE' || n.demandSignal === 'MODERATE_DEMAND'
  ).length;
  const nearPropertyCount = (data?.newsFeed || []).filter((n: any) => Boolean(n.nearProperty)).length;

  return (
    <div
      className={`rounded-2xl border p-6 shadow-sm transition-colors ${
        night ? 'bg-slate-900/80 border-slate-800 text-white' : 'bg-white border-slate-100 text-slate-900'
      }`}
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800">
              <TrendingUp size={11} /> Revenue Radar
            </span>
            {data?.feedLive && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Varanasi Feed
              </span>
            )}
          </div>
          <h2 className={`text-xl font-bold mt-1 ${night ? 'text-white' : 'text-slate-900'}`}>
            Varanasi Events &amp; City News Feed
          </h2>
          <p className={`text-xs mt-0.5 ${night ? 'text-slate-400' : 'text-slate-500'}`}>
            Track upcoming Kashi festivals, Sarnath &amp; Ghat events, and local news to adjust nightly pricing early.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`flex p-1 rounded-xl border ${
              night ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-200/70'
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveTab('weekly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                activeTab === 'weekly'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : night
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Flame size={13} /> This &amp; Next Week ({(data?.thisWeekEvents?.length || 0) + (data?.nextWeekEvents?.length || 0)})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('events')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                activeTab === 'events'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : night
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Calendar size={13} /> Peak Dates ({data?.upcomingEvents?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('news')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                activeTab === 'news'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : night
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Newspaper size={13} /> City News
              {surgeNewsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500 text-white">
                  {surgeNewsCount}
                </span>
              )}
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => openQuickAdjust()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 shadow-sm"
            >
              <IndianRupee size={13} /> Adjust Rates
            </button>
          )}

          <button
            type="button"
            onClick={() => loadData(true)}
            className={`p-2 rounded-xl border transition ${
              night ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
            title="Refresh live Varanasi news feed"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Inline Quick Rate Adjuster (Admin only) */}
      {isAdmin && showRatePanel && (
        <form
          onSubmit={handleSaveRate}
          className={`mb-5 p-4 rounded-xl border space-y-3 ${
            night ? 'bg-slate-800/80 border-slate-700' : 'bg-amber-50/60 border-amber-200/80'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
              <Sparkles size={13} /> Quick Nightly Rate Adjustment
            </span>
            <button
              type="button"
              onClick={() => setShowRatePanel(false)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X size={15} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Target Room</label>
              <select
                value={selectedRoom}
                onChange={(e) => setSelectedRoom(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm font-medium"
              >
                <option value="ALL">All Rooms (Base: ₹{currentBaseRate})</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.number}>
                    Room {r.number} (Current: ₹{r.pricePerNight})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">New Nightly Rate (₹)</label>
              <input
                type="number"
                min="100"
                step="50"
                required
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder="e.g. 4500"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm font-semibold"
              />
            </div>

            <div className="md:col-span-4 flex flex-wrap gap-1.5">
              {[15, 30, 50].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => applyBoostPct(pct)}
                  className="px-2.5 py-2 rounded-lg text-xs font-bold bg-white border border-amber-300 text-amber-800 hover:bg-amber-100"
                >
                  +{pct}%
                </button>
              ))}
              <button
                type="submit"
                disabled={isSavingRate}
                className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
              >
                <Check size={13} /> {isSavingRate ? 'Saving...' : 'Apply'}
              </button>
            </div>
          </div>

          {rateFeedback && (
            <p className="text-xs font-semibold text-emerald-700">{rateFeedback}</p>
          )}
        </form>
      )}

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Body */}
      {isLoading && !data ? (
        <div className="py-12 text-center text-sm text-slate-400">Loading Varanasi events &amp; news...</div>
      ) : activeTab === 'weekly' ? (
        <div className="space-y-5">
          {/* Quick Social & Event Discovery Bar (Instagram, Facebook, AllEvents, BookMyShow) */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Live Social &amp; Tickets:
            </span>
            {[
              { label: 'Instagram #VaranasiEvents', url: 'https://www.instagram.com/explore/tags/varanasievents/' },
              { label: 'Facebook Events Varanasi', url: 'https://www.facebook.com/events/explore/varanasi/' },
              { label: 'AllEvents Varanasi', url: 'https://allevents.in/varanasi/this-week' },
              { label: 'BookMyShow Varanasi', url: 'https://in.bookmyshow.com/explore/events-varanasi' },
            ].map((s) => (
              <a
                key={s.label}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                  night
                    ? 'bg-slate-800 border-slate-700 text-slate-300 hover:border-amber-400'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-900'
                }`}
              >
                {s.label} <ExternalLink size={10} />
              </a>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[
              {
                heading: 'Happening This Week (Next 7 Days)',
                items: [...(data?.thisWeekEvents || [])].sort((a, b) => {
                  const da = String(a.eventDate || '').slice(0, 10);
                  const db = String(b.eventDate || '').slice(0, 10);
                  const aIso = /^\d{4}-\d{2}-\d{2}$/.test(da) ? da : '9999-12-31';
                  const bIso = /^\d{4}-\d{2}-\d{2}$/.test(db) ? db : '9999-12-31';
                  return aIso.localeCompare(bIso);
                }),
              },
              {
                heading: 'Happening Next Week (Days 7–14)',
                items: [...(data?.nextWeekEvents || [])].sort((a, b) => {
                  const da = String(a.eventDate || '').slice(0, 10);
                  const db = String(b.eventDate || '').slice(0, 10);
                  const aIso = /^\d{4}-\d{2}-\d{2}$/.test(da) ? da : '9999-12-31';
                  const bIso = /^\d{4}-\d{2}-\d{2}$/.test(db) ? db : '9999-12-31';
                  return aIso.localeCompare(bIso);
                }),
              },
            ].map((col) => (
              <div
                key={col.heading}
                className={`p-4 rounded-xl border ${
                  night ? 'bg-slate-800/50 border-slate-700' : 'bg-slate-50/70 border-slate-200/70'
                }`}
              >
                <h3 className={`text-xs font-black uppercase tracking-wider mb-3 ${night ? 'text-amber-400' : 'text-slate-700'}`}>
                  {col.heading} ({col.items.length})
                </h3>
                {col.items.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">
                    No dated events detected in headlines for this window yet. Check the City News tab or social links above.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {col.items.map((ev, i) => (
                      <div
                        key={i}
                        className={`p-3 rounded-xl border ${
                          night ? 'bg-slate-900/70 border-slate-700' : 'bg-white border-slate-200/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            {ev.eventDate}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400">{ev.source}</span>
                        </div>
                        {ev.link ? (
                          <a
                            href={ev.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`text-sm font-bold hover:text-blue-600 inline-flex items-center gap-1 ${
                              night ? 'text-white' : 'text-slate-900'
                            }`}
                          >
                            {ev.title} <ExternalLink size={12} className="shrink-0" />
                          </a>
                        ) : (
                          <p className={`text-sm font-bold ${night ? 'text-white' : 'text-slate-900'}`}>{ev.title}</p>
                        )}
                        {ev.note && <p className="text-[11px] text-slate-500 mt-1">{ev.note}</p>}
                        {isAdmin && ev.suggestedBoostPct > 0 && (
                          <button
                            type="button"
                            onClick={() => openQuickAdjust(ev.suggestedBoostPct)}
                            className="mt-2 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-slate-800"
                          >
                            Apply +{ev.suggestedBoostPct}% Rate
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === 'events' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {(data?.upcomingEvents || []).map((ev, idx) => {
            const isMismatch = ev.dateStatus === 'MISMATCH';
            const festivalId = ev.festivalKey && ev.festivalYear ? `${ev.festivalKey}:${ev.festivalYear}` : null;
            const isEditingDate = festivalId !== null && editingFestivalId === festivalId;

            return (
              <div
                key={festivalId || idx}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  isMismatch
                    ? night
                      ? 'bg-rose-950/30 border-rose-500/50'
                      : 'bg-rose-50/60 border-rose-300'
                    : night
                      ? 'bg-slate-800/60 border-slate-700'
                      : 'bg-slate-50/70 border-slate-200/70'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        ev.impactLevel === 'EXTREME'
                          ? 'bg-rose-100 text-rose-700 border border-rose-200'
                          : ev.impactLevel === 'HIGH'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-blue-100 text-blue-700 border border-blue-200'
                      }`}
                    >
                      {ev.impactLevel} · +{ev.suggestedBoostPct}%
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isMismatch && (
                        <span
                          title={ev.icsDate ? `Calendar feed reports ${ev.icsDate}` : 'Date differs from public calendar feed'}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          Date mismatch: check
                        </span>
                      )}
                      {ev.dateStatus === 'VERIFIED' && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700 border border-emerald-200">
                          <ShieldCheck className="w-3 h-3" />
                          Verified
                        </span>
                      )}
                      <span className="text-[11px] font-bold text-slate-500">
                        {ev.ongoing ? 'Happening Now' : ev.daysAway === 0 ? 'Today' : `In ${ev.daysAway}d`}
                      </span>
                    </div>
                  </div>

                  <h3 className={`font-bold text-sm ${night ? 'text-white' : 'text-slate-900'}`}>
                    {ev.name}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                    {ev.startDate} → {ev.endDate}
                  </p>
                  {isMismatch && ev.icsDate && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      Calendar feed reports {ev.icsDate} — confirm or correct before applying surge.
                    </p>
                  )}
                  <p className={`text-xs mt-2 leading-relaxed ${night ? 'text-slate-300' : 'text-slate-600'}`}>
                    {ev.pricingTip}
                  </p>

                  {isAdmin && isEditingDate && (
                    <div className={`mt-3 p-2.5 rounded-lg border space-y-2 ${night ? 'bg-slate-900/80 border-slate-700' : 'bg-white border-slate-200'}`}>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[10px] font-semibold text-slate-500 flex flex-col gap-0.5">
                          Start date
                          <input
                            type="date"
                            value={editStartDate}
                            onChange={(e) => setEditStartDate(e.target.value)}
                            className={`px-2 py-1 rounded border text-xs ${night ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}
                          />
                        </label>
                        <label className="text-[10px] font-semibold text-slate-500 flex flex-col gap-0.5">
                          End date
                          <input
                            type="date"
                            value={editEndDate}
                            onChange={(e) => setEditEndDate(e.target.value)}
                            className={`px-2 py-1 rounded border text-xs ${night ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}
                          />
                        </label>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isSavingOverride}
                          onClick={() => handleSaveFestivalOverride(ev)}
                          className="flex-1 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {isSavingOverride ? 'Saving…' : 'Confirm & Verify'}
                        </button>
                        <button
                          type="button"
                          disabled={isSavingOverride}
                          onClick={() => setEditingFestivalId(null)}
                          className="px-2.5 py-1 rounded-md border border-slate-300 text-slate-600 text-[11px] font-semibold hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isMismatch}
                      title={isMismatch ? 'Confirm or correct the festival date before applying surge' : undefined}
                      onClick={() => openQuickAdjust(ev.suggestedBoostPct)}
                      className={`flex-1 py-1.5 rounded-lg border text-xs font-bold transition ${
                        isMismatch
                          ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-900 hover:text-white'
                      }`}
                    >
                      Apply +{ev.suggestedBoostPct}% Surge Rate
                    </button>
                    {festivalId && !isEditingDate && (
                      <button
                        type="button"
                        onClick={() => openFestivalDateEditor(ev)}
                        title="Confirm or correct festival date"
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1 transition ${
                          isMismatch
                            ? 'border-rose-300 bg-rose-600 text-white hover:bg-rose-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Pencil className="w-3 h-3" />
                        {isMismatch ? 'Fix Date' : ''}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {['ALL', 'NEAR_PROPERTY', 'SURGE', 'Near Badalalpur', 'TFC & Hastkala Sankul', 'Festivals & Events', 'Tourism & Travel', 'City & BHU', 'Concerts & Social', 'Weather & Traffic', 'Pilgrimage Circuit', 'Hindi Local'].map((pill) => (
                <button
                  key={pill}
                  type="button"
                  onClick={() => {
                    setNewsTopicFilter(pill);
                    setVisibleNewsCount(15);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                    newsTopicFilter === pill
                      ? 'bg-slate-900 text-white border-slate-900'
                      : pill === 'NEAR_PROPERTY'
                        ? night
                          ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40 hover:bg-emerald-900/60'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                        : night
                          ? 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {pill === 'ALL'
                    ? `All (${data?.newsFeed?.length || 0})`
                    : pill === 'NEAR_PROPERTY'
                      ? `Near Badalalpur (${nearPropertyCount})`
                      : pill === 'SURGE'
                        ? `Surge Signals (${surgeNewsCount})`
                        : pill}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={newsSearch}
              onChange={(e) => {
                setNewsSearch(e.target.value);
                setVisibleNewsCount(15);
              }}
              placeholder="Filter headlines..."
              className={`px-3 py-1.5 rounded-xl border text-xs w-full sm:w-48 ${
                night
                  ? 'bg-slate-800 border-slate-700 text-white placeholder:text-slate-500'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            />
          </div>

          <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
            {(() => {
              const q = newsSearch.trim().toLowerCase();
              const filtered = (data?.newsFeed || []).filter((item: any) => {
                if (newsTopicFilter === 'NEAR_PROPERTY') {
                  if (!item.nearProperty) return false;
                } else if (newsTopicFilter === 'SURGE') {
                  if (item.demandSignal !== 'HIGH_SURGE' && item.demandSignal !== 'MODERATE_DEMAND') return false;
                } else if (newsTopicFilter !== 'ALL' && item.topic !== newsTopicFilter) {
                  return false;
                }
                if (q && !item.title.toLowerCase().includes(q) && !item.source.toLowerCase().includes(q)) {
                  return false;
                }
                return true;
              });
              if (filtered.length === 0) {
                return (
                  <div className="py-12 text-center text-sm text-slate-400">
                    No news matching this filter. Click Refresh to fetch latest feeds.
                  </div>
                );
              }
              const visible = filtered.slice(0, visibleNewsCount);
              return (
                <>
                  {visible.map((item, idx) => (
                    <a
                      key={idx}
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`block p-3.5 rounded-xl border transition group ${
                        night
                          ? 'bg-slate-800/60 border-slate-700 hover:border-amber-500/50'
                          : 'bg-slate-50/70 border-slate-200/70 hover:bg-white hover:shadow-sm'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            {(item as any).nearProperty && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                <MapPin size={10} /> Near Badalalpur
                              </span>
                            )}
                            {item.demandSignal === 'HIGH_SURGE' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700">
                                <Flame size={10} /> Surge Signal (+{item.suggestedBoostPct}%)
                              </span>
                            ) : item.demandSignal === 'MODERATE_DEMAND' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                <TrendingUp size={10} /> Demand Watch (+{item.suggestedBoostPct}%)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200/70 text-slate-600">
                                {item.topic || 'City Update'}
                              </span>
                            )}
                            <span className="text-[11px] font-semibold text-slate-400">{item.source}</span>
                          </div>
                          <p
                            className={`text-sm font-semibold group-hover:text-blue-600 transition-colors ${
                              night ? 'text-white' : 'text-slate-800'
                            }`}
                          >
                            {item.title}
                          </p>
                          {item.publishedAt && (
                            <p className="text-[11px] text-slate-400 mt-1">{item.publishedAt}</p>
                          )}
                        </div>
                        <ExternalLink size={15} className="shrink-0 text-slate-400 group-hover:text-blue-600 mt-1" />
                      </div>
                    </a>
                  ))}
                  {filtered.length > visible.length && (
                    <button
                      type="button"
                      onClick={() => setVisibleNewsCount((c) => c + 15)}
                      className="w-full py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                    >
                      Show More News ({filtered.length - visible.length} remaining)
                    </button>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};

export default VaranasiEventsCard;
