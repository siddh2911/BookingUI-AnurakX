import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Search,
  Filter,
  X,
  Plus,
  RefreshCw,
  AlertTriangle,
  CalendarCheck,
  LogIn,
  LogOut,
  UserX,
  Lock,
  Ban,
  Crown,
  Phone,
  BedDouble,
  Sparkles,
} from 'lucide-react';
import { Room, Booking, BookingStatus, BookingSource, RoomType } from '../../types';
import {
  parseYmd,
  formatYmd,
  startOfDay,
  addDays,
  diffDays,
  getTodayInIST,
  formatDateRangeLabel,
} from '../../lib/dateUtils';
import PlatformIcon from '../common/PlatformIcon';
import DatePicker from '../ui/DatePicker';
import { useTheme } from '../../hooks/useTheme';
import { DemandEvent } from '../../services/marketApi';

type ViewDays = 7 | 14 | 30;

export interface TapeChartProps {
  rooms: Room[];
  bookings: Booking[];
  demandEvents?: DemandEvent[];
  isAdmin?: boolean;
  isRevenueVisible?: boolean;
  isLoading?: boolean;
  error?: string | null;
  lastFetchedAt?: Date | null;
  onRefresh?: () => void;
  onBookingClick?: (booking: Booking, hasConflict: boolean) => void;
  onNewBooking?: (date: Date, roomId?: number) => void;
  onCreateRange?: (roomId: number, checkIn: Date, checkOut: Date) => void;
}

type VisualStatusKey = 'Confirmed' | 'Checked In' | 'Checked Out' | 'No Show' | 'Blocked' | 'Cancelled';

interface StatusStyle {
  label: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  swatchClass: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  hatched?: boolean;
  strikethrough?: boolean;
}

const STATUS_STYLES: Record<VisualStatusKey, StatusStyle> = {
  Confirmed: {
    label: 'Confirmed',
    bgClass: 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-[0_4px_14px_-4px_rgba(37,99,235,0.45)]',
    textClass: 'text-white',
    borderClass: 'border-white/20',
    swatchClass: 'bg-gradient-to-r from-blue-600 to-indigo-600',
    icon: CalendarCheck,
  },
  'Checked In': {
    label: 'Checked In',
    bgClass: 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-[0_4px_14px_-4px_rgba(16,185,129,0.45)]',
    textClass: 'text-white',
    borderClass: 'border-white/20',
    swatchClass: 'bg-gradient-to-r from-emerald-600 to-teal-600',
    icon: LogIn,
  },
  'Checked Out': {
    label: 'Checked Out',
    bgClass: 'bg-gradient-to-r from-slate-500/80 to-slate-600/80 hover:from-slate-500 hover:to-slate-600 opacity-75',
    textClass: 'text-white',
    borderClass: 'border-white/15',
    swatchClass: 'bg-slate-500/80',
    icon: LogOut,
  },
  'No Show': {
    label: 'No Show',
    bgClass: 'bg-amber-50/95 hover:bg-amber-100 dark:bg-amber-950/60',
    textClass: 'text-amber-900 dark:text-amber-200',
    borderClass: 'border-amber-400 border-2',
    swatchClass: 'bg-amber-100 border border-amber-500',
    icon: UserX,
  },
  Blocked: {
    label: 'Blocked',
    bgClass: 'bg-slate-100/95 hover:bg-slate-200/95 dark:bg-slate-800/90',
    textClass: 'text-slate-700 dark:text-slate-200',
    borderClass: 'border-slate-300/90 dark:border-slate-600',
    swatchClass: 'bg-slate-200 border border-slate-400',
    icon: Lock,
    hatched: true,
  },
  Cancelled: {
    label: 'Cancelled',
    bgClass: 'bg-red-50/85 hover:bg-red-100/85 dark:bg-red-950/40',
    textClass: 'text-red-700 dark:text-red-300',
    borderClass: 'border-red-400 border-dashed border-2',
    swatchClass: 'bg-red-50 border border-dashed border-red-400',
    icon: Ban,
    strikethrough: true,
  },
};

const isBlockedBooking = (booking: Booking): boolean =>
  (booking.guestName || '').trim().toLowerCase().endsWith('blocked');

const getVisualStatusKey = (booking: Booking): VisualStatusKey => {
  if (isBlockedBooking(booking)) return 'Blocked';
  if (booking.status === BookingStatus.CHECKED_IN) return 'Checked In';
  if (booking.status === BookingStatus.CHECKED_OUT) return 'Checked Out';
  if (booking.status === BookingStatus.NO_SHOW) return 'No Show';
  if (booking.status === BookingStatus.CANCELLED) return 'Cancelled';
  return 'Confirmed';
};

const getChannelBrandColor = (source: string): string => {
  const s = (source || '').toLowerCase();
  if (s.includes('airbnb')) return '#FF5A5F';
  if (s.includes('booking')) return '#003580';
  if (s.includes('trip') || s.includes('mmt')) return '#E31E24';
  if (s.includes('agoda')) return '#F03D45';
  if (s.includes('goibibo')) return '#ED6B22';
  if (s.includes('expedia')) return '#F59E0B';
  if (s.includes('instagram')) return '#E1306C';
  if (s.includes('walk')) return '#10B981';
  return '#2563EB';
};

const getShortSourceLabel = (source: string): string => {
  if (!source) return 'Direct';
  const s = source.toLowerCase();
  if (s.includes('makemytrip')) return 'MMT';
  if (s.includes('direct website')) return 'Direct';
  return source;
};

interface PositionedBooking {
  booking: Booking;
  visualStatus: VisualStatusKey;
  lane: number;
  hasConflict: boolean;
  leftPct: number;
  widthPct: number;
  clippedLeft: boolean;
  clippedRight: boolean;
  nights: number;
  matchesSearch: boolean;
}

const VIEW_STORAGE_KEY = 'karuna_calendar_view_days';

const readInitialViewDays = (): ViewDays => {
  try {
    const saved = localStorage.getItem(VIEW_STORAGE_KEY);
    if (saved === '7' || saved === '14' || saved === '30') {
      return Number(saved) as ViewDays;
    }
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    return 7;
  }
  return 14;
};

const formatRelativeTime = (date: Date | null, nowTick: number): string => {
  if (!date) return '';
  const diffSec = Math.max(0, Math.floor((nowTick - date.getTime()) / 1000));
  if (diffSec < 5) return 'Updated just now';
  if (diffSec < 60) return `Updated ${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Updated ${diffMin}m ago`;
  return `Updated ${Math.floor(diffMin / 60)}h ago`;
};

const getCleanStatusDot = (room: Room): { color: string; label: string } => {
  if (room.cleanStatus === 'CLEAN') return { color: 'bg-emerald-500', label: 'Clean' };
  if (room.cleanStatus === 'INSPECTED') return { color: 'bg-blue-500', label: 'Inspected' };
  if (room.cleanStatus === 'DIRTY') return { color: 'bg-amber-500', label: 'Dirty' };
  if (room.cleanStatus === 'MAINTENANCE') return { color: 'bg-rose-500', label: 'Maintenance' };
  return room.status === 'Available'
    ? { color: 'bg-emerald-500', label: 'Available' }
    : { color: 'bg-slate-400', label: room.status };
};

interface BookingBarProps {
  item: PositionedBooking;
  roomNumber: string;
  laneHeight: number;
  isAdmin: boolean;
  isRevenueVisible: boolean;
  night: boolean;
  onSelect: (booking: Booking, hasConflict: boolean) => void;
}

const BookingBar = React.memo<BookingBarProps>(({
  item,
  roomNumber,
  laneHeight,
  isAdmin,
  isRevenueVisible,
  night,
  onSelect,
}) => {
  const { booking, visualStatus, lane, hasConflict, leftPct, widthPct, clippedLeft, clippedRight, nights, matchesSearch } = item;
  const styleCfg = STATUS_STYLES[visualStatus];
  const StatusIcon = styleCfg.icon;
  const rawSource = booking.sources?.[0]?.source || 'Direct';
  const shortSource = getShortSourceLabel(rawSource);
  const channelColor = getChannelBrandColor(rawSource);

  const [showPopover, setShowPopover] = useState(false);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMouseEnter = () => {
    hoverTimerRef.current = setTimeout(() => setShowPopover(true), 300);
  };
  const handleMouseLeave = () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    setShowPopover(false);
  };

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    };
  }, []);

  const checkInDisplay = parseYmd(booking.checkInDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const checkOutDisplay = parseYmd(booking.checkOutDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const total = Number(booking.totalAmount || 0);
  const paid = Number(booking.totalPaid || 0);
  const balance = booking.pendingBalance != null ? Number(booking.pendingBalance) : Math.max(0, total - paid);

  const ariaLabel = `${booking.guestName}, Room ${roomNumber}, ${nights} ${nights === 1 ? 'night' : 'nights'}, ${checkInDisplay} to ${checkOutDisplay}, ${styleCfg.label}, ${rawSource}${hasConflict ? ', Overlap conflict' : ''}`;

  return (
    <div
      className="absolute z-10"
      style={{
        left: `${leftPct}%`,
        width: `${widthPct}%`,
        top: `${8 + lane * laneHeight}px`,
        height: `${laneHeight - 8}px`,
      }}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(booking, hasConflict);
        }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={() => setShowPopover(true)}
        onBlur={() => setShowPopover(false)}
        className={`w-full h-full text-left px-2 py-1 border shadow-sm transition-all flex flex-col justify-center overflow-hidden focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-1 ${
          clippedLeft ? 'rounded-l-none' : 'rounded-l-lg'
        } ${clippedRight ? 'rounded-r-none' : 'rounded-r-lg'} ${styleCfg.bgClass} ${styleCfg.textClass} ${
          styleCfg.borderClass
        } ${hasConflict ? 'ring-2 ring-red-500 shadow-red-500/20' : 'hover:shadow-md hover:ring-2 hover:ring-white/60'} ${
          matchesSearch ? '' : 'opacity-25'
        }`}
        style={{
          borderLeftWidth: '4px',
          borderLeftColor: hasConflict ? '#ef4444' : channelColor,
          backgroundImage: styleCfg.hatched
            ? 'repeating-linear-gradient(135deg, rgba(100,116,139,0.16) 0px, rgba(100,116,139,0.16) 6px, transparent 6px, transparent 12px)'
            : undefined,
        }}
      >
        <div className="flex items-center gap-1 min-w-0">
          <StatusIcon size={12} className="shrink-0 opacity-90" />
          <span className={`font-bold text-xs truncate ${styleCfg.strikethrough ? 'line-through' : ''}`}>
            {booking.guestName}
          </span>
          {booking.guestVip && <Crown size={11} className="shrink-0 text-amber-300" />}
          {hasConflict && (
            <span className="ml-auto inline-flex items-center justify-center bg-red-600 text-white rounded-full p-0.5 shrink-0" title="Overlapping booking conflict">
              <AlertTriangle size={10} />
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 mt-0.5 min-w-0">
          <span className="inline-flex items-center gap-1 px-1 py-0.2 rounded bg-white/85 text-slate-800 text-[10px] font-semibold leading-tight max-w-full truncate">
            <PlatformIcon source={rawSource} className="w-3 h-3 shrink-0" />
            <span className="truncate">{shortSource}</span>
          </span>
          <span className="text-[10px] opacity-85 truncate hidden sm:inline">
            {nights}n
          </span>
        </div>
      </button>

      {/* Rich Hover / Focus Popover */}
      {showPopover && (
        <div
          role="tooltip"
          className={`pointer-events-none absolute left-0 bottom-full mb-2 w-64 p-3 rounded-xl shadow-xl border z-50 text-xs ${
            night
              ? 'bg-slate-900 border-slate-700 text-slate-100'
              : 'bg-white border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-bold text-sm truncate flex items-center gap-1">
              {booking.guestName}
              {booking.guestVip && <Crown size={12} className="text-amber-500 shrink-0" />}
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
              {styleCfg.label}
            </span>
          </div>
          <div className={`text-[11px] mb-2 ${night ? 'text-slate-400' : 'text-slate-500'}`}>
            Room {roomNumber} · {checkInDisplay} – {checkOutDisplay} ({nights} {nights === 1 ? 'night' : 'nights'})
          </div>
          <div className="flex items-center gap-1.5 text-[11px] mb-1.5">
            <PlatformIcon source={rawSource} className="w-3.5 h-3.5 shrink-0" />
            <span className="font-medium">{rawSource}</span>
          </div>
          {booking.guestPhone && (
            <div className={`flex items-center gap-1.5 text-[11px] mb-1.5 ${night ? 'text-slate-300' : 'text-slate-600'}`}>
              <Phone size={11} className="opacity-70" />
              <span>{booking.guestPhone}</span>
            </div>
          )}
          {isAdmin && isRevenueVisible && visualStatus !== 'Blocked' && (
            <div className={`pt-2 mt-1.5 border-t flex items-center justify-between text-[11px] ${night ? 'border-slate-800' : 'border-slate-100'}`}>
              <span>Total: <strong>₹{total.toLocaleString('en-IN')}</strong></span>
              <span className={balance > 0 ? 'text-amber-600 font-bold' : 'text-emerald-600 font-bold'}>
                {balance > 0 ? `Due ₹${balance.toLocaleString('en-IN')}` : 'Paid'}
              </span>
            </div>
          )}
          {hasConflict && (
            <div className="mt-2 pt-1.5 border-t border-red-200 text-red-600 font-semibold flex items-center gap-1 text-[11px]">
              <AlertTriangle size={11} /> Overlaps another active booking
            </div>
          )}
        </div>
      )}
    </div>
  );
});

export default function TapeChart({
  rooms,
  bookings,
  demandEvents = [],
  isAdmin = true,
  isRevenueVisible = true,
  isLoading = false,
  error = null,
  lastFetchedAt = null,
  onRefresh,
  onBookingClick,
  onNewBooking,
  onCreateRange,
}: TapeChartProps) {
  const { theme } = useTheme();
  const night = theme === 'night';

  const [startDate, setStartDate] = useState<Date>(() => startOfDay(getTodayInIST()));
  const [daysToShow, setDaysToShow] = useState<ViewDays>(() => readInitialViewDays());
  const [query, setQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  // Filters
  const [filterOpen, setFilterOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [roomTypeFilter, setRoomTypeFilter] = useState<string>('ALL');
  const [showCancelled, setShowCancelled] = useState(false);
  const [conflictsOnly, setConflictsOnly] = useState(false);
  const [showGaps, setShowGaps] = useState(true);
  const [jumpPickerOpen, setJumpPickerOpen] = useState(false);

  // Click/Drag-to-Create state (desktop drag + touch 2-tap)
  const [dragState, setDragState] = useState<{
    roomId: number;
    startIdx: number;
    endIdx: number;
  } | null>(null);
  const [touchAnchor, setTouchAnchor] = useState<{
    roomId: number;
    colIdx: number;
  } | null>(null);
  const [rangeWarning, setRangeWarning] = useState<string | null>(null);

  useEffect(() => {
    if (!rangeWarning) return;
    const t = setTimeout(() => setRangeWarning(null), 4000);
    return () => clearTimeout(t);
  }, [rangeWarning]);

  // Live ticker for "Updated Xs ago"
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 10_000);
    return () => clearInterval(id);
  }, []);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const filterRef = useRef<HTMLDivElement | null>(null);
  const jumpRef = useRef<HTMLDivElement | null>(null);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
      if (jumpRef.current && !jumpRef.current.contains(e.target as Node)) {
        setJumpPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSetViewDays = useCallback((days: ViewDays) => {
    setDaysToShow(days);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, String(days));
    } catch {
      // ignore storage errors
    }
  }, []);

  const todayKey = useMemo(() => formatYmd(getTodayInIST()), []);

  const dates = useMemo(() => {
    return Array.from({ length: daysToShow }, (_, i) => addDays(startDate, i));
  }, [startDate, daysToShow]);

  const chartStart = dates[0];
  const chartEnd = dates[dates.length - 1];
  const rangeLabel = useMemo(() => formatDateRangeLabel(chartStart, chartEnd), [chartStart, chartEnd]);

  const handlePrev = () => setStartDate((prev) => startOfDay(addDays(prev, -daysToShow)));
  const handleNext = () => setStartDate((prev) => startOfDay(addDays(prev, daysToShow)));
  const handleToday = () => setStartDate(startOfDay(getTodayInIST()));

  // Auto-scroll to Today column on mount if visible
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const todayEl = container.querySelector('[data-today-col="true"]') as HTMLElement | null;
    if (todayEl) {
      const targetLeft = Math.max(0, todayEl.offsetLeft - 220);
      container.scrollTo({ left: targetLeft, behavior: 'auto' });
    }
  }, []);

  // Sort rooms numerically
  const sortedRooms = useMemo(() => {
    return [...rooms].sort((a, b) =>
      String(a.number).localeCompare(String(b.number), undefined, { numeric: true })
    );
  }, [rooms]);

  // Pre-filter bookings to visible window, detect overlaps per room, assign lanes,
  // and compute 1-2 night gaps + same-day checkout→check-in turnover dates
  const {
    roomLayouts,
    conflictRoomIds,
    totalVisibleBookings,
    matchingRoomIds,
    roomGaps,
    roomTurnovers,
    totalVisibleGaps,
    activeBookingsByRoom,
  } = useMemo(() => {
    const trimmedQuery = query.trim().toLowerCase();
    const roomById = new Map<number, Room>(sortedRooms.map((r) => [r.id, r]));

    // Keep all non-cancelled bookings per room for accurate gap, turnover & overlap checks
    const allActiveByRoom = new Map<number, Booking[]>();
    for (const b of bookings) {
      if (b.status === BookingStatus.CANCELLED) continue;
      const arr = allActiveByRoom.get(b.roomId) || [];
      arr.push(b);
      allActiveByRoom.set(b.roomId, arr);
    }

    // Group active + visible bookings by roomId
    const byRoom = new Map<number, Booking[]>();
    for (const b of bookings) {
      const vStatus = getVisualStatusKey(b);
      if (vStatus === 'Cancelled' && !showCancelled) continue;
      if (statusFilter !== 'ALL' && vStatus !== statusFilter) continue;

      const rawSrc = b.sources?.[0]?.source || 'Direct Website';
      if (sourceFilter !== 'ALL' && rawSrc !== sourceFilter) continue;

      const bStart = parseYmd(b.checkInDate);
      const bEnd = parseYmd(b.checkOutDate);
      // Half-day rendering: bar spans [checkIn + 0.5, checkOut + 0.5]
      // Visible if checkOut > chartStart - 1 and checkIn <= chartEnd
      if (diffDays(chartStart, bEnd) < 0 || diffDays(bStart, chartEnd) < 0) continue;

      const arr = byRoom.get(b.roomId) || [];
      arr.push(b);
      byRoom.set(b.roomId, arr);
    }

    const layouts = new Map<number, { items: PositionedBooking[]; laneCount: number }>();
    const gapsMap = new Map<
      number,
      {
        spans: Array<{ startDate: Date; endDate: Date; nights: number; leftPct: number; widthPct: number }>;
        dayKeys: Set<string>;
      }
    >();
    const turnoversMap = new Map<number, Set<string>>();
    const conflicts = new Set<number>();
    const matchedRooms = new Set<number>();
    let visibleCount = 0;
    let gapCount = 0;

    for (const room of sortedRooms) {
      const list = (byRoom.get(room.id) || []).sort((a, b) =>
        a.checkInDate.localeCompare(b.checkInDate)
      );

      // Compute 1-2 night gap runs & same-day turnovers from all non-cancelled bookings for this room
      const roomActiveAll = (allActiveByRoom.get(room.id) || []).sort((a, b) =>
        a.checkInDate.localeCompare(b.checkInDate)
      );
      const checkOutSet = new Set<string>();
      const checkInSet = new Set<string>();
      for (const b of roomActiveAll) {
        checkInSet.add(formatYmd(parseYmd(b.checkInDate)));
        checkOutSet.add(formatYmd(parseYmd(b.checkOutDate)));
      }
      const sameDayTurnovers = new Set<string>();
      checkOutSet.forEach((d) => {
        if (checkInSet.has(d)) sameDayTurnovers.add(d);
      });
      turnoversMap.set(room.id, sameDayTurnovers);

      const gapSpans: Array<{ startDate: Date; endDate: Date; nights: number; leftPct: number; widthPct: number }> = [];
      const gapDayKeys = new Set<string>();
      for (let i = 0; i < roomActiveAll.length - 1; i++) {
        const prevEnd = parseYmd(roomActiveAll[i].checkOutDate);
        const nextStart = parseYmd(roomActiveAll[i + 1].checkInDate);
        const gapNights = diffDays(prevEnd, nextStart);
        if (gapNights === 1 || gapNights === 2) {
          // Check if gap overlaps visible chart
          const startOffset = diffDays(chartStart, prevEnd);
          const endOffset = startOffset + gapNights;
          if (endOffset > 0 && startOffset < daysToShow) {
            const clampedStart = Math.max(0, startOffset);
            const clampedEnd = Math.min(daysToShow, endOffset);
            gapSpans.push({
              startDate: prevEnd,
              endDate: nextStart,
              nights: gapNights,
              leftPct: (clampedStart / daysToShow) * 100,
              widthPct: ((clampedEnd - clampedStart) / daysToShow) * 100,
            });
            for (let g = 0; g < gapNights; g++) {
              gapDayKeys.add(formatYmd(addDays(prevEnd, g)));
            }
            gapCount++;
          }
        }
      }
      gapsMap.set(room.id, { spans: gapSpans, dayKeys: gapDayKeys });

      // Conflict detection (excluding Cancelled)
      const activeList = list.filter((b) => b.status !== BookingStatus.CANCELLED);
      const conflictingBookingIds = new Set<string>();
      for (let i = 0; i < activeList.length; i++) {
        const aIn = parseYmd(activeList[i].checkInDate);
        const aOut = parseYmd(activeList[i].checkOutDate);
        for (let j = i + 1; j < activeList.length; j++) {
          const bIn = parseYmd(activeList[j].checkInDate);
          const bOut = parseYmd(activeList[j].checkOutDate);
          if (diffDays(aIn, bOut) > 0 && diffDays(bIn, aOut) > 0) {
            conflictingBookingIds.add(activeList[i].id);
            conflictingBookingIds.add(activeList[j].id);
            conflicts.add(room.id);
          }
        }
      }

      // Greedy lane assignment so overlapping bars stack vertically cleanly
      const laneEndDays: number[] = [];
      const positioned: PositionedBooking[] = [];

      for (const b of list) {
        const bStart = parseYmd(b.checkInDate);
        const bEnd = parseYmd(b.checkOutDate);
        const nights = Math.max(1, diffDays(bStart, bEnd));

        // Half-day coordinates in chart-day units: [startOffset + 0.5, endOffset + 0.5]
        const rawStart = diffDays(chartStart, bStart) + 0.5;
        const rawEnd = rawStart + nights;
        const clippedLeft = rawStart < 0;
        const clippedRight = rawEnd > daysToShow;
        const clampedStart = Math.max(0, rawStart);
        const clampedEnd = Math.min(daysToShow, rawEnd);
        if (clampedEnd <= clampedStart) continue;

        let assignedLane = 0;
        while (assignedLane < laneEndDays.length && laneEndDays[assignedLane] > clampedStart) {
          assignedLane++;
        }
        laneEndDays[assignedLane] = clampedEnd;

        const roomObj = roomById.get(b.roomId);
        const matchesSearch =
          !trimmedQuery ||
          (b.guestName || '').toLowerCase().includes(trimmedQuery) ||
          (b.guestPhone || '').toLowerCase().includes(trimmedQuery) ||
          (b.externalId || '').toLowerCase().includes(trimmedQuery) ||
          String(roomObj?.number || '').toLowerCase().includes(trimmedQuery);

        if (trimmedQuery && matchesSearch) {
          matchedRooms.add(room.id);
        }

        positioned.push({
          booking: b,
          visualStatus: getVisualStatusKey(b),
          lane: assignedLane,
          hasConflict: conflictingBookingIds.has(b.id),
          leftPct: (clampedStart / daysToShow) * 100,
          widthPct: ((clampedEnd - clampedStart) / daysToShow) * 100,
          clippedLeft,
          clippedRight,
          nights,
          matchesSearch,
        });
        visibleCount++;
      }

      layouts.set(room.id, {
        items: positioned,
        laneCount: Math.max(1, laneEndDays.length),
      });
    }

    return {
      roomLayouts: layouts,
      conflictRoomIds: conflicts,
      totalVisibleBookings: visibleCount,
      matchingRoomIds: matchedRooms,
      roomGaps: gapsMap,
      roomTurnovers: turnoversMap,
      totalVisibleGaps: gapCount,
      activeBookingsByRoom: allActiveByRoom,
    };
  }, [bookings, sortedRooms, chartStart, chartEnd, daysToShow, showCancelled, statusFilter, sourceFilter, query]);

  const hasOverlapInRange = useCallback(
    (roomId: number, checkIn: Date, checkOut: Date): boolean => {
      const list = activeBookingsByRoom.get(roomId) || [];
      return list.some((b) => {
        const bIn = parseYmd(b.checkInDate);
        const bOut = parseYmd(b.checkOutDate);
        return diffDays(checkIn, bOut) > 0 && diffDays(bIn, checkOut) > 0;
      });
    },
    [activeBookingsByRoom]
  );

  const triggerRangeCreate = useCallback(
    (roomId: number, startIdx: number, endIdx: number) => {
      if (!isAdmin) return;
      const minIdx = Math.min(startIdx, endIdx);
      const maxIdx = Math.max(startIdx, endIdx);
      const checkIn = dates[minIdx];
      const checkOut = addDays(dates[maxIdx], 1);
      if (!checkIn || !checkOut) return;

      if (hasOverlapInRange(roomId, checkIn, checkOut)) {
        const rm = sortedRooms.find((r) => r.id === roomId);
        setRangeWarning(
          `Selected dates (${checkIn.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${checkOut.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}) overlap an existing booking in Room ${rm?.number ?? roomId}.`
        );
        return;
      }

      setRangeWarning(null);
      if (onCreateRange) {
        onCreateRange(roomId, checkIn, checkOut);
      } else if (onNewBooking) {
        onNewBooking(checkIn, roomId);
      }
    },
    [isAdmin, dates, hasOverlapInRange, sortedRooms, onCreateRange, onNewBooking]
  );

  // Finalize desktop pointer drag on window pointerup
  useEffect(() => {
    if (!dragState) return;
    const handlePointerUp = () => {
      triggerRangeCreate(dragState.roomId, dragState.startIdx, dragState.endIdx);
      setDragState(null);
    };
    window.addEventListener('pointerup', handlePointerUp);
    return () => window.removeEventListener('pointerup', handlePointerUp);
  }, [dragState, triggerRangeCreate]);

  // Filter & float matching rooms to top
  const displayedRooms = useMemo(() => {
    const trimmedQuery = query.trim().toLowerCase();
    let list = sortedRooms;
    if (roomTypeFilter !== 'ALL') {
      list = list.filter((r) => r.type === roomTypeFilter);
    }
    if (conflictsOnly) {
      list = list.filter((r) => conflictRoomIds.has(r.id));
    }
    if (trimmedQuery) {
      list = [...list].sort((a, b) => {
        const aMatch =
          matchingRoomIds.has(a.id) || String(a.number).toLowerCase().includes(trimmedQuery) ? 1 : 0;
        const bMatch =
          matchingRoomIds.has(b.id) || String(b.number).toLowerCase().includes(trimmedQuery) ? 1 : 0;
        return bMatch - aMatch;
      });
    }
    return list;
  }, [sortedRooms, roomTypeFilter, conflictsOnly, conflictRoomIds, query, matchingRoomIds]);

  const activeFilterCount =
    (statusFilter !== 'ALL' ? 1 : 0) +
    (sourceFilter !== 'ALL' ? 1 : 0) +
    (roomTypeFilter !== 'ALL' ? 1 : 0) +
    (showCancelled ? 1 : 0);

  const handleSelectBooking = useCallback(
    (booking: Booking, hasConflict: boolean) => {
      onBookingClick?.(booking, hasConflict);
    },
    [onBookingClick]
  );

  // Keyboard grid arrow navigation for empty cells
  const handleCellKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, rowIdx: number, colIdx: number) => {
    let nextRow = rowIdx;
    let nextCol = colIdx;
    if (e.key === 'ArrowRight') nextCol = Math.min(daysToShow - 1, colIdx + 1);
    else if (e.key === 'ArrowLeft') nextCol = Math.max(0, colIdx - 1);
    else if (e.key === 'ArrowDown') nextRow = Math.min(displayedRooms.length - 1, rowIdx + 1);
    else if (e.key === 'ArrowUp') nextRow = Math.max(0, rowIdx - 1);
    else return;

    e.preventDefault();
    const target = scrollRef.current?.querySelector(
      `button[data-grid-cell="${nextRow}-${nextCol}"]`
    ) as HTMLButtonElement | null;
    target?.focus();
  };

  const laneHeight = 52;
  const minGridWidth = 176 + daysToShow * 64;

  return (
    <div
      className={`flex-1 min-h-0 flex flex-col rounded-2xl border backdrop-blur-2xl overflow-hidden transition-all duration-300 relative ${
        night
          ? 'bg-slate-900/85 border-[#D4AF37]/25 text-slate-100 shadow-[0_12px_40px_-10px_rgba(0,0,0,0.5)]'
          : 'bg-white/90 border-[#D4AF37]/30 text-[#0f172a] shadow-[0_10px_36px_-10px_rgba(15,23,42,0.08)]'
      }`}
      style={{ fontFamily: '"Inter", sans-serif' }}
    >
      {/* Signature Karuna Villa Gold Top Hairline */}
      <div
        className="h-[2px] w-full shrink-0"
        style={{ background: 'linear-gradient(90deg, transparent, #D4AF37 30%, #B5952F 70%, transparent)' }}
      />
      {/* Inline Error Banner */}
      {error && (
        <div className="px-4 py-2.5 bg-red-50 border-b border-red-200 text-red-800 text-xs flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle size={14} className="text-red-600 shrink-0" />
            {error}
          </span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="px-2.5 py-1 rounded-md bg-red-600 text-white font-semibold hover:bg-red-700 transition"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Overlap Warning Banner on Drag/Tap Create */}
      {rangeWarning && (
        <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle size={14} className="text-amber-600 shrink-0" />
            {rangeWarning}
          </span>
          <button
            type="button"
            onClick={() => setRangeWarning(null)}
            className="text-amber-700 hover:text-amber-900"
            aria-label="Dismiss warning"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Touch 2-Tap Helper Strip */}
      {touchAnchor && (
        <div className="px-4 py-2 bg-blue-50 border-b border-blue-200 text-blue-900 text-xs flex items-center justify-between gap-3">
          <span className="font-medium">
            Tap end date in Room {sortedRooms.find((r) => r.id === touchAnchor.roomId)?.number ?? touchAnchor.roomId} to create booking (start:{' '}
            <strong>{dates[touchAnchor.colIdx]?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</strong>)
          </span>
          <button
            type="button"
            onClick={() => setTouchAnchor(null)}
            className="px-2 py-0.5 rounded bg-blue-600 text-white font-semibold"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div
        className={`p-3.5 md:p-4 border-b flex flex-col gap-3 relative z-30 backdrop-blur-xl ${
          night ? 'bg-slate-900/70 border-slate-800/80' : 'bg-white/60 border-slate-200/70'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Navigation + Date Jump */}
          <div className="flex items-center flex-wrap gap-2">
            <div
              className={`flex items-center gap-0.5 p-1 rounded-xl border ${
                night ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={handlePrev}
                aria-label={`Previous ${daysToShow} days`}
                className={`p-2 rounded-lg transition ${
                  night ? 'hover:bg-slate-700 text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                }`}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={handleToday}
                className={`px-3 py-1.5 text-xs md:text-sm font-semibold rounded-lg transition whitespace-nowrap ${
                  night ? 'hover:bg-slate-700 text-slate-100' : 'hover:bg-slate-100 text-slate-800'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label={`Next ${daysToShow} days`}
                className={`p-2 rounded-lg transition ${
                  night ? 'hover:bg-slate-700 text-slate-200' : 'hover:bg-slate-100 text-slate-700'
                }`}
              >
                <ChevronRight size={18} />
              </button>
            </div>

            {/* Range Label + Jump DatePicker */}
            <div className="relative" ref={jumpRef}>
              <button
                type="button"
                onClick={() => setJumpPickerOpen((o) => !o)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-sm md:text-base font-medium transition ${
                  night
                    ? 'bg-slate-800 border-[#D4AF37]/30 text-white hover:border-[#D4AF37]/60'
                    : 'bg-[#FAFAFA] border-[#D4AF37]/35 text-[#0f172a] hover:border-[#D4AF37]'
                }`}
                style={{ fontFamily: '"Playfair Display", serif' }}
                title="Jump to date"
              >
                <CalendarIcon size={15} style={{ color: '#B5952F' }} />
                <span className="whitespace-nowrap">{rangeLabel}</span>
              </button>
              {jumpPickerOpen && (
                <div
                  className={`absolute left-0 top-full mt-2 p-3 rounded-xl shadow-xl border z-50 w-64 ${
                    night ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                  }`}
                >
                  <DatePicker
                    label="Jump to date"
                    value={formatYmd(startDate)}
                    onChange={(ymd) => {
                      if (ymd) setStartDate(startOfDay(parseYmd(ymd)));
                      setJumpPickerOpen(false);
                    }}
                  />
                </div>
              )}
            </div>

            {/* Segmented View Switcher: Week | 2 Weeks | Month */}
            <div
              role="group"
              aria-label="Calendar range"
              className={`inline-flex items-center p-1 rounded-full border text-xs font-semibold ${
                night ? 'bg-slate-800 border-slate-700' : 'bg-[#FAFAFA] border-slate-200'
              }`}
            >
              {([
                { days: 7 as ViewDays, label: 'Week' },
                { days: 14 as ViewDays, label: '2 Weeks' },
                { days: 30 as ViewDays, label: 'Month' },
              ]).map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => handleSetViewDays(opt.days)}
                  className={`px-3 py-1.5 rounded-full transition ${
                    daysToShow === opt.days
                      ? night
                        ? 'bg-gradient-to-r from-[#D4AF37] to-[#B5952F] text-slate-950 shadow-sm'
                        : 'bg-[#0f172a] text-white shadow-sm'
                      : night
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Conflicts chip + Show Gaps + Search + Filter + Refresh */}
          <div className="flex items-center gap-2 flex-wrap">
            {conflictRoomIds.size > 0 && (
              <button
                type="button"
                onClick={() => setConflictsOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition ${
                  conflictsOnly
                    ? 'bg-red-600 text-white border-red-600 shadow-sm'
                    : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                }`}
              >
                <AlertTriangle size={13} />
                Conflicts ({conflictRoomIds.size})
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowGaps((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                showGaps
                  ? night
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-amber-50 text-amber-800 border-amber-300'
                  : night
                  ? 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
              title="Highlight 1–2 night gaps between stays and same-day turnovers"
            >
              <Sparkles size={13} />
              <span>Show gaps{totalVisibleGaps > 0 ? ` (${totalVisibleGaps})` : ''}</span>
            </button>

            {/* Desktop Search */}
            <div className="relative hidden md:block">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Guest, phone, room, ID..."
                aria-label="Search bookings"
                className={`pl-9 pr-8 py-2 rounded-xl border text-xs md:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 w-52 lg:w-60 ${
                  night
                    ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500'
                    : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400'
                }`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Mobile Search Icon Toggle */}
            <button
              type="button"
              onClick={() => setMobileSearchOpen((o) => !o)}
              aria-label="Toggle search"
              className={`md:hidden p-2 rounded-xl border ${
                night ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              <Search size={16} />
            </button>

            {/* Filters Popover */}
            <div className="relative" ref={filterRef}>
              <button
                type="button"
                onClick={() => setFilterOpen((o) => !o)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                  activeFilterCount > 0
                    ? 'bg-blue-600 text-white border-blue-600'
                    : night
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Filter size={14} />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-white/25 text-[10px] font-bold">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {filterOpen && (
                <div
                  className={`absolute right-0 top-full mt-2 w-72 p-4 rounded-xl shadow-2xl border z-50 space-y-3 text-xs ${
                    night ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">Filter Timeline</span>
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('ALL');
                          setSourceFilter('ALL');
                          setRoomTypeFilter('ALL');
                          setShowCancelled(false);
                        }}
                        className="text-blue-600 hover:underline font-semibold"
                      >
                        Clear all
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-slate-500">Status</label>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className={`w-full px-2.5 py-2 rounded-lg border text-xs ${
                        night ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="Confirmed">Confirmed</option>
                      <option value="Checked In">Checked In</option>
                      <option value="Checked Out">Checked Out</option>
                      <option value="No Show">No Show</option>
                      <option value="Blocked">Blocked</option>
                      {showCancelled && <option value="Cancelled">Cancelled</option>}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-slate-500">Booking Source</label>
                    <select
                      value={sourceFilter}
                      onChange={(e) => setSourceFilter(e.target.value)}
                      className={`w-full px-2.5 py-2 rounded-lg border text-xs ${
                        night ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <option value="ALL">All Sources</option>
                      {Object.values(BookingSource).map((src) => (
                        <option key={src} value={src}>{src}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-slate-500">Room Type</label>
                    <select
                      value={roomTypeFilter}
                      onChange={(e) => setRoomTypeFilter(e.target.value)}
                      className={`w-full px-2.5 py-2 rounded-lg border text-xs ${
                        night ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <option value="ALL">All Room Types</option>
                      {Object.values(RoomType).map((rt) => (
                        <option key={rt} value={rt}>{rt}</option>
                      ))}
                    </select>
                  </div>

                  <label className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 cursor-pointer">
                    <span className="font-semibold">Show cancelled stays</span>
                    <input
                      type="checkbox"
                      checked={showCancelled}
                      onChange={(e) => setShowCancelled(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Freshness + Refresh */}
            {onRefresh && (
              <div className="flex items-center gap-1.5">
                {lastFetchedAt && (
                  <span className="hidden xl:inline text-[11px] text-slate-400">
                    {formatRelativeTime(lastFetchedAt, nowTick)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={isLoading}
                  aria-label="Refresh calendar"
                  title={lastFetchedAt ? formatRelativeTime(lastFetchedAt, nowTick) : 'Refresh calendar'}
                  className={`p-2 rounded-xl border transition ${
                    night
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Expanded Search Bar */}
        {mobileSearchOpen && (
          <div className="relative md:hidden">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search guest, phone, room, ID..."
              autoFocus
              className={`w-full pl-9 pr-8 py-2 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
                night ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
              }`}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}

        {/* Status Legend Bar (Colour + Icon + Label) + Empty-Range Hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {(['Confirmed', 'Checked In', 'Checked Out', 'No Show', 'Blocked', ...(showCancelled ? ['Cancelled'] : [])] as VisualStatusKey[]).map(
              (key) => {
                const cfg = STATUS_STYLES[key];
                const Icon = cfg.icon;
                return (
                  <span
                    key={key}
                    className={`inline-flex items-center gap-1 font-medium ${
                      night ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-sm inline-block ${cfg.swatchClass}`} />
                    <Icon size={11} className="opacity-75" />
                    <span>{cfg.label}</span>
                  </span>
                );
              }
            )}
          </div>

          {!isLoading && rooms.length > 0 && totalVisibleBookings === 0 && (
            <span
              className={`px-2.5 py-0.5 rounded-full font-medium ${
                night ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
              }`}
            >
              No bookings in this range
            </span>
          )}
        </div>
      </div>

      {/* Main Grid Area */}
      {isLoading && rooms.length === 0 ? (
        <div className="flex-1 p-4 space-y-3 overflow-hidden">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className={`h-16 rounded-xl animate-pulse flex items-center gap-4 px-4 ${
                night ? 'bg-slate-800/70' : 'bg-slate-100'
              }`}
            >
              <div className={`w-24 h-6 rounded ${night ? 'bg-slate-700' : 'bg-slate-200'}`} />
              <div className={`flex-1 h-9 rounded-lg ${night ? 'bg-slate-700/70' : 'bg-slate-200/80'}`} />
            </div>
          ))}
        </div>
      ) : rooms.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-3 ${night ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>
            <BedDouble size={28} />
          </div>
          <h3 className="text-base font-bold">No rooms configured</h3>
          <p className={`text-sm mt-1 max-w-sm ${night ? 'text-slate-400' : 'text-slate-500'}`}>
            Add rooms in the Rooms module to start managing bookings on the timeline.
          </p>
          <Link
            to="/rooms"
            className="mt-4 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition"
          >
            Go to Rooms
          </Link>
        </div>
      ) : (
        <div
          ref={scrollRef}
          role="grid"
          aria-label="Room bookings timeline"
          className="flex-1 overflow-auto relative custom-scrollbar"
          style={{ scrollSnapType: 'x proximity' }}
        >
          <div style={{ minWidth: `${minGridWidth}px` }}>
            {/* Sticky Date Header Row */}
            <div
              role="row"
              className={`flex sticky top-0 z-20 border-b ${
                night ? 'bg-slate-900 border-slate-700/80' : 'bg-white border-slate-200'
              }`}
            >
              <div
                role="columnheader"
                className={`w-24 md:w-44 flex-shrink-0 px-3 py-3 font-bold text-xs uppercase tracking-wider border-r flex items-center sticky left-0 z-30 ${
                  night
                    ? 'bg-slate-900 border-slate-700/80 text-slate-300'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                Room
              </div>
              <div className="flex-1 flex">
                {dates.map((date) => {
                  const ymd = formatYmd(date);
                  const todayFlag = ymd === todayKey;
                  const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                  const matchEventsForDay = demandEvents.filter(
                    (ev) => ev.kind === 'SPORTS' && ev.startsAt <= ymd && ev.endsAt >= ymd
                  );
                  const hasConfirmedMatch = matchEventsForDay.some((ev) => ev.confidence === 'CONFIRMED');
                  const matchTooltip = matchEventsForDay
                    .map((ev) => `${ev.title}${ev.venue ? ` (${ev.venue})` : ''} [${ev.confidence}]`)
                    .join(' · ');
                  return (
                    <div
                      key={ymd}
                      role="columnheader"
                      data-today-col={todayFlag ? 'true' : undefined}
                      className={`flex-shrink-0 py-2 px-1 text-center border-r select-none ${
                        night ? 'border-slate-800' : 'border-slate-200/80'
                      } ${
                        todayFlag
                          ? night
                            ? 'bg-blue-950/60'
                            : 'bg-blue-50/90'
                          : isWeekend
                          ? night
                            ? 'bg-slate-800/50'
                            : 'bg-slate-50'
                          : ''
                      }`}
                      style={{ width: `${100 / daysToShow}%`, scrollSnapAlign: 'start' }}
                    >
                      <div
                        className={`text-[10px] font-semibold uppercase tracking-[0.12em] ${
                          todayFlag
                            ? ''
                            : night
                            ? 'text-slate-400'
                            : 'text-[#475569]'
                        }`}
                        style={todayFlag ? { color: night ? '#D4AF37' : '#B5952F' } : undefined}
                      >
                        {date.toLocaleDateString('en-IN', { weekday: 'short' })}
                      </div>
                      <div
                        className={`text-sm md:text-base font-semibold w-8 h-8 flex items-center justify-center rounded-full mx-auto mt-0.5 ${
                          todayFlag
                            ? 'bg-gradient-to-br from-[#D4AF37] to-[#B5952F] text-slate-950 shadow-md shadow-[#D4AF37]/30'
                            : night
                            ? 'text-slate-100'
                            : 'text-[#0f172a]'
                        }`}
                        style={{ fontFamily: '"Playfair Display", serif' }}
                      >
                        {date.getDate()}
                      </div>
                      {matchEventsForDay.length > 0 && (
                        <div
                          title={matchTooltip}
                          className={`mt-1 inline-flex items-center justify-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold leading-none ${
                            hasConfirmedMatch
                              ? 'bg-emerald-600 text-white'
                              : night
                                ? 'bg-amber-950/70 text-amber-300 border border-dashed border-amber-500/60'
                                : 'bg-amber-50 text-amber-800 border border-dashed border-amber-400'
                          }`}
                        >
                          <span>🏏</span>
                          <span className="hidden sm:inline">{hasConfirmedMatch ? 'Match' : 'Watch'}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Room Rows */}
            {displayedRooms.map((room, rowIdx) => {
              const layout = roomLayouts.get(room.id) || { items: [], laneCount: 1 };
              const rowHeight = Math.max(76, layout.laneCount * laneHeight + 16);
              const hasRoomConflict = conflictRoomIds.has(room.id);
              const cleanDot = getCleanStatusDot(room);

              return (
                <div
                  key={room.id}
                  role="row"
                  className={`flex border-b transition-colors ${
                    night
                      ? 'border-slate-800 hover:bg-slate-800/30'
                      : 'border-slate-200/80 hover:bg-slate-50/50'
                  }`}
                  style={{ height: `${rowHeight}px` }}
                >
                  {/* Sticky Room Label */}
                  <div
                    role="rowheader"
                    className={`w-24 md:w-44 flex-shrink-0 px-2.5 md:px-3.5 py-2 border-r flex flex-col justify-center sticky left-0 z-20 shadow-[6px_0_20px_-12px_rgba(15,23,42,0.14)] ${
                      night
                        ? 'bg-slate-900/95 border-slate-700/80'
                        : 'bg-white/95 border-slate-200/90'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ring-2 ring-offset-1 ${
                            night ? 'ring-offset-slate-900' : 'ring-offset-white'
                          } ${cleanDot.color} ring-current/20`}
                          title={cleanDot.label}
                        />
                        <span
                          className="font-semibold text-base md:text-lg tracking-tight truncate"
                          style={{ fontFamily: '"Playfair Display", serif' }}
                        >
                          {room.number}
                        </span>
                      </div>
                      {hasRoomConflict && (
                        <span
                          className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0"
                          title="Room has overlapping bookings"
                        />
                      )}
                    </div>
                    <div className={`text-[11px] truncate mt-1 flex items-center justify-between gap-1 ${night ? 'text-slate-400' : 'text-slate-500'}`}>
                      <span className="truncate">{room.type}</span>
                      {room.pricePerNight > 0 && (
                        <span
                          className={`hidden md:inline font-semibold text-[10px] px-1.5 py-0.5 rounded-md ${
                            night ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          ₹{Number(room.pricePerNight).toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Day Grid + Gap/Turnover Markers + Drag Overlay + Positioned Booking Bars */}
                  <div className="flex-1 relative select-none">
                    {/* Interactive Click/Drag-to-Create Day Cells */}
                    <div className="absolute inset-0 flex">
                      {dates.map((date, colIdx) => {
                        const ymd = formatYmd(date);
                        const todayFlag = ymd === todayKey;
                        const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                        const isGapCell = showGaps && Boolean(roomGaps.get(room.id)?.dayKeys.has(ymd));
                        const isTurnoverCell = Boolean(roomTurnovers.get(room.id)?.has(ymd));
                        const isTouchStart = touchAnchor?.roomId === room.id && touchAnchor?.colIdx === colIdx;
                        const canCreate = isAdmin && Boolean(onCreateRange || onNewBooking);

                        const turnoverColor =
                          room.cleanStatus === 'CLEAN' || room.cleanStatus === 'INSPECTED'
                            ? 'bg-emerald-500 text-white'
                            : room.cleanStatus === 'MAINTENANCE'
                            ? 'bg-rose-500 text-white'
                            : 'bg-amber-500 text-white';

                        return (
                          <button
                            key={ymd}
                            type="button"
                            role="gridcell"
                            data-grid-cell={`${rowIdx}-${colIdx}`}
                            onKeyDown={(e) => {
                              if ((e.key === 'Enter' || e.key === ' ') && canCreate) {
                                e.preventDefault();
                                triggerRangeCreate(room.id, colIdx, colIdx);
                                return;
                              }
                              handleCellKeyDown(e, rowIdx, colIdx);
                            }}
                            onPointerDown={(e) => {
                              if (!canCreate) return;
                              if (e.pointerType === 'touch') {
                                if (touchAnchor && touchAnchor.roomId === room.id) {
                                  triggerRangeCreate(room.id, touchAnchor.colIdx, colIdx);
                                  setTouchAnchor(null);
                                } else {
                                  setTouchAnchor({ roomId: room.id, colIdx });
                                }
                                return;
                              }
                              if (e.button !== 0) return;
                              e.preventDefault();
                              setDragState({ roomId: room.id, startIdx: colIdx, endIdx: colIdx });
                            }}
                            onPointerEnter={() => {
                              if (dragState && dragState.roomId === room.id) {
                                setDragState((prev) => (prev ? { ...prev, endIdx: colIdx } : null));
                              }
                            }}
                            disabled={!canCreate}
                            aria-label={`Create booking in Room ${room.number} on ${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}
                            className={`group/cell relative flex-shrink-0 h-full border-r flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-400 ${
                              night ? 'border-slate-800/90' : 'border-slate-200/70'
                            } ${
                              isTouchStart
                                ? 'bg-blue-500/25 ring-2 ring-inset ring-blue-500'
                                : isGapCell
                                ? night
                                  ? 'bg-amber-950/35 border-dashed border-amber-500/40'
                                  : 'bg-amber-50/80 border-dashed border-amber-300'
                                : todayFlag
                                ? night
                                  ? 'bg-blue-950/30'
                                  : 'bg-blue-50/50'
                                : isWeekend
                                ? night
                                  ? 'bg-slate-800/25'
                                  : 'bg-slate-50/70'
                                : ''
                            } ${
                              canCreate
                                ? night
                                  ? 'hover:bg-blue-500/15 cursor-crosshair'
                                  : 'hover:bg-blue-50/80 cursor-crosshair'
                                : 'cursor-default'
                            }`}
                            style={{ width: `${100 / daysToShow}%` }}
                          >
                            {canCreate && !isGapCell && (
                              <span className="opacity-0 group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100 transition-opacity w-6 h-6 rounded-full bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                                <Plus size={14} />
                              </span>
                            )}

                            {/* Same-Day Checkout → Check-in Turnover Marker */}
                            {isTurnoverCell && (
                              <span
                                title={`Same-day turnover in Room ${room.number} (${cleanDot.label})`}
                                className={`pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 z-20 w-4 h-4 rounded-full flex items-center justify-center shadow-sm ring-2 ring-white dark:ring-slate-900 ${turnoverColor}`}
                              >
                                <Sparkles size={9} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Gap-Night Chips (1–2 night gaps) */}
                    {showGaps &&
                      (roomGaps.get(room.id)?.spans || []).map((gap, gIdx) => (
                        <button
                          key={`gap-${room.id}-${gIdx}`}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isAdmin) {
                              if (onCreateRange) onCreateRange(room.id, gap.startDate, gap.endDate);
                              else onNewBooking?.(gap.startDate, room.id);
                            }
                          }}
                          title={`${gap.nights}-night gap — click to create a booking`}
                          style={{ left: `${gap.leftPct}%`, width: `${gap.widthPct}%` }}
                          className={`absolute bottom-1.5 z-[5] flex justify-center px-1 ${
                            isAdmin ? 'cursor-pointer' : 'pointer-events-none'
                          }`}
                        >
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shadow-sm truncate hover:bg-amber-200 transition">
                            {gap.nights}-night gap
                          </span>
                        </button>
                      ))}

                    {/* Translucent Drag-Selection Overlay Bar */}
                    {dragState && dragState.roomId === room.id && (() => {
                      const minIdx = Math.min(dragState.startIdx, dragState.endIdx);
                      const maxIdx = Math.max(dragState.startIdx, dragState.endIdx);
                      const selNights = maxIdx - minIdx + 1;
                      const selStart = dates[minIdx];
                      const selEnd = addDays(dates[maxIdx], 1);
                      const overlaps = selStart && selEnd ? hasOverlapInRange(room.id, selStart, selEnd) : false;
                      return (
                        <div
                          className={`pointer-events-none absolute top-2 bottom-2 z-30 rounded-lg border-2 flex items-center justify-center px-2 text-xs font-bold shadow-md transition-all ${
                            overlaps
                              ? 'bg-red-500/25 border-red-500 text-red-800 dark:text-red-200'
                              : 'bg-blue-500/25 border-blue-500 text-blue-900 dark:text-blue-100'
                          }`}
                          style={{
                            left: `${(minIdx / daysToShow) * 100}%`,
                            width: `${(selNights / daysToShow) * 100}%`,
                          }}
                        >
                          <span className="truncate bg-white/85 dark:bg-slate-900/85 px-2 py-0.5 rounded-md shadow-sm">
                            {overlaps
                              ? 'Overlap conflict'
                              : `${selNights} ${selNights === 1 ? 'night' : 'nights'}`}
                          </span>
                        </div>
                      );
                    })()}

                    {/* Booking Bars */}
                    {layout.items.map((item) => (
                      <BookingBar
                        key={`${item.booking.id}-${item.booking.status}-${item.lane}`}
                        item={item}
                        roomNumber={room.number}
                        laneHeight={laneHeight}
                        isAdmin={isAdmin}
                        isRevenueVisible={isRevenueVisible}
                        night={night}
                        onSelect={handleSelectBooking}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
