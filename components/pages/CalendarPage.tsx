import React, { useState, useMemo, useEffect } from 'react';
import { Plus } from 'lucide-react';
import TapeChart from '../calendar/TapeChart';
import CalendarBookingDrawer from '../calendar/CalendarBookingDrawer';
import { Room, Booking, BookingStatus } from '../../types';
import { useTheme } from '../../hooks/useTheme';
import { DemandEvent, getDemandEvents } from '../../services/marketApi';

interface CalendarPageProps {
  calendarProps: {
    rooms: Room[];
    bookings: Booking[];
    onEditBooking: (booking: Booking, isViewOnly?: boolean) => void;
    onNewBooking?: (date?: Date, roomId?: number, checkOut?: Date) => void;
    onUpdateStatus?: (bookingId: string, status: BookingStatus) => Promise<void> | void;
    onAddPayment?: (booking: Booking) => Promise<void> | void;
    isAdmin?: boolean;
    isRevenueVisible?: boolean;
    isLoading?: boolean;
    error?: string | null;
    lastFetchedAt?: Date | null;
    onRefresh?: () => void;
  };
}

export default function CalendarPage({ calendarProps }: CalendarPageProps) {
  const {
    rooms,
    bookings,
    onEditBooking,
    onNewBooking,
    onUpdateStatus,
    onAddPayment,
    isAdmin = true,
    isRevenueVisible = true,
    isLoading = false,
    error = null,
    lastFetchedAt = null,
    onRefresh,
  } = calendarProps;

  const { theme } = useTheme();
  const night = theme === 'night';

  const [drawerState, setDrawerState] = useState<{
    bookingId: string;
    hasConflict: boolean;
  } | null>(null);

  const [demandEvents, setDemandEvents] = useState<DemandEvent[]>([]);

  useEffect(() => {
    let active = true;
    getDemandEvents()
      .then((rows) => {
        if (active && Array.isArray(rows)) setDemandEvents(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Always resolve the freshest booking object from state so status/payment updates reflect immediately
  const activeDrawerBooking = useMemo(() => {
    if (!drawerState) return null;
    return bookings.find((b) => b.id === drawerState.bookingId) || null;
  }, [drawerState, bookings]);

  const activeDrawerRoom = useMemo(() => {
    if (!activeDrawerBooking) return undefined;
    return rooms.find((r) => r.id === activeDrawerBooking.roomId);
  }, [activeDrawerBooking, rooms]);

  const activeStaysCount = useMemo(
    () =>
      bookings.filter(
        (b) => b.status === BookingStatus.CONFIRMED || b.status === BookingStatus.CHECKED_IN
      ).length,
    [bookings]
  );

  return (
    <div
      className="h-[calc(100dvh-148px)] md:h-[calc(100vh-112px)] flex flex-col min-h-0 animate-in fade-in duration-300"
      style={{ fontFamily: '"Inter", sans-serif' }}
    >
      <div className="mb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3 shrink-0">
        <div>
          <div className="flex items-center gap-2.5 mb-1.5">
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em]"
              style={{ color: night ? '#D4AF37' : '#B5952F' }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Karuna Villa · Timeline
            </span>
            <span
              className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                night
                  ? 'bg-slate-800/80 border-[#D4AF37]/30 text-slate-300'
                  : 'bg-[#FAFAFA] border-[#D4AF37]/35 text-slate-600'
              }`}
            >
              {rooms.length} Rooms · {activeStaysCount} Active Stays
            </span>
          </div>
          <h1
            className={`text-3xl md:text-4xl font-medium tracking-tight ${night ? 'text-white' : 'text-[#0f172a]'}`}
            style={{ fontFamily: '"Playfair Display", serif' }}
          >
            Reservations Calendar
          </h1>
          <p className={`text-xs md:text-sm mt-1 ${night ? 'text-slate-400' : 'text-[#475569]'}`}>
            Drag across empty dates to create a reservation, or select any stay for instant actions.
          </p>
        </div>
        {isAdmin && onNewBooking && (
          <button
            type="button"
            onClick={() => onNewBooking()}
            className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs md:text-sm font-semibold tracking-wide transition-all duration-200 active:scale-[0.98] shrink-0 border ${
              night
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B5952F] text-slate-950 border-[#D4AF37] hover:brightness-105 shadow-lg shadow-[#D4AF37]/20'
                : 'bg-[#0f172a] hover:bg-[#1e293b] text-white border-[#0f172a] hover:border-[#D4AF37]/60 shadow-lg shadow-slate-900/15'
            }`}
          >
            <Plus size={16} />
            <span>New Booking</span>
          </button>
        )}
      </div>

      <TapeChart
        rooms={rooms}
        bookings={bookings}
        demandEvents={demandEvents}
        isAdmin={isAdmin}
        isRevenueVisible={isRevenueVisible}
        isLoading={isLoading}
        error={error}
        lastFetchedAt={lastFetchedAt}
        onRefresh={onRefresh}
        onBookingClick={(booking, hasConflict) =>
          setDrawerState({ bookingId: booking.id, hasConflict })
        }
        onNewBooking={(date, roomId) => onNewBooking?.(date, roomId)}
        onCreateRange={(roomId, checkIn, checkOut) => onNewBooking?.(checkIn, roomId, checkOut)}
      />

      <CalendarBookingDrawer
        booking={activeDrawerBooking}
        room={activeDrawerRoom}
        hasConflict={drawerState?.hasConflict ?? false}
        isAdmin={isAdmin}
        isRevenueVisible={isRevenueVisible}
        onClose={() => setDrawerState(null)}
        onEditBooking={onEditBooking}
        onUpdateStatus={onUpdateStatus}
        onAddPayment={onAddPayment}
      />
    </div>
  );
}
