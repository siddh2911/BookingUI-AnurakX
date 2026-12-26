import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { API_BASE_URL } from '../../constants/api';
import { Calendar, Clock, KeyRound, MapPin, Sparkles, ShieldCheck, MessageCircle, Lock, Check, Wifi, Maximize2, Music, Volume2, VolumeX, Sun, CloudSun, Cloud, CloudFog, CloudRain, CloudLightning, Flame, Sunrise, Globe, Waves, Wind } from 'lucide-react';
import { TV_TRANSLATIONS, GUEST_LANGUAGE_OPTIONS, normalizeTvLanguage, TvLanguage } from '../../translations';
import { GangaAirConditions } from '../../services/gangaAirApi';

interface TvBooking {
  id: string;
  guestFirstName: string;
  guestFullName?: string;
  guestLanguage?: string;
  status?: string;
  checkIn: string;  // yyyy-MM-dd
  checkout: string; // yyyy-MM-dd
  nights?: number;
  bookingSource?: string;
  isVip?: boolean;
}

interface TvTranslatedFields {
  welcomeMessage?: string;
  checkoutMessage?: string;
  betweenStaysMessage?: string;
  houseRules?: string[];
  checkoutSteps?: string[];
  contactNote?: string;
}

interface KashiTodayData {
  live: boolean;
  temperatureC?: number | null;
  highC?: number | null;
  lowC?: number | null;
  weatherCode?: number;
  condition?: string;
  icon?: string;
  sunrise?: string | null;
  bestBoatTime?: string | null;
  sunset?: string | null;
  aartiStart?: string | null;
  aartiLocation?: string;
  fogWarning?: boolean;
  minVisibilityM?: number | null;
  fetchedAt?: string;
}

interface TvPayload {
  property: {
    name: string;
    area: string;
    hostFirstName: string;
    whatsapp: string;
    template: string;
    timeZone: string;
  };
  screen: {
    tagline: string;
    wifiName: string;
    wifiPassword: string;
    wifiSecurity: string;
    checkInTime: string;
    checkoutTime: string;
    quietHoursFrom: string;
    quietHoursTo: string;
    welcomeMessage: string;
    checkoutMessage: string;
    betweenStaysMessage: string;
    amenities: string[];
    houseRules: string[];
    checkoutSteps: string[];
    contactNote: string;
    musicUrl?: string;
    musicEnabled?: boolean;
    musicVolume?: number;
  };
  photos?: {
    stay?: string | null;
    checkout?: string | null;
    vacant?: string | null;
  };
  bookings: TvBooking[];
  tv?: {
    name?: string;
    roomNumber?: string;
    version?: number;
  };
  guestLanguage?: string;
  translations?: Record<string, TvTranslatedFields>;
  kashiToday?: KashiTodayData;
  gangaAir?: GangaAirConditions;
}

type ScreenMode = 'stay' | 'checkout' | 'vacant';

const LS_TOKEN = 'karuna_tv_token';
const LS_CACHE = 'karuna_tv_cache';
const LS_DEVICE_ID = 'karuna_tv_device_id';

const OFFLINE_DEFAULT: TvPayload = {
  property: {
    name: 'Karuna Villa',
    area: 'Rishikesh, India',
    hostFirstName: 'Karuna Villa',
    whatsapp: '',
    template: 'villa',
    timeZone: 'Asia/Kolkata',
  },
  screen: {
    tagline: 'Peaceful mountain retreat surrounded by nature',
    wifiName: '',
    wifiPassword: '',
    wifiSecurity: 'WPA',
    checkInTime: '14:00',
    checkoutTime: '11:00',
    quietHoursFrom: '22:00',
    quietHoursTo: '08:00',
    welcomeMessage: 'Welcome, {name}!\nMake yourself at home. We hope you have a relaxing and memorable stay.',
    checkoutMessage: 'Good morning, {name}.\nThank you for staying with us. A few quick reminders before you head out:',
    betweenStaysMessage: 'Welcome!\nMake yourself at home. We hope you have a relaxing and memorable stay.',
    amenities: ['Fast Wi-Fi', 'Smart TV', 'Air conditioning', 'Private Terrace'],
    houseRules: ['No smoking inside rooms', 'Please turn off AC when stepping out'],
    checkoutSteps: ['Turn off lights and air conditioning', 'Close all windows and doors', 'Return keys to reception or lockbox'],
    contactNote: 'Please reach out to reception or your host any time if you need assistance.',
  },
  bookings: [],
};

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(LS_DEVICE_ID);
    if (existing) return existing;
    const id = 'web_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(LS_DEVICE_ID, id);
    return id;
  } catch {
    return 'web_tv';
  }
}

function formatInZone(date: Date, timeZone: string, opts: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat('en-US', { ...opts, timeZone: timeZone || undefined }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-US', opts).format(date);
  }
}

function todayYmd(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timeZone || undefined,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find(p => p.type === 'year')?.value || '2026';
  const m = parts.find(p => p.type === 'month')?.value || '01';
  const d = parts.find(p => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

function nowHm(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timeZone || undefined,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const h = parts.find(p => p.type === 'hour')?.value || '00';
  const m = parts.find(p => p.type === 'minute')?.value || '00';
  return `${h}:${m}`;
}

function formatHm12(hm: string): string {
  if (!hm || !hm.includes(':')) return hm || '';
  const [hRaw, mRaw] = hm.split(':').map(Number);
  if (isNaN(hRaw) || isNaN(mRaw)) return hm;
  const ap = hRaw >= 12 ? 'PM' : 'AM';
  const h = hRaw % 12 || 12;
  return `${h}:${String(mRaw).padStart(2, '0')} ${ap}`;
}

function formatShortDate(ymd: string): string {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12));
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(dt);
}

function nightsBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.max(1, Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000));
}

function renderKashiWeatherIcon(icon?: string, size = 18) {
  switch (icon) {
    case 'sun':
      return <Sun size={size} color="#f5d08a" />;
    case 'cloud':
      return <Cloud size={size} color="#d6d2cc" />;
    case 'fog':
      return <CloudFog size={size} color="#fcd34d" />;
    case 'rain':
      return <CloudRain size={size} color="#93c5fd" />;
    case 'storm':
      return <CloudLightning size={size} color="#fcd34d" />;
    case 'partly-cloudy':
    default:
      return <CloudSun size={size} color="#f5d08a" />;
  }
}

function cleanPropertyTitle(raw?: string): string {
  const s = (raw || '').trim();
  if (!s) return 'Karuna Villa';
  const idx = s.indexOf(' · ');
  if (idx > 0) {
    const left = s.slice(0, idx).trim();
    const right = s.slice(idx + 3).trim();
    if (left && right && right.toLowerCase().includes(left.toLowerCase())) {
      return right;
    }
  }
  return s;
}

function applyName(template: string, guestFirstName: string): { headline: string; body: string } {
  const name = (guestFirstName || '').trim();
  const filled = name
    ? template.replace(/\{name\}/gi, name)
    : template
      .replace(/,\s*\{name\}/gi, '')
      .replace(/\s*\{name\}/gi, '')
      .replace(/\s+([!.,?])/g, '$1');
  const lines = filled.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  return {
    headline: lines[0] || 'Welcome!',
    body: lines.slice(1).join(' '),
  };
}

function wifiEscape(s: string): string {
  return (s || '').replace(/([\\;,:"])/g, '\\$1');
}

function parseYouTube(url?: string): { videoId: string; listId: string } {
  const raw = (url || '').trim();
  if (!raw) return { videoId: '', listId: '' };
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    const rawList = u.searchParams.get('list') || '';
    // Ignore auto-generated YouTube Radio/Mix lists (RD...) which fail in IFrame playlist mode
    const listId = /^(RD|LL|WL)/i.test(rawList) ? '' : rawList;
    if (u.hostname.includes('youtu.be')) {
      return { videoId: u.pathname.replace(/^\//, '').split('/')[0] || '', listId };
    }
    const v = u.searchParams.get('v');
    if (v) return { videoId: v, listId };
    const m = u.pathname.match(/\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{6,})/);
    if (m) return { videoId: m[1], listId };
    return { videoId: '', listId };
  } catch {
    return { videoId: '', listId: '' };
  }
}

function selectScreen(payload: TvPayload, now: Date): { mode: ScreenMode; booking?: TvBooking } {
  const tz = payload.property?.timeZone || 'Asia/Kolkata';
  const today = todayYmd(now, tz);
  const hm = nowHm(now, tz);
  const checkoutTime = payload.screen?.checkoutTime || '11:00';
  // Ignore cancelled, no-show, or already checked-out stays so incoming CONFIRMED guests appear immediately
  const bookings = (payload.bookings || []).filter((b) => {
    const st = String(b.status || 'CONFIRMED').trim().toUpperCase();
    return st !== 'CANCELLED' && st !== 'CHECKED_OUT' && st !== 'NO_SHOW' && st !== 'NO SHOW';
  });

  // Checkout morning: previous guest still in room and it's before checkoutTime
  const departing = bookings.find(b => b.checkout === today);
  if (departing && hm < checkoutTime) {
    return { mode: 'checkout', booking: departing };
  }
  // Active or arriving-today stay (CONFIRMED or CHECKED_IN): checkIn <= today < checkout
  const active = bookings.find(b => b.checkIn <= today && today < b.checkout);
  if (active) {
    return { mode: 'stay', booking: active };
  }
  return { mode: 'vacant' };
}

function resolvePhotoUrl(payload: TvPayload, mode: ScreenMode): string {
  const custom = mode === 'stay'
    ? payload.photos?.stay
    : mode === 'checkout'
      ? payload.photos?.checkout
      : payload.photos?.vacant;
  if (custom && custom.trim()) {
    if (custom.startsWith('http://') || custom.startsWith('https://')) return custom;
    return `${API_BASE_URL}${custom.startsWith('/') ? '' : '/'}${custom}`;
  }
  const tpl = ['villa', 'room', 'apartment'].includes((payload.property?.template || '').toLowerCase())
    ? payload.property.template.toLowerCase()
    : 'villa';
  return `/tv-bg/bg_${tpl}_${mode}.jpg`;
}

const TvDisplayPage: React.FC = () => {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const directRoom = params.get('room') || params.get('roomNumber') || '';
  const cacheKey = directRoom ? `${LS_CACHE}_${directRoom}` : LS_CACHE;

  const [scale, setScale] = useState(1);
  const [now, setNow] = useState(() => new Date());
  const [view, setView] = useState<'pairing' | 'welcome' | 'unauthorized'>(() => {
    if (directRoom) return 'welcome';
    try {
      return localStorage.getItem(LS_TOKEN) ? 'welcome' : 'pairing';
    } catch {
      return 'pairing';
    }
  });
  const [pairCode, setPairCode] = useState<string>('');
  const [pairStatus, setPairStatus] = useState<string>('Connecting…');
  const [payload, setPayload] = useState<TvPayload>(() => {
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) return JSON.parse(cached);
    } catch { /* ignore */ }
    return OFFLINE_DEFAULT;
  });
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [cursorIdle, setCursorIdle] = useState(false);

  // Ambient YouTube Music state & refs
  const [ytApiReady, setYtApiReady] = useState<boolean>(() => Boolean((window as any).YT?.Player));
  const [musicPlaying, setMusicPlaying] = useState<boolean>(false);
  const [musicNeedsUnlock, setMusicNeedsUnlock] = useState<boolean>(false);
  const [musicError, setMusicError] = useState<string>('');
  const [musicMeta, setMusicMeta] = useState<{ title: string; author: string; videoId: string }>({
    title: '',
    author: '',
    videoId: '',
  });
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const ytReadyRef = useRef<boolean>(false);
  const loadedTrackKeyRef = useRef<string>('');
  const desiredMusicRef = useRef<{ enabled: boolean; volume: number; videoId: string; listId: string }>({
    enabled: false,
    volume: 35,
    videoId: '',
    listId: '',
  });

  const pairingIdRef = useRef<string | null>(null);
  const pairingExpRef = useRef<number>(0);
  const lastPayloadJsonRef = useRef<string>('');
  const mountedRef = useRef<boolean>(true);

  // Track mount lifecycle FIRST so StrictMode remount sets mountedRef.current = true before player creation
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      try { ytPlayerRef.current?.destroy?.(); } catch { /* ignore */ }
      ytPlayerRef.current = null;
      ytReadyRef.current = false;
      loadedTrackKeyRef.current = '';
    };
  }, []);

  // Responsive 1280x720 stage scaling for 720p / 1080p / 4K TVs
  useEffect(() => {
    const fit = () => {
      const k = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
      setScale(k > 0 ? k : 1);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  // Clock tick every 15 seconds (display shows HH:MM only — avoids unnecessary 1s re-renders)
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Keep TV screen awake where supported (Wake Lock API)
  useEffect(() => {
    let lock: any = null;
    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator) {
          lock = await (navigator as any).wakeLock.request('screen');
        }
      } catch { /* unsupported or blocked */ }
    };
    requestWakeLock();
    const onVis = () => { if (document.visibilityState === 'visible') requestWakeLock(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      if (lock && lock.release) lock.release().catch(() => { });
    };
  }, []);

  // Auto-hide cursor on TV after 3s idle & F-key fullscreen toggle
  useEffect(() => {
    let t: number;
    const reset = () => {
      setCursorIdle(false);
      window.clearTimeout(t);
      t = window.setTimeout(() => setCursorIdle(true), 3000);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => { });
        else document.exitFullscreen?.().catch(() => { });
      }
    };
    reset();
    window.addEventListener('mousemove', reset);
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('mousemove', reset);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // Main sync loop: either pairing (first-time setup) or polling GET /api/tv/screen every 5s
  useEffect(() => {
    let cancelled = false;
    let timer: number;

    const schedule = (fn: () => void, ms: number) => {
      if (!cancelled) timer = window.setTimeout(fn, ms);
    };

    const startPairing = async () => {
      if (cancelled) return;
      try {
        const res = await fetch(`${API_BASE_URL}/api/tv/pairing-codes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            deviceId: getOrCreateDeviceId(),
            deviceName: 'Hisense VIDAA TV',
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (cancelled) return;
        pairingIdRef.current = data.pairingId;
        pairingExpRef.current = Date.now() + (data.expiresInSeconds || 600) * 1000;
        setPairCode(data.code || '');
        setPairStatus('Waiting for the dashboard…');
        setView('pairing');
        schedule(pollPairing, 3000);
      } catch {
        if (cancelled) return;
        // Internet issue on startup: show graceful offline default screen while retrying silently
        setView('welcome');
        schedule(startPairing, 5000);
      }
    };

    const pollPairing = async () => {
      if (cancelled || !pairingIdRef.current) return;
      if (Date.now() > pairingExpRef.current) {
        startPairing();
        return;
      }
      try {
        const res = await fetch(`${API_BASE_URL}/api/tv/pairing-codes/${encodeURIComponent(pairingIdRef.current)}`, {
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        });
        if (res.status === 404 || res.status === 410) {
          startPairing();
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (cancelled) return;
        if (data.status === 'linked' && data.tvToken) {
          localStorage.setItem(LS_TOKEN, data.tvToken);
          pairingIdRef.current = null;
          setView('welcome');
          fetchScreen();
        } else if (data.status === 'expired') {
          startPairing();
        } else {
          setPairStatus('Waiting for the dashboard…');
          schedule(pollPairing, 3000);
        }
      } catch {
        schedule(pollPairing, 5000);
      }
    };

    const fetchScreen = async () => {
      if (cancelled) return;
      const token = localStorage.getItem(LS_TOKEN);
      if (!directRoom && !token) {
        startPairing();
        return;
      }
      try {
        let url = `${API_BASE_URL}/api/tv/screen`;
        const headers: Record<string, string> = { Accept: 'application/json' };
        const fetchOptions: RequestInit = { headers, cache: 'no-store' };
        if (directRoom) {
          const qs = new URLSearchParams();
          qs.set('roomNumber', directRoom);
          url += `?${qs.toString()}`;
          fetchOptions.credentials = 'include';
        } else if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        const res = await fetch(url, fetchOptions);
        if (res.status === 401 || res.status === 403) {
          setPayload(OFFLINE_DEFAULT);
          if (directRoom) {
            setView('unauthorized');
            return;
          }
          localStorage.removeItem(LS_TOKEN);
          localStorage.removeItem(cacheKey);
          startPairing();
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: TvPayload = await res.json();
        if (cancelled) return;
        const nextJson = JSON.stringify(data);
        if (nextJson !== lastPayloadJsonRef.current) {
          lastPayloadJsonRef.current = nextJson;
          setPayload(data);
          if (!directRoom) {
            try { localStorage.setItem(cacheKey, nextJson); } catch { /* ignore */ }
          }
        }
        setView((prev) => (prev === 'welcome' ? prev : 'welcome'));
        schedule(fetchScreen, 5000);
      } catch {
        // Offline: keep showing cached or default welcome screen and retry silently
        setView('welcome');
        schedule(fetchScreen, 5000);
      }
    };

    if (directRoom || localStorage.getItem(LS_TOKEN)) {
      fetchScreen();
    } else {
      startPairing();
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [directRoom]);

  const selection = useMemo(() => selectScreen(payload, now), [payload, now]);
  const mode = selection.mode;
  const activeBooking = selection.booking;
  const tz = payload.property?.timeZone || 'Asia/Kolkata';

  // Active display language: defaults to active guest's preferredLanguage; guest can toggle EN <-> native on remote
  const defaultGuestLang: TvLanguage = useMemo(
    () => normalizeTvLanguage(activeBooking?.guestLanguage || payload.guestLanguage),
    [activeBooking?.guestLanguage, payload.guestLanguage]
  );
  const [langOverride, setLangOverride] = useState<TvLanguage | null>(null);
  useEffect(() => {
    setLangOverride(null);
  }, [defaultGuestLang, activeBooking?.id]);

  const secondaryLang: TvLanguage = defaultGuestLang !== 'en' ? defaultGuestLang : 'hi';
  const activeLang: TvLanguage = langOverride ?? defaultGuestLang;
  const t = TV_TRANSLATIONS[activeLang] || TV_TRANSLATIONS.en;
  const dynamicTr = activeLang !== 'en' ? payload.translations?.[activeLang] : undefined;
  const secondaryShortLabel =
    GUEST_LANGUAGE_OPTIONS.find((o) => o.code === secondaryLang)?.shortLabel || 'हिं';

  const toggleLanguage = () => {
    setLangOverride((prev) => {
      const current = prev ?? defaultGuestLang;
      return current === 'en' ? secondaryLang : 'en';
    });
  };

  const hasKashiSlide = mode !== 'checkout' && Boolean(
    payload.kashiToday?.live || payload.gangaAir?.live || payload.gangaAir?.manualOverrideActive
  );
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0);

  // Auto-swipe between Welcome (Slide 0) and Kashi Today · Ganga & Air (Slide 1) every 12s
  useEffect(() => {
    if (!hasKashiSlide) {
      setActiveSlide(0);
      return;
    }
    const id = window.setInterval(() => {
      setActiveSlide((prev) => (prev === 0 ? 1 : 0));
    }, 12_000);
    return () => window.clearInterval(id);
  }, [hasKashiSlide]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'l' || e.key === 'L') {
        toggleLanguage();
      } else if (hasKashiSlide && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        setActiveSlide((prev) => (prev === 0 ? 1 : 0));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [defaultGuestLang, secondaryLang, hasKashiSlide]);

  const { headline, body } = useMemo(() => {
    const s = payload.screen;
    if (mode === 'stay') {
      return applyName(dynamicTr?.welcomeMessage || s.welcomeMessage || 'Welcome, {name}!', activeBooking?.guestFirstName || '');
    }
    if (mode === 'checkout') {
      return applyName(dynamicTr?.checkoutMessage || s.checkoutMessage || 'Good morning, {name}.', activeBooking?.guestFirstName || '');
    }
    return applyName(dynamicTr?.betweenStaysMessage || s.betweenStaysMessage || 'Welcome!', '');
  }, [payload, mode, activeBooking, dynamicTr]);

  const photoUrl = useMemo(() => resolvePhotoUrl(payload, mode), [payload, mode]);

  // Generate crisp QR data URL (Wi-Fi QR on stay/vacant, WhatsApp QR on checkout)
  const qrPayload = useMemo(() => {
    if (mode === 'checkout') {
      const digits = (payload.property?.whatsapp || '').replace(/[^\d]/g, '');
      return digits ? `https://wa.me/${digits}` : '';
    }
    const net = (payload.screen?.wifiName || '').trim();
    if (!net) return '';
    const sec = payload.screen?.wifiSecurity || 'WPA';
    const pw = payload.screen?.wifiPassword || '';
    return `WIFI:T:${sec};S:${wifiEscape(net)};P:${wifiEscape(pw)};;`;
  }, [payload, mode]);

  useEffect(() => {
    let active = true;
    if (!qrPayload) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(qrPayload, {
      width: 280,
      margin: 1,
      color: { dark: '#17141f', light: '#fffdf9' },
    })
      .then(url => { if (active) setQrDataUrl(url); })
      .catch(() => { if (active) setQrDataUrl(''); });
    return () => { active = false; };
  }, [qrPayload]);

  const timeParts = useMemo(() => {
    const full = formatInZone(now, tz, { hour: 'numeric', minute: '2-digit', hour12: true });
    const match = full.match(/^([\d:]+)\s*(.*)$/);
    return { digits: match ? match[1] : full, ap: match ? match[2] : '' };
  }, [now, tz]);

  const dateText = useMemo(
    () => formatInZone(now, tz, { weekday: 'long', month: 'long', day: 'numeric' }),
    [now, tz]
  );

  const rulesList = useMemo(() => {
    const baseRules = (dynamicTr?.houseRules && dynamicTr.houseRules.length > 0)
      ? dynamicTr.houseRules
      : (payload.screen?.houseRules || []);
    const list = [...baseRules];
    if (payload.screen?.quietHoursFrom && payload.screen?.quietHoursTo) {
      const q = `Quiet hours ${formatHm12(payload.screen.quietHoursFrom)} ${t.to} ${formatHm12(payload.screen.quietHoursTo)}`;
      if (activeLang === 'en' && !list.some(r => r.toLowerCase().includes('quiet hours'))) list.push(q);
    }
    return list.slice(0, 4);
  }, [payload, dynamicTr, activeLang, t.to]);

  const checkoutStepsList = useMemo(() => {
    if (dynamicTr?.checkoutSteps && dynamicTr.checkoutSteps.length > 0) {
      return dynamicTr.checkoutSteps;
    }
    return payload.screen?.checkoutSteps || [];
  }, [payload, dynamicTr]);

  const contactNoteText = dynamicTr?.contactNote || payload.screen?.contactNote || '';

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => { });
    else document.exitFullscreen?.().catch(() => { });
  };

  // Load YouTube IFrame Player API once when a music URL is present
  const musicUrl = (payload.screen?.musicUrl || '').trim();
  const musicEnabled = Boolean(payload.screen?.musicEnabled) && view === 'welcome';
  const musicVolume = typeof payload.screen?.musicVolume === 'number'
    ? Math.max(0, Math.min(100, Math.round(payload.screen.musicVolume)))
    : 35;
  const parsedMusic = useMemo(() => parseYouTube(musicUrl), [musicUrl]);
  const hasMusicTrack = Boolean(parsedMusic.videoId || parsedMusic.listId);

  useEffect(() => {
    desiredMusicRef.current = {
      enabled: musicEnabled && hasMusicTrack,
      volume: musicVolume,
      videoId: parsedMusic.videoId,
      listId: parsedMusic.listId,
    };
  }, [musicEnabled, hasMusicTrack, musicVolume, parsedMusic.videoId, parsedMusic.listId]);

  useEffect(() => {
    if (!hasMusicTrack) return;
    const w = window as any;
    if (w.YT && w.YT.Player) {
      setYtApiReady(true);
      return;
    }
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') prev();
      setYtApiReady(true);
    };
    if (!document.getElementById('yt-iframe-api-script')) {
      const s = document.createElement('script');
      s.id = 'yt-iframe-api-script';
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      document.head.appendChild(s);
    }
  }, [hasMusicTrack]);

  const applyPlayerState = (player: any, desired: { enabled: boolean; volume: number; videoId: string; listId: string }) => {
    if (!player) return;
    try {
      const trackKey = `${desired.videoId}|${desired.listId}`;
      if (!desired.enabled || (!desired.videoId && !desired.listId)) {
        if (typeof player.pauseVideo === 'function') player.pauseVideo();
        setMusicPlaying(false);
        setMusicNeedsUnlock(false);
        return;
      }

      let trackChanged = false;
      if (loadedTrackKeyRef.current !== trackKey) {
        trackChanged = true;
        loadedTrackKeyRef.current = trackKey;
        if (desired.listId && !desired.videoId) {
          player.loadPlaylist?.({ list: desired.listId, listType: 'playlist', index: 0 });
        } else if (desired.listId && desired.videoId) {
          player.loadPlaylist?.({ list: desired.listId, listType: 'playlist' });
          player.loadVideoById?.({ videoId: desired.videoId });
        } else {
          player.loadVideoById?.({ videoId: desired.videoId });
        }
      }

      if (desired.volume <= 0) {
        player.mute?.();
        player.setVolume?.(0);
      } else {
        player.unMute?.();
        player.setVolume?.(desired.volume);
      }

      // Only call playVideo() if track changed or player is not already playing/buffering
      const state = typeof player.getPlayerState === 'function' ? player.getPlayerState() : -1;
      if (trackChanged || (state !== 1 && state !== 3)) {
        player.playVideo?.();
      }
    } catch {
      /* ignore transient YT player errors */
    }
  };

  // Create/sync hidden YouTube IFrame player whenever track, enabled, or volume changes
  useEffect(() => {
    if (!ytApiReady) return;
    const desired = {
      enabled: musicEnabled && hasMusicTrack,
      volume: musicVolume,
      videoId: parsedMusic.videoId,
      listId: parsedMusic.listId,
    };

    if (!ytPlayerRef.current && desired.enabled) {
      const w = window as any;
      if (!w.YT?.Player || !ytHostRef.current) return;
      const trackKey = `${desired.videoId}|${desired.listId}`;
      loadedTrackKeyRef.current = trackKey;
      setMusicError('');

      // Create an explicit <iframe> with allow="autoplay; encrypted-media" BEFORE attaching YT.Player
      // so Chrome's Feature Policy permits audio playback from millisecond 0.
      ytHostRef.current.innerHTML = '';
      const iframeEl = document.createElement('iframe');
      iframeEl.width = '200';
      iframeEl.height = '200';
      iframeEl.allow = "autoplay; encrypted-media; picture-in-picture 'none'";
      iframeEl.style.border = '0';

      const qs = new URLSearchParams({
        enablejsapi: '1',
        autoplay: '1',
        controls: '0',
        disablekb: '1',
        fs: '0',
        iv_load_policy: '3',
        modestbranding: '1',
        playsinline: '1',
        rel: '0',
        loop: '1',
        origin: window.location.origin,
      });
      if (desired.listId) {
        qs.set('listType', 'playlist');
        qs.set('list', desired.listId);
      } else if (desired.videoId) {
        qs.set('playlist', desired.videoId);
      }
      const basePath = desired.videoId
        ? `https://www.youtube.com/embed/${encodeURIComponent(desired.videoId)}`
        : 'https://www.youtube.com/embed/videoseries';
      iframeEl.src = `${basePath}?${qs.toString()}`;
      ytHostRef.current.appendChild(iframeEl);

      ytPlayerRef.current = new w.YT.Player(iframeEl, {
        events: {
          onReady: (e: any) => {
            if (!mountedRef.current) {
              try { e.target?.destroy?.(); } catch { /* ignore */ }
              return;
            }
            ytReadyRef.current = true;
            try {
              const vd = e.target?.getVideoData?.();
              if (vd?.title) {
                setMusicMeta({ title: vd.title, author: vd.author || '', videoId: vd.video_id || desired.videoId });
              }
            } catch { /* ignore */ }
            applyPlayerState(e.target, desiredMusicRef.current);
          },
          onStateChange: (e: any) => {
            const st = e.data;
            try {
              const vd = e.target?.getVideoData?.();
              if (vd?.title) {
                setMusicMeta({ title: vd.title, author: vd.author || '', videoId: vd.video_id || desiredMusicRef.current.videoId });
              }
            } catch { /* ignore */ }
            if (st === 1) {
              // PLAYING
              setMusicError('');
              setMusicPlaying(true);
              setMusicNeedsUnlock(false);
            } else if (st === 0) {
              // ENDED -> loop smoothly
              if (desiredMusicRef.current.enabled) {
                e.target.playVideo?.();
              } else {
                setMusicPlaying(false);
              }
            } else if (st === 2) {
              // PAUSED
              setMusicPlaying(false);
            }
          },
          onError: (e: any) => {
            const code = e?.data;
            if (code === 101 || code === 150) {
              setMusicError('YouTube blocked embed — try another link');
            } else {
              setMusicError(`Music error (${code || 'load'})`);
            }
            setMusicPlaying(false);
            setMusicNeedsUnlock(false);
          },
        },
      });
    } else if (ytPlayerRef.current && ytReadyRef.current) {
      setMusicError('');
      applyPlayerState(ytPlayerRef.current, desired);
    }
  }, [ytApiReady, musicEnabled, hasMusicTrack, musicVolume, parsedMusic.videoId, parsedMusic.listId]);

  // Detect browser autoplay block if enabled for >2s without entering PLAYING state
  useEffect(() => {
    if (!musicEnabled || !hasMusicTrack || musicPlaying) {
      setMusicNeedsUnlock(false);
      return;
    }
    const t = window.setTimeout(() => {
      try {
        const st = ytPlayerRef.current?.getPlayerState?.();
        if (st !== 1 && st !== 3) {
          setMusicNeedsUnlock(true);
        }
      } catch {
        setMusicNeedsUnlock(true);
      }
    }, 2200);
    return () => window.clearTimeout(t);
  }, [musicEnabled, hasMusicTrack, musicPlaying, parsedMusic.videoId, parsedMusic.listId]);

  const unlockRoomMusic = () => {
    const p = ytPlayerRef.current;
    if (!p) return;
    try {
      const vol = desiredMusicRef.current.volume;
      if (vol <= 0) {
        p.mute?.();
        p.setVolume?.(0);
      } else {
        p.unMute?.();
        p.setVolume?.(vol);
      }
      p.playVideo?.();
      setMusicNeedsUnlock(false);
    } catch { /* ignore */ }
  };

  // Allow TV remote OK/Enter or any click to unlock audio if browser blocked autoplay
  useEffect(() => {
    if (!musicNeedsUnlock) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'OK') unlockRoomMusic();
    };
    const onClick = () => unlockRoomMusic();
    window.addEventListener('keydown', onKey);
    window.addEventListener('click', onClick, { once: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('click', onClick);
    };
  }, [musicNeedsUnlock]);

  // Fetch YouTube title/artist via oEmbed immediately when videoId changes
  useEffect(() => {
    const vid = parsedMusic.videoId;
    if (!vid) {
      setMusicMeta({ title: '', author: '', videoId: '' });
      return;
    }
    let active = true;
    fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${vid}`)}&format=json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.title) {
          setMusicMeta({ title: String(d.title), author: String(d.author_name || ''), videoId: vid });
        }
      })
      .catch(() => { /* fallback to YT.Player getVideoData */ });
    return () => { active = false; };
  }, [parsedMusic.videoId]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: '#07070b',
        overflow: 'hidden',
        cursor: cursorIdle ? 'none' : 'default',
        fontFamily: "'Inter', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif",
        WebkitFontSmoothing: 'antialiased',
        MozOsxFontSmoothing: 'grayscale',
        textRendering: 'optimizeLegibility',
        fontKerning: 'normal',
        color: '#faf7f2',
      }}
    >
      <style>{`
        @keyframes tvKenBurns {
          0% { transform: scale(1.0) translate(0%, 0%); }
          100% { transform: scale(1.075) translate(-1.6%, -0.8%); }
        }
        @keyframes tvPulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(0.6); opacity: 0.35; }
        }
        @keyframes tvRing {
          0% { transform: scale(0.78); opacity: 0.8; }
          100% { transform: scale(1.9); opacity: 0; }
        }
        @keyframes tvFadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes tvSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes tvMarquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
        @keyframes tvEqBar {
          0%, 100% { transform: scaleY(0.28); }
          50% { transform: scaleY(1); }
        }
        .tv-marquee-track {
          display: inline-flex;
          white-space: nowrap;
          will-change: transform;
          animation: tvMarquee 16s linear infinite;
        }
        .tv-eq-bar {
          width: 2.5px;
          height: 11px;
          border-radius: 2px;
          transform-origin: bottom center;
          animation: tvEqBar 0.85s ease-in-out infinite;
        }
        .tv-serif {
          font-family: 'Playfair Display', 'Noto Sans Devanagari', Georgia, serif;
          font-weight: 600;
          letter-spacing: ${activeLang === 'en' ? '-0.01em' : '0'};
        }
        .tv-root, .tv-root button, .tv-root p, .tv-root span, .tv-root li, .tv-root h4 {
          font-family: 'Inter', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif;
          font-synthesis-weight: none;
        }
        .tv-glass {
          background: linear-gradient(155deg, rgba(22,19,28,0.58), rgba(11,10,15,0.46));
          border: 1px solid rgba(255,247,235,0.15);
          box-shadow: inset 0 1px 0 rgba(255,250,242,0.18), 0 24px 50px -22px rgba(0,0,0,0.65);
          -webkit-backdrop-filter: blur(24px) saturate(145%);
          backdrop-filter: blur(24px) saturate(145%);
        }
      `}</style>

      {/* 1280x720 TV Stage scaled cleanly to any TV resolution */}
      <div
        className="tv-root"
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: 1280,
          height: 720,
          marginLeft: -640,
          marginTop: -360,
          transform: `scale(${scale})`,
          transformOrigin: '50% 50%',
          overflow: 'hidden',
          background: '#09080d',
        }}
      >
        {view === 'unauthorized' ? (
          /* -------------------- UNAUTHORIZED ADMIN PREVIEW -------------------- */
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              padding: '0 48px',
              background: 'radial-gradient(ellipse 88% 76% at 50% 34%, #1c1932 0%, #100e1c 48%, #07070c 100%)',
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.26em', textTransform: 'uppercase', color: '#e8c594' }}>
              Karuna Villa
            </div>
            <h2 className="tv-serif" style={{ fontSize: 48, margin: '12px 0 12px', color: '#faf7f2' }}>
              Admin Sign-In Required
            </h2>
            <p style={{ fontSize: 18, color: 'rgba(248,244,238,0.82)', maxWidth: 620, lineHeight: 1.55, margin: 0 }}>
              Room TV preview is restricted to signed-in staff. Sign in to the Admin Dashboard to preview Room {directRoom}, or open /tv on a room television to pair it.
            </p>
            <div style={{ display: 'flex', gap: 16, marginTop: 32 }}>
              <a
                href="/login"
                style={{
                  padding: '12px 26px',
                  borderRadius: 999,
                  background: '#e8c594',
                  color: '#16131f',
                  fontWeight: 700,
                  fontSize: 15,
                  textDecoration: 'none',
                }}
              >
                Go to Admin Login
              </a>
              <a
                href="/tv"
                style={{
                  padding: '12px 26px',
                  borderRadius: 999,
                  border: '1px solid rgba(232,197,148,0.45)',
                  color: '#faf7f2',
                  fontWeight: 600,
                  fontSize: 15,
                  textDecoration: 'none',
                }}
              >
                Pair a Room TV
              </a>
            </div>
          </div>
        ) : view === 'pairing' ? (
          /* -------------------- FIRST-SETUP PAIRING SCREEN -------------------- */
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              background: 'radial-gradient(ellipse 88% 76% at 50% 34%, #1c1932 0%, #100e1c 48%, #07070c 100%)',
            }}
          >
            <div style={{ position: 'absolute', width: 720, height: 720, left: -180, top: -240, borderRadius: '50%', filter: 'blur(32px)', background: 'radial-gradient(circle, rgba(232,197,148,0.20), rgba(233,114,84,0.08) 45%, transparent 68%)' }} />
            <div style={{ position: 'absolute', width: 780, height: 780, right: -220, bottom: -300, borderRadius: '50%', filter: 'blur(32px)', background: 'radial-gradient(circle, rgba(138,146,226,0.22), transparent 68%)' }} />

            <div style={{ position: 'relative', width: 140, height: 140, display: 'grid', placeItems: 'center' }}>
              <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '1px solid rgba(232,197,148,0.32)', animation: 'tvRing 3.6s ease-out infinite' }} />
              <span style={{ position: 'absolute', inset: 14, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,247,235,0.14), rgba(255,247,235,0.03) 72%)', border: '1px solid rgba(255,247,235,0.16)' }} />
              <div className="tv-serif" style={{ position: 'relative', fontSize: 42, color: '#faf7f2', letterSpacing: '0.04em', textShadow: '0 4px 20px rgba(232,197,148,0.45)' }}>
                KV
              </div>
            </div>

            <div style={{ marginTop: 20, fontSize: 12, fontWeight: 800, letterSpacing: '0.26em', textTransform: 'uppercase', color: '#e8c594' }}>
              Karuna Villa
            </div>
            <h2 className="tv-serif" style={{ fontSize: 56, margin: '8px 0 10px', color: '#faf7f2' }}>
              Link this TV
            </h2>
            <p style={{ fontSize: 19, color: 'rgba(248,244,238,0.84)', maxWidth: 660, lineHeight: 1.5, margin: 0 }}>
              Open Admin → Rooms → Room TVs and enter this 6-character code once to pair this room.
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 34 }}>
              {(pairCode || '------').split('').map((ch, i) => (
                <React.Fragment key={i}>
                  {i === 3 && <span style={{ display: 'block', width: 14, height: 3, borderRadius: 3, background: 'rgba(232,197,148,0.48)', margin: '0 6px' }} />}
                  <span
                    style={{
                      width: 100,
                      height: 128,
                      borderRadius: 22,
                      background: 'linear-gradient(180deg, #fffdf9 0%, #f2ebe0 100%)',
                      color: '#16131f',
                      fontWeight: 800,
                      fontSize: 66,
                      lineHeight: '122px',
                      position: 'relative',
                      boxShadow: '0 26px 46px -22px rgba(0,0,0,0.92), 0 0 0 1px rgba(255,250,242,0.7)',
                    }}
                  >
                    {ch}
                    <span style={{ position: 'absolute', left: 26, right: 26, bottom: 14, height: 3.5, borderRadius: 4, background: 'linear-gradient(90deg, #e8c594, #e97254)' }} />
                  </span>
                </React.Fragment>
              ))}
            </div>

            <div className="tv-glass" style={{ marginTop: 32, padding: '10px 22px 10px 16px', borderRadius: 999, display: 'inline-flex', alignItems: 'center', gap: 12, fontSize: 16, fontWeight: 600 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#e8c594', boxShadow: '0 0 12px rgba(232,197,148,0.8)', animation: 'tvPulse 1.6s ease-in-out infinite' }} />
              <span>{pairStatus}</span>
            </div>
          </div>
        ) : (
          /* -------------------- PREMIUM WELCOME SCREEN -------------------- */
          <div style={{ position: 'absolute', inset: 0, animation: 'tvFadeIn 0.7s ease-out' }}>
            {/* Background photo with smooth Ken Burns drift */}
            <img
              key={photoUrl}
              src={photoUrl}
              alt=""
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.src.endsWith('/tv-bg/bg_villa_stay.jpg')) {
                  img.src = '/tv-bg/bg_villa_stay.jpg';
                }
              }}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                filter: 'brightness(0.96) contrast(1.04) saturate(1.06)',
                animation: 'tvKenBurns 30s ease-in-out infinite alternate',
              }}
            />

            {/* Warm cinematic scrim */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                pointerEvents: 'none',
                background:
                  'radial-gradient(110% 95% at 0% 34%, rgba(9,8,13,0.86) 0%, rgba(9,8,13,0.50) 44%, rgba(9,8,13,0.04) 78%),' +
                  'linear-gradient(0deg, rgba(9,8,13,0.88) 0%, rgba(9,8,13,0.38) 28%, rgba(9,8,13,0) 54%),' +
                  'linear-gradient(180deg, rgba(9,8,13,0.56) 0%, rgba(9,8,13,0) 24%),' +
                  'linear-gradient(90deg, rgba(9,8,13,0.26) 0%, rgba(9,8,13,0.06) 60%, rgba(9,8,13,0.22) 100%)',
                boxShadow: 'inset 0 0 110px rgba(7,6,11,0.42)',
              }}
            />

            {/* Top Bar */}
            <div style={{ position: 'absolute', left: 64, right: 64, top: 36, display: 'flex', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                <span
                  className="tv-serif"
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 17,
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 23,
                    letterSpacing: '0.03em',
                    color: '#faf7f2',
                    background: 'linear-gradient(145deg, rgba(232,197,148,0.26), rgba(233,114,84,0.22) 60%, rgba(22,19,28,0.58))',
                    border: '1px solid rgba(255,244,226,0.30)',
                    boxShadow: '0 12px 28px -10px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,250,240,0.35)',
                    backdropFilter: 'blur(18px)',
                  }}
                >
                  KV
                </span>
                <div>
                  <div className="tv-serif" style={{ fontSize: 30, lineHeight: 1.14, color: '#faf7f2', textShadow: '0 2px 18px rgba(0,0,0,0.35)' }}>
                    {cleanPropertyTitle(payload.property?.name)}
                  </div>
                  {payload.screen?.tagline && (
                    <div style={{ fontSize: 16, color: 'rgba(248,244,238,0.88)', marginTop: 4, fontWeight: 500 }}>
                      {payload.screen.tagline}
                    </div>
                  )}
                  {payload.property?.area && (
                    <div style={{ fontSize: 14, color: 'rgba(243,237,229,0.74)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                      <MapPin size={14} color="#e8c594" />
                      <span>{payload.property.area}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Spotify-style Now Playing Widget + Clock */}
              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14 }}>
                {musicEnabled && hasMusicTrack && (() => {
                  const activeVid = musicMeta.videoId || parsedMusic.videoId;
                  const thumbUrl = activeVid ? `https://i.ytimg.com/vi/${activeVid}/hqdefault.jpg` : '';
                  const trackTitle = musicError
                    ? musicError
                    : musicNeedsUnlock
                      ? 'Tap or Press OK to start room music'
                      : musicMeta.title || 'Ambient Room Music';
                  const isActivelySpinning = musicPlaying && musicVolume > 0 && !musicError;
                  return (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        unlockRoomMusic();
                      }}
                      className="tv-glass"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 13,
                        padding: '10px 18px 10px 12px',
                        borderRadius: 22,
                        color: '#faf7f2',
                        textAlign: 'left',
                        cursor: musicNeedsUnlock ? 'pointer' : 'default',
                        borderColor: musicNeedsUnlock
                          ? 'rgba(232,197,148,0.72)'
                          : isActivelySpinning
                            ? 'rgba(156,219,181,0.30)'
                            : undefined,
                        boxShadow: musicNeedsUnlock
                          ? '0 0 28px -6px rgba(232,197,148,0.45), inset 0 1px 0 rgba(255,250,242,0.25)'
                          : undefined,
                      }}
                    >
                      {/* Spinning Vinyl Album Art */}
                      <div
                        style={{
                          position: 'relative',
                          width: 48,
                          height: 48,
                          borderRadius: '50%',
                          flex: 'none',
                          overflow: 'hidden',
                          background: 'linear-gradient(145deg, rgba(232,197,148,0.28), rgba(22,19,28,0.9))',
                          border: '2px solid rgba(255,247,235,0.24)',
                          boxShadow: isActivelySpinning
                            ? '0 0 18px rgba(156,219,181,0.32), inset 0 0 10px rgba(0,0,0,0.6)'
                            : '0 6px 16px rgba(0,0,0,0.45)',
                          animation: 'tvSpin 14s linear infinite',
                          animationPlayState: isActivelySpinning ? 'running' : 'paused',
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt=""
                            style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.35)' }}
                          />
                        ) : (
                          <Music size={18} color="#e8c594" />
                        )}
                        {/* Vinyl spindle center dot */}
                        <span
                          style={{
                            position: 'absolute',
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            background: '#121018',
                            border: '2px solid rgba(232,197,148,0.75)',
                            boxShadow: '0 0 4px rgba(0,0,0,0.7)',
                          }}
                        />
                      </div>

                      {/* Rolling Marquee Info */}
                      <div style={{ width: 205, minWidth: 0 }}>
                        {/* Top status row: live equalizer + label + volume */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 3 }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {isActivelySpinning ? (
                              <span style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 2, height: 11 }}>
                                <span className="tv-eq-bar" style={{ background: '#1db954', animationDelay: '0s' }} />
                                <span className="tv-eq-bar" style={{ background: '#9cdbb5', animationDelay: '0.22s' }} />
                                <span className="tv-eq-bar" style={{ background: '#1db954', animationDelay: '0.45s' }} />
                                <span className="tv-eq-bar" style={{ background: '#e8c594', animationDelay: '0.15s' }} />
                              </span>
                            ) : musicVolume <= 0 ? (
                              <VolumeX size={12} color="#e8c594" />
                            ) : (
                              <Music size={12} color="#e8c594" />
                            )}
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 800,
                                letterSpacing: '0.14em',
                                textTransform: 'uppercase',
                                color: isActivelySpinning ? '#9cdbb5' : '#e8c594',
                              }}
                            >
                              {musicError
                                ? 'Music Error'
                                : musicNeedsUnlock
                                  ? 'Tap to Play'
                                  : musicVolume <= 0
                                    ? 'Muted'
                                    : 'Now Playing'}
                            </span>
                          </div>

                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: 'rgba(243,237,229,0.72)', fontVariantNumeric: 'tabular-nums' }}>
                            <Volume2 size={11} color="#e8c594" />
                            {musicVolume}%
                          </span>
                        </div>

                        {/* Rolling Track Title Marquee */}
                        <div
                          style={{
                            overflow: 'hidden',
                            WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 6%, #000 92%, transparent)',
                            maskImage: 'linear-gradient(90deg, transparent, #000 6%, #000 92%, transparent)',
                          }}
                        >
                          <div
                            className="tv-marquee-track"
                            style={{
                              fontSize: 14,
                              fontWeight: 700,
                              color: '#faf7f2',
                              lineHeight: 1.3,
                              animationPlayState: musicError ? 'paused' : 'running',
                            }}
                          >
                            <span style={{ paddingRight: 36 }}>{trackTitle}</span>
                            <span style={{ paddingRight: 36 }}>{trackTitle}</span>
                          </div>
                        </div>

                        {/* Artist / Channel Subtitle */}
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 500,
                            color: 'rgba(243,237,229,0.68)',
                            marginTop: 2,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {musicMeta.author || 'Karuna Villa · Ambient Audio'}
                        </div>
                      </div>
                    </button>
                  );
                })()}

                {hasKashiSlide && (
                  <button
                    type="button"
                    onClick={() => setActiveSlide((prev) => (prev === 0 ? 1 : 0))}
                    title="Switch page (← / →)"
                    className="tv-glass"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '10px 14px',
                      borderRadius: 18,
                      color: '#faf7f2',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <span
                      style={{
                        width: activeSlide === 0 ? 18 : 7,
                        height: 7,
                        borderRadius: 999,
                        background: activeSlide === 0 ? '#e8c594' : 'rgba(243,237,229,0.35)',
                        transition: 'all 0.35s ease',
                      }}
                    />
                    <span
                      style={{
                        width: activeSlide === 1 ? 18 : 7,
                        height: 7,
                        borderRadius: 999,
                        background: activeSlide === 1 ? '#e8c594' : 'rgba(243,237,229,0.35)',
                        transition: 'all 0.35s ease',
                      }}
                    />
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleLanguage}
                  title="Switch language (L)"
                  className="tv-glass"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '10px 14px',
                    borderRadius: 18,
                    color: '#faf7f2',
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: 'pointer',
                    letterSpacing: '0.02em',
                  }}
                >
                  <Globe size={15} color="#e8c594" />
                  <span style={{ color: activeLang === 'en' ? '#e8c594' : 'rgba(243,237,229,0.58)' }}>EN</span>
                  <span style={{ color: 'rgba(243,237,229,0.35)' }}>/</span>
                  <span style={{ color: activeLang !== 'en' ? '#e8c594' : 'rgba(243,237,229,0.58)' }}>{secondaryShortLabel}</span>
                </button>

                <div className="tv-glass" style={{ textAlign: 'right', padding: '12px 22px 13px 24px', borderRadius: 22 }}>
                  <div className="tv-serif" style={{ fontSize: 40, lineHeight: 1, display: 'flex', justifyContent: 'flex-end', alignItems: 'baseline', fontVariantNumeric: 'tabular-nums' }}>
                    <span>{timeParts.digits}</span>
                    {timeParts.ap && (
                      <span style={{ fontFamily: 'inherit', fontSize: 15, fontWeight: 700, letterSpacing: '0.08em', color: '#e8c594', marginLeft: 5 }}>
                        {timeParts.ap}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 14, color: 'rgba(243,237,229,0.74)', marginTop: 7, fontWeight: 600 }}>
                    {dateText}
                  </div>
                </div>
              </div>
            </div>

            {/* Hero Column (Auto-swipes cleanly between Slide 0: Welcome and Slide 1: Kashi Today & Ganga Watch) */}
            <div style={{ position: 'absolute', left: 64, top: mode === 'checkout' ? 142 : 160, width: 780 }}>
              {(!hasKashiSlide || activeSlide === 0) ? (
                <div key="slide-welcome" style={{ animation: 'tvFadeIn 0.55s ease-out' }}>
                  <div style={{ width: 46, height: 3, borderRadius: 3, background: 'linear-gradient(90deg, #e8c594, #e97254)', marginBottom: 18, boxShadow: '0 0 14px rgba(232,197,148,0.45)' }} />
                  <h1
                    className="tv-serif"
                    style={{
                      fontSize: headline.length > 40 ? 44 : headline.length > 26 ? 52 : 60,
                      lineHeight: 1.14,
                      margin: 0,
                      color: '#faf7f2',
                      textShadow: '0 6px 34px rgba(0,0,0,0.45)',
                      overflowWrap: 'break-word',
                    }}
                  >
                    {headline}
                  </h1>
                  {body && (
                    <p
                      style={{
                        fontFamily: "'Inter', 'Noto Sans', system-ui, -apple-system, sans-serif",
                        fontSize: 20,
                        fontWeight: 500,
                        lineHeight: 1.55,
                        letterSpacing: '0.005em',
                        color: 'rgba(248,244,238,0.92)',
                        textShadow: '0 2px 14px rgba(0,0,0,0.55)',
                        margin: '18px 0 0',
                        maxWidth: 640,
                        overflowWrap: 'break-word',
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {body}
                    </p>
                  )}

                  {/* Chips */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 26 }}>
                    {mode === 'stay' && activeBooking && (
                      <>
                        <span className="tv-glass" style={{ padding: '10px 18px 10px 14px', borderRadius: 999, fontSize: 17, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                          <Calendar size={18} color="#e8c594" />
                          {formatShortDate(activeBooking.checkIn)} {t.to} {formatShortDate(activeBooking.checkout)} · {nightsBetween(activeBooking.checkIn, activeBooking.checkout)} {t.nights}
                        </span>
                        <span
                          style={{
                            padding: '10px 18px 10px 14px',
                            borderRadius: 999,
                            fontSize: 17,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 10,
                            background: 'linear-gradient(135deg, #f0a46b, #e46d52 62%, #cf5656)',
                            border: '1px solid rgba(255,246,232,0.34)',
                            boxShadow: '0 14px 30px -12px rgba(228,109,82,0.68)',
                          }}
                        >
                          <Clock size={18} color="#fffdf9" />
                          {t.checkout} {formatShortDate(activeBooking.checkout).split(',')[0]} {formatHm12(payload.screen?.checkoutTime || '11:00')}
                        </span>
                      </>
                    )}

                    {mode === 'checkout' && (
                      <span
                        style={{
                          padding: '10px 18px 10px 14px',
                          borderRadius: 999,
                          fontSize: 17,
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 10,
                          background: 'linear-gradient(135deg, #f0a46b, #e46d52 62%, #cf5656)',
                          border: '1px solid rgba(255,246,232,0.34)',
                          boxShadow: '0 14px 30px -12px rgba(228,109,82,0.68)',
                        }}
                      >
                        <Clock size={18} color="#fffdf9" />
                        {t.checkoutTodayBy} {formatHm12(payload.screen?.checkoutTime || '11:00')}
                      </span>
                    )}

                    {mode === 'vacant' && (
                      <>
                        <span className="tv-glass" style={{ padding: '10px 18px 10px 14px', borderRadius: 999, fontSize: 17, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                          <KeyRound size={18} color="#e8c594" />
                          {t.checkInFrom} {formatHm12(payload.screen?.checkInTime || '14:00')}
                        </span>
                        <span className="tv-glass" style={{ padding: '10px 18px 10px 14px', borderRadius: 999, fontSize: 17, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                          <Clock size={18} color="#e8c594" />
                          {t.checkoutBy} {formatHm12(payload.screen?.checkoutTime || '11:00')}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Checkout Checklist */}
                  {mode === 'checkout' && checkoutStepsList.length > 0 && (
                    <div className="tv-glass" style={{ marginTop: 22, padding: '18px 24px', borderRadius: 24, display: 'grid', gap: 10, maxWidth: 620 }}>
                      {checkoutStepsList.slice(0, 5).map((step, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 19, fontWeight: 500, color: '#f6f2ec' }}>
                          <span style={{ width: 32, height: 32, borderRadius: 11, background: 'linear-gradient(145deg, rgba(232,197,148,0.24), rgba(233,114,84,0.12))', border: '1px solid rgba(232,197,148,0.48)', color: '#f3d7ad', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 15, flex: 'none' }}>
                            {i + 1}
                          </span>
                          <span>{step}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                /* Slide 1: Dedicated Kashi Today · Ganga River & Air Concierge View (Zero overlap with footer) */
                <div key="slide-kashi" style={{ animation: 'tvFadeIn 0.55s ease-out' }}>
                  <div style={{ width: 46, height: 3, borderRadius: 3, background: 'linear-gradient(90deg, #e8c594, #e97254)', marginBottom: 14, boxShadow: '0 0 14px rgba(232,197,148,0.45)' }} />
                  <h2 className="tv-serif" style={{ fontSize: 44, lineHeight: 1.14, margin: 0, color: '#faf7f2', textShadow: '0 6px 34px rgba(0,0,0,0.42)' }}>
                    {t.kashiToday}
                  </h2>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 20 }}>
                    {/* Card 1: Weather, Sunrise & Fog */}
                    <div className="tv-glass" style={{ borderRadius: 22, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {payload.kashiToday?.live ? (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                              {renderKashiWeatherIcon(payload.kashiToday.icon, 28)}
                              <div>
                                <div className="tv-serif" style={{ fontSize: 32, lineHeight: 1, color: '#faf7f2' }}>
                                  {payload.kashiToday.temperatureC != null ? `${payload.kashiToday.temperatureC}°C` : '--'}
                                </div>
                                <div style={{ fontSize: 14, color: 'rgba(243,237,229,0.8)', fontWeight: 600, marginTop: 4 }}>
                                  {payload.kashiToday.condition || ''}
                                </div>
                              </div>
                            </div>
                            {payload.kashiToday.highC != null && payload.kashiToday.lowC != null && (
                              <span style={{ fontSize: 13, fontWeight: 700, color: '#e8c594', background: 'rgba(255,247,235,0.08)', border: '1px solid rgba(255,247,235,0.14)', padding: '4px 10px', borderRadius: 999 }}>
                                H {payload.kashiToday.highC}° · L {payload.kashiToday.lowC}°
                              </span>
                            )}
                          </div>

                          {payload.kashiToday.sunrise && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 15, fontWeight: 600, color: 'rgba(248,244,238,0.92)' }}>
                              <Sunrise size={16} color="#e8c594" style={{ flex: 'none' }} />
                              <span>
                                {t.sunrise} {payload.kashiToday.sunrise}
                                {payload.kashiToday.bestBoatTime && payload.gangaAir?.boatsRunning !== false
                                  ? ` · ${t.bestBoatTime} ${payload.kashiToday.bestBoatTime}`
                                  : ''}
                              </span>
                            </div>
                          )}

                          {payload.kashiToday.fogWarning && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 11px', borderRadius: 12, background: 'rgba(245, 158, 11, 0.18)', border: '1px solid rgba(251, 191, 36, 0.45)', color: '#fde68a', fontSize: 13, fontWeight: 700 }}>
                              <CloudFog size={15} color="#fcd34d" style={{ flex: 'none' }} />
                              <span>{t.fogBanner}</span>
                            </div>
                          )}
                        </>
                      ) : (
                        <div style={{ fontSize: 14, color: 'rgba(243,237,229,0.75)' }}>Weather updating...</div>
                      )}
                    </div>

                    {/* Card 2: Ganga Aarti, River Level, Boats & AQI */}
                    <div className="tv-glass" style={{ borderRadius: 22, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 11 }}>
                      {payload.kashiToday?.aartiStart && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 16, fontWeight: 700, color: '#faf7f2' }}>
                          <Flame size={17} color="#f0a46b" style={{ flex: 'none' }} />
                          <span>
                            {t.gangaAarti} ~{payload.kashiToday.aartiStart}
                          </span>
                        </div>
                      )}

                      {payload.gangaAir && (() => {
                        const ga = payload.gangaAir;
                        const riverLabel = ga.riverState === 'FLOOD' ? t.riverFlood : ga.riverState === 'HIGH' ? t.riverHigh : t.riverNormal;
                        const riverColor = ga.riverState === 'FLOOD' ? '#fca5a5' : ga.riverState === 'HIGH' ? '#fcd34d' : '#93c5fd';
                        const aqi = ga.usAqi;
                        const isPoorAqi = typeof aqi === 'number' && aqi >= 151;
                        const aqiColor = typeof aqi === 'number' ? (aqi >= 151 ? '#fca5a5' : aqi >= 101 ? '#fcd34d' : '#9cdbb5') : '#d6d2cc';
                        return (
                          <>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 13, fontWeight: 700 }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999, background: 'rgba(255,247,235,0.08)', color: riverColor }}>
                                <Waves size={13} />
                                {riverLabel}
                              </span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999, background: ga.boatsRunning ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.22)', color: ga.boatsRunning ? '#9cdbb5' : '#fca5a5' }}>
                                {ga.boatsRunning ? `✓ ${t.boatsRunning}` : `⛔ ${t.boatsSuspended}`}
                              </span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999, background: 'rgba(255,247,235,0.08)', color: '#f3d7ad' }}>
                                {ga.aartiVenue === 'Rooftop' ? t.aartiOnRooftop : t.aartiOnGhat}
                              </span>
                              {typeof aqi === 'number' && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999, background: 'rgba(255,247,235,0.08)', color: aqiColor }}>
                                  <Wind size={12} />
                                  AQI {aqi}
                                </span>
                              )}
                            </div>

                            {isPoorAqi && (
                              <div style={{ fontSize: 13, fontWeight: 600, color: '#fde68a', background: 'rgba(245,158,11,0.16)', border: '1px solid rgba(251,191,36,0.35)', borderRadius: 11, padding: '7px 10px' }}>
                                {t.aqiPoorTip}
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Floating Card (Wi-Fi or Checkout WhatsApp) */}
            {(mode === 'checkout' || payload.screen?.wifiName) && (
              <aside className="tv-glass" style={{ position: 'absolute', right: 64, top: 150, width: 298, borderRadius: 28, padding: '18px 22px', textAlign: 'center', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', left: 28, right: 28, top: 0, height: 1, background: 'linear-gradient(90deg, transparent, rgba(232,197,148,0.5), transparent)' }} />
                <h4 style={{ margin: '0 0 14px', fontSize: 13, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#e8c594', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9 }}>
                  <span style={{ width: 28, height: 28, borderRadius: '50%', background: 'rgba(255,251,245,0.94)', display: 'grid', placeItems: 'center', color: '#1c1826' }}>
                    {mode === 'checkout' ? <Clock size={15} /> : <Wifi size={15} />}
                  </span>
                  {mode === 'checkout' ? t.checkout : t.joinWifi}
                </h4>

                {mode === 'checkout' && (
                  <div className="tv-serif" style={{ fontSize: 44, lineHeight: 1, marginBottom: 14, color: '#faf7f2' }}>
                    {formatHm12(payload.screen?.checkoutTime || '11:00')}
                  </div>
                )}

                {qrDataUrl && (
                  <div style={{ background: '#fffdf9', borderRadius: 18, padding: 9, display: 'inline-block', boxShadow: '0 16px 34px -16px rgba(0,0,0,0.72), 0 0 0 5px rgba(255,247,235,0.07)' }}>
                    <img src={qrDataUrl} alt="QR Code" style={{ width: mode === 'checkout' ? 124 : 144, height: mode === 'checkout' ? 124 : 144, display: 'block' }} />
                  </div>
                )}

                {mode !== 'checkout' && payload.screen?.wifiName && (
                  <>
                    <div style={{ fontWeight: 700, fontSize: 18, marginTop: 13, color: '#faf7f2' }}>
                      {payload.screen.wifiName}
                    </div>
                    {payload.screen?.wifiPassword && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 15, fontWeight: 600, color: '#f4efe8', background: 'rgba(255,247,235,0.09)', border: '1px solid rgba(255,247,235,0.15)', padding: '6px 13px', borderRadius: 11 }}>
                        <Lock size={14} color="#e8c594" />
                        <span>{t.password}: {payload.screen.wifiPassword}</span>
                      </div>
                    )}
                    <div style={{ fontSize: 13, color: 'rgba(243,237,229,0.66)', marginTop: 9 }}>
                      {t.scanWifiHint}
                    </div>
                  </>
                )}

                {mode === 'checkout' && (
                  <div style={{ fontSize: 14, color: 'rgba(243,237,229,0.8)', marginTop: 12, fontWeight: 600 }}>
                    {qrDataUrl ? t.scanWhatsapp.replace('{host}', payload.property?.hostFirstName || t.yourHost) : t.safeTravels}
                  </div>
                )}
              </aside>
            )}

            {/* Footer Panels (Stay & Vacant modes) */}
            {mode !== 'checkout' && (
              <div style={{ position: 'absolute', left: 64, right: 64, bottom: 34, display: 'grid', gridTemplateColumns: '1.32fr 1fr 1.06fr', gap: 18 }}>
                {/* Amenities */}
                <div className="tv-glass" style={{ borderRadius: 22, padding: '15px 20px', minWidth: 0 }}>
                  <h4 style={{ margin: '0 0 11px', fontSize: 12, color: '#e8c594', fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Sparkles size={14} /> {t.amenities}
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                    {(payload.screen?.amenities || []).slice(0, 6).map((a, i) => (
                      <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,247,235,0.08)', border: '1px solid rgba(255,247,235,0.12)', padding: '5px 11px 5px 9px', borderRadius: 10, fontSize: 14, fontWeight: 600, color: '#f4efe8' }}>
                        <Check size={12} color="#9cdbb5" strokeWidth={3} />
                        {a}
                      </span>
                    ))}
                  </div>
                </div>

                {/* House Rules */}
                <div className="tv-glass" style={{ borderRadius: 22, padding: '15px 20px', minWidth: 0 }}>
                  <h4 style={{ margin: '0 0 11px', fontSize: 12, color: '#e8c594', fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <ShieldCheck size={14} /> {t.houseRules}
                  </h4>
                  <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                    {rulesList.map((r, i) => (
                      <li key={i} style={{ marginBottom: 6, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: 10, color: 'rgba(248,244,238,0.9)', fontWeight: 500 }}>
                        <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#e8c594', flex: 'none' }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Host */}
                <div className="tv-glass" style={{ borderRadius: 22, padding: '15px 20px', minWidth: 0 }}>
                  <h4 style={{ margin: '0 0 11px', fontSize: 12, color: '#e8c594', fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <MessageCircle size={14} /> {t.yourHost}
                  </h4>
                  <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                    <span className="tv-serif" style={{ flex: 'none', width: 44, height: 44, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 20, color: '#17131d', background: 'linear-gradient(145deg, #f3d9b1, #f2a66d)', boxShadow: '0 0 0 2.5px rgba(255,247,235,0.16)' }}>
                      {(payload.property?.hostFirstName || 'K').charAt(0).toUpperCase()}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <b style={{ display: 'block', fontSize: 16, color: '#faf7f2' }}>
                        {payload.property?.hostFirstName || payload.property?.name || 'Host'}
                      </b>
                      {payload.property?.whatsapp && (
                        <span style={{ display: 'block', fontSize: 13, color: '#e8c594', fontWeight: 600, marginTop: 2 }}>
                          {t.whatsapp} {payload.property.whatsapp}
                        </span>
                      )}
                      {contactNoteText && (
                        <p style={{ color: 'rgba(243,237,229,0.74)', fontSize: 14, lineHeight: 1.45, margin: '5px 0 0', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                          {contactNoteText}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hidden 200x200 YouTube IFrame Player behind the TV stage (0 visible pixels, audio only, PiP blocked) */}
      <div
        ref={ytHostRef}
        style={{
          position: 'fixed',
          width: 200,
          height: 200,
          left: 0,
          bottom: 0,
          opacity: 0,
          clipPath: 'inset(50%)',
          pointerEvents: 'none',
          zIndex: -1,
          overflow: 'hidden',
        }}
      />

      {/* Subtle Fullscreen button (only visible when cursor moves) */}
      {!cursorIdle && (
        <button
          onClick={toggleFullscreen}
          title="Toggle Fullscreen (F)"
          style={{
            position: 'fixed',
            right: 16,
            bottom: 16,
            zIndex: 50,
            padding: '8px 12px',
            borderRadius: 10,
            background: 'rgba(18,16,24,0.75)',
            border: '1px solid rgba(255,247,235,0.2)',
            color: '#faf7f2',
            fontSize: 12,
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            cursor: 'pointer',
          }}
        >
          <Maximize2 size={14} /> Fullscreen
        </button>
      )}
    </div>
  );
};

export default TvDisplayPage;
