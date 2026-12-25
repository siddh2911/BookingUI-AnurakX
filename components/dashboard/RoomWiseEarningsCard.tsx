import React, { useMemo, useState } from 'react';
import { BedDouble, CalendarClock, Crown, IndianRupee, Sparkles, TrendingUp } from 'lucide-react';
import { Booking, BookingStatus, Room } from '../../types';
import { useTheme } from '../../hooks/useTheme';
import { formatYmd, getTodayInIST, parseYmd } from '../../lib/dateUtils';

interface RoomWiseEarningsCardProps {
  bookings: Booking[];
  rooms: Room[];
  isAdmin: boolean;
}

type RangeKey = 'month' | '30d' | 'year' | 'all';

interface RoomStat {
  roomId: number;
  roomNumber: string;
  roomLabel: string;
  basePricePerNight: number;
  bookingsCount: number;
  nightsSold: number;
  totalRevenue: number;
  collected: number;
  pending: number;
  adr: number;
  effectiveAvgRate: number;
  openNightsLeftInMonth: number;
  remainingPotential: number;
  sharePct: number;
}

const formatINR = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

const calcBookingTotal = (b: Booking): number => {
  if (typeof b.totalAmount === 'number' && Number.isFinite(b.totalAmount) && b.totalAmount > 0) {
    return b.totalAmount;
  }
  const sourceSum = (b.sources || []).reduce((s, src) => s + Number(src.amount || 0), 0);
  const extras = (b.additionalCharges || []).reduce((s, c) => s + Number(c.amount || 0), 0);
  return sourceSum + extras;
};

const calcBookingPaid = (b: Booking): number => {
  if (typeof b.totalPaid === 'number' && Number.isFinite(b.totalPaid)) {
    return b.totalPaid;
  }
  if (Array.isArray(b.payments) && b.payments.length > 0) {
    return b.payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  }
  return Number(b.advanceAmount || 0);
};

const RoomWiseEarningsCard: React.FC<RoomWiseEarningsCardProps> = ({ bookings, rooms, isAdmin }) => {
  const { theme } = useTheme();
  const night = theme === 'night';
  const [range, setRange] = useState<RangeKey>('month');

  // Strict admin-only guard
  if (!isAdmin) return null;

  const {
    rows,
    grandTotal,
    grandCollected,
    grandPending,
    grandNights,
    grandBookings,
    grandPotentialMore,
    grandOpenNightsLeft,
    daysLeftInMonth,
    monthEndLabel,
    thisMonthEarned,
  } = useMemo(() => {
    const todayStr = getTodayInIST();
    const today = parseYmd(todayStr);

    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    const remainingMonthDates: string[] = [];
    for (let d = new Date(today); d <= monthEnd; d.setDate(d.getDate() + 1)) {
      remainingMonthDates.push(formatYmd(d));
    }
    const monthEndLabelStr = monthEnd.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

    let rangeStart: Date | null = null;
    let rangeEnd: Date | null = null;

    if (range === 'month') {
      rangeStart = monthStart;
      rangeEnd = monthEnd;
    } else if (range === '30d') {
      rangeStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
      rangeEnd = today;
    } else if (range === 'year') {
      rangeStart = new Date(today.getFullYear(), 0, 1);
      rangeEnd = new Date(today.getFullYear(), 11, 31);
    }

    const byRoom = new Map<
      number,
      Omit<RoomStat, 'adr' | 'effectiveAvgRate' | 'openNightsLeftInMonth' | 'remainingPotential' | 'sharePct'>
    >();
    const allTimeRateByRoom = new Map<number, { rev: number; nights: number }>();
    const bookedRemainingByRoom = new Map<number, Set<string>>();

    rooms.forEach((r) => {
      byRoom.set(r.id, {
        roomId: r.id,
        roomNumber: String(r.number),
        roomLabel: r.type || `Room ${r.number}`,
        basePricePerNight: Number(r.pricePerNight || 0),
        bookingsCount: 0,
        nightsSold: 0,
        totalRevenue: 0,
        collected: 0,
        pending: 0,
      });
      bookedRemainingByRoom.set(r.id, new Set<string>());
    });

    let monthEarnedSum = 0;

    bookings.forEach((b) => {
      const status = String(b.status || '').toUpperCase();
      if (status === BookingStatus.CANCELLED.toUpperCase() || status === 'CANCELLED' || status === 'NO_SHOW' || status === 'NO SHOW') {
        return;
      }
      if (!b.checkInDate || !b.checkOutDate) return;

      const checkIn = parseYmd(b.checkInDate);
      const checkOut = parseYmd(b.checkOutDate);
      const nights = Math.max(1, Math.round((checkOut.getTime() - checkIn.getTime()) / 86400000));
      const total = calcBookingTotal(b);

      // Track all-time ADR per room (used as fallback when selected range has 0 bookings for a room)
      const prevRate = allTimeRateByRoom.get(b.roomId) || { rev: 0, nights: 0 };
      prevRate.rev += total;
      prevRate.nights += nights;
      allTimeRateByRoom.set(b.roomId, prevRate);

      // Track this month's booked earnings (for Month-End Ceiling)
      if (checkIn >= monthStart && checkIn <= monthEnd) {
        monthEarnedSum += total;
      }

      // Mark which remaining nights of this month are already booked for this room
      const bookedSet = bookedRemainingByRoom.get(b.roomId) || new Set<string>();
      for (const ymd of remainingMonthDates) {
        if (b.checkInDate <= ymd && ymd < b.checkOutDate) {
          bookedSet.add(ymd);
        }
      }
      bookedRemainingByRoom.set(b.roomId, bookedSet);

      if (rangeStart && rangeEnd) {
        if (checkIn < rangeStart || checkIn > rangeEnd) return;
      }

      const paid = Math.min(total, calcBookingPaid(b));
      const pending = Math.max(0, total - paid);

      let entry = byRoom.get(b.roomId);
      if (!entry) {
        entry = {
          roomId: b.roomId,
          roomNumber: String(b.roomId),
          roomLabel: `Room ${b.roomId}`,
          basePricePerNight: 0,
          bookingsCount: 0,
          nightsSold: 0,
          totalRevenue: 0,
          collected: 0,
          pending: 0,
        };
        byRoom.set(b.roomId, entry);
      }

      entry.bookingsCount += 1;
      entry.nightsSold += nights;
      entry.totalRevenue += total;
      entry.collected += paid;
      entry.pending += pending;
    });

    const list = Array.from(byRoom.values());
    const sumTotal = list.reduce((s, r) => s + r.totalRevenue, 0);
    const sumCollected = list.reduce((s, r) => s + r.collected, 0);
    const sumPending = list.reduce((s, r) => s + r.pending, 0);
    const sumNights = list.reduce((s, r) => s + r.nightsSold, 0);
    const sumBookings = list.reduce((s, r) => s + r.bookingsCount, 0);

    const enriched: RoomStat[] = list
      .map((r) => {
        const adr = r.nightsSold > 0 ? r.totalRevenue / r.nightsSold : 0;
        const allTime = allTimeRateByRoom.get(r.roomId);
        const allTimeAdr = allTime && allTime.nights > 0 ? allTime.rev / allTime.nights : 0;
        const effectiveAvgRate = adr > 0 ? adr : allTimeAdr > 0 ? allTimeAdr : r.basePricePerNight;
        const bookedCount = bookedRemainingByRoom.get(r.roomId)?.size || 0;
        const openNightsLeftInMonth = Math.max(0, remainingMonthDates.length - bookedCount);
        const remainingPotential = openNightsLeftInMonth * effectiveAvgRate;
        return {
          ...r,
          adr,
          effectiveAvgRate,
          openNightsLeftInMonth,
          remainingPotential,
          sharePct: sumTotal > 0 ? (r.totalRevenue / sumTotal) * 100 : 0,
        };
      })
      .sort((a, b) => b.totalRevenue - a.totalRevenue || a.roomNumber.localeCompare(b.roomNumber));

    const sumPotential = enriched.reduce((s, r) => s + r.remainingPotential, 0);
    const sumOpenNights = enriched.reduce((s, r) => s + r.openNightsLeftInMonth, 0);

    return {
      rows: enriched,
      grandTotal: sumTotal,
      grandCollected: sumCollected,
      grandPending: sumPending,
      grandNights: sumNights,
      grandBookings: sumBookings,
      grandPotentialMore: sumPotential,
      grandOpenNightsLeft: sumOpenNights,
      daysLeftInMonth: remainingMonthDates.length,
      monthEndLabel: monthEndLabelStr,
      thisMonthEarned: monthEarnedSum,
    };
  }, [bookings, rooms, range]);

  const rangeButtons: Array<{ key: RangeKey; label: string }> = [
    { key: 'month', label: 'This Month' },
    { key: '30d', label: 'Last 30 Days' },
    { key: 'year', label: 'This Year' },
    { key: 'all', label: 'All Time' },
  ];

  return (
    <section
      aria-label="Room-wise earnings statistics"
      className={`rounded-2xl border p-5 sm:p-6 shadow-sm transition-colors ${
        night ? 'bg-slate-900/80 border-slate-800 text-white' : 'bg-white border-slate-100 text-slate-900'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800">
              <IndianRupee size={11} /> Admin Only
            </span>
            <span className={`text-[11px] font-semibold ${night ? 'text-slate-400' : 'text-slate-500'}`}>
              {rows.length} {rows.length === 1 ? 'room' : 'rooms'} · {grandBookings} bookings · {grandNights} nights
            </span>
          </div>
          <h3 className={`text-lg font-bold mt-1 flex items-center gap-2 ${night ? 'text-white' : 'text-slate-900'}`}>
            <BedDouble size={18} className="text-amber-500" />
            Room-Wise Earnings
          </h3>
        </div>

        <div
          className={`inline-flex p-1 rounded-xl border self-start sm:self-auto ${
            night ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-200/80'
          }`}
        >
          {rangeButtons.map((btn) => (
            <button
              key={btn.key}
              type="button"
              onClick={() => setRange(btn.key)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                range === btn.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : night
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Month-End Remaining Earning Potential Banner (shrinks daily as days pass or get booked) */}
      <div
        className={`mb-4 p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          night
            ? 'bg-emerald-950/30 border-emerald-500/35 text-emerald-100'
            : 'bg-emerald-50/75 border-emerald-200 text-emerald-950'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <div className={`p-2 rounded-lg shrink-0 ${night ? 'bg-emerald-900/60 text-emerald-300' : 'bg-emerald-100 text-emerald-700'}`}>
            <CalendarClock size={16} />
          </div>
          <div>
            <div className="text-xs font-bold flex items-center gap-1.5 flex-wrap">
              <span>Remaining Potential till {monthEndLabel}:</span>
              <span className="text-sm font-black text-emerald-600 dark:text-emerald-300">
                +{formatINR(grandPotentialMore)}
              </span>
            </div>
            <p className={`text-[11px] mt-0.5 ${night ? 'text-emerald-200/80' : 'text-emerald-800/80'}`}>
              {grandOpenNightsLeft} open room-night{grandOpenNightsLeft === 1 ? '' : 's'} left across{' '}
              {daysLeftInMonth} day{daysLeftInMonth === 1 ? '' : 's'} remaining this month (at each room&apos;s avg rate — reduces daily).
            </p>
          </div>
        </div>
        <div className="sm:text-right shrink-0 pl-9 sm:pl-0">
          <div className={`text-[10px] font-bold uppercase tracking-wider ${night ? 'text-emerald-300/80' : 'text-emerald-700'}`}>
            Month-End Ceiling
          </div>
          <div className={`text-sm font-black ${night ? 'text-white' : 'text-slate-900'}`}>
            {formatINR(thisMonthEarned + grandPotentialMore)}
          </div>
        </div>
      </div>

      {/* Room Cards / Table */}
      <div className="space-y-3">
        {rows.map((r, idx) => {
          const isTop = idx === 0 && r.totalRevenue > 0;
          return (
            <div
              key={r.roomId}
              className={`p-3.5 rounded-xl border transition ${
                isTop
                  ? night
                    ? 'bg-amber-950/25 border-amber-500/40'
                    : 'bg-amber-50/50 border-amber-200'
                  : night
                    ? 'bg-slate-800/50 border-slate-700/80'
                    : 'bg-slate-50/70 border-slate-200/70'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-black ${
                      night ? 'bg-slate-900 text-amber-300 border border-slate-700' : 'bg-slate-900 text-white'
                    }`}
                  >
                    Room {r.roomNumber}
                  </span>
                  <span className={`text-xs font-semibold truncate ${night ? 'text-slate-300' : 'text-slate-600'}`}>
                    {r.roomLabel}
                  </span>
                  {isTop && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                      <Crown size={10} /> Top Earner
                    </span>
                  )}
                </div>

                <div className="flex items-baseline gap-2">
                  <span className={`text-base font-black ${night ? 'text-white' : 'text-slate-900'}`}>
                    {formatINR(r.totalRevenue)}
                  </span>
                  <span className={`text-[11px] font-bold ${night ? 'text-amber-300' : 'text-amber-700'}`}>
                    {r.sharePct.toFixed(0)}%
                  </span>
                </div>
              </div>

              {/* Share Progress Bar */}
              <div className={`w-full h-2 rounded-full overflow-hidden mb-2.5 ${night ? 'bg-slate-800' : 'bg-slate-200/80'}`}>
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isTop ? 'bg-gradient-to-r from-amber-500 to-yellow-400' : 'bg-gradient-to-r from-blue-600 to-indigo-500'
                  }`}
                  style={{ width: `${Math.max(r.totalRevenue > 0 ? 4 : 0, Math.min(100, r.sharePct))}%` }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-400">Collected: </span>
                  <span className="font-bold text-emerald-600">{formatINR(r.collected)}</span>
                </div>
                <div>
                  <span className="text-slate-400">Pending: </span>
                  <span className={`font-bold ${r.pending > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                    {formatINR(r.pending)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">Stays / Nights: </span>
                  <span className={`font-bold ${night ? 'text-slate-200' : 'text-slate-700'}`}>
                    {r.bookingsCount} / {r.nightsSold}n
                  </span>
                </div>
                <div className="sm:text-right">
                  <span className="text-slate-400">Avg / Night: </span>
                  <span className={`font-bold ${night ? 'text-slate-200' : 'text-slate-700'}`}>
                    {r.effectiveAvgRate > 0 ? formatINR(r.effectiveAvgRate) : '—'}
                  </span>
                </div>
              </div>

              {/* Per-room remaining month-end potential */}
              <div
                className={`mt-2 pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                  night ? 'border-slate-700/70 text-slate-300' : 'border-slate-200/70 text-slate-600'
                }`}
              >
                {r.openNightsLeftInMonth > 0 ? (
                  <>
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Sparkles size={11} className="text-emerald-500" />
                      Can earn up to{' '}
                      <strong className="text-emerald-600">+{formatINR(r.remainingPotential)}</strong> more by {monthEndLabel}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">
                      {r.openNightsLeftInMonth} open night{r.openNightsLeftInMonth === 1 ? '' : 's'} × {formatINR(r.effectiveAvgRate)} avg
                    </span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                    <Sparkles size={11} /> Fully booked for the rest of the month
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Totals */}
      <div
        className={`mt-4 pt-3.5 border-t flex flex-wrap items-center justify-between gap-3 text-xs ${
          night ? 'border-slate-800 text-slate-300' : 'border-slate-100 text-slate-600'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 font-bold">
          <TrendingUp size={14} className="text-emerald-500" />
          Total Room Earnings: <strong className={night ? 'text-white' : 'text-slate-900'}>{formatINR(grandTotal)}</strong>
        </span>
        <div className="flex items-center gap-4">
          <span>
            Collected: <strong className="text-emerald-600">{formatINR(grandCollected)}</strong>
          </span>
          <span>
            Pending: <strong className={grandPending > 0 ? 'text-rose-600' : ''}>{formatINR(grandPending)}</strong>
          </span>
        </div>
      </div>
    </section>
  );
};

export default RoomWiseEarningsCard;
