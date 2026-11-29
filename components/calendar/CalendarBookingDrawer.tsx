import React, { useEffect, useState } from 'react';
import {
  X,
  Calendar,
  Phone,
  Mail,
  LogIn,
  LogOut,
  CreditCard,
  Edit3,
  FileText,
  AlertTriangle,
  Crown,
  BedDouble,
  Clock,
  Lock,
} from 'lucide-react';
import { Booking, BookingStatus, Room } from '../../types';
import { diffDays, parseYmd } from '../../lib/dateUtils';
import PlatformIcon from '../common/PlatformIcon';
import { useTheme } from '../../hooks/useTheme';

interface CalendarBookingDrawerProps {
  booking: Booking | null;
  room?: Room;
  hasConflict?: boolean;
  isAdmin?: boolean;
  isRevenueVisible?: boolean;
  onClose: () => void;
  onEditBooking: (booking: Booking, isViewOnly?: boolean) => void;
  onUpdateStatus?: (bookingId: string, status: BookingStatus) => Promise<void> | void;
  onAddPayment?: (booking: Booking) => Promise<void> | void;
}

const formatDisplayDate = (ymd: string) => {
  const d = parseYmd(ymd);
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};

export const CalendarBookingDrawer: React.FC<CalendarBookingDrawerProps> = ({
  booking,
  room,
  hasConflict = false,
  isAdmin = true,
  isRevenueVisible = true,
  onClose,
  onEditBooking,
  onUpdateStatus,
  onAddPayment,
}) => {
  const { theme } = useTheme();
  const night = theme === 'night';
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    if (!booking) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [booking, onClose]);

  if (!booking) return null;

  const isBlocked = (booking.guestName || '').trim().toLowerCase().endsWith('blocked');
  const nights = Math.max(1, diffDays(booking.checkInDate, booking.checkOutDate));
  const primarySource = booking.sources?.[0]?.source || 'Direct';
  const total = Number(booking.totalAmount || 0);
  const paid = Number(booking.totalPaid || 0);
  const balance = booking.pendingBalance != null ? Number(booking.pendingBalance) : Math.max(0, total - paid);

  const handleStatusChange = async (nextStatus: BookingStatus) => {
    if (!onUpdateStatus || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      await onUpdateStatus(booking.id, nextStatus);
      onClose();
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`Booking details for ${booking.guestName}`}>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/35 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Slide-over panel */}
      <div
        className={`relative z-10 w-full max-w-md h-full flex flex-col shadow-2xl border-l overflow-hidden animate-in slide-in-from-right duration-200 ${
          night ? 'bg-slate-900 border-[#D4AF37]/30 text-slate-100' : 'bg-[#FAFAFA] border-[#D4AF37]/30 text-[#0f172a]'
        }`}
        style={{ fontFamily: '"Inter", sans-serif' }}
      >
        <div
          className="h-[2px] w-full shrink-0"
          style={{ background: 'linear-gradient(90deg, transparent, #D4AF37, transparent)' }}
        />
        {/* Header */}
        <div className={`px-6 py-5 border-b flex items-start justify-between gap-4 ${night ? 'border-slate-800' : 'border-slate-100'}`}>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  isBlocked
                    ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    : booking.status === BookingStatus.CHECKED_IN
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : booking.status === BookingStatus.CONFIRMED
                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                    : booking.status === BookingStatus.NO_SHOW
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                    : booking.status === BookingStatus.CANCELLED
                    ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {isBlocked && <Lock size={12} />}
                {isBlocked ? 'Blocked' : booking.status}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                  night ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <PlatformIcon source={primarySource} className="w-3.5 h-3.5" />
                {primarySource}
              </span>
              {booking.guestVip && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                  <Crown size={11} /> VIP
                </span>
              )}
            </div>
            <h2
              className="text-2xl font-medium truncate"
              style={{ fontFamily: '"Playfair Display", serif' }}
            >
              {booking.guestName}
            </h2>
            <p className={`text-xs mt-0.5 ${night ? 'text-slate-400' : 'text-slate-500'}`}>
              ID #{booking.id}{booking.externalId ? ` · Ext: ${booking.externalId}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking drawer"
            className={`p-2 rounded-lg transition-colors ${
              night ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {hasConflict && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-start gap-2.5 text-xs">
              <AlertTriangle size={16} className="text-red-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Overlapping Booking Detected</div>
                <p className="mt-0.5 text-red-700">
                  This reservation overlaps another active booking in Room {room?.number ?? booking.roomId}. Please reassign a room or resolve the conflict.
                </p>
              </div>
            </div>
          )}

          {/* Room & Stay Summary */}
          <div className={`p-4 rounded-xl border space-y-3 ${night ? 'bg-slate-800/60 border-slate-700/70' : 'bg-slate-50/80 border-slate-200/80'}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <BedDouble size={16} className="text-blue-500" />
                <span>Room {room?.number ?? booking.roomId}</span>
                {room?.type && (
                  <span className={`text-xs font-normal ${night ? 'text-slate-400' : 'text-slate-500'}`}>
                    ({room.type})
                  </span>
                )}
              </div>
              <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md ${night ? 'bg-slate-700 text-slate-200' : 'bg-white text-slate-700 border border-slate-200'}`}>
                <Clock size={12} /> {nights} {nights === 1 ? 'night' : 'nights'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
              <div>
                <div className={`text-[11px] uppercase font-semibold tracking-wider ${night ? 'text-slate-400' : 'text-slate-500'}`}>
                  Check-in
                </div>
                <div className="text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                  <Calendar size={13} className="text-emerald-500 shrink-0" />
                  <span>{formatDisplayDate(booking.checkInDate)}</span>
                </div>
              </div>
              <div>
                <div className={`text-[11px] uppercase font-semibold tracking-wider ${night ? 'text-slate-400' : 'text-slate-500'}`}>
                  Check-out
                </div>
                <div className="text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                  <Calendar size={13} className="text-rose-500 shrink-0" />
                  <span>{formatDisplayDate(booking.checkOutDate)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Guest Contact */}
          {(booking.guestPhone || booking.guestEmail) && (
            <div className="space-y-2">
              <div className={`text-xs font-bold uppercase tracking-wider ${night ? 'text-slate-400' : 'text-slate-500'}`}>
                Guest Contact
              </div>
              <div className={`p-3.5 rounded-xl border space-y-2 text-sm ${night ? 'bg-slate-800/40 border-slate-800' : 'bg-white border-slate-200'}`}>
                {booking.guestPhone && (
                  <a href={`tel:${booking.guestPhone}`} className="flex items-center gap-2.5 hover:text-blue-600 transition-colors">
                    <Phone size={14} className="text-slate-400" />
                    <span className="font-medium">{booking.guestPhone}</span>
                  </a>
                )}
                {booking.guestEmail && (
                  <a href={`mailto:${booking.guestEmail}`} className="flex items-center gap-2.5 hover:text-blue-600 transition-colors truncate">
                    <Mail size={14} className="text-slate-400 shrink-0" />
                    <span className="truncate">{booking.guestEmail}</span>
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Financials (Admin + revenue visible only) */}
          {isAdmin && isRevenueVisible && !isBlocked && (
            <div className="space-y-2">
              <div className={`text-xs font-bold uppercase tracking-wider ${night ? 'text-slate-400' : 'text-slate-500'}`}>
                Financial Summary
              </div>
              <div className={`p-4 rounded-xl border grid grid-cols-3 gap-3 text-center ${night ? 'bg-slate-800/40 border-slate-800' : 'bg-white border-slate-200'}`}>
                <div>
                  <div className={`text-[11px] ${night ? 'text-slate-400' : 'text-slate-500'}`}>Total</div>
                  <div className="text-sm font-bold mt-0.5">₹{total.toLocaleString('en-IN')}</div>
                </div>
                <div>
                  <div className={`text-[11px] ${night ? 'text-slate-400' : 'text-slate-500'}`}>Paid</div>
                  <div className="text-sm font-bold text-emerald-600 mt-0.5">₹{paid.toLocaleString('en-IN')}</div>
                </div>
                <div>
                  <div className={`text-[11px] ${night ? 'text-slate-400' : 'text-slate-500'}`}>Balance</div>
                  <div className={`text-sm font-bold mt-0.5 ${balance > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                    ₹{balance.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Notes */}
          {booking.notes && (
            <div className="space-y-1.5">
              <div className={`text-xs font-bold uppercase tracking-wider ${night ? 'text-slate-400' : 'text-slate-500'}`}>
                Notes
              </div>
              <p className={`text-sm p-3.5 rounded-xl border whitespace-pre-wrap ${night ? 'bg-slate-800/40 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                {booking.notes}
              </p>
            </div>
          )}
        </div>

        {/* Footer Quick Actions */}
        <div className={`p-5 border-t space-y-2.5 ${night ? 'border-slate-800 bg-slate-900' : 'border-slate-100 bg-slate-50/70'}`}>
          {isAdmin && !isBlocked && (
            <div className="flex gap-2">
              {booking.status === BookingStatus.CONFIRMED && onUpdateStatus && (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => handleStatusChange(BookingStatus.CHECKED_IN)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition disabled:opacity-50"
                >
                  <LogIn size={15} /> Check In
                </button>
              )}
              {booking.status === BookingStatus.CHECKED_IN && onUpdateStatus && (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => handleStatusChange(BookingStatus.CHECKED_OUT)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold transition disabled:opacity-50"
                >
                  <LogOut size={15} /> Check Out
                </button>
              )}
              {onAddPayment && booking.status !== BookingStatus.CANCELLED && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddPayment(booking);
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold border transition ${
                    night
                      ? 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <CreditCard size={15} /> Add Payment
                </button>
              )}
            </div>
          )}

          <div className="flex gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditBooking(booking, false);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition"
              >
                <Edit3 size={15} /> Edit Booking
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditBooking(booking, true);
              }}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold border transition ${
                night
                  ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <FileText size={15} /> Full Details / Folio
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CalendarBookingDrawer;
