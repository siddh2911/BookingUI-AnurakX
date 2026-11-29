import React from 'react';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import { Room, Booking, BookingStatus } from '../../types';
import { useTheme } from '../../hooks/useTheme';
import { parseYmd } from '../../lib/dateUtils';

interface AvailabilityForecastProps {
    forecast: { date: Date; availableRooms: any[] }[];
    forecastPage: number;
    setForecastPage: (page: number | ((prev: number) => number)) => void;
    onOpenNewBooking: (date: Date) => void;
    rooms: Room[];
    bookings: Booking[];
    onEditBooking: (booking: Booking, isViewOnly?: boolean) => void;
    handleOpenDayDetails: (date: Date) => void;
    housekeepingTasks: any[];
}

const AvailabilityForecast: React.FC<AvailabilityForecastProps> = ({ forecast, forecastPage, setForecastPage, onOpenNewBooking, rooms, bookings = [], onEditBooking, handleOpenDayDetails, housekeepingTasks }) => {
    const { theme } = useTheme();
    const night = theme === 'night';

    return (
        <div
            className={`backdrop-blur-2xl transition-colors duration-500 rounded-2xl border overflow-hidden ${
                night
                    ? 'bg-slate-900/85 border-[#D4AF37]/25 text-white shadow-[0_12px_36px_-10px_rgba(0,0,0,0.45)]'
                    : 'bg-white/85 border-[#D4AF37]/30 text-[#0f172a] shadow-[0_8px_30px_-10px_rgba(15,23,42,0.07)]'
            }`}
        >
            <div
                className="h-[2px] w-full"
                style={{ background: 'linear-gradient(90deg, transparent, #D4AF37 30%, #B5952F 70%, transparent)' }}
            />
            <div className="p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
                <div className="flex items-center gap-3">
                    <div
                        className={`p-2.5 rounded-xl border ${
                            night ? 'bg-[#D4AF37]/15 border-[#D4AF37]/35' : 'bg-[#D4AF37]/10 border-[#D4AF37]/30'
                        }`}
                    >
                        <Calendar size={18} style={{ color: night ? '#D4AF37' : '#B5952F' }} />
                    </div>
                    <div>
                        <h3
                            className={`text-lg md:text-xl font-medium ${night ? 'text-white' : 'text-[#0f172a]'}`}
                            style={{ fontFamily: '"Playfair Display", serif' }}
                        >
                            Availability Forecast
                        </h3>
                        <p className={`text-xs ${night ? 'text-slate-400' : 'text-[#475569]'}`}>Quick check for room availability</p>
                    </div>
                </div>

                <div
                    className={`flex items-center gap-1 p-1 rounded-xl border shadow-sm ${
                        night ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-100'
                    }`}
                >
                    <button
                        type="button"
                        aria-label="Previous forecast dates"
                        disabled={forecastPage === 0}
                        onClick={() => setForecastPage(p => p - 1)}
                        className={`p-2 rounded-lg disabled:opacity-30 transition-all ${
                            night ? 'hover:bg-slate-700 text-slate-200' : 'hover:bg-white hover:shadow-sm text-slate-600'
                        }`}
                    >
                        <ChevronLeft size={16} />
                    </button>
                    <span className={`text-sm font-semibold w-36 text-center select-none tabular-nums ${night ? 'text-slate-200' : 'text-slate-700'}`}>
                        {forecast.length > 0 && (
                            <>
                                {forecast[0].date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} - {forecast[forecast.length - 1].date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                            </>
                        )}
                    </span>
                    <button
                        type="button"
                        aria-label="Next forecast dates"
                        disabled={forecastPage >= 30}
                        onClick={() => setForecastPage(p => p + 1)}
                        className={`p-2 rounded-lg disabled:opacity-30 transition-all ${
                            night ? 'hover:bg-slate-700 text-slate-200' : 'hover:bg-white hover:shadow-sm text-slate-600'
                        }`}
                    >
                        <ChevronRight size={16} />
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {forecast.map((day) => {
                    const isAvailable = day.availableRooms.length > 0;


                    const safeRooms = rooms || [];
                    const availableIds = new Set(day.availableRooms.map((r: any) => r.id));
                    const unavailableRooms = safeRooms.filter(r => !availableIds.has(r.id));

                    const displayRooms = [
                        ...day.availableRooms.map((r: any) => ({ ...r, isAvailable: true })),
                        ...unavailableRooms.map(r => ({ ...r, isAvailable: false }))
                    ].sort((a, b) => String(a.number).localeCompare(String(b.number), undefined, { numeric: true }));

                    return (
                        <div
                            key={`${day.date.toISOString()}-${day.availableRooms.length}`}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleOpenDayDetails(day.date);
                                }
                            }}
                            className={`
                            group p-4 rounded-xl border transition-all duration-200 cursor-pointer relative overflow-hidden
                            ${isAvailable
                                    ? night
                                        ? 'bg-slate-800/70 border-slate-700 hover:border-[#D4AF37]/60'
                                        : 'bg-white border-slate-100 hover:border-blue-300 hover:shadow-md'
                                    : night
                                        ? 'bg-red-950/30 border-red-900/60 opacity-85'
                                        : 'bg-red-50 border-red-100 opacity-80'
                                }
                         `}
                            onClick={() => handleOpenDayDetails(day.date)}
                        >
                            { }
                            <div className={`absolute top-0 left-0 w-1 h-full ${isAvailable ? 'bg-green-400' : 'bg-red-400'}`}></div>

                            <div className="flex justify-between items-start mb-3 ml-2">
                                <span className={`font-bold text-sm ${night ? 'text-slate-100' : 'text-slate-700'}`}>
                                    {day.date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}
                                </span>
                                <span className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${isAvailable ? 'text-emerald-500' : 'text-rose-500'}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${isAvailable ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                                    {day.availableRooms.length} Left
                                </span>
                            </div>

                            <div className="flex flex-wrap gap-1.5 ml-2">
                                {displayRooms.slice(0, 12).map((r) => {

                                    const booking = !r.isAvailable ? bookings.find(b => {
                                        const checkIn = parseYmd(b.checkInDate);
                                        const checkOut = parseYmd(b.checkOutDate);
                                        const current = new Date(day.date.getFullYear(), day.date.getMonth(), day.date.getDate());

                                        return String(b.roomId) === String(r.id) &&
                                            b.status !== BookingStatus.CANCELLED &&
                                            b.status !== BookingStatus.CHECKED_OUT &&
                                            current >= checkIn &&
                                            current < checkOut;
                                    }) : null;
                                    const isDirty = r.cleanStatus ? r.cleanStatus === 'DIRTY' : housekeepingTasks?.find(t => t.roomId === r.id)?.status === 'Dirty';

                                    return (
                                        <span
                                            key={r.id}
                                            title={booking ? `Booked by: ${booking.guestName}` : undefined}
                                            className={`
                                                flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded transition-colors
                                                ${r.isAvailable
                                                    ? night
                                                        ? 'bg-slate-900 border border-slate-700 text-slate-300 group-hover:border-blue-500/50'
                                                        : 'bg-slate-50 border border-slate-100 text-slate-600 group-hover:bg-blue-50 group-hover:text-blue-600 group-hover:border-blue-100'
                                                    : night
                                                        ? 'bg-red-950/60 border border-red-900/50 text-red-400/70 line-through'
                                                        : 'bg-red-50 border border-red-100 text-red-300 line-through decoration-red-300 hover:decoration-transparent hover:text-red-500'
                                                }
                                            `}
                                        >
                                            {r.number}
                                            {isDirty && <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" title="Dirty"></span>}
                                        </span>
                                    );
                                })}
                                {displayRooms.length > 12 && (
                                    <span className="text-[10px] text-slate-400 self-center">+{displayRooms.length - 12}</span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
            </div>
        </div>
    );
};

export default AvailabilityForecast;
