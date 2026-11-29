import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import Dashboard from '../dashboard/Dashboard';
import VaranasiEventsCard from '../dashboard/VaranasiEventsCard';
import { useLanguage } from '../../contexts/LanguageContext';
import {
    ArrowRight,
    Calendar,
    Flame,
    TrendingUp,
    ExternalLink,
    Sparkles,
    Heart,
    Sunrise,
    Sun,
    Sunset,
    Moon,
} from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import {
    getVaranasiEvents,
    VaranasiEventsResponse,
    WeeklyVaranasiEvent,
} from '../../services/marketApi';

const formatShortDate = (iso: string): string => {
    const trimmed = iso.trim();
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return trimmed;
    const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const formatEventDateRange = (raw: string): string => {
    if (!raw) return '';
    if (raw.includes('→')) {
        const [start, end] = raw.split('→');
        return `${formatShortDate(start)} – ${formatShortDate(end)}`;
    }
    return formatShortDate(raw);
};

const extractFirstName = (rawName?: string, rawEmail?: string): string => {
    const candidate = (rawName && rawName !== 'Mock User' ? rawName : rawEmail || '').trim();
    if (!candidate) return '';
    const base = candidate.includes('@') ? candidate.split('@')[0].split(/[._-]/)[0] : candidate.split(/\s+/)[0];
    if (!base) return '';
    return base.charAt(0).toUpperCase() + base.slice(1);
};

const MORNING_SUBTITLES = [
    'Welcome back — fresh start at the desk. Here is your property pulse for today.',
    'Welcome back to Karuna Villa — wishing you a smooth morning of arrivals and happy guests.',
    'Welcome back — your rooms, check-ins, and Varanasi demand signals are ready for review.',
    'Welcome back — let’s make today’s guest experience effortless from the first check-in.',
    'Welcome back — coffee ready? Here’s everything happening across your villa today.',
];

const AFTERNOON_SUBTITLES = [
    'Welcome back — peak check-in hours are underway. Here is your live property snapshot.',
    'Welcome back to Karuna Villa — hope your afternoon is going smoothly.',
    'Welcome back — here is how today’s occupancy, arrivals, and rates are shaping up.',
    'Welcome back — everything at the front desk is lined up and ready for you.',
    'Welcome back — stay ahead of today’s departures, turnovers, and new bookings.',
];

const EVENING_SUBTITLES = [
    'Welcome back — wrapping up today’s arrivals and preparing for tomorrow’s stays.',
    'Welcome back to Karuna Villa — here is your evening operations overview.',
    'Welcome back — check tonight’s occupancy, pending balances, and tomorrow’s forecast.',
    'Welcome back — a quick glance at how your property performed today.',
    'Welcome back — everything is in place for a calm, seamless evening at the villa.',
];

const getTimeGreeting = (hour: number, seed: number) => {
    if (hour >= 5 && hour < 12) {
        return {
            salutation: 'Good morning',
            subtitle: MORNING_SUBTITLES[Math.abs(seed) % MORNING_SUBTITLES.length],
            period: 'morning' as const,
        };
    }
    if (hour >= 12 && hour < 17) {
        return {
            salutation: 'Good afternoon',
            subtitle: AFTERNOON_SUBTITLES[Math.abs(seed) % AFTERNOON_SUBTITLES.length],
            period: 'afternoon' as const,
        };
    }
    if (hour >= 17 && hour < 21) {
        return {
            salutation: 'Good evening',
            subtitle: EVENING_SUBTITLES[Math.abs(seed) % EVENING_SUBTITLES.length],
            period: 'evening' as const,
        };
    }
    return {
        salutation: 'Good evening',
        subtitle: EVENING_SUBTITLES[Math.abs(seed) % EVENING_SUBTITLES.length],
        period: 'night' as const,
    };
};

export default function DashboardPage({ dashboardProps }: { dashboardProps: any }) {
    const { t } = useLanguage();
    const { theme } = useTheme();
    const night = theme === 'night';
    const [eventsData, setEventsData] = useState<VaranasiEventsResponse | null>(null);

    useEffect(() => {
        let active = true;
        getVaranasiEvents(false)
            .then((res) => {
                if (active) setEventsData(res);
            })
            .catch(() => {
                // Non-blocking: VaranasiEventsCard below handles retry/error UI
            });
        return () => {
            active = false;
        };
    }, []);

    const thisWeek = eventsData?.thisWeekEvents ?? [];
    const nextWeek = eventsData?.nextWeekEvents ?? [];
    const weeklyHighlights: Array<{ event: WeeklyVaranasiEvent; isThisWeek: boolean }> = [
        ...thisWeek.map((event) => ({ event, isThisWeek: true })),
        ...nextWeek.map((event) => ({ event, isThisWeek: false })),
    ].slice(0, 3);
    const hasHighSurge = weeklyHighlights.some(({ event }) =>
        ['EXTREME', 'HIGH', 'HIGH_SURGE'].includes(event.impactLevel)
    );
    const maxBoost = weeklyHighlights.reduce(
        (max, { event }) => Math.max(max, event.suggestedBoostPct || 0),
        0
    );
    const fallbackHeadline =
        eventsData?.upcomingEvents?.[0]?.name ||
        eventsData?.newsFeed?.[0]?.title ||
        null;

    const scrollToEventsRadar = () => {
        document.getElementById('varanasi-events-radar')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
        });
    };

    return (
        <div className="flex flex-col gap-6">
            {eventsData && (weeklyHighlights.length > 0 || fallbackHeadline) && (
                <motion.section
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                    className={`relative overflow-hidden rounded-2xl border backdrop-blur-2xl transition-all duration-500 ${
                        night
                            ? 'bg-slate-900/75 border-slate-700/60 shadow-[0_8px_32px_-8px_rgba(0,0,0,0.45)]'
                            : 'bg-white/75 border-white/90 shadow-[0_4px_24px_-6px_rgba(15,23,42,0.06)] hover:shadow-[0_12px_36px_-8px_rgba(15,23,42,0.09)]'
                    }`}
                >
                    {/* Subtle luminous top accent hairline */}
                    <div
                        className={`h-[2px] w-full bg-gradient-to-r ${
                            hasHighSurge
                                ? 'from-amber-400 via-rose-400 to-indigo-500'
                                : 'from-blue-500 via-indigo-400 to-emerald-400'
                        }`}
                    />

                    {/* Soft ambient background orbs matching StatCard */}
                    <div
                        className={`pointer-events-none absolute -top-16 -right-12 w-56 h-56 rounded-full blur-3xl ${
                            hasHighSurge
                                ? night
                                    ? 'bg-amber-500/10'
                                    : 'bg-amber-400/10'
                                : night
                                ? 'bg-blue-500/10'
                                : 'bg-blue-400/10'
                        }`}
                    />
                    <div
                        className={`pointer-events-none absolute -bottom-16 -left-12 w-48 h-48 rounded-full blur-3xl ${
                            night ? 'bg-indigo-500/10' : 'bg-indigo-400/10'
                        }`}
                    />

                    <div className="relative z-10 p-5 md:p-6 flex flex-col gap-4">
                        {/* Top Header Row */}
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="flex items-center gap-3.5 min-w-0">
                                <div
                                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-md ${
                                        hasHighSurge
                                            ? 'bg-gradient-to-br from-amber-500 to-rose-500 text-white shadow-amber-500/20'
                                            : 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-blue-500/20'
                                    }`}
                                >
                                    {hasHighSurge ? <Flame size={20} /> : <Sparkles size={20} />}
                                </div>

                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span
                                            className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] ${
                                                night ? 'text-slate-400' : 'text-slate-500'
                                            }`}
                                        >
                                            <span
                                                className={`w-1.5 h-1.5 rounded-full ${
                                                    eventsData.feedLive
                                                        ? 'bg-emerald-500 animate-pulse'
                                                        : 'bg-amber-500'
                                                }`}
                                            />
                                            Varanasi Demand Radar
                                        </span>
                                        {(thisWeek.length > 0 || nextWeek.length > 0) && (
                                            <span
                                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                                    night
                                                        ? 'bg-slate-800 text-slate-300 border border-slate-700'
                                                        : 'bg-slate-100/90 text-slate-600 border border-slate-200/70'
                                                }`}
                                            >
                                                {thisWeek.length} this week · {nextWeek.length} next week
                                            </span>
                                        )}
                                        {maxBoost > 0 && (
                                            <span
                                                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                                                    night
                                                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                                                }`}
                                            >
                                                <TrendingUp size={11} />
                                                Up to +{maxBoost}% rate boost
                                            </span>
                                        )}
                                    </div>
                                    <h3
                                        className={`text-base md:text-lg font-bold tracking-tight mt-0.5 ${
                                            night ? 'text-white' : 'text-slate-900'
                                        }`}
                                    >
                                        Upcoming Events &amp; Lagan Muhurat Alerts
                                    </h3>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={scrollToEventsRadar}
                                className={`group/btn shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs md:text-sm font-semibold transition-all duration-200 active:scale-[0.98] ${
                                    night
                                        ? 'bg-white text-slate-900 hover:bg-slate-100 shadow-lg shadow-black/20'
                                        : 'bg-slate-900 text-white hover:bg-slate-800 shadow-md shadow-slate-900/10'
                                }`}
                            >
                                <span>Explore &amp; Adjust Rates</span>
                                <ArrowRight
                                    size={15}
                                    className="transition-transform duration-200 group-hover/btn:translate-x-0.5"
                                />
                            </button>
                        </div>

                        {/* Premium Mini Event Cards Grid */}
                        {weeklyHighlights.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                {weeklyHighlights.map(({ event: ev, isThisWeek }, idx) => {
                                    const isWedding = ev.title.toLowerCase().includes('lagan');
                                    const cardInner = (
                                        <>
                                            <div className="flex items-center justify-between gap-2 mb-2">
                                                <span
                                                    className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                                        isThisWeek
                                                            ? night
                                                                ? 'bg-rose-500/15 text-rose-300 border border-rose-500/25'
                                                                : 'bg-rose-50 text-rose-700 border border-rose-200/70'
                                                            : night
                                                            ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/25'
                                                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200/70'
                                                    }`}
                                                >
                                                    <span
                                                        className={`w-1.5 h-1.5 rounded-full ${
                                                            isThisWeek ? 'bg-rose-500' : 'bg-indigo-500'
                                                        }`}
                                                    />
                                                    {isThisWeek ? 'This Week' : 'Next Week'}
                                                </span>

                                                {ev.suggestedBoostPct > 0 && (
                                                    <span
                                                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                                                            night
                                                                ? 'bg-amber-500/15 text-amber-300'
                                                                : 'bg-amber-50 text-amber-700'
                                                        }`}
                                                    >
                                                        +{ev.suggestedBoostPct}%
                                                    </span>
                                                )}
                                            </div>

                                            <p
                                                className={`text-sm font-semibold leading-snug line-clamp-2 flex items-start gap-1.5 ${
                                                    night ? 'text-slate-100' : 'text-slate-800'
                                                }`}
                                            >
                                                {isWedding && (
                                                    <Heart
                                                        size={13}
                                                        className={`shrink-0 mt-0.5 ${
                                                            night ? 'text-rose-400' : 'text-rose-500'
                                                        }`}
                                                    />
                                                )}
                                                <span className="line-clamp-2">{ev.title}</span>
                                                {ev.link && (
                                                    <ExternalLink
                                                        size={12}
                                                        className="shrink-0 mt-0.5 opacity-40 group-hover/card:opacity-90 transition-opacity"
                                                    />
                                                )}
                                            </p>

                                            <div
                                                className={`mt-2.5 pt-2 border-t flex items-center justify-between gap-2 text-[11px] ${
                                                    night
                                                        ? 'border-slate-700/60 text-slate-400'
                                                        : 'border-slate-100 text-slate-500'
                                                }`}
                                            >
                                                <span className="inline-flex items-center gap-1 font-medium shrink-0">
                                                    <Calendar size={11} className="opacity-70" />
                                                    {formatEventDateRange(ev.eventDate)}
                                                </span>
                                                <span className="truncate opacity-80">{ev.source}</span>
                                            </div>
                                        </>
                                    );

                                    const tileClasses = `group/card flex flex-col justify-between p-3.5 rounded-xl border transition-all duration-300 hover:-translate-y-0.5 ${
                                        night
                                            ? 'bg-slate-800/60 border-slate-700/60 hover:border-slate-600 hover:bg-slate-800/90'
                                            : 'bg-white/80 border-slate-200/70 hover:border-slate-300 hover:bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-md'
                                    }`;

                                    return ev.link ? (
                                        <a
                                            key={`${ev.title}-${idx}`}
                                            href={ev.link}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className={tileClasses}
                                        >
                                            {cardInner}
                                        </a>
                                    ) : (
                                        <div
                                            key={`${ev.title}-${idx}`}
                                            onClick={scrollToEventsRadar}
                                            role="button"
                                            tabIndex={0}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') scrollToEventsRadar();
                                            }}
                                            className={`${tileClasses} cursor-pointer`}
                                        >
                                            {cardInner}
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <p
                                className={`text-sm font-medium ${
                                    night ? 'text-slate-300' : 'text-slate-600'
                                }`}
                            >
                                {fallbackHeadline}
                            </p>
                        )}
                    </div>
                </motion.section>
            )}

            <div className="mb-2">
                {(() => {
                    const user = dashboardProps.currentUser;
                    const firstName = extractFirstName(user?.name, user?.email);
                    const uid = user?.id || 'user';
                    const seed = parseInt(
                        sessionStorage.getItem('karuna_session_greeting_seed') ||
                        localStorage.getItem(`karuna_login_greeting_count_${uid}`) ||
                        '0',
                        10
                    ) || 0;
                    const { salutation, subtitle, period } = getTimeGreeting(new Date().getHours(), seed);
                    const PeriodIcon =
                        period === 'morning' ? Sunrise :
                        period === 'afternoon' ? Sun :
                        period === 'evening' ? Sunset :
                        Moon;
                    const iconColor =
                        period === 'morning' ? 'text-amber-500' :
                        period === 'afternoon' ? 'text-orange-500' :
                        period === 'evening' ? 'text-rose-400' :
                        'text-indigo-400';

                    return (
                        <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2.5">
                                <PeriodIcon size={24} className={`${iconColor} shrink-0`} />
                                <h1 className={`text-2xl md:text-3xl font-bold tracking-tight ${night ? 'text-white' : 'text-slate-900'}`}>
                                    {salutation}{firstName ? `, ${firstName}` : ''}
                                </h1>
                            </div>
                            <p className={`text-sm md:text-base ${night ? 'text-slate-400' : 'text-slate-500'}`}>
                                {subtitle || t('welcomeBack')}
                            </p>
                        </div>
                    );
                })()}
            </div>

            <Dashboard {...dashboardProps} />

            <div id="varanasi-events-radar" className="scroll-mt-6">
                <VaranasiEventsCard
                    rooms={dashboardProps.rooms}
                    isAdmin={dashboardProps.isAdmin}
                />
            </div>
        </div>
    );
}
