import React, { useMemo, useState, useEffect } from 'react';
import Dashboard from '../dashboard/Dashboard';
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
} from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { useVaranasiEvents } from '../../hooks/useVaranasiEvents';
import { parseYmd } from '../../lib/dateUtils';
import { Booking, BookingStatus, Room, HousekeepingTask } from '../../types';
import { KPI_TARGETS } from '../../constants/kpiTargets';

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

export default function DashboardPage({ dashboardProps }: { dashboardProps: any }) {
  const { theme } = useTheme();
  const night = theme === 'night';

  // Single shared fetch for Varanasi events (used by both header chip and bottom card)
  const varanasiEvents = useVaranasiEvents();

  // Periodic ticker for freshness & OTA sync age labels
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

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

  // OTA iCal sync freshness across rooms
  const otaSyncInfo = useMemo(() => {
    const syncedRooms = (rooms as Room[])
      .filter((r) => Boolean(r.lastSyncTime))
      .map((r) => ({
        number: r.number,
        ms: new Date(r.lastSyncTime as string).getTime(),
      }))
      .filter((r) => !Number.isNaN(r.ms));

    if (syncedRooms.length === 0) return null;
    const latestMs = Math.max(...syncedRooms.map((r) => r.ms));
    const diffMin = Math.max(0, Math.floor((nowMs - latestMs) / 60_000));
    const label =
      diffMin < 1 ? 'OTA synced just now' : diffMin < 60 ? `OTA synced ${diffMin}m ago` : `OTA synced ${Math.floor(diffMin / 60)}h ago`;
    const tooltip = syncedRooms
      .map((r) => `Room ${r.number}: ${new Date(r.ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`)
      .join('\n');
    return { label, tooltip, stale: diffMin >= 60 };
  }, [rooms, nowMs]);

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
        className={`relative overflow-hidden rounded-2xl border backdrop-blur-2xl transition-all duration-300 ${
          night
            ? 'bg-slate-900/80 border-[#D4AF37]/25 shadow-[0_12px_36px_-10px_rgba(0,0,0,0.45)]'
            : 'bg-white/85 border-[#D4AF37]/30 shadow-[0_8px_30px_-10px_rgba(15,23,42,0.07)]'
        }`}
      >
        <div
          className="h-[2px] w-full"
          style={{ background: 'linear-gradient(90deg, transparent, #D4AF37 30%, #B5952F 70%, transparent)' }}
        />
        <div
          className="pointer-events-none absolute -top-12 -right-12 w-48 h-48 rounded-full blur-3xl opacity-15"
          style={{ background: 'radial-gradient(circle, #D4AF37, transparent 70%)' }}
        />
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

            {/* OTA Sync Age Pill */}
            {otaSyncInfo && (
              <span
                title={otaSyncInfo.tooltip}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium ${
                  otaSyncInfo.stale
                    ? night
                      ? 'bg-amber-950/50 border-amber-500/30 text-amber-300'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                    : night
                    ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                    : 'bg-[#FAFAFA] border-slate-200/90 text-slate-600'
                }`}
              >
                <Calendar size={12} style={{ color: '#B5952F' }} />
                {otaSyncInfo.label}
              </span>
            )}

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
