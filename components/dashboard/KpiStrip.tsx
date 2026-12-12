import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LogIn,
  LogOut,
  Users,
  Droplets,
  Wallet,
  TrendingUp,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Booking, BookingStatus, Room, HousekeepingTask } from '../../types';
import { BoardTab } from './TodayBoard';
import { useTheme } from '../../hooks/useTheme';
import { addDays, formatYmd, parseYmd } from '../../lib/dateUtils';
import { KPI_TARGETS } from '../../constants/kpiTargets';

interface KpiStripProps {
  bookings: Booking[];
  rooms: Room[];
  housekeepingTasks: HousekeepingTask[];
  today: string;
  stats: any;
  isAdmin?: boolean;
  isRevenueVisible?: boolean;
  setIsRevenueVisible?: (v: boolean) => void;
  activeTab: BoardTab;
  onSelectTab: (tab: BoardTab) => void;
  onFilterPending?: () => void;
  isInitialLoad?: boolean;
}

export const KpiStrip: React.FC<KpiStripProps> = ({
  bookings,
  rooms,
  housekeepingTasks,
  today,
  stats,
  isAdmin = true,
  isRevenueVisible = true,
  setIsRevenueVisible,
  activeTab,
  onSelectTab,
  onFilterPending,
  isInitialLoad = false,
}) => {
  const { theme } = useTheme();
  const night = theme === 'night';
  const navigate = useNavigate();

  const metrics = useMemo(() => {
    const isActive = (s: BookingStatus) =>
      s !== BookingStatus.CANCELLED && s !== BookingStatus.NO_SHOW;

    const todayArrivals = bookings.filter(
      (b) => isActive(b.status) && b.checkInDate === today
    );
    const arrivalsCheckedIn = todayArrivals.filter(
      (b) => b.status === BookingStatus.CHECKED_IN
    ).length;

    const todayDepartures = bookings.filter(
      (b) => isActive(b.status) && b.checkOutDate === today
    );
    const departuresDone = todayDepartures.filter(
      (b) => b.status === BookingStatus.CHECKED_OUT
    ).length;

    const inHouseBookings = bookings.filter((b) => {
      if (!isActive(b.status) || b.status === BookingStatus.CHECKED_OUT) return false;
      if (b.status === BookingStatus.CHECKED_IN) return b.checkOutDate >= today;
      // Mid-stay confirmed bookings (arrived before today, departing after today); today's un-checked-in arrivals stay in Arrivals
      return b.checkInDate < today && b.checkOutDate > today;
    });
    const inHouseCount = new Set(inHouseBookings.map((b) => String(b.roomId))).size;

    const totalRooms = Math.max(1, rooms.length);
    const occupancyPct = rooms.length > 0 ? Math.min(100, Math.round((inHouseCount / totalRooms) * 100)) : 0;

    const dirtyRooms = rooms.filter((r) => {
      if (r.cleanStatus) return r.cleanStatus === 'DIRTY' || r.cleanStatus === 'CLEANING';
      return housekeepingTasks.some((t) => t.roomId === r.id && (t.status === 'Dirty' || t.status === 'Cleaning in Progress'));
    }).length;

    const sevenDaysAhead = formatYmd(addDays(parseYmd(today), 7));
    const balanceDue7d = bookings.reduce((sum, b) => {
      if (!isActive(b.status)) return sum;
      if (b.checkInDate > sevenDaysAhead || b.checkOutDate < today) return sum;
      const due =
        b.pendingBalance != null
          ? Math.max(0, Number(b.pendingBalance))
          : Math.max(0, (b.totalAmount ?? 0) - (b.totalPaid ?? b.advanceAmount ?? 0));
      return sum + due;
    }, 0);

    const revenueMtd = Number(stats?.revenue?.month ?? 0);
    const revenuePctOfTarget = Math.round((revenueMtd / KPI_TARGETS.REVENUE_MONTH_INR) * 100);

    return {
      arrivalsTotal: todayArrivals.length,
      arrivalsCheckedIn,
      departuresTotal: todayDepartures.length,
      departuresDone,
      inHouseCount,
      occupancyPct,
      dirtyRooms,
      balanceDue7d,
      revenueMtd,
      revenuePctOfTarget,
    };
  }, [bookings, rooms, housekeepingTasks, today, stats]);

  if (isInitialLoad) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {Array.from({ length: isAdmin ? 6 : 5 }).map((_, i) => (
          <div
            key={i}
            className={`h-24 rounded-2xl border animate-pulse motion-reduce:animate-none ${
              night ? 'bg-slate-800/60 border-slate-700' : 'bg-white/70 border-slate-200'
            }`}
          />
        ))}
      </div>
    );
  }

  const baseTile = `group relative text-left p-3 sm:p-4 rounded-2xl border backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0 ${
    night
      ? 'bg-slate-900/75 border-slate-700/70 hover:border-[#D4AF37]/50 text-white'
      : 'bg-white/80 border-slate-200/80 hover:border-[#D4AF37]/60 text-slate-900 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] hover:shadow-md'
  }`;

  const activeRing = night
    ? 'ring-2 ring-[#D4AF37]/60 border-[#D4AF37]/60'
    : 'ring-2 ring-[#D4AF37]/50 border-[#D4AF37]';

  return (
    <div
      className={`grid grid-cols-2 sm:grid-cols-3 ${isAdmin ? 'xl:grid-cols-6' : 'xl:grid-cols-5'} gap-3`}
      aria-label="Key property metrics"
    >
      {/* 1. Arrivals Today */}
      <button
        type="button"
        onClick={() => onSelectTab('arrivals')}
        className={`${baseTile} ${activeTab === 'arrivals' ? activeRing : ''}`}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${night ? 'text-slate-400' : 'text-slate-500'}`}>
            Arrivals
          </span>
          <LogIn size={15} className="text-blue-500 shrink-0" />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="text-2xl font-bold tabular-nums" style={{ fontFamily: '"Playfair Display", serif' }}>
            {metrics.arrivalsCheckedIn}/{metrics.arrivalsTotal}
          </span>
          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${night ? 'bg-blue-500/20 text-blue-300' : 'bg-blue-50 text-blue-700'}`}>
            Checked in
          </span>
        </div>
      </button>

      {/* 2. Departures Today */}
      <button
        type="button"
        onClick={() => onSelectTab('departures')}
        className={`${baseTile} ${activeTab === 'departures' ? activeRing : ''}`}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${night ? 'text-slate-400' : 'text-slate-500'}`}>
            Departures
          </span>
          <LogOut size={15} className="text-amber-500 shrink-0" />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="text-2xl font-bold tabular-nums" style={{ fontFamily: '"Playfair Display", serif' }}>
            {metrics.departuresDone}/{metrics.departuresTotal}
          </span>
          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${night ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-50 text-amber-700'}`}>
            Checked out
          </span>
        </div>
      </button>

      {/* 3. In-house & Occupancy */}
      <button
        type="button"
        onClick={() => onSelectTab('inhouse')}
        className={`${baseTile} ${activeTab === 'inhouse' ? activeRing : ''}`}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${night ? 'text-slate-400' : 'text-slate-500'}`}>
            In-House
          </span>
          <Users size={15} className="text-emerald-500 shrink-0" />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="text-2xl font-bold tabular-nums" style={{ fontFamily: '"Playfair Display", serif' }}>
            {metrics.inHouseCount}
          </span>
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
              metrics.occupancyPct >= KPI_TARGETS.OCCUPANCY_TARGET_PCT
                ? night
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-emerald-50 text-emerald-700'
                : night
                ? 'bg-slate-800 text-slate-300'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {metrics.occupancyPct}% occ
          </span>
        </div>
      </button>

      {/* 4. Rooms to Clean */}
      <button
        type="button"
        onClick={() => navigate('/rooms')}
        className={baseTile}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${night ? 'text-slate-400' : 'text-slate-500'}`}>
            To Clean
          </span>
          <Droplets size={15} className={metrics.dirtyRooms > 0 ? 'text-rose-500' : 'text-emerald-500'} />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="text-2xl font-bold tabular-nums" style={{ fontFamily: '"Playfair Display", serif' }}>
            {metrics.dirtyRooms}
          </span>
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
              metrics.dirtyRooms > 0
                ? night
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-rose-50 text-rose-700'
                : night
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {metrics.dirtyRooms > 0 ? 'Dirty' : 'All clean'}
          </span>
        </div>
      </button>

      {/* 5. Balance Due (7d) */}
      <button
        type="button"
        onClick={() => {
          onFilterPending?.();
          navigate('/bookings');
        }}
        className={baseTile}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${night ? 'text-slate-400' : 'text-slate-500'}`}>
            Due (7d)
          </span>
          <Wallet size={15} className={metrics.balanceDue7d > 0 ? 'text-rose-500' : 'text-emerald-500'} />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-1">
          <span className="text-2xl font-bold tabular-nums truncate" style={{ fontFamily: '"Playfair Display", serif' }}>
            {isRevenueVisible ? `₹${metrics.balanceDue7d.toLocaleString('en-IN')}` : '••••'}
          </span>
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
              metrics.balanceDue7d > 0
                ? night
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-rose-50 text-rose-700'
                : night
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {metrics.balanceDue7d > 0 ? 'Collect' : 'Clear'}
          </span>
        </div>
      </button>

      {/* 6. Revenue MTD (Admin Only) */}
      {isAdmin && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate('/finance')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/finance');
            }
          }}
          className={`${baseTile} cursor-pointer`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className={`text-[11px] font-semibold uppercase tracking-wider ${night ? 'text-slate-400' : 'text-slate-500'}`}>
              Rev MTD
            </span>
            <div className="flex items-center gap-1">
              {setIsRevenueVisible && (
                <button
                  type="button"
                  aria-label={isRevenueVisible ? 'Hide revenue' : 'Show revenue'}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsRevenueVisible(!isRevenueVisible);
                  }}
                  className="p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {isRevenueVisible ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              )}
              <TrendingUp size={15} style={{ color: '#D4AF37' }} />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-1">
            <span className="text-2xl font-bold tabular-nums truncate" style={{ fontFamily: '"Playfair Display", serif' }}>
              {isRevenueVisible ? `₹${metrics.revenueMtd.toLocaleString('en-IN')}` : '••••'}
            </span>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                metrics.revenuePctOfTarget >= 100
                  ? night
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-emerald-50 text-emerald-700'
                  : night
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {metrics.revenuePctOfTarget}% goal
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default KpiStrip;
