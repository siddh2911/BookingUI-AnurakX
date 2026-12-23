import React, { useState, useMemo, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  LogIn,
  LogOut,
  Phone,
  CreditCard,
  MessageCircle,
  Sparkles,
  Droplets,
  CheckCircle2,
  RotateCcw,
  Clock,
  Users,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  AlertTriangle,
  Plus,
  X,
} from 'lucide-react';
import { Booking, BookingStatus, Room, HousekeepingTask } from '../../types';
import { getBookingRegistrationSummary, RegistrationSummary } from '../../services/complianceApi';
import { GangaAirConditions, getMarketConditions } from '../../services/gangaAirApi';
import { parseYmd } from '../../lib/dateUtils';
import PlatformIcon from '../common/PlatformIcon';
import { useTheme } from '../../hooks/useTheme';

export type BoardTab = 'arrivals' | 'departures' | 'inhouse';

interface TodayBoardProps {
  isAdmin?: boolean;
  bookings: Booking[];
  upcomingArrivals: Booking[];
  upcomingDepartures: Booking[];
  rooms: Room[];
  housekeepingTasks: HousekeepingTask[];
  today: string;
  activeTab?: BoardTab;
  onTabChange?: (tab: BoardTab) => void;
  isInitialLoad?: boolean;
  onOpenNewBooking?: (date: Date) => void;
  onEditBooking: (booking: Booking, isViewOnly?: boolean) => void;
  onUpdateStatus?: (bookingId: string, status: BookingStatus) => Promise<void> | void;
  onOpenRegistration?: (booking: Booking) => void;
  onAddPayment?: (booking: Booking) => Promise<void> | void;
  onSendReviewRequest?: (booking: Booking) => void;
  onMarkRoomClean?: (room: Room) => Promise<void> | void;
}

interface PendingAction {
  bookingId: string;
  guestName: string;
  roomNumber: string;
  previousStatus: BookingStatus;
  nextStatus: BookingStatus;
  timerId: ReturnType<typeof setTimeout>;
}

const TodayBoard: React.FC<TodayBoardProps> = ({
  isAdmin = true,
  bookings,
  upcomingArrivals,
  upcomingDepartures,
  rooms,
  housekeepingTasks,
  today,
  activeTab: controlledTab,
  onTabChange,
  isInitialLoad = false,
  onOpenNewBooking,
  onEditBooking,
  onUpdateStatus,
  onOpenRegistration,
  onAddPayment,
  onSendReviewRequest,
  onMarkRoomClean,
}) => {
  const { theme } = useTheme();
  const night = theme === 'night';

  const [internalTab, setInternalTab] = useState<BoardTab>('arrivals');
  const activeTab: BoardTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: BoardTab) => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };

  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [optimisticStatuses, setOptimisticStatuses] = useState<Record<string, BookingStatus>>({});
  const [cleaningRoomId, setCleaningRoomId] = useState<number | null>(null);
  const [failedBookingId, setFailedBookingId] = useState<string | null>(null);
  const [pendingToast, setPendingToast] = useState<{
    bookingId: string;
    label: string;
    nextStatus: BookingStatus;
  } | null>(null);
  const [errorToast, setErrorToast] = useState<{
    bookingId: string;
    guestName: string;
    roomNumber: string;
    nextStatus: BookingStatus;
    message: string;
  } | null>(null);

  const pendingActionRef = useRef<PendingAction | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [activeCardIndex, setActiveCardIndex] = useState(0);

  const updateScrollButtons = () => {
    const el = carouselRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    const firstCard = el.firstElementChild as HTMLElement | null;
    if (firstCard && firstCard.offsetWidth > 0) {
      const idx = Math.round(el.scrollLeft / (firstCard.offsetWidth + 16));
      setActiveCardIndex(Math.max(0, idx));
    }
  };

  const scrollCarousel = (direction: 'left' | 'right') => {
    const el = carouselRef.current;
    if (!el) return;
    const delta = Math.max(320, el.clientWidth * 0.8);
    el.scrollBy({ left: direction === 'right' ? delta : -delta, behavior: 'smooth' });
  };

  const tomorrow = useMemo(() => {
    const d = new Date(today);
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  }, [today]);

  // Keep latest onUpdateStatus in a ref so the unmount-flush effect only runs on true unmount
  const onUpdateStatusRef = useRef(onUpdateStatus);
  onUpdateStatusRef.current = onUpdateStatus;

  // Flush any pending optimistic action on unmount so changes aren't silently dropped
  useEffect(() => {
    return () => {
      if (pendingActionRef.current) {
        clearTimeout(pendingActionRef.current.timerId);
        const { bookingId, nextStatus } = pendingActionRef.current;
        pendingActionRef.current = null;
        onUpdateStatusRef.current?.(bookingId, nextStatus);
      }
    };
  }, []);

  const getEffectiveStatus = (b: Booking): BookingStatus =>
    optimisticStatuses[String(b.id)] ?? b.status;

  const getRoomForBooking = (b: Booking): Room | undefined =>
    rooms.find(r => String(r.id) === String(b.roomId));

  const isRoomDirty = (room?: Room): boolean => {
    if (!room) return false;
    const task = housekeepingTasks.find(t => String(t.roomId) === String(room.id));
    if (task) {
      return task.status === 'Dirty' || task.status === 'Cleaning in Progress';
    }
    const st = String(room.cleanStatus || '').toUpperCase();
    return st === 'DIRTY' || st === 'CLEANING';
  };

  const getPendingBalance = (b: Booking): number => {
    if (typeof b.pendingBalance === 'number') return Math.max(0, b.pendingBalance);
    const total = b.totalAmount ?? 0;
    const paid = b.totalPaid ?? b.advanceAmount ?? 0;
    return Math.max(0, total - paid);
  };

  // Build Arrivals (bounded to Today & Tomorrow by default, with optional All Upcoming),
  // Departures, and In-House lists with optimistic status applied
  const { arrivalsList, allUpcomingArrivalsCount, departuresList, inHouseList } = useMemo(() => {
    const isActive = (s: BookingStatus) =>
      s !== BookingStatus.CANCELLED && s !== BookingStatus.NO_SHOW;

    const arrivalMap = new Map<string, Booking>();
    [...upcomingArrivals, ...bookings].forEach(b => {
      const eff = getEffectiveStatus(b);
      if (!isActive(eff) || eff === BookingStatus.CHECKED_OUT) return;
      if (b.checkInDate >= today) {
        arrivalMap.set(String(b.id), b);
      }
    });
    const allArrivals = Array.from(arrivalMap.values()).sort((a, b) =>
      a.checkInDate.localeCompare(b.checkInDate)
    );
    const boundedArrivals = showAllUpcoming
      ? allArrivals
      : allArrivals.filter(b => b.checkInDate === today || b.checkInDate === tomorrow);

    const depMap = new Map<string, Booking>();
    [...upcomingDepartures, ...bookings].forEach(b => {
      const eff = getEffectiveStatus(b);
      if (!isActive(eff)) return;
      if (b.checkOutDate === today || b.checkOutDate === tomorrow) {
        depMap.set(String(b.id), b);
      }
    });
    const departures = Array.from(depMap.values()).sort((a, b) => {
      const aOut = getEffectiveStatus(a) === BookingStatus.CHECKED_OUT ? 1 : 0;
      const bOut = getEffectiveStatus(b) === BookingStatus.CHECKED_OUT ? 1 : 0;
      if (aOut !== bOut) return aOut - bOut;
      return a.checkOutDate.localeCompare(b.checkOutDate);
    });

    const inhouse = bookings
      .filter(b => {
        const eff = getEffectiveStatus(b);
        if (!isActive(eff) || eff === BookingStatus.CHECKED_OUT) return false;
        if (eff === BookingStatus.CHECKED_IN) return b.checkOutDate >= today;
        // Mid-stay confirmed bookings (arrived before today, departing after today); today's arrivals stay in Arrivals until checked in
        return b.checkInDate < today && b.checkOutDate > today;
      })
      .sort((a, b) => a.checkOutDate.localeCompare(b.checkOutDate));

    return {
      arrivalsList: boundedArrivals,
      allUpcomingArrivalsCount: allArrivals.length,
      departuresList: departures,
      inHouseList: inhouse,
    };
  }, [bookings, upcomingArrivals, upcomingDepartures, today, tomorrow, optimisticStatuses, showAllUpcoming]);

  const executeStatusUpdate = async (
    bookingId: string,
    guestName: string,
    roomNumber: string,
    nextStatus: BookingStatus
  ) => {
    try {
      await onUpdateStatus?.(bookingId, nextStatus);
      setFailedBookingId((curr) => (curr === bookingId ? null : curr));
      setErrorToast((curr) => (curr?.bookingId === bookingId ? null : curr));
    } catch (err: any) {
      const verb = nextStatus === BookingStatus.CHECKED_IN ? 'check in' : 'check out';
      setFailedBookingId(bookingId);
      setErrorToast({
        bookingId,
        guestName,
        roomNumber,
        nextStatus,
        message: err?.message || `Couldn't ${verb} ${guestName} (Room ${roomNumber})`,
      });
    } finally {
      setOptimisticStatuses(prev => {
        const copy = { ...prev };
        delete copy[bookingId];
        return copy;
      });
    }
  };

  const commitPendingActionNow = async () => {
    const pending = pendingActionRef.current;
    if (!pending) return;
    clearTimeout(pending.timerId);
    pendingActionRef.current = null;
    setPendingToast(null);
    await executeStatusUpdate(pending.bookingId, pending.guestName, pending.roomNumber, pending.nextStatus);
  };

  const [idGuardPrompt, setIdGuardPrompt] = useState<{
    booking: Booking;
    summary: RegistrationSummary;
  } | null>(null);

  const [gangaAir, setGangaAir] = useState<GangaAirConditions | null>(null);
  useEffect(() => {
    let cancelled = false;
    getMarketConditions()
      .then((res) => { if (!cancelled) setGangaAir(res); })
      .catch(() => { });
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<GangaAirConditions>).detail;
      if (detail) setGangaAir(detail);
    };
    window.addEventListener('karuna:ghat-status-updated', onUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('karuna:ghat-status-updated', onUpdated);
    };
  }, []);

  const suspendedBoatAlertCount = useMemo(() => {
    if (!gangaAir || gangaAir.boatsRunning !== false) return 0;
    if (typeof gangaAir.boatAddonsAffectedCount === 'number' && gangaAir.boatAddonsAffectedCount > 0) {
      return gangaAir.boatAddonsAffectedCount;
    }
    return bookings.filter((b) => {
      const eff = getEffectiveStatus(b);
      if (eff === BookingStatus.CANCELLED || eff === BookingStatus.NO_SHOW || eff === BookingStatus.CHECKED_OUT) return false;
      if (b.checkOutDate <= today) return false;
      return (b.additionalCharges || []).some((c) => String(c.description || '').toLowerCase().includes('boat'));
    }).length;
  }, [gangaAir, bookings, today, optimisticStatuses]);

  const triggerOptimisticStatus = (booking: Booking, nextStatus: BookingStatus, overrideIdCheck = false) => {
    if (!isAdmin || !onUpdateStatus) return;

    // Soft check-in guard: warn if guest ID registration is missing, with Override option
    if (nextStatus === BookingStatus.CHECKED_IN && !overrideIdCheck) {
      void getBookingRegistrationSummary(booking.id)
        .then((summary) => {
          if (summary.withValidId === 0 || summary.withValidId < summary.totalRegistered) {
            setIdGuardPrompt({ booking, summary });
          } else {
            triggerOptimisticStatus(booking, nextStatus, true);
          }
        })
        .catch(() => {
          // If compliance check fails/unavailable, do not hard-block check-in
          triggerOptimisticStatus(booking, nextStatus, true);
        });
      return;
    }

    if (pendingActionRef.current) {
      void commitPendingActionNow();
    }

    const bookingId = String(booking.id);
    const room = getRoomForBooking(booking);
    const roomNumber = room?.number || String(booking.roomId);

    setFailedBookingId((curr) => (curr === bookingId ? null : curr));
    setErrorToast((curr) => (curr?.bookingId === bookingId ? null : curr));
    setOptimisticStatuses(prev => ({ ...prev, [bookingId]: nextStatus }));

    const verb = nextStatus === BookingStatus.CHECKED_IN ? 'Checked in' : 'Checked out';
    setPendingToast({
      bookingId,
      label: `${verb} ${booking.guestName} (Room ${roomNumber})`,
      nextStatus,
    });

    // Commit immediately to backend so refreshing never loses a check-in or check-out
    void executeStatusUpdate(bookingId, booking.guestName, roomNumber, nextStatus).then(() => {
      window.setTimeout(() => {
        setPendingToast((curr) => (curr?.bookingId === bookingId ? null : curr));
      }, 3000);
    });
  };

  const handleUndo = () => {
    const pending = pendingActionRef.current;
    if (!pending) return;
    clearTimeout(pending.timerId);
    pendingActionRef.current = null;
    setPendingToast(null);
    setOptimisticStatuses(prev => {
      const copy = { ...prev };
      delete copy[pending.bookingId];
      return copy;
    });
  };

  const handleQuickClean = async (room: Room) => {
    if (!onMarkRoomClean) return;
    setCleaningRoomId(room.id);
    try {
      await onMarkRoomClean(room);
    } finally {
      setCleaningRoomId(null);
    }
  };

  const activeRows =
    activeTab === 'arrivals'
      ? arrivalsList
      : activeTab === 'departures'
        ? departuresList
        : inHouseList;

  useEffect(() => {
    const el = carouselRef.current;
    if (el) el.scrollLeft = 0;
    setActiveCardIndex(0);
    const id = requestAnimationFrame(updateScrollButtons);
    window.addEventListener('resize', updateScrollButtons);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('resize', updateScrollButtons);
    };
  }, [activeTab, activeRows.length]);

  const todayArrivalsCount = arrivalsList.filter(b => b.checkInDate === today).length;

  const formattedToday = useMemo(() => {
    return parseYmd(today).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }, [today]);

  const tabOrder: BoardTab[] = ['arrivals', 'departures', 'inhouse'];
  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(tabOrder[(idx + 1) % tabOrder.length]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(tabOrder[(idx - 1 + tabOrder.length) % tabOrder.length]);
    }
  };

  return (
    <>
      <div
        className={`backdrop-blur-2xl rounded-2xl border relative overflow-hidden transition-colors duration-500 ${night
          ? 'bg-slate-900/85 border-[#D4AF37]/25 shadow-[0_12px_40px_-10px_rgba(0,0,0,0.45)]'
          : 'bg-white/85 border-[#D4AF37]/30 shadow-[0_8px_32px_-10px_rgba(15,23,42,0.07)]'
          }`}
      >
        <div
          className="h-[2px] w-full"
          style={{ background: 'linear-gradient(90deg, transparent, #D4AF37 30%, #B5952F 70%, transparent)' }}
        />
        <div className="p-4 sm:p-6 md:p-7 relative">
          {/* Ambient Warm Gold Glows */}
          <div
            className="absolute top-0 right-0 w-96 h-96 rounded-full blur-[110px] -translate-y-1/2 translate-x-1/2 pointer-events-none opacity-15"
            style={{ background: 'radial-gradient(circle, #D4AF37, transparent 70%)' }}
          />
          <div className="absolute bottom-0 left-0 w-64 h-64 bg-blue-500/5 rounded-full blur-[80px] translate-y-1/2 -translate-x-1/2 pointer-events-none" />

          {/* Header + Tabs */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-5 md:mb-6 relative z-10 gap-4">
            <div className="flex items-center gap-3 md:gap-4">
              <div
                className={`w-10 h-10 md:w-12 md:h-12 rounded-2xl border flex items-center justify-center shrink-0 ${night
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37]/35'
                  : 'bg-[#D4AF37]/10 border-[#D4AF37]/30'
                  }`}
              >
                <Bell className="w-4 h-4 md:w-5 md:h-5" style={{ color: night ? '#D4AF37' : '#B5952F' }} />
              </div>
              <div>
                <h2
                  className={`text-xl md:text-2xl font-medium ${night ? 'text-white' : 'text-[#0f172a]'}`}
                  style={{ fontFamily: '"Playfair Display", serif' }}
                >
                  Today Board
                </h2>
                <p className={`text-xs md:text-sm ${night ? 'text-slate-400' : 'text-[#475569]'}`}>
                  One-tap check-in, check-out &amp; payment desk · {formattedToday}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full lg:w-auto flex-wrap">
              <div
                role="tablist"
                aria-label="Today operations tabs"
                className={`grid grid-cols-3 sm:inline-flex w-full sm:w-auto p-1 rounded-xl border ${night
                  ? 'bg-slate-800/90 border-slate-700'
                  : 'bg-slate-100/90 border-slate-200/80'
                  }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'arrivals'}
                  onClick={() => setActiveTab('arrivals')}
                  onKeyDown={(e) => handleTabKeyDown(e, 0)}
                  className={`relative min-h-[40px] px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors ${activeTab === 'arrivals'
                    ? night
                      ? 'text-white'
                      : 'text-slate-900'
                    : night
                      ? 'text-slate-400 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  {activeTab === 'arrivals' && (
                    <motion.span
                      layoutId="todayBoardTabPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className={`absolute inset-0 rounded-lg ${night ? 'bg-slate-950 shadow' : 'bg-white shadow-sm'}`}
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1 sm:gap-1.5">
                    <LogIn size={13} className="hidden sm:block" />
                    Arrivals
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] ${arrivalsList.length > 0
                        ? 'bg-blue-600 text-white'
                        : night
                          ? 'bg-slate-700 text-slate-300'
                          : 'bg-slate-200 text-slate-600'
                        }`}
                    >
                      {arrivalsList.length}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'departures'}
                  onClick={() => setActiveTab('departures')}
                  onKeyDown={(e) => handleTabKeyDown(e, 1)}
                  className={`relative min-h-[40px] px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors ${activeTab === 'departures'
                    ? night
                      ? 'text-white'
                      : 'text-slate-900'
                    : night
                      ? 'text-slate-400 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  {activeTab === 'departures' && (
                    <motion.span
                      layoutId="todayBoardTabPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className={`absolute inset-0 rounded-lg ${night ? 'bg-slate-950 shadow' : 'bg-white shadow-sm'}`}
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1 sm:gap-1.5">
                    <LogOut size={13} className="hidden sm:block" />
                    Departures
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] ${departuresList.length > 0
                        ? 'bg-amber-500 text-white'
                        : night
                          ? 'bg-slate-700 text-slate-300'
                          : 'bg-slate-200 text-slate-600'
                        }`}
                    >
                      {departuresList.length}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'inhouse'}
                  onClick={() => setActiveTab('inhouse')}
                  onKeyDown={(e) => handleTabKeyDown(e, 2)}
                  className={`relative min-h-[40px] px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors ${activeTab === 'inhouse'
                    ? night
                      ? 'text-white'
                      : 'text-slate-900'
                    : night
                      ? 'text-slate-400 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  {activeTab === 'inhouse' && (
                    <motion.span
                      layoutId="todayBoardTabPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className={`absolute inset-0 rounded-lg ${night ? 'bg-slate-950 shadow' : 'bg-white shadow-sm'}`}
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1 sm:gap-1.5">
                    <Users size={13} className="hidden sm:block" />
                    In-house
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] ${inHouseList.length > 0
                        ? 'bg-emerald-600 text-white'
                        : night
                          ? 'bg-slate-700 text-slate-300'
                          : 'bg-slate-200 text-slate-600'
                        }`}
                    >
                      {inHouseList.length}
                    </span>
                  </span>
                </button>
              </div>

              {/* Bounded Arrivals Toggle: Today & Tomorrow vs All Upcoming */}
              {activeTab === 'arrivals' && allUpcomingArrivalsCount > arrivalsList.length || (activeTab === 'arrivals' && showAllUpcoming) ? (
                <button
                  type="button"
                  onClick={() => setShowAllUpcoming((v) => !v)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${showAllUpcoming
                    ? 'bg-blue-600 text-white border-blue-600'
                    : night
                      ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                >
                  {showAllUpcoming ? 'Today & Tomorrow' : `All upcoming (${allUpcomingArrivalsCount})`}
                </button>
              ) : null}

              {/* Desktop Cards / List Density Toggle */}
              <div
                className={`hidden lg:inline-flex items-center p-1 rounded-xl border ${night ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
                  }`}
              >
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  aria-label="Card view"
                  title="Card carousel view"
                  className={`p-1.5 rounded-lg transition ${viewMode === 'cards'
                    ? night
                      ? 'bg-slate-700 text-white'
                      : 'bg-slate-900 text-white'
                    : 'text-slate-400 hover:text-slate-600'
                    }`}
                >
                  <LayoutGrid size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  title="Compact list view"
                  className={`p-1.5 rounded-lg transition ${viewMode === 'list'
                    ? night
                      ? 'bg-slate-700 text-white'
                      : 'bg-slate-900 text-white'
                    : 'text-slate-400 hover:text-slate-600'
                    }`}
                >
                  <List size={14} />
                </button>
              </div>

              {viewMode === 'cards' && activeRows.length > 1 && (
                <div className="hidden sm:flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => scrollCarousel('left')}
                    disabled={!canScrollLeft}
                    aria-label="Scroll cards left"
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center transition ${night
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 disabled:opacity-30'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-30'
                      }`}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollCarousel('right')}
                    disabled={!canScrollRight}
                    aria-label="Scroll cards right"
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center transition ${night
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 disabled:opacity-30'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-30'
                      }`}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Boats Suspended Concierge Alert (reads BookingCharge lines containing "boat") */}
          {gangaAir?.boatsRunning === false && suspendedBoatAlertCount > 0 && (
            <div
              role="alert"
              className={`mb-4 px-4 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs font-semibold relative z-10 ${night
                ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
            >
              <div className="flex items-center gap-2">
                <AlertTriangle size={15} className="text-rose-500 shrink-0" />
                <span>
                  Boats suspended — {suspendedBoatAlertCount} sunrise-boat add-on{suspendedBoatAlertCount === 1 ? '' : 's'} booked for upcoming stays. Offer Sarnath trip or Rooftop Aarti instead.
                </span>
              </div>
              {gangaAir.boatAddonsAffected && gangaAir.boatAddonsAffected.length > 0 && (
                <span className={`text-[11px] font-medium ${night ? 'text-rose-300' : 'text-rose-700'}`}>
                  {gangaAir.boatAddonsAffected.map((a) => `Rm ${a.roomNumber} (${a.guestName})`).join(' · ')}
                </span>
              )}
            </div>
          )}

          {/* Skeleton / Empty / List / Carousel */}
          {isInitialLoad ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 relative z-10">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className={`h-52 rounded-xl border p-5 animate-pulse motion-reduce:animate-none ${night ? 'bg-slate-800/60 border-slate-700' : 'bg-slate-100/70 border-slate-200'
                    }`}
                />
              ))}
            </div>
          ) : activeRows.length === 0 ? (
            <div
              className={`relative z-10 py-10 px-4 flex flex-col items-center justify-center rounded-xl border border-dashed ${night
                ? 'text-slate-400 bg-slate-800/40 border-slate-700'
                : 'text-slate-500 bg-white/50 border-slate-200'
                }`}
            >
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center mb-3 ${night ? 'bg-slate-800' : 'bg-slate-100'
                  }`}
              >
                <Clock className="w-6 h-6 text-slate-400" />
              </div>
              <p className="text-sm font-medium text-center">
                {activeTab === 'arrivals'
                  ? showAllUpcoming
                    ? 'No upcoming arrivals scheduled'
                    : 'No arrivals scheduled for today or tomorrow'
                  : activeTab === 'departures'
                    ? 'No departures scheduled for today or tomorrow'
                    : 'No guests currently in-house'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                {activeTab === 'arrivals' && !showAllUpcoming && allUpcomingArrivalsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllUpcoming(true)}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 transition"
                  >
                    View all upcoming ({allUpcomingArrivalsCount})
                  </button>
                )}
                {isAdmin && onOpenNewBooking && (
                  <button
                    type="button"
                    onClick={() => onOpenNewBooking(parseYmd(today))}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${night
                      ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700'
                      : 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800'
                      }`}
                  >
                    <Plus size={14} /> New Booking
                  </button>
                )}
              </div>
            </div>
          ) : viewMode === 'list' ? (
            <div className="overflow-x-auto relative z-10">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className={`border-b text-[11px] uppercase tracking-wider ${night ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
                    <th className="py-2.5 px-3 font-semibold">Guest</th>
                    <th className="py-2.5 px-3 font-semibold">Room</th>
                    <th className="py-2.5 px-3 font-semibold">Stay</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 font-semibold">Balance</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${night ? 'divide-slate-800' : 'divide-slate-100'}`}>
                  {activeRows.map((booking) => {
                    const effStatus = getEffectiveStatus(booking);
                    const room = getRoomForBooking(booking);
                    const roomNum = room?.number || String(booking.roomId);
                    const dirty = isRoomDirty(room);
                    const balance = getPendingBalance(booking);
                    const isFailed = failedBookingId === String(booking.id);
                    return (
                      <tr
                        key={`list-${booking.id}`}
                        onClick={() => onEditBooking(booking, !isAdmin)}
                        className={`cursor-pointer transition-colors ${isFailed
                          ? 'bg-amber-500/10'
                          : night
                            ? 'hover:bg-slate-800/60'
                            : 'hover:bg-slate-50'
                          }`}
                      >
                        <td className="py-3 px-3 font-semibold">
                          <div className="flex items-center gap-2">
                            <span>{booking.guestName}</span>
                            {booking.guestVip && (
                              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${night ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-700'}`}>
                                VIP
                              </span>
                            )}
                          </div>
                          {booking.guestPhone && (
                            <div className="text-[11px] text-slate-400 font-normal">{booking.guestPhone}</div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-mono font-bold text-xs">R{roomNum}</span>
                          <span className={`ml-2 text-[10px] font-bold ${dirty ? 'text-rose-500' : 'text-emerald-500'}`}>
                            {dirty ? 'Dirty' : 'Clean'}
                          </span>
                        </td>
                        <td className={`py-3 px-3 text-xs ${night ? 'text-slate-300' : 'text-slate-600'}`}>
                          {booking.checkInDate} → {booking.checkOutDate}
                        </td>
                        <td className="py-3 px-3 text-xs font-semibold">{effStatus}</td>
                        <td className="py-3 px-3 text-xs font-bold">
                          {balance > 0 ? (
                            <span className="text-rose-500">₹{balance.toLocaleString()}</span>
                          ) : (
                            <span className="text-emerald-500">Paid</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1.5">
                            {isAdmin && balance > 0 && onAddPayment && (
                              <button
                                type="button"
                                onClick={() => onAddPayment(booking)}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-600 text-white hover:bg-rose-700"
                              >
                                Pay
                              </button>
                            )}
                            {isAdmin && effStatus === BookingStatus.CONFIRMED && onUpdateStatus && (
                              <button
                                type="button"
                                onClick={() => triggerOptimisticStatus(booking, BookingStatus.CHECKED_IN)}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-600 text-white hover:bg-blue-700"
                              >
                                Check in
                              </button>
                            )}
                            {isAdmin && effStatus === BookingStatus.CHECKED_IN && onUpdateStatus && (
                              <button
                                type="button"
                                onClick={() => triggerOptimisticStatus(booking, BookingStatus.CHECKED_OUT)}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-900 text-white hover:bg-slate-800"
                              >
                                Check out
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <>
              <div
                ref={carouselRef}
                onScroll={updateScrollButtons}
                role="region"
                aria-label={`${activeTab === 'arrivals' ? 'Arrivals' : activeTab === 'departures' ? 'Departures' : 'In-house'}, ${activeRows.length} bookings`}
                className="flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth overscroll-x-contain pb-2 -mx-1 px-1 relative z-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                <AnimatePresence mode="popLayout">
                  {activeRows.map((booking, cardIdx) => {
                    const effStatus = getEffectiveStatus(booking);
                    const room = getRoomForBooking(booking);
                    const roomNum = room?.number || String(booking.roomId);
                    const dirty = isRoomDirty(room);
                    const balance = getPendingBalance(booking);
                    const isTodayArrival = booking.checkInDate === today;
                    const isTomorrowArrival = booking.checkInDate === tomorrow;
                    const isTodayDeparture = booking.checkOutDate === today;
                    const isTomorrowDeparture = booking.checkOutDate === tomorrow;

                    const blockReasons: string[] = [];
                    if (dirty) blockReasons.push('Room dirty');
                    if (balance > 0) blockReasons.push(`₹${balance.toLocaleString()} due`);
                    const checkInBlocked = blockReasons.length > 0;

                    const daysUntilArrival = (() => {
                      const [ty, tm, td] = today.split('-').map(Number);
                      const [cy, cm, cd] = booking.checkInDate.split('-').map(Number);
                      if (!ty || !cy) return 0;
                      const todayMs = Date.UTC(ty, tm - 1, td);
                      const checkInMs = Date.UTC(cy, cm - 1, cd);
                      return Math.round((checkInMs - todayMs) / (1000 * 60 * 60 * 24));
                    })();

                    const badgeLabel =
                      effStatus === BookingStatus.CHECKED_OUT
                        ? 'Checked Out'
                        : activeTab === 'departures'
                          ? isTodayDeparture
                            ? 'Departing Today'
                            : isTomorrowDeparture
                              ? 'Departing Tomorrow'
                              : booking.checkOutDate
                          : effStatus === BookingStatus.CHECKED_IN
                            ? 'In-House'
                            : isTodayArrival || daysUntilArrival <= 0
                              ? 'Arriving Today'
                              : isTomorrowArrival || daysUntilArrival === 1
                                ? 'Arriving Tomorrow'
                                : `In ${daysUntilArrival} Days`;

                    const badgeClass =
                      effStatus === BookingStatus.CHECKED_OUT
                        ? 'bg-slate-200 text-slate-700 border-slate-300'
                        : activeTab === 'departures'
                          ? isTodayDeparture
                            ? 'bg-amber-100 text-amber-700 border-amber-200'
                            : 'bg-blue-100 text-blue-700 border-blue-200'
                          : effStatus === BookingStatus.CHECKED_IN
                            ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                            : isTodayArrival || daysUntilArrival <= 0
                              ? 'bg-amber-100 text-amber-700 border-amber-200'
                              : isTomorrowArrival || daysUntilArrival === 1
                                ? 'bg-blue-100 text-blue-700 border-blue-200'
                                : 'bg-indigo-100 text-indigo-700 border-indigo-200';

                    const isFailedCard = failedBookingId === String(booking.id);
                    const blockDescId = `checkin-block-${booking.id}`;

                    return (
                      <motion.div
                        key={`${activeTab}-${booking.id}`}
                        layout
                        initial={{ opacity: 0, y: 12, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{
                          type: 'spring',
                          stiffness: 360,
                          damping: 28,
                          delay: Math.min(cardIdx * 0.04, 0.2),
                        }}
                        whileHover={{ y: -3 }}
                        whileTap={{ scale: 0.99 }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onEditBooking(booking, !isAdmin);
                          }
                        }}
                        onClick={() => onEditBooking(booking, !isAdmin)}
                        className={`w-[calc(100%-1.25rem)] max-w-[340px] sm:w-[330px] lg:w-[340px] shrink-0 snap-start backdrop-blur-md rounded-xl p-4 sm:p-5 transition-colors duration-300 cursor-pointer flex flex-col justify-between shadow-sm hover:shadow-md group/card border ${isFailedCard
                          ? 'ring-2 ring-amber-400 border-amber-400 bg-amber-50/40 dark:bg-amber-950/30'
                          : night
                            ? 'bg-slate-800/70 hover:bg-slate-800 border-slate-700 hover:border-blue-500/50'
                            : 'bg-white/60 hover:bg-white/95 border-slate-200 hover:border-blue-300'
                          }`}
                      >
                        {/* Top Section */}
                        <div>
                          <div className="flex justify-between items-start mb-3 gap-2">
                            <span
                              className={`text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full border ${badgeClass}`}
                            >
                              {badgeLabel}
                            </span>

                            <div className="flex items-center gap-1.5 -mr-1 -mt-1">
                              <div className="flex -space-x-2">
                                {(booking.sources?.length ? booking.sources : [{ source: 'Direct' }]).map(
                                  (s: any, idx: number) => (
                                    <div
                                      key={idx}
                                      className={`w-8 h-8 rounded-full border flex items-center justify-center relative ${night
                                        ? 'bg-slate-900 border-slate-700 text-slate-300'
                                        : 'bg-slate-100 border-slate-200 text-slate-500'
                                        }`}
                                      style={{ zIndex: 10 - idx }}
                                      title={`Source: ${s.source || 'Direct'}`}
                                    >
                                      <PlatformIcon source={s.source || 'Direct'} className="w-4 h-4" />
                                    </div>
                                  )
                                )}
                              </div>

                              {booking.guestPhone && (
                                <a
                                  href={`tel:${booking.guestPhone}`}
                                  onClick={e => e.stopPropagation()}
                                  className="w-8 h-8 rounded-full bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-500/30 flex items-center justify-center transition-colors"
                                  title={`Call ${booking.guestName} (${booking.guestPhone})`}
                                >
                                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                                </a>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 mb-0.5 min-w-0">
                            <h3
                              className={`font-bold text-lg group-hover/card:text-blue-600 transition-colors truncate ${night ? 'text-white' : 'text-slate-900'
                                }`}
                            >
                              {booking.guestName}
                            </h3>
                            {booking.guestVip && (
                              <span
                                className={`shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${night
                                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                  : 'bg-amber-400/20 text-amber-700 border-amber-400/40'
                                  }`}
                              >
                                VIP
                              </span>
                            )}
                            {(booking.guestStayCount ?? 0) >= 2 && (
                              <span
                                className={`shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${night
                                  ? 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40'
                                  : 'bg-indigo-500/15 text-indigo-700 border-indigo-400/30'
                                  }`}
                              >
                                {booking.guestStayCount}× Repeat
                              </span>
                            )}
                          </div>
                          <p className={`text-xs font-medium truncate ${night ? 'text-slate-400' : 'text-slate-500'}`}>
                            {booking.checkInDate} → {booking.checkOutDate}
                            {booking.guestPhone ? ` • ${booking.guestPhone}` : ''}
                          </p>
                        </div>

                        {/* Room & Payment Readiness Strip */}
                        <div
                          className={`mt-4 pt-3.5 border-t flex items-center justify-between gap-2 ${night ? 'border-slate-700/80' : 'border-slate-100'
                            }`}
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <div
                              className={`px-2 py-0.5 rounded border ${night
                                ? 'bg-slate-900 border-slate-700 text-slate-200'
                                : 'bg-slate-100 border-slate-200 text-slate-700'
                                }`}
                            >
                              <span className="font-mono font-bold text-xs">R{roomNum}</span>
                            </div>

                            {dirty ? (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded border font-bold inline-flex items-center ${night
                                  ? 'text-rose-300 bg-rose-500/15 border-rose-500/30'
                                  : 'text-rose-600 bg-rose-50 border-rose-100'
                                  }`}
                              >
                                <Droplets size={10} className="mr-0.5" /> Dirty
                              </span>
                            ) : (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded border font-bold inline-flex items-center ${night
                                  ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                                  : 'text-emerald-700 bg-emerald-50 border-emerald-100'
                                  }`}
                              >
                                <Sparkles size={10} className="mr-0.5" /> Clean
                              </span>
                            )}
                          </div>

                          <div>
                            {balance > 0 ? (
                              <span className="text-red-600 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                                Due: ₹{balance.toLocaleString()}
                              </span>
                            ) : (
                              <span className="text-emerald-600 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Paid
                              </span>
                            )}
                          </div>
                        </div>

                        {/* One-Tap Action Footer */}
                        <div
                          onClick={e => e.stopPropagation()}
                          className={`mt-3.5 pt-3 border-t flex flex-wrap items-center gap-2 ${night ? 'border-slate-700/80' : 'border-slate-100'
                            }`}
                        >
                          {/* Quick Mark Clean */}
                          {isAdmin && dirty && room && onMarkRoomClean && effStatus !== BookingStatus.CHECKED_OUT && (
                            <button
                              type="button"
                              disabled={cleaningRoomId === room.id}
                              onClick={() => handleQuickClean(room)}
                              className="min-h-[36px] px-3 py-2 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 active:scale-95 transition disabled:opacity-50"
                            >
                              {cleaningRoomId === room.id ? 'Cleaning...' : 'Mark Clean'}
                            </button>
                          )}

                          {/* Collect Balance */}
                          {isAdmin && balance > 0 && onAddPayment && (
                            <button
                              type="button"
                              onClick={() => triggerOptimisticStatus(booking, BookingStatus.CHECKED_IN, true)}
                              title={`Override (${blockReasons.join(', ')}) and check in anyway`}
                              className="min-h-[36px] inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 active:scale-95 transition"
                            >
                              <CreditCard size={13} />
                              Collect ₹{balance.toLocaleString()}
                            </button>
                          )}

                          {/* Check In (with dirty/balance guard + visible reason + override) */}
                          {isAdmin && effStatus === BookingStatus.CONFIRMED && onUpdateStatus && (
                            checkInBlocked ? (
                              <div className="flex flex-col gap-1.5 w-full">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled
                                    aria-describedby={blockDescId}
                                    className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold cursor-not-allowed ${night ? 'bg-slate-800 text-slate-500' : 'bg-slate-200 text-slate-500'
                                      }`}
                                  >
                                    <LogIn size={13} />
                                    Check in
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => triggerOptimisticStatus(booking, BookingStatus.CHECKED_IN)}
                                    title={`Override (${blockReasons.join(', ')}) and check in anyway`}
                                    className="min-h-[36px] inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 active:scale-95 transition"
                                  >
                                    <ShieldAlert size={12} />
                                    Override
                                  </button>
                                </div>
                                <p
                                  id={blockDescId}
                                  className={`text-[11px] font-medium flex items-center gap-1 ${night ? 'text-amber-300' : 'text-amber-700'
                                    }`}
                                >
                                  <AlertTriangle size={11} className="shrink-0" />
                                  <span>{blockReasons.join(' · ')}</span>
                                </p>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => triggerOptimisticStatus(booking, BookingStatus.CHECKED_IN)}
                                className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 active:scale-95 transition shadow-sm"
                              >
                                <LogIn size={13} />
                                Check in
                              </button>
                            )
                          )}

                          {/* Check Out — only active on or after the guest's check-out day on Dashboard */}
                          {isAdmin &&
                            (effStatus === BookingStatus.CHECKED_IN ||
                              (activeTab === 'departures' && effStatus === BookingStatus.CONFIRMED)) &&
                            onUpdateStatus && (() => {
                              const isCheckoutDay = booking.checkOutDate <= today;
                              return (
                                <button
                                  type="button"
                                  disabled={!isCheckoutDay}
                                  title={
                                    isCheckoutDay
                                      ? 'Check out guest'
                                      : `Check-out activates on ${booking.checkOutDate} (override anytime in Bookings tab)`
                                  }
                                  onClick={() => isCheckoutDay && triggerOptimisticStatus(booking, BookingStatus.CHECKED_OUT)}
                                  className={`min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
                                    isCheckoutDay
                                      ? 'bg-slate-900 text-white hover:bg-slate-800 active:scale-95 shadow-sm'
                                      : night
                                        ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                                        : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                                  }`}
                                >
                                  <LogOut size={13} />
                                  Check out
                                </button>
                              );
                            })()}

                          {/* Review Request */}
                          {onSendReviewRequest &&
                            (activeTab === 'departures' || effStatus === BookingStatus.CHECKED_OUT) && (
                              <button
                                type="button"
                                onClick={() => onSendReviewRequest(booking)}
                                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 active:scale-95 transition"
                              >
                                <MessageCircle size={13} />
                                Review
                              </button>
                            )}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>

              {/* Mobile Swipe Pagination Dots or Numeric Counter (> 8 cards) */}
              {activeRows.length > 1 && (
                <div
                  className="sm:hidden flex items-center justify-center gap-1.5 mt-3 relative z-10"
                  aria-label={`Showing card ${Math.min(activeCardIndex + 1, activeRows.length)} of ${activeRows.length}`}
                >
                  {activeRows.length > 8 ? (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${night ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                        }`}
                    >
                      {Math.min(activeCardIndex + 1, activeRows.length)} / {activeRows.length}
                    </span>
                  ) : (
                    activeRows.map((_, idx) => (
                      <span
                        key={idx}
                        aria-hidden="true"
                        className={`h-1.5 rounded-full transition-all ${idx === Math.min(activeCardIndex, activeRows.length - 1)
                          ? 'w-5 bg-blue-600'
                          : night
                            ? 'w-1.5 bg-slate-700'
                            : 'w-1.5 bg-slate-300'
                          }`}
                      />
                    ))
                  )}
                  <span className="ml-2 text-[10px] font-semibold text-slate-400">
                    Swipe →
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Optimistic Undo Toast (polite live region) */}
      <AnimatePresence>
        {pendingToast && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="fixed bottom-20 sm:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 flex items-center justify-between sm:justify-start gap-3 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-2xl border border-slate-700"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-xs font-semibold truncate">{pendingToast.label}</span>
            </div>
            <button
              type="button"
              onClick={handleUndo}
              className="min-h-[34px] shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 active:scale-95 text-white text-xs font-bold transition"
            >
              <RotateCcw size={12} />
              Undo
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Soft ID Check-in Guard Prompt (with Register ID or Override) */}
      <AnimatePresence>
        {idGuardPrompt && (
          <motion.div
            role="alertdialog"
            aria-label="Guest ID registration missing"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="fixed bottom-20 sm:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 max-w-md bg-slate-900 text-white px-4 py-3.5 rounded-2xl shadow-2xl border border-amber-400/50 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <div className="font-bold text-amber-200">
                    ID missing ({idGuardPrompt.summary.withValidId} of {Math.max(1, idGuardPrompt.summary.totalRegistered)} adults)
                  </div>
                  <div className="text-slate-300 mt-0.5">
                    {idGuardPrompt.booking.guestName} · Room {idGuardPrompt.booking.roomId}. Capture ID for Police Register / Form C, or override check-in.
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss ID warning"
                onClick={() => setIdGuardPrompt(null)}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-300"
              >
                <X size={14} />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const b = idGuardPrompt.booking;
                  setIdGuardPrompt(null);
                  (onOpenRegistration ?? onEditBooking)?.(b);
                }}
                className="px-3 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-bold hover:bg-slate-100 transition"
              >
                Register ID
              </button>
              <button
                type="button"
                onClick={() => {
                  const b = idGuardPrompt.booking;
                  setIdGuardPrompt(null);
                  triggerOptimisticStatus(b, BookingStatus.CHECKED_IN, true);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition"
              >
                Override &amp; Check In
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Non-blocking Error Toast with Retry (assertive alert) */}
      <AnimatePresence>
        {errorToast && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="fixed bottom-20 sm:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 flex items-center justify-between sm:justify-start gap-3 bg-amber-950 text-amber-50 px-4 py-3 rounded-2xl shadow-2xl border border-amber-500/50"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-xs font-semibold truncate">{errorToast.message}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const err = errorToast;
                  setErrorToast(null);
                  void executeStatusUpdate(err.bookingId, err.guestName, err.roomNumber, err.nextStatus);
                }}
                className="min-h-[34px] px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition"
              >
                Retry
              </button>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setErrorToast(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-amber-200"
              >
                <X size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default TodayBoard;
