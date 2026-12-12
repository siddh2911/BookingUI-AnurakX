import React, { useMemo, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Dashboard from '../dashboard/Dashboard';
import GangaAirStrip from '../dashboard/GangaAirStrip';
import VaranasiEventsCard from '../dashboard/VaranasiEventsCard';
import {
  Flame,
  RefreshCw,
  AlertTriangle,
  WifiOff,
  Clock,
  Calendar,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  ArrowDown,
  CheckCircle2,
  XCircle,
  ChevronDown,
} from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { useVaranasiEvents } from '../../hooks/useVaranasiEvents';
import { parseYmd } from '../../lib/dateUtils';
import { Booking, BookingStatus, Room, HousekeepingTask } from '../../types';
import { KPI_TARGETS } from '../../constants/kpiTargets';
import { syncRoomIcal, syncAllRoomsIcal } from '../../services/api';
import { FormCDueItem, getFormCDue } from '../../services/complianceApi';

const extractFirstName = (rawName?: string, rawEmail?: string): string => {
  const candidate = (rawName && rawName !== 'Mock User' ? rawName : rawEmail || '').trim();
  if (!candidate) return '';
  const base = candidate.includes('@')
    ? candidate.split('@')[0].split(/[._-]/)[0]
    : candidate.split(/\s+/)[0];
  if (!base) return '';
  return base.charAt(0).toUpperCase() + base.slice(1);
};

const getSalutation = (hour: number) => {
  if (hour >= 5 && hour < 12) return { text: 'Good morning', Icon: Sunrise, color: 'text-amber-500' };
  if (hour >= 12 && hour < 17) return { text: 'Good afternoon', Icon: Sun, color: 'text-amber-500' };
  if (hour >= 17 && hour < 21) return { text: 'Good evening', Icon: Sunset, color: 'text-rose-400' };
  return { text: 'Good evening', Icon: Moon, color: 'text-indigo-400' };
};

const formatAge = (date: Date | null | undefined, nowMs: number): { label: string; minutes: number } => {
  if (!date) return { label: 'Syncing...', minutes: 0 };
  const diffSec = Math.max(0, Math.floor((nowMs - date.getTime()) / 1000));
  const minutes = Math.floor(diffSec / 60);
  if (diffSec < 15) return { label: 'Updated just now', minutes: 0 };
  if (diffSec < 60) return { label: `Updated ${diffSec}s ago`, minutes: 0 };
  if (minutes < 60) return { label: `Updated ${minutes}m ago`, minutes };
  return { label: `Updated ${Math.floor(minutes / 60)}h ago`, minutes };
};

const formatRelativeCompact = (ms: number | null, nowMs: number): string => {
  if (ms === null || Number.isNaN(ms)) return 'never';
  const diffMin = Math.max(0, Math.floor((nowMs - ms) / 60_000));
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
};

export default function DashboardPage({ dashboardProps }: { dashboardProps: any }) {
  const { theme } = useTheme();
  const night = theme === 'night';
  const navigate = useNavigate();

  // Foreign-guest FRRO Form C 24h compliance alerts
  const [formCDue, setFormCDue] = useState<FormCDueItem[]>([]);
  useEffect(() => {
    let cancelled = false;
    getFormCDue()
      .then((rows) => {
        if (!cancelled && Array.isArray(rows)) setFormCDue(rows);
      })
      .catch(() => {
        // Non-admin or unavailable: stay quiet
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Single shared fetch for Varanasi events (used by both header chip and bottom card)
  const varanasiEvents = useVaranasiEvents();

  // Periodic ticker for freshness & OTA sync age labels
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  // OTA sync popover state & one-tap sync handlers
  const [otaOpen, setOtaOpen] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingRoom, setSyncingRoom] = useState<string | null>(null);
  const [otaActionError, setOtaActionError] = useState<string | null>(null);
  const otaContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!otaOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (otaContainerRef.current && !otaContainerRef.current.contains(e.target as Node)) {
        setOtaOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOtaOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [otaOpen]);

  const {
    currentUser,
    bookings = [] as Booking[],
    rooms = [] as Room[],
    housekeepingTasks = [] as HousekeepingTask[],
    today,
    isLoading = false,
    error = null,
    lastFetchedAt = null,
    onRefresh,
  } = dashboardProps;

  // Compact operational header summary computed in useMemo (no render-time storage reads)
  const headerInfo = useMemo(() => {
    const firstName = extractFirstName(currentUser?.name, currentUser?.email);
    const salutation = getSalutation(new Date().getHours());
    const formattedDate = today
      ? parseYmd(today).toLocaleDateString('en-IN', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        })
      : new Date().toLocaleDateString('en-IN', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        });

    const isActive = (s: BookingStatus) =>
      s !== BookingStatus.CANCELLED && s !== BookingStatus.NO_SHOW;

    const arrivalsToday = bookings.filter(
      (b: Booking) => isActive(b.status) && b.checkInDate === today
    ).length;
    const departuresToday = bookings.filter(
      (b: Booking) => isActive(b.status) && b.checkOutDate === today
    ).length;
    const dirtyRooms = rooms.filter((r: Room) => {
      if (r.cleanStatus) return r.cleanStatus === 'DIRTY';
      return housekeepingTasks.some((t: HousekeepingTask) => t.roomId === r.id && t.status === 'Dirty');
    }).length;

    const summaryParts = [
      `${arrivalsToday} ${arrivalsToday === 1 ? 'arrival' : 'arrivals'}`,
      `${departuresToday} ${departuresToday === 1 ? 'departure' : 'departures'}`,
      `${dirtyRooms} ${dirtyRooms === 1 ? 'room' : 'rooms'} to clean`,
    ];

    return {
      firstName,
      salutation,
      formattedDate,
      operationalSummary: summaryParts.join(' · '),
    };
  }, [currentUser, bookings, rooms, housekeepingTasks, today]);

  // Truthful OTA iCal sync status across connected rooms (based on OLDEST connected room + failures)
  const otaSyncInfo = useMemo(() => {
    const roomList = rooms as Room[];
    const hasExplicitFlag = roomList.some((r) => typeof r.hasIcal === 'boolean');
    const connected = roomList.filter((r) =>
      hasExplicitFlag
        ? r.hasIcal === true
        : Boolean(r.lastSyncTime || r.lastSyncAttemptAt || r.lastSyncStatus)
    );

    if (connected.length === 0) return null;

    const staleMs = KPI_TARGETS.OTA_STALE_HOURS * 3600_000;

    const items = connected.map((r) => {
      const parsedOk = r.lastSyncTime ? new Date(r.lastSyncTime).getTime() : NaN;
      const lastOkMs = Number.isNaN(parsedOk) ? null : parsedOk;
      const parsedAttempt = r.lastSyncAttemptAt ? new Date(r.lastSyncAttemptAt).getTime() : NaN;
      const lastAttemptMs = Number.isNaN(parsedAttempt) ? null : parsedAttempt;
      const isFailed = String(r.lastSyncStatus || '').toUpperCase() === 'FAILED';
      const isStale = !isFailed && (lastOkMs === null || nowMs - lastOkMs >= staleMs);
      const status: 'OK' | 'STALE' | 'FAILED' = isFailed ? 'FAILED' : isStale ? 'STALE' : 'OK';

      return {
        number: r.number,
        status,
        lastOkMs,
        lastAttemptMs,
        ageLabel: formatRelativeCompact(lastOkMs, nowMs),
        error: r.lastSyncError || null,
        conflictsSkipped: r.lastSyncConflictsSkipped ?? 0,
      };
    });

    // Sort: FAILED first, then STALE, then OK, then by room number
    const rank = { FAILED: 0, STALE: 1, OK: 2 };
    items.sort((a, b) => rank[a.status] - rank[b.status] || a.number.localeCompare(b.number, undefined, { numeric: true }));

    const failedCount = items.filter((i) => i.status === 'FAILED').length;
    const staleCount = items.filter((i) => i.status === 'STALE').length;
    const hasNeverSynced = items.some((i) => i.lastOkMs === null);
    const oldestMs = hasNeverSynced
      ? null
      : Math.min(...items.map((i) => i.lastOkMs as number));

    const oldestPart = hasNeverSynced
      ? 'never synced'
      : `oldest ${formatRelativeCompact(oldestMs, nowMs)}`;

    const parts = ['OTA', oldestPart];
    if (failedCount > 0) {
      parts.push(`${failedCount} failed`);
    }

    return {
      label: parts.join(' · '),
      items,
      failedCount,
      staleCount,
      tone: failedCount > 0 ? ('failed' as const) : staleCount > 0 ? ('stale' as const) : ('ok' as const),
    };
  }, [rooms, nowMs]);

  const handleSyncSingleRoom = async (roomNumber: string) => {
    setOtaActionError(null);
    setSyncingRoom(roomNumber);
    try {
      await syncRoomIcal(roomNumber);
      await onRefresh?.();
    } catch (err: any) {
      setOtaActionError(err?.message || `Failed to sync Room ${roomNumber}`);
    } finally {
      setSyncingRoom(null);
    }
  };

  const handleSyncAllRooms = async () => {
    setOtaActionError(null);
    setSyncingAll(true);
    try {
      await syncAllRoomsIcal();
      await onRefresh?.();
    } catch (err: any) {
      setOtaActionError(err?.message || 'Failed to sync all rooms');
    } finally {
      setSyncingAll(false);
    }
  };

  const freshness = formatAge(lastFetchedAt, nowMs);
  const isOffline = Boolean(error);
  const isStale = !isOffline && Boolean(lastFetchedAt) && freshness.minutes >= KPI_TARGETS.STALE_DATA_MINUTES;

  const thisWeekCount = varanasiEvents.data?.thisWeekEvents?.length ?? 0;
  const nextWeekCount = varanasiEvents.data?.nextWeekEvents?.length ?? 0;
  const totalWeeklyEvents = thisWeekCount + nextWeekCount;
  const maxBoost = useMemo(() => {
    const all = [
      ...(varanasiEvents.data?.thisWeekEvents ?? []),
      ...(varanasiEvents.data?.nextWeekEvents ?? []),
    ];
    return all.reduce((m, e) => Math.max(m, e.suggestedBoostPct || 0), 0);
  }, [varanasiEvents.data]);

  const scrollToEventsRadar = () => {
    document.getElementById('varanasi-events-radar')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const SalutationIcon = headerInfo.salutation.Icon;

  return (
    <div className="flex flex-col gap-6" style={{ fontFamily: '"Inter", sans-serif' }}>
      {/* Luxury Operations Command Header */}
      <header
        className={`relative overflow-visible rounded-2xl border backdrop-blur-2xl transition-all duration-300 z-20 ${
          night
            ? 'bg-slate-900/80 border-[#D4AF37]/25 shadow-[0_12px_36px_-10px_rgba(0,0,0,0.45)]'
            : 'bg-white/85 border-[#D4AF37]/30 shadow-[0_8px_30px_-10px_rgba(15,23,42,0.07)]'
        }`}
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
          <div
            className="h-[2px] w-full"
            style={{ background: 'linear-gradient(90deg, transparent, #D4AF37 30%, #B5952F 70%, transparent)' }}
          />
          <div
            className="absolute -top-12 -right-12 w-48 h-48 rounded-full blur-3xl opacity-15"
            style={{ background: 'radial-gradient(circle, #D4AF37, transparent 70%)' }}
          />
        </div>
        <div className="relative z-10 px-5 py-4 md:px-6 md:py-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span
                className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]"
                style={{ color: night ? '#D4AF37' : '#B5952F' }}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Karuna Villa · Operations Desk
              </span>
              <span className={`text-[11px] font-medium ${night ? 'text-slate-400' : 'text-slate-400'}`}>
                · {headerInfo.formattedDate}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <SalutationIcon size={22} style={{ color: '#D4AF37' }} className="shrink-0" />
              <h1
                className={`text-2xl md:text-3xl font-medium tracking-tight ${night ? 'text-white' : 'text-[#0f172a]'}`}
                style={{ fontFamily: '"Playfair Display", serif' }}
              >
                {headerInfo.salutation.text}
                {headerInfo.firstName ? `, ${headerInfo.firstName}` : ''}
              </h1>
            </div>
            <p className={`text-xs md:text-sm mt-1 font-medium ${night ? 'text-slate-400' : 'text-[#475569]'}`}>
              {headerInfo.operationalSummary}
            </p>
          </div>

          {/* Right: Freshness + OTA Sync + Brushed-Gold Demand Radar Chip */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Freshness Pill + Refresh */}
            <div
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium ${
                isOffline
                  ? night
                    ? 'bg-red-950/60 border-red-500/40 text-red-300'
                    : 'bg-red-50 border-red-200 text-red-700'
                  : isStale
                  ? night
                    ? 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                  : night
                  ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                  : 'bg-[#FAFAFA] border-slate-200/90 text-slate-600'
              }`}
            >
              {isOffline ? (
                <WifiOff size={12} className="shrink-0" />
              ) : isStale ? (
                <Clock size={12} className="shrink-0" />
              ) : (
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              )}
              <span>
                {isOffline ? 'Offline' : isStale ? `Stale · ${freshness.label}` : freshness.label}
              </span>
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={isLoading}
                  aria-label="Refresh bookings"
                  title="Refresh bookings"
                  className="p-0.5 rounded-full hover:bg-slate-200/60 dark:hover:bg-slate-700 transition"
                >
                  <RefreshCw size={12} className={isLoading ? 'animate-spin' : ''} />
                </button>
              )}
            </div>

            {/* Truthful OTA Sync Pill + Interactive Per-Room Popover */}
            {otaSyncInfo && (
              <div ref={otaContainerRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setOtaActionError(null);
                    setOtaOpen((prev) => !prev);
                  }}
                  aria-expanded={otaOpen}
                  aria-haspopup="dialog"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/60 ${
                    otaSyncInfo.tone === 'failed'
                      ? night
                        ? 'bg-rose-950/60 border-rose-500/45 text-rose-200 hover:bg-rose-950/80'
                        : 'bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100/80'
                      : otaSyncInfo.tone === 'stale'
                      ? night
                        ? 'bg-amber-950/55 border-amber-500/35 text-amber-200 hover:bg-amber-950/80'
                        : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100/80'
                      : night
                      ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:border-[#D4AF37]/50'
                      : 'bg-[#FAFAFA] border-slate-200/90 text-slate-700 hover:border-[#D4AF37]/60'
                  }`}
                >
                  {otaSyncInfo.tone === 'failed' ? (
                    <XCircle size={13} className="shrink-0 text-rose-500" />
                  ) : otaSyncInfo.tone === 'stale' ? (
                    <AlertTriangle size={13} className="shrink-0 text-amber-500" />
                  ) : (
                    <Calendar size={12} style={{ color: '#B5952F' }} className="shrink-0" />
                  )}
                  <span>{otaSyncInfo.label}</span>
                  <ChevronDown size={12} className={`shrink-0 transition-transform ${otaOpen ? 'rotate-180' : ''}`} />
                </button>

                {otaOpen && (
                  <div
                    role="dialog"
                    aria-label="OTA calendar sync status"
                    className={`absolute right-0 mt-2 w-[340px] sm:w-[380px] rounded-2xl border shadow-2xl z-50 overflow-hidden ${
                      night
                        ? 'bg-slate-900 border-slate-700/90 text-slate-100'
                        : 'bg-white border-slate-200 text-slate-900'
                    }`}
                  >
                    <div
                      className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                        night ? 'border-slate-800 bg-slate-950/60' : 'border-slate-100 bg-slate-50/80'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold tracking-tight">OTA Calendar Sync</div>
                        <div className={`text-[11px] ${night ? 'text-slate-400' : 'text-slate-500'}`}>
                          {otaSyncInfo.items.length} connected {otaSyncInfo.items.length === 1 ? 'room' : 'rooms'} · stale after {KPI_TARGETS.OTA_STALE_HOURS}h
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleSyncAllRooms}
                        disabled={syncingAll || syncingRoom !== null}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition disabled:opacity-50 ${
                          night
                            ? 'bg-[#D4AF37]/20 border border-[#D4AF37]/45 text-[#F3D778] hover:bg-[#D4AF37]/30'
                            : 'bg-[#0f172a] text-white hover:bg-slate-800'
                        }`}
                      >
                        <RefreshCw size={12} className={syncingAll ? 'animate-spin' : ''} />
                        <span>{syncingAll ? 'Syncing...' : 'Sync all'}</span>
                      </button>
                    </div>

                    {otaActionError && (
                      <div
                        className={`px-4 py-2 text-xs border-b flex items-center gap-2 ${
                          night
                            ? 'bg-rose-950/60 border-rose-500/30 text-rose-200'
                            : 'bg-rose-50 border-rose-200 text-rose-700'
                        }`}
                      >
                        <XCircle size={13} className="shrink-0" />
                        <span className="truncate">{otaActionError}</span>
                      </div>
                    )}

                    <ul className={`divide-y max-h-80 overflow-y-auto ${night ? 'divide-slate-800' : 'divide-slate-100'}`}>
                      {otaSyncInfo.items.map((item) => {
                        const isRowSyncing = syncingAll || syncingRoom === item.number;
                        return (
                          <li key={item.number} className="px-4 py-3 flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-semibold">Room {item.number}</span>
                                {item.status === 'OK' && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                                      night ? 'bg-emerald-950/70 text-emerald-300' : 'bg-emerald-50 text-emerald-700'
                                    }`}
                                  >
                                    <CheckCircle2 size={10} /> OK
                                  </span>
                                )}
                                {item.status === 'STALE' && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                                      night ? 'bg-amber-950/70 text-amber-300' : 'bg-amber-50 text-amber-800'
                                    }`}
                                  >
                                    <AlertTriangle size={10} /> Stale
                                  </span>
                                )}
                                {item.status === 'FAILED' && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                                      night ? 'bg-rose-950/70 text-rose-300' : 'bg-rose-50 text-rose-700'
                                    }`}
                                  >
                                    <XCircle size={10} /> Failed
                                  </span>
                                )}
                              </div>

                              <div className={`text-[11px] mt-0.5 ${night ? 'text-slate-400' : 'text-slate-500'}`}>
                                {item.lastOkMs !== null
                                  ? `Last OK: ${item.ageLabel} (${new Date(item.lastOkMs).toLocaleString('en-IN', {
                                      day: 'numeric',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })})`
                                  : 'Never synced successfully'}
                              </div>

                              {item.conflictsSkipped > 0 && (
                                <div className={`text-[11px] mt-0.5 font-medium ${night ? 'text-amber-300' : 'text-amber-700'}`}>
                                  {item.conflictsSkipped} {item.conflictsSkipped === 1 ? 'conflict' : 'conflicts'} skipped
                                </div>
                              )}

                              {item.status === 'FAILED' && item.error && (
                                <div
                                  className={`text-[11px] mt-1 line-clamp-2 ${night ? 'text-rose-300' : 'text-rose-600'}`}
                                  title={item.error}
                                >
                                  {item.error}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleSyncSingleRoom(item.number)}
                              disabled={isRowSyncing}
                              className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition disabled:opacity-50 ${
                                night
                                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:border-[#D4AF37]/60'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                              }`}
                            >
                              <RefreshCw size={11} className={isRowSyncing ? 'animate-spin' : ''} />
                              <span>Sync now</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Red FRRO Form C Due Chip (Foreign Guests within 24h) */}
            {formCDue.length > 0 && (() => {
              const urgent = formCDue[0];
              const chipText = urgent.overdue
                ? `Form C overdue · ${formCDue.length}`
                : `Form C due in ${urgent.hoursRemaining}h${formCDue.length > 1 ? ` (${formCDue.length})` : ''}`;
              return (
                <button
                  type="button"
                  onClick={() => navigate('/compliance')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold bg-rose-600 border-rose-500 text-white hover:bg-rose-700 transition shadow-sm"
                  title={`${urgent.guestName} (Room ${urgent.roomNumber}, ${urgent.nationality})`}
                >
                  <AlertTriangle size={12} className="shrink-0" />
                  <span>{chipText}</span>
                </button>
              );
            })()}

            {/* Brushed-Gold Demand Radar Header Chip */}
            {totalWeeklyEvents > 0 && (
              <button
                type="button"
                onClick={scrollToEventsRadar}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-all hover:-translate-y-0.5 ${
                  night
                    ? 'bg-gradient-to-r from-[#D4AF37]/20 to-[#B5952F]/15 border-[#D4AF37]/50 text-[#F3D778] hover:border-[#D4AF37]'
                    : 'bg-gradient-to-r from-[#0f172a] to-[#1e293b] border-[#0f172a] text-white hover:border-[#D4AF37]/70 shadow-sm'
                }`}
              >
                <Flame size={13} style={{ color: '#D4AF37' }} className="shrink-0" />
                <span>
                  {thisWeekCount > 0 ? `${thisWeekCount} this week` : `${nextWeekCount} next week`}
                  {maxBoost > 0 ? ` · +${maxBoost}%` : ''}
                </span>
                <ArrowDown size={11} className="opacity-75" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Live Ganga River Level, Boats & AQI Conditions Strip */}
      <GangaAirStrip isAdmin={dashboardProps?.isAdmin !== false} />

      {/* Non-blocking Inline Error Banner (keeps last good data visible) */}
      {error && (
        <div
          role="alert"
          className={`px-4 py-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs font-medium ${
            night
              ? 'bg-red-950/60 border-red-500/40 text-red-200'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span className="flex items-center gap-2">
            <AlertTriangle size={15} className="text-red-500 shrink-0" />
            <span>
              Couldn&apos;t refresh bookings ({error})
              {lastFetchedAt
                ? ` · last updated ${lastFetchedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                : ''}
            </span>
          </span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold transition"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Operations First: KpiStrip → TodayBoard → Analytics → Forecast */}
      <Dashboard {...dashboardProps} />

      {/* Single Detailed Varanasi Events Surface (shares useVaranasiEvents data) */}
      <div id="varanasi-events-radar" className="scroll-mt-6">
        <VaranasiEventsCard
          rooms={rooms}
          isAdmin={dashboardProps.isAdmin}
          externalState={varanasiEvents}
        />
      </div>
    </div>
  );
}
