import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { getAllRooms, getAvailabilityForecast, syncRoomTv } from './services/api';
import { API_BASE_URL, DEFAULT_HOTEL_ID } from './constants/api';
import { Room, RoomType, Booking, AuditLog, User, RoomStatus, BookingStatus, BookingSource, PaymentMethod, PaymentType, Payment, HousekeepingTask, HousekeepingStatus, MaintenanceTicket } from './types';
import axios from 'axios';
import { parseVoiceCommand } from './services/voiceParser';
import { parseVoiceCommandWithAI } from './services/aiVoiceService';
import { csrfHeaders, getCsrfToken } from './services/csrf';
import { APP_VERSION, DASHBOARD_RELOAD_KEY, GOOGLE_LOGIN_STARTED_KEY } from './appVersion';
import { normalizeDateInIST, diffDays, addDays, formatYmd } from './lib/dateUtils';

axios.defaults.withCredentials = true;
axios.defaults.xsrfCookieName = 'XSRF-TOKEN';
axios.defaults.xsrfHeaderName = 'X-XSRF-TOKEN';

axios.interceptors.request.use((config) => {
  const method = config.method?.toUpperCase();
  if (method && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const token = getCsrfToken();
    if (token) {
      const decodedToken = decodeURIComponent(token);
      if (config.headers && typeof (config.headers as any).set === 'function') {
        (config.headers as any).set('X-XSRF-TOKEN', decodedToken);
      } else {
        config.headers = { ...(config.headers as any), 'X-XSRF-TOKEN': decodedToken } as any;
      }
    }
  }
  return config;
});

// GLOBAL AUTH INTERCEPTOR
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && (error.response.status === 401 || error.response.status === 302)) {
      const isHandlingAuth = window.location.pathname.startsWith('/login') || 
                             window.location.pathname.startsWith('/unauthorized') ||
                             window.location.pathname.startsWith('/tv');
      if (!isHandlingAuth) {
        window.location.href = `${window.location.origin}/login?error=unauthorized`;
      }
    }
    return Promise.reject(error);
  }
);

import { LanguageProvider } from './contexts/LanguageContext';
import { INITIAL_ROOMS, INITIAL_BOOKINGS, MOCK_USER, INITIAL_HOUSEKEEPING_TASKS, INITIAL_MAINTENANCE_TICKETS } from './constants';

import DashboardLayout from './components/DashboardLayout';
import DashboardPage from './components/pages/DashboardPage';
import BookingsPage from './components/pages/BookingsPage';
import CalendarPage from './components/pages/CalendarPage';
import RoomsPage from './components/pages/RoomsPage';
import GuestsPage from './components/pages/GuestsPage';
import FinancePage from './components/pages/FinancePage';
import FoodPage from './components/pages/FoodPage';
import ChannelManagerPage from './components/pages/ChannelManagerPage';
import MarketingPage from './components/pages/MarketingPage';
import HouseRulesPage from './components/pages/HouseRulesPage';
import LogsPage from './components/pages/LogsPage';
import GuestRegisterPage from './components/pages/GuestRegisterPage';
import LoginPage from './components/pages/LoginPage';
import UnauthorizedPage from './components/pages/UnauthorizedPage';
import TvDisplayPage from './components/pages/TvDisplayPage';

import NewBookingModal from './components/modals/NewBookingModal';
import BookingDetailsModal from './components/modals/BookingDetailsModal';
import DayDetailsModal from './components/modals/DayDetailsModal';
import PaymentModal from './components/modals/PaymentModal';
import DeleteConfirmationModal from './components/modals/DeleteConfirmationModal';

const ADMIN_AUTH_TOKENS = new Set([
  'ADMIN',
  'ROLE_ADMIN',
  'ADMINISTRATOR',
  'ROLE_ADMINISTRATOR',
  'MANAGER',
  'ROLE_MANAGER',
  'OWNER',
  'ROLE_OWNER',
  'HOST',
  'ROLE_HOST',
  'SUPERADMIN',
  'SUPER_ADMIN',
  'ROLE_SUPERADMIN',
  'ROLE_SUPER_ADMIN',
  'SCOPE_ADMIN',
]);

const AUTH_CLAIM_KEYS = new Set([
  'role',
  'roles',
  'authority',
  'authorities',
  'permission',
  'permissions',
  'group',
  'groups',
  'scope',
  'scp',
]);

const AUTH_VALUE_KEYS = new Set(['name', 'value', 'code', 'key', 'authority', 'role']);

const addAuthTokens = (value: string, tokens: Set<string>) => {
  value
    .split(/[\s,]+/)
    .map(token => token.trim().replace(/^[\["']+|[\]"']+$/g, '').replace(/-/g, '_').toUpperCase())
    .filter(Boolean)
    .forEach(token => tokens.add(token));
};

const collectAuthTokens = (value: unknown, tokens = new Set<string>(), insideAuthClaim = false): Set<string> => {
  if (value == null) return tokens;

  if (typeof value === 'string') {
    if (insideAuthClaim) addAuthTokens(value, tokens);
    return tokens;
  }

  if (Array.isArray(value)) {
    value.forEach(item => collectAuthTokens(item, tokens, insideAuthClaim));
    return tokens;
  }

  if (typeof value !== 'object') return tokens;

  Object.entries(value as Record<string, unknown>).forEach(([key, child]) => {
    const normalizedKey = key.toLowerCase();
    const isAuthClaim = AUTH_CLAIM_KEYS.has(normalizedKey);
    const isAuthValue = insideAuthClaim && AUTH_VALUE_KEYS.has(normalizedKey);

    if (isAuthClaim || isAuthValue) {
      collectAuthTokens(child, tokens, true);
      return;
    }

    if (typeof child === 'object' && child !== null) {
      collectAuthTokens(child, tokens, insideAuthClaim);
    }
  });

  return tokens;
};

const hasAdminToken = (tokens: Set<string>) => {
  for (const token of tokens) {
    if (ADMIN_AUTH_TOKENS.has(token)) return true;
  }
  return false;
};

const getRoleFromAuthPayload = (authPayload: unknown): User['role'] => {
  const authTokens = collectAuthTokens(authPayload);
  return hasAdminToken(authTokens) ? 'Administrator' : 'View';
};

const PermissionSyncMessage = () => (
  <div className="min-h-[320px] flex items-center justify-center">
    <div className="flex flex-col items-center gap-4 text-center">
      <div className="w-12 h-12 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin shadow-lg" />
      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">Synchronizing permissions</h2>
        <p className="text-sm text-slate-500 mt-1">Admin tools will unlock as soon as your role is verified.</p>
      </div>
    </div>
  </div>
);

export default function App() {

  const formatLocalDate = (date: Date) => formatYmd(date);
  const normalizeDateString = (dateInput: string) => normalizeDateInIST(dateInput);


  const [rooms, setRooms] = useState<Room[]>([]);
  const roomsRef = React.useRef<Room[]>([]);
  useEffect(() => { roomsRef.current = rooms; }, [rooms]);

  const fetchRooms = useCallback(async (): Promise<Room[]> => {
    try {
      const apiRooms = await getAllRooms();
      if (apiRooms.length > 0) {
        roomsRef.current = apiRooms;
        setRooms(apiRooms);
        return apiRooms;
      }
      return roomsRef.current;
    } catch (error: any) {
      if (error?.message === 'AUTH_EXPIRED') {
        setIsAuthenticated(false);
        setIsUnauthorized(true);
      } else {
        console.error('Error fetching rooms from /allRooms:', error);
      }
      return roomsRef.current;
    }
  }, []);

  const [bookings, setBookings] = useState<Booking[]>(INITIAL_BOOKINGS);
  const [isBookingsLoading, setIsBookingsLoading] = useState<boolean>(true);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [lastBookingsFetchedAt, setLastBookingsFetchedAt] = useState<Date | null>(null);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [currentUser, setCurrentUser] = useState<User>({ id: 'u_1', name: 'Mock User', role: 'View' });
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isUnauthorized, setIsUnauthorized] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isRoleVerified, setIsRoleVerified] = useState(false);
  const [isPostLoginRefreshing, setIsPostLoginRefreshing] = useState(false);

  const fetchLogs = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/logs?page=0&size=10`, {
        method: 'GET',
        redirect: 'manual',
        credentials: 'include'
      });

      if (response.type === 'opaqueredirect' || response.status === 0 || response.status === 302 || response.status === 401) {
        setIsAuthenticated(false);
        setIsUnauthorized(true);
        return;
      }

      if (!response.ok) throw new Error(`Failed to fetch logs: ${response.statusText}`);
      const data = await response.json();
      const rows = Array.isArray(data) ? data : (Array.isArray(data?.content) ? data.content : []);
      const mappedLogs = rows.map((log: any) => ({
        ...log,
        user: log.userName || log.user || 'System',
        id: String(log.id)
      }));
      setLogs(mappedLogs);
    } catch (error) {
      console.error('Error fetching logs:', error);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchLogs();
    }
  }, [isAuthenticated, fetchLogs]);

  const checkSession = useCallback(async (): Promise<boolean> => {
      try {
        const response = await axios.get(`${API_BASE_URL}/api/user`, {
          timeout: 10000 // Increased timeout for slower resolutions
        });
        
        const data = response.data;
        
        const isActuallyAuthenticated = 
          data && 
          typeof data === 'object' && 
          data.authenticated !== false &&
          data.name && 
          data.name !== 'anonymousUser' && 
          data.principal !== 'anonymousUser' &&
          (data.email || data.id || (data.sub && data.sub !== 'anonymousUser'));

        if (isActuallyAuthenticated) {
          // PHASE 2: CAPABILITY CHECK
          try {
             const capResponse = await fetch(`${API_BASE_URL}/allBooking?limit=1&t=${Date.now()}`, {
               redirect: 'manual',
               credentials: 'include'
             });
             
             if (capResponse.status === 200) {
                setIsAuthenticated(true);
                setIsUnauthorized(false);
                setLoginError(null);
                
                // Update current user from backend data
                if (data) {
                  const authTokens = collectAuthTokens(data);
                  const parsedRole = getRoleFromAuthPayload(data);
                  
                  if ((import.meta as any).env?.DEV) {
                    console.log("[AUTH] Role Decided:", parsedRole, "| Auth Tokens:", Array.from(authTokens));
                  }

                  setCurrentUser({
                    id: data.id || data.sub || 'user',
                    name: data.name || data.email || 'Admin',
                    email: data.email || '',
                    role: parsedRole as any,
                    avatar: ''
                  });
                  // CAPTURE LOGIN EVENT (Once per session) & rotate welcome greeting per login
                  const uid = data.id || data.sub || 'user';
                  const sessionLogKey = `has_logged_login_${uid}`;
                  if (!sessionStorage.getItem(sessionLogKey)) {
                    const newLog = { 
                      id: `login_${Date.now()}`, 
                      timestamp: new Date().toISOString(), 
                      action: 'Login', 
                      user: data.name || data.email || 'Admin', 
                      details: `User logged in to the admin portal via ${data.email ? 'OAuth' : 'Session'}.` 
                    };
                    setLogs(prev => [newLog, ...prev]);
                    sessionStorage.setItem(sessionLogKey, 'true');

                    const countKey = `karuna_login_greeting_count_${uid}`;
                    const nextCount = (parseInt(localStorage.getItem(countKey) || '0', 10) || 0) + 1;
                    localStorage.setItem(countKey, String(nextCount));
                    sessionStorage.setItem('karuna_session_greeting_seed', String(nextCount));
                  }

                  setIsRoleVerified(true);
                  return true;
                }
              } else {
               // Initial auth failure should just drop to the login page, not force unauthorized UI
               setIsAuthenticated(false);
               setIsRoleVerified(false);
               setIsUnauthorized(false);
               setLoginError(null);
               return false;
             }
          } catch (capErr) {
             setIsAuthenticated(false);
             setIsRoleVerified(false);
             return false;
          }
        } else {
          setIsAuthenticated(false);
          setIsRoleVerified(false);
          return false;
        }
      } catch (error: any) {
        setIsAuthenticated(false);
        setIsRoleVerified(false);
        return false;
      } finally {
        setIsAuthLoading(false);
      }
  }, []);

  const handleLogin = useCallback(async () => {
    setIsAuthLoading(true);
    try {
      const sessionVerified = await checkSession();
      if (sessionVerified) {
        setIsUnauthorized(false);
      }
    } catch (err) {
      if ((import.meta as any).env?.DEV) {
        console.warn("[AUTH] Backend session check failed:", err);
      }
      setIsAuthenticated(false);
      setIsRoleVerified(false);
      setLoginError('session_check_failed');
    } finally {
      setIsAuthLoading(false);
    }
  }, [checkSession]);

  const addLog = useCallback(async (action: string, details: string, severity: 'INFO' | 'WARNING' | 'CRITICAL' = 'INFO') => {
    try {
      await axios.post(`${API_BASE_URL}/api/logs`, { action, details, severity });
      fetchLogs();
    } catch (error) {
      console.warn('Audit log failed to sync to server (unsynced):', error);
    }
  }, [fetchLogs]);

  const handleLogout = useCallback(async () => {
    try {
      // Log the logout event before session is destroyed
      await addLog('Logout', `${currentUser.name} logged out from the system`);
      
      // Clear session on backend
      await axios.post(`${API_BASE_URL}/logout`, {}, {
        headers: csrfHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' }) as Record<string, string>
      });
    } catch (err) {
      console.error('Backend logout failed', err);
      // Fallback: try GET if POST is not supported/configured differently
      try {
        await axios.get(`${API_BASE_URL}/logout`);
      } catch (getErr) {
        console.error('Backend logout GET fallback failed', getErr);
      }
    } finally {
      setIsAuthenticated(false);
      setIsRoleVerified(false);
      localStorage.removeItem(DASHBOARD_RELOAD_KEY);
      localStorage.removeItem(GOOGLE_LOGIN_STARTED_KEY);
      sessionStorage.removeItem(`has_logged_login_${currentUser.id || 'user'}`);
      sessionStorage.removeItem('karuna_session_greeting_seed');
      setIsUnauthorized(false);
      setLoginError(null);
      // Force reload to clear any sensitive memory/state and ensure a fresh start
      window.location.href = `${window.location.origin}/login`;
    }
  }, [addLog, currentUser]);



  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hasError = params.has('error');
    const urlError = params.get('error');
    
    if (hasError) {
      // If ?error is present (even if empty), trigger the full Access Restricted UI
      setLoginError(urlError === 'true' || urlError === '' ? 'unauthorized' : urlError);
    }
    
    checkSession();
  }, [checkSession]);

  const location = useLocation();
  const navigate = useNavigate();

  // Sync isUnauthorized state with URL redirects
  useEffect(() => {
    const isAtLogin = location.pathname.startsWith('/login');
    const isAtUnauthorized = location.pathname.startsWith('/unauthorized');
    
    if (isAtLogin && !location.search.includes('error')) {
      // ONLY reset the state if the user manually navigated to /login 
      // AND there is no error parameter in the current URL.
      setIsUnauthorized(false);
      setLoginError(null);
      // Hard reset user role on login page to prevent memory leaks from previous sessions
      setCurrentUser({ id: 'u_1', name: 'Mock User', role: 'View' });
      setIsRoleVerified(false);
    } else if ((loginError === 'unauthorized' || isUnauthorized) && !isAtUnauthorized) {
      navigate('/unauthorized', { replace: true });
    }
  }, [loginError, isUnauthorized, location.pathname, navigate]);

  useEffect(() => {
    if (!isAuthenticated || isAuthLoading || isPostLoginRefreshing) return;

    const isDashboardRoute = location.pathname === '/' || location.pathname === '/dashboard';
    if (!isDashboardRoute) return;

    const reloadKey = `${DASHBOARD_RELOAD_KEY}_${APP_VERSION}_${currentUser.id || 'anon'}`;
    if (sessionStorage.getItem(reloadKey)) return;

    if ((import.meta as any).env?.DEV) {
      console.log("[AUTH] Reloading dashboard once after login.");
    }
    sessionStorage.setItem(reloadKey, 'true');
    setIsPostLoginRefreshing(true);

    setTimeout(() => {
      const refreshUrl = new URL(window.location.href);
      refreshUrl.searchParams.set('dashboardReload', APP_VERSION);
      refreshUrl.searchParams.set('refreshAt', Date.now().toString());
      window.location.replace(refreshUrl.toString());
    }, 100);
  }, [currentUser.id, isAuthLoading, isAuthenticated, isPostLoginRefreshing, location.pathname]);


  // Polling logic for role verification in case of backend propagation delay
  const [authRetryCount, setAuthRetryCount] = useState(0);
  useEffect(() => {
    if (isAuthenticated && !isRoleVerified && authRetryCount < 6) {
      if ((import.meta as any).env?.DEV) {
        console.log(`[AUTH] Polling for role... Attempt ${authRetryCount + 1}`);
      }
      const timer = setTimeout(() => {
        checkSession();
        setAuthRetryCount(prev => prev + 1);
      }, 3000); // Check every 3 seconds for 18 seconds total
      return () => clearTimeout(timer);
    }
  }, [isAuthenticated, isRoleVerified, authRetryCount, checkSession]);

  useEffect(() => {
    let timeout: NodeJS.Timeout;
    const resetTimer = () => {
      clearTimeout(timeout);
      if (isAuthenticated) {

        timeout = setTimeout(() => {
          handleLogout();
        }, 15 * 60 * 1000);
      }
    };

    const events = ['mousedown', 'keydown', 'scroll', 'touchstart', 'mousemove'];
    if (isAuthenticated) {
      events.forEach(event => window.addEventListener(event, resetTimer));
      resetTimer();
    }

    return () => {
      clearTimeout(timeout);
      events.forEach(event => window.removeEventListener(event, resetTimer));
    };
  }, [isAuthenticated, handleLogout]);


  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentPrefill, setPaymentPrefill] = useState<{ amount?: number; method?: PaymentMethod; type?: PaymentType } | null>(null);
  const [isSavingBooking, setIsSavingBooking] = useState(false);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [bookingDetailsInitialTab, setBookingDetailsInitialTab] = useState<'overview' | 'registration'>('overview');

  const isAdmin = isRoleVerified && currentUser.role === 'Administrator';

  useEffect(() => {
     if ((import.meta as any).env?.DEV) {
       console.log("[AUTH] Auth State Updated:", {
         role: currentUser.role, 
         isRoleVerified, 
         isAdmin, 
         isAuthenticated 
       });
     }

     if (isAdmin && isRoleVerified && isAuthenticated) {
       const sessionKey = `has_refreshed_admin_sync_${APP_VERSION}_${currentUser.id || 'anon'}`;
       const dashboardReloadKey = `${DASHBOARD_RELOAD_KEY}_${APP_VERSION}_${currentUser.id || 'anon'}`;
       const googleLoginStarted = sessionStorage.getItem(GOOGLE_LOGIN_STARTED_KEY);
       const hasRefreshed = sessionStorage.getItem(sessionKey);
       const hasReloadedDashboard = sessionStorage.getItem(dashboardReloadKey);
       const shouldRefreshAfterGoogleLogin = Boolean(googleLoginStarted?.startsWith(`${APP_VERSION}:`));

       if (hasReloadedDashboard) {
         sessionStorage.removeItem(GOOGLE_LOGIN_STARTED_KEY);
         return;
       }
       
       if (!hasRefreshed || shouldRefreshAfterGoogleLogin) {
         console.log("[AUTH] Admin permissions verified. Refreshing app shell with current bundle.");
         sessionStorage.setItem(sessionKey, 'true');
         sessionStorage.removeItem(GOOGLE_LOGIN_STARTED_KEY);
         setIsPostLoginRefreshing(true);
         
         setTimeout(() => {
           const refreshUrl = new URL(window.location.href);
           refreshUrl.searchParams.set('appVersion', APP_VERSION);
           window.location.replace(refreshUrl.toString());
         }, 100);
       }
     }
  }, [currentUser.role, isRoleVerified, isAdmin, isAuthenticated, isAuthLoading, currentUser.id]);

  const [editingBookingId, setEditingBookingId] = useState<string | null>(null);
  const [originalAdvanceForEditing, setOriginalAdvanceForEditing] = useState<number>(0);
  const [originalTotalForEditing, setOriginalTotalForEditing] = useState<number>(0);

  const [forecastPage, setForecastPage] = useState(0);
  const [currentBookingPayments, setCurrentBookingPayments] = useState<Payment[]>([]);
  const [isRevenueVisible, setIsRevenueVisible] = useState(false);
  const [dayDetailsDate, setDayDetailsDate] = useState<Date | null>(null);
  const [bookingToDelete, setBookingToDelete] = useState<string | null>(null);
  const [housekeepingTasks, setHousekeepingTasks] = useState<HousekeepingTask[]>([]);
  const [maintenanceTickets, setMaintenanceTickets] = useState<MaintenanceTicket[]>([]);

  useEffect(() => {
    if (isAuthenticated) {
      import('./services/api').then(api => {
        api.fetchMaintenanceTickets().then(setMaintenanceTickets).catch(err => {
          if (err.message !== 'AUTH_EXPIRED') console.error(err);
        });
      });
    }
  }, [isAuthenticated]);
  const handleToggleRevenue = (visible: boolean) => {
    if (visible) {
      if (!isAdmin) {
        alert('Access Denied: You do not have permission to view revenue details.');
        return;
      }
      setIsRevenueVisible(true);
    } else {

      setIsRevenueVisible(false);
    }
  };


  const [bookingFilter, setBookingFilter] = useState<{
    status?: BookingStatus;
    date?: string;
    type?: 'checkin' | 'checkout' | 'pending';
    label?: string;
  } | null>(null);


  const today = formatLocalDate(new Date());

  const [newBookingData, setNewBookingData] = useState<{
    guestName: string;
    guestEmail: string;
    guestPhone: string;
    hotelId: number;
    checkIn: string;
    checkOut: string;
    roomId: string | number;
    advance: number;
    roomRate: number;
    source: BookingSource;
    sources: any[];
    paymentMethod: PaymentMethod;
    notes: string;
    manualTotal?: number | null;
    mealPlan?: string;
    bookingPackage?: string;
    updateRoomTv?: boolean;
    tvWelcomeMessage?: string;
    sendWhatsAppNotification?: boolean;
    additionalCharges: { category: string; amount: number }[];
  }>({
    guestName: '', guestEmail: '', guestPhone: '', hotelId: DEFAULT_HOTEL_ID,
    checkIn: today,
    checkOut: formatLocalDate(new Date(Date.now() + 86400000)),
    roomId: '', advance: 0, roomRate: 0,
    source: BookingSource.DIRECT, sources: [{ source: BookingSource.DIRECT, nightlyRate: 0 }], paymentMethod: PaymentMethod.CASH, notes: '',
    manualTotal: undefined,
    additionalCharges: [
      { category: 'Cleaning Fee', amount: 0 },
      { category: 'Guest Service Fee', amount: 0 },
      { category: 'Occupancy Taxes', amount: 0 }
    ]
  });


  const [isLoadingPayments, setIsLoadingPayments] = useState(false);
  const [paymentsError, setPaymentsError] = useState<string | null>(null);

  const fetchBookingPayments = useCallback(async (bookingId: string) => {
    setIsLoadingPayments(true);
    setPaymentsError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/bookings/${encodeURIComponent(bookingId)}/payments`, {
        redirect: 'manual',
        credentials: 'include'
      });
      
      if (response.type === 'opaqueredirect' || response.status === 0 || response.status === 302 || response.status === 401) {
        setIsAuthenticated(false);
        return;
      }

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.message || `Failed to load payments (${response.status})`);
      }
      const data: Payment[] = await response.json();
      setCurrentBookingPayments(Array.isArray(data) ? data : []);
    } catch (error: any) {
      console.error(`Error fetching payments:`, error);
      setPaymentsError(error?.message || 'Failed to load payment history.');
      setCurrentBookingPayments([]);
    } finally {
      setIsLoadingPayments(false);
    }
  }, []);

  const fetchBookings = useCallback(async () => {
    setIsBookingsLoading(true);
    setBookingsError(null);
    try {
      // Ensure room inventory is loaded from /allRooms before mapping bookings
      let knownRooms = roomsRef.current.length > 0 ? [...roomsRef.current] : await fetchRooms();

      const response = await fetch(`${API_BASE_URL}/allBooking?t=${Date.now()}`, {
        redirect: 'manual',
        credentials: 'include'
      });
      
      if (response.type === 'opaqueredirect' || response.status === 0 || response.status === 302 || response.status === 401) {
        setIsAuthenticated(false);
        setIsUnauthorized(true);
        return;
      }

      if (!response.ok) throw new Error(`Failed: ${response.statusText}`);
      const data: any[] = await response.json();

      let discoveredNewRooms = false;
      const transformedBookings: Booking[] = data.map(b => {
        const roomNumberStr = b.room != null ? String(b.room).trim() : '';
        let room = knownRooms.find(
          r => (roomNumberStr && String(r.number) === roomNumberStr) ||
               (b.roomId != null && r.id === Number(b.roomId))
        );

        if (!room && roomNumberStr) {
          // Dynamically register any backend room not yet in local state so conflict checks never miss it
          const numericId = b.roomId != null && Number.isFinite(Number(b.roomId))
            ? Number(b.roomId)
            : (Number.isFinite(Number(roomNumberStr)) && Number(roomNumberStr) > 0
                ? Number(roomNumberStr)
                : 100000 + knownRooms.length + 1);
          room = {
            id: numericId,
            hotelId: b.hotelId ?? b.hotel?.id ?? DEFAULT_HOTEL_ID,
            number: roomNumberStr,
            type: RoomType.SINGLE,
            pricePerNight: Number(b.nightlyRate) || 3500,
            status: RoomStatus.AVAILABLE,
            amenities: ['WiFi', 'TV'],
          };
          knownRooms = [...knownRooms, room];
          discoveredNewRooms = true;
        }

        const roomId = room ? room.id : 0;

        const bIn = b.checkInDate;
        const bOut = b.checkOutDate;
        const nights = (bIn && bOut) ? Math.max(1, diffDays(bIn, bOut)) : 1;
        
        const sources = (b.bookingSources || []).map((s: any) => {
          const sStart = s.startDate || b.checkInDate;
          const sEnd = s.endDate || b.checkOutDate;
          const sNights = (sStart && sEnd) ? Math.max(1, diffDays(sStart, sEnd)) : 1;
          return { ...s, nightlyRate: s.nightlyRate != null ? s.nightlyRate : ((Number(s.amount) || 0) / sNights) };
        });

        // Calculate a reliable total
        const sourcesSum = sources.reduce((sum: number, s: any) => sum + (Number(s.amount) || 0), 0);
        const fallbackTotal = (b.nightlyRate || 0) * nights;
        const finalTotal = b.totalAmount || sourcesSum || fallbackTotal || b.totalPaid || 0;

        const rawStatus = String(b.status || 'Confirmed').trim().toUpperCase();
        const normalizedStatus: BookingStatus =
          rawStatus === 'CONFIRMED' ? BookingStatus.CONFIRMED :
          rawStatus === 'CHECKED_IN' || rawStatus === 'CHECKED IN' ? BookingStatus.CHECKED_IN :
          rawStatus === 'CHECKED_OUT' || rawStatus === 'CHECKED OUT' || rawStatus === 'COMPLETED' ? BookingStatus.CHECKED_OUT :
          rawStatus === 'CANCELLED' ? BookingStatus.CANCELLED :
          rawStatus === 'NO_SHOW' || rawStatus === 'NO SHOW' ? BookingStatus.NO_SHOW :
          (b.status as BookingStatus);

        return {
          id: b.id, hotelId: b.hotelId ?? b.hotel?.id ?? DEFAULT_HOTEL_ID, roomId: roomId, guestId: b.guestId, guestName: b.guest, guestEmail: b.guestEmail,
          guestPhone: b.contactNumber, guestVip: Boolean(b.guestVip), guestStayCount: b.guestStayCount, checkInDate: normalizeDateString(b.checkInDate),
          checkOutDate: normalizeDateString(b.checkOutDate),
          sources: sources.length > 0 ? sources : [{ source: b.bookingSource as BookingSource, amount: finalTotal, startDate: b.checkInDate, endDate: b.checkOutDate }],
          status: normalizedStatus,
          totalPaid: b.totalPaid || 0, 
          totalAmount: finalTotal,
          advanceAmount: b.advanceAmount || 0,
          pendingBalance: Math.max(0, finalTotal - Math.max((b.totalPaid || 0), (b.advanceAmount || 0))),
          mealPlan: b.mealPlan, bookingPackage: b.bookingPackage,
          additionalCharges: Array.isArray(b.additionalCharges) ? b.additionalCharges : undefined,
          notes: b.internalNotes || b.notes,
          externalId: b.externalId,
        };
      });


      transformedBookings.sort((a, b) => {
        return new Date(b.checkInDate).getTime() - new Date(a.checkInDate).getTime();
      });

      if (discoveredNewRooms) {
        roomsRef.current = knownRooms;
        setRooms(knownRooms);
      }
      setBookings(transformedBookings);
      setLastBookingsFetchedAt(new Date());

      // Map cleanStatus from allBooking response onto rooms & housekeeping
      const cleanStatusMap = new Map<number, string>();
      data.forEach((b: any) => {
        const room = roomsRef.current.find(r => String(r.number) === String(b.room));
        if (room && b.cleanStatus) {
          cleanStatusMap.set(room.id, b.cleanStatus);
        }
      });

      if (cleanStatusMap.size > 0) {
        setRooms(prev => {
          const hasChanged = prev.some(r => {
            const cs = cleanStatusMap.get(r.id);
            return cs && r.cleanStatus !== cs;
          });
          if (!hasChanged) return prev;
          return prev.map(r => {
            const cs = cleanStatusMap.get(r.id);
            return cs ? { ...r, cleanStatus: cs as any } : r;
          });
        });

        setHousekeepingTasks(prev => {
          let hasChanged = false;
          const updated = prev.map(t => {
            const cs = cleanStatusMap.get(t.roomId);
            if (!cs) return t;
            
            const newStatus: HousekeepingStatus = 
              cs === 'DIRTY' ? 'Dirty' : 
              cs === 'CLEAN' ? 'Clean' : 
              cs === 'INSPECTED' ? 'Inspected' : 
              cs === 'MAINTENANCE' ? 'Dirty' : 'Clean';
              
            if (t.status !== newStatus) {
              hasChanged = true;
              const nextPriority: HousekeepingTask['priority'] =
                cs === 'DIRTY' || cs === 'MAINTENANCE' ? 'High' : 'Low';
              return { ...t, status: newStatus, priority: nextPriority };
            }
            return t;
          });

          cleanStatusMap.forEach((cs, roomId) => {
            if (!updated.find(t => t.roomId === roomId)) {
              hasChanged = true;
              const newStatus: HousekeepingStatus = 
                cs === 'DIRTY' ? 'Dirty' : 
                cs === 'CLEAN' ? 'Clean' : 
                cs === 'INSPECTED' ? 'Inspected' : 
                cs === 'MAINTENANCE' ? 'Dirty' : 'Clean';
              updated.push({ 
                id: `hk_api_${roomId}`, 
                roomId, 
                status: newStatus, 
                priority: cs === 'DIRTY' || cs === 'MAINTENANCE' ? 'High' : 'Low' 
              });
            }
          });

          return hasChanged ? updated : prev;
        });
      }
    } catch (error: any) {
      console.error('Error fetching bookings:', error);
      setBookingsError(error?.message || 'Failed to load bookings.');
    } finally {
      setIsBookingsLoading(false);
    }
  }, []); // Only fetchMaintenanceTickets and initial setup depend on this now. roomsRef handles the lookup.

  const stats = useMemo(() => {
    const parseDate = (dateStr: string) => {
      const [y, m, d] = dateStr.split('-').map(Number);
      return new Date(y, m - 1, d);
    };
    const addDays = (date: Date, days: number) => {
      const next = new Date(date);
      next.setDate(next.getDate() + days);
      return next;
    };
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(now); startOfWeek.setDate(now.getDate() - now.getDay()); startOfWeek.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);


    const calculateOccupancy = (startDate: Date, endDate: Date) => {
      if (rooms.length === 0) return 0;
      const totalRoomNights = rooms.length * Math.max(1, (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));

      let occupiedRoomNights = 0;
      bookings.forEach(booking => {
        if (booking.status === BookingStatus.CANCELLED) return;
        const bCheckIn = parseDate(booking.checkInDate);
        const bCheckOut = parseDate(booking.checkOutDate);


        const overlapStart = new Date(Math.max(startDate.getTime(), bCheckIn.getTime()));
        const overlapEnd = new Date(Math.min(endDate.getTime(), bCheckOut.getTime()));

        if (overlapStart < overlapEnd) {
          const nights = (overlapEnd.getTime() - overlapStart.getTime()) / (1000 * 60 * 60 * 24);
          occupiedRoomNights += nights;
        }
      });

      return Math.min(100, Math.round((occupiedRoomNights / totalRoomNights) * 100));
    };

    const endOfDay = new Date(startOfDay); endOfDay.setDate(endOfDay.getDate() + 1);



    const endOfWeek = new Date(startOfWeek); endOfWeek.setDate(endOfWeek.getDate() + 7);
    const endOfWeekToDate = endOfDay;
    const weekElapsedDays = Math.max(1, Math.ceil((endOfWeekToDate.getTime() - startOfWeek.getTime()) / (1000 * 60 * 60 * 24)));
    const startOfPreviousWeekToDate = addDays(startOfWeek, -7);
    const endOfPreviousWeekToDate = addDays(startOfPreviousWeekToDate, weekElapsedDays);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const endOfYear = new Date(now.getFullYear() + 1, 0, 1);
    const currentMonth = now.getMonth();
    const fyStartYear = currentMonth < 3 ? now.getFullYear() - 1 : now.getFullYear();
    const startOfFY = new Date(fyStartYear, 3, 1);
    const endOfFY = new Date(fyStartYear + 1, 3, 1);

    const occupancyToday = calculateOccupancy(startOfDay, endOfDay);
    const occupancyWeek = calculateOccupancy(startOfWeek, endOfWeek);
    const occupancyMonth = calculateOccupancy(startOfMonth, endOfMonth);
    const occupancyYear = calculateOccupancy(startOfYear, endOfYear);


    let occupancyAllTime = 0;
    const validBookings = bookings.filter(b => b.status !== BookingStatus.CANCELLED);
    if (validBookings.length > 0) {

      const dates = validBookings.flatMap(b => [parseDate(b.checkInDate).getTime(), parseDate(b.checkOutDate).getTime()]);
      const minDate = new Date(Math.min(...dates));
      const maxDate = new Date(Math.max(...dates));


      occupancyAllTime = calculateOccupancy(minDate, maxDate);
    }


    const calculateRevenue = (startDate: Date, endDate: Date) => {
      let revenue = 0;
      const validBookings = bookings.filter(b => b.status !== BookingStatus.CANCELLED);

      validBookings.forEach(booking => {
        const bCheckIn = parseDate(booking.checkInDate);
        const bCheckOut = parseDate(booking.checkOutDate);




        let dailyRate = 0;
        const totalNights = Math.max(1, (bCheckOut.getTime() - bCheckIn.getTime()) / (1000 * 60 * 60 * 24));

        if (booking.totalAmount || booking.totalPaid) {
          dailyRate = (booking.totalAmount || booking.totalPaid || 0) / totalNights;
        } else {

          const room = rooms.find(r => r.id === booking.roomId);
          dailyRate = room ? room.pricePerNight : 0;
        }


        const overlapStart = new Date(Math.max(startDate.getTime(), bCheckIn.getTime()));
        const overlapEnd = new Date(Math.min(endDate.getTime(), bCheckOut.getTime()));

        if (overlapStart < overlapEnd) {
          const overlapNights = (overlapEnd.getTime() - overlapStart.getTime()) / (1000 * 60 * 60 * 24);
          revenue += (overlapNights * dailyRate);
        }
      });
      return Math.round(revenue);
    };

    const totalRevenue = bookings.filter(b => b.status !== BookingStatus.CANCELLED).reduce((sum, b) => sum + (b.totalAmount || b.totalPaid || 0), 0);
    const revenueToday = calculateRevenue(startOfDay, endOfDay);
    const revenueWeek = calculateRevenue(startOfWeek, endOfWeek); // Full current week revenue
    const previousWeekToDateRevenue = calculateRevenue(startOfPreviousWeekToDate, endOfPreviousWeekToDate);
    const revenueMonth = calculateRevenue(startOfMonth, endOfMonth);
    const revenueYear = calculateRevenue(startOfYear, endOfYear);
    const revenueFY = calculateRevenue(startOfFY, endOfFY);
    
    // Yearly Growth Multiplier vs Normal Rent
    const roomCount = rooms.length;
    const targetYearly = 12000 * 12 * roomCount;
    const yearlyGrowthMultiplier = targetYearly > 0 ? (revenueYear / targetYearly) : 0;

    const currentWeekDailyAverage = revenueWeek / (weekElapsedDays || 1);
    const weekProjection = currentWeekDailyAverage * 7;
    const previousWeekDailyAverage = previousWeekToDateRevenue / (weekElapsedDays || 1);
    const revenueWeekGrowthRatio = previousWeekToDateRevenue > 0
      ? revenueWeek / previousWeekToDateRevenue
      : revenueWeek > 0 ? 1 : 0;
    const averageRevenueGrowth = previousWeekDailyAverage > 0
      ? Math.round(((currentWeekDailyAverage - previousWeekDailyAverage) / previousWeekDailyAverage) * 100)
      : currentWeekDailyAverage > 0 ? 100 : 0;


    const countCheckIns = (startDate: Date, endDate: Date) => {
      return bookings.filter(b => {
        if (b.status === BookingStatus.CANCELLED) return false;
        const checkIn = parseDate(b.checkInDate);
        return checkIn >= startDate && checkIn < endDate;
      }).length;
    };

    const checkInsToday = countCheckIns(startOfDay, endOfDay);
    const checkInsWeek = countCheckIns(startOfWeek, endOfWeek);
    const checkInsMonth = countCheckIns(startOfMonth, endOfMonth);
    const checkInsYear = countCheckIns(startOfYear, endOfYear);
    const totalCheckIns = bookings.filter(b => b.status !== BookingStatus.CANCELLED).length;

    let allTimeGrowthMultiplier = 0;
    if (validBookings.length > 0) {
      const dates = validBookings.flatMap(b => [parseDate(b.checkInDate).getTime(), parseDate(b.checkOutDate).getTime()]);
      const minDate = new Date(Math.min(...dates));
      const todayDate = new Date();
      const daysSinceStart = Math.max(1, Math.ceil((todayDate.getTime() - minDate.getTime()) / (1000 * 60 * 60 * 24)));
      const targetDaily = (12000 * 12 * rooms.length) / 365;
      const targetTotal = targetDaily * daysSinceStart;
      allTimeGrowthMultiplier = targetTotal > 0 ? (totalRevenue / targetTotal) : 0;
    }

    return {
      occupancyToday, occupancyWeek, occupancyMonth, occupancyYear, occupancyAllTime,
      revenueToday, revenueWeek, revenueMonth, revenueYear, totalRevenue, revenueFY,
      weekElapsedDays, averageRevenueGrowth, revenueWeekGrowthRatio, yearlyGrowthMultiplier, allTimeGrowthMultiplier, weekProjection,
      checkInsToday, checkInsWeek, checkInsMonth, checkInsYear, totalCheckIns
    };
  }, [bookings, rooms, today]);



  const [availabilityForecast, setAvailabilityForecast] = useState<{ date: Date; availableRooms: Room[] }[]>([]);
  const upcomingArrivals = useMemo(() => {
    const todayDate = new Date(); todayDate.setHours(0, 0, 0, 0);
    const limitDate = new Date(todayDate); limitDate.setDate(limitDate.getDate() + 7);
    return bookings.filter(b => {
      const checkIn = new Date(b.checkInDate); checkIn.setHours(0, 0, 0, 0);
      return checkIn >= todayDate && checkIn <= limitDate && b.status !== BookingStatus.CANCELLED && b.status !== BookingStatus.CHECKED_OUT;
    }).sort((a, b) => new Date(a.checkInDate).getTime() - new Date(b.checkInDate).getTime());
  }, [bookings]);

  const upcomingDepartures = useMemo(() => {
    const todayDate = new Date(); todayDate.setHours(0, 0, 0, 0);
    const limitDate = new Date(todayDate); limitDate.setDate(limitDate.getDate() + 7);
    return bookings.filter(b => {
      const checkOut = new Date(b.checkOutDate); checkOut.setHours(0, 0, 0, 0);
      return checkOut >= todayDate && checkOut <= limitDate && b.status !== BookingStatus.CANCELLED && b.status !== BookingStatus.CHECKED_OUT;
    }).sort((a, b) => new Date(a.checkOutDate).getTime() - new Date(b.checkOutDate).getTime());
  }, [bookings]);

  useEffect(() => {
    const fetchForecast = async () => {
      if (isAuthenticated) {
        try {
          const forecast = await getAvailabilityForecast(rooms, bookings, forecastPage, today);
          setAvailabilityForecast(forecast);
        } catch (err: any) {
          if (err.message !== 'AUTH_EXPIRED') console.error(err);
        }
      }
    };
    fetchForecast();
  }, [bookings, rooms, forecastPage, today, isAuthenticated]);


  useEffect(() => {
    if (!isAuthenticated) return;
    fetchRooms().then(() => fetchBookings());
    const interval = setInterval(() => {
      if (!document.hidden) {
        fetchBookings();
      }
    }, 30000); // Regular refresh every 30 seconds while tab is visible
    return () => clearInterval(interval);
  }, [isAuthenticated, fetchRooms, fetchBookings]);


  const handleVoiceCommand = useCallback(async (transcript: string): Promise<string> => {
    try {
      const result = await parseVoiceCommandWithAI(transcript, today);
      
      // --- QUERY INTENT (CONVERSATIONAL ASSISTANT) ---
      if (result.intent === 'QUERY_BOOKING') {
        const qDate = result.data.checkIn; 
        const qName = result.data.guestName;
      
      let matches = bookings.filter(b => b.status !== BookingStatus.CANCELLED);
      
      // If a specific date was successfully parsed, filter for overlap
      if (qDate && qDate !== formatLocalDate(new Date())) { 
          // Note: "today" is the fallback for parseVoiceCommand if no date explicitly set,
          // so if date is different than today, it was explicitly asked for.
          // Wait, 'today' might be explicitly asked too.
        matches = matches.filter(b => b.checkInDate <= qDate && b.checkOutDate > qDate);
      } 
      
      if (qName) {
        matches = matches.filter(b => b.guestName.toLowerCase().includes(qName.toLowerCase()));
      }

      let responseText = '';

      if (result.data.aiResponse) {
        responseText = result.data.aiResponse;
      } else {
        if (matches.length > 0) {
          // STRICT FINANCIAL MASKING: Only construct phrase using Name, Dates, Room.
          const firstMatch = matches[0];
          responseText = `Yes, I found a booking for ${firstMatch.guestName}. They are checking in on ${firstMatch.checkInDate} in room ${firstMatch.roomId}.`;
          if (matches.length > 1) {
              responseText += ` There are also ${matches.length - 1} other matching bookings.`;
          }
        } else {
          responseText = "I'm sorry, I couldn't find any bookings matching that criteria.";
        }
      }
      
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(responseText);

      // Pick the most natural-sounding voice available
      const pickBestVoice = () => {
        const voices = window.speechSynthesis.getVoices();
        const priority = [
          (v: SpeechSynthesisVoice) => /google.*english/i.test(v.name),
          (v: SpeechSynthesisVoice) => /google/i.test(v.name) && v.lang.startsWith('en'),
          (v: SpeechSynthesisVoice) => /microsoft.*(aria|jenny|natasha)/i.test(v.name),
          (v: SpeechSynthesisVoice) => v.lang === 'en-IN',
          (v: SpeechSynthesisVoice) => v.lang === 'en-GB',
          (v: SpeechSynthesisVoice) => v.lang.startsWith('en'),
        ];
        for (const test of priority) {
          const found = voices.find(test);
          if (found) return found;
        }
        return null;
      };

      const applyVoiceAndSpeak = () => {
        const best = pickBestVoice();
        if (best) utterance.voice = best;
        utterance.rate = 0.95;
        utterance.pitch = 1.05;
        utterance.volume = 1;
        utterance.onend = () => {
          window.dispatchEvent(new Event('resume-voice-assistant'));
        };
        window.speechSynthesis.speak(utterance);
      };

      if (window.speechSynthesis.getVoices().length === 0) {
        window.speechSynthesis.onvoiceschanged = () => applyVoiceAndSpeak();
      } else {
        applyVoiceAndSpeak();
      }

      return responseText; 
    }

    // --- CREATE INTENT (NORMAL PRE-FILL MODE) ---
    if (!isAdmin) {
      alert("Access Denied: You have view-only access and cannot create bookings.");
      return "Access Denied: You have view-only access and cannot create bookings.";
    }
    const parsed = result.data;
    const defaultRoom = rooms.find(r => r.status === RoomStatus.AVAILABLE);
    
    setEditingBookingId(null);
    setNewBookingData({
      guestName: parsed.guestName || '', guestEmail: '', guestPhone: '', hotelId: DEFAULT_HOTEL_ID,
      checkIn: parsed.checkIn || today,
      checkOut: parsed.checkOut || formatLocalDate(new Date(Date.now() + 86400000)),
      roomId: defaultRoom?.id || '', advance: 0, roomRate: defaultRoom?.pricePerNight || 0,
      source: parsed.source || BookingSource.DIRECT, 
      sources: [{ source: parsed.source || BookingSource.DIRECT, nightlyRate: defaultRoom?.pricePerNight || 0 }], 
      paymentMethod: PaymentMethod.CASH, 
      notes: parsed.notes || '',
      manualTotal: parsed.manualTotal,
      additionalCharges: [
        { category: 'Cleaning Fee', amount: 0 },
        { category: 'Guest Service Fee', amount: 0 },
        { category: 'Occupancy Taxes', amount: 0 }
      ]
    });
    setIsBookingModalOpen(true);
    
    const successMsg = "Opening new booking form with the details you provided.";
    const utterance = new SpeechSynthesisUtterance(successMsg);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    return successMsg;

    } catch (err) {
      console.error("Gemini failed, falling back to basic parser", err);
      // Fallback
      const result = parseVoiceCommand(transcript);
      // ... basic error handling or same logic could go here but simple alert is safer
      const fallbackMsg = "AI Parser is currently unavailable. Using basic parser.";
      alert(fallbackMsg + " " + result.data.notes);
      return fallbackMsg;
    }
  }, [rooms, today, bookings, isAdmin, setEditingBookingId, setNewBookingData, setIsBookingModalOpen]);

  const handleOpenNewBooking = useCallback((preSelectedDate?: Date, preSelectedRoomId?: number, preSelectedCheckOut?: Date) => {
    if (!isAdmin) {
      alert("Access Denied: View-only access cannot create new bookings.");
      return;
    }
    setEditingBookingId(null);
    setOriginalAdvanceForEditing(0);
    setOriginalTotalForEditing(0);
    const matchedRoom = preSelectedRoomId != null ? rooms.find(r => r.id === preSelectedRoomId) : undefined;
    const defaultRoom = matchedRoom || rooms.find(r => r.status === RoomStatus.AVAILABLE) || rooms[0];
    const checkInDateObj = preSelectedDate ? new Date(preSelectedDate.getFullYear(), preSelectedDate.getMonth(), preSelectedDate.getDate()) : new Date();
    const checkOutDateObj = preSelectedCheckOut || addDays(checkInDateObj, 1);
    setNewBookingData({
      guestName: '', guestEmail: '', guestPhone: '', hotelId: DEFAULT_HOTEL_ID,
      checkIn: preSelectedDate ? formatLocalDate(checkInDateObj) : today,
      checkOut: formatLocalDate(checkOutDateObj),
      roomId: defaultRoom?.id || '', advance: 0, roomRate: defaultRoom?.pricePerNight || 0,
      source: BookingSource.DIRECT, sources: [{ source: BookingSource.DIRECT, nightlyRate: defaultRoom?.pricePerNight || 0 }], paymentMethod: PaymentMethod.CASH, notes: '',
      manualTotal: undefined,
      mealPlan: '', bookingPackage: '',
      additionalCharges: [
        { category: 'Cleaning Fee', amount: 0 },
        { category: 'Guest Service Fee', amount: 0 },
        { category: 'Occupancy Taxes', amount: 0 }
      ]
    });
    setIsBookingModalOpen(true);
  }, [rooms, today, isAdmin, setEditingBookingId, setNewBookingData, setIsBookingModalOpen]);

  const [isViewOnlyMode, setIsViewOnlyMode] = useState(false);

  const handleEditBooking = useCallback(async (booking: Booking, isViewOnly = false) => {
    setEditingBookingId(booking.id);
    setIsViewOnlyMode(!isAdmin ? true : isViewOnly);
    try {
      const response = await fetch(`${API_BASE_URL}/bookings/${encodeURIComponent(booking.id)}`, {
        redirect: 'manual',
        credentials: 'include'
      });
      if (response.type === 'opaqueredirect' || response.status === 0 || response.status === 302 || response.status === 401) {
        setIsAuthenticated(false);
        setIsUnauthorized(true);
        return;
      }
      if (!response.ok) throw new Error(`Failed: ${response.statusText}`);
      const fetchedBookingData = await response.json();
      
      setOriginalAdvanceForEditing(fetchedBookingData.advanceAmount || 0);
      setOriginalTotalForEditing(fetchedBookingData.totalAmount || 0);

      setNewBookingData({
        guestName: fetchedBookingData.fullName || '',
        guestEmail: fetchedBookingData.emailId || '',
        guestPhone: fetchedBookingData.mobileNumber || '',
        hotelId: fetchedBookingData.hotelId ?? fetchedBookingData.hotel?.id ?? DEFAULT_HOTEL_ID,
        checkIn: fetchedBookingData.checkInDate ? normalizeDateString(fetchedBookingData.checkInDate) : '',
        checkOut: fetchedBookingData.checkOutDate ? normalizeDateString(fetchedBookingData.checkOutDate) : '',
        roomId: rooms.find(r => String(r.number).trim() === String(fetchedBookingData.roomNo || '').trim())?.id ?? booking.roomId ?? -1,
        roomRate: fetchedBookingData.nightlyRate || 0,
        advance: fetchedBookingData.advanceAmount || 0,
        source: fetchedBookingData.bookingSource as BookingSource || BookingSource.DIRECT,
        sources: ((fetchedBookingData.bookingSources || booking.sources || [{ source: fetchedBookingData.bookingSource as BookingSource || BookingSource.DIRECT, amount: fetchedBookingData.totalAmount || 0, startDate: fetchedBookingData.checkInDate, endDate: fetchedBookingData.checkOutDate }]) as any[]).map((s: any) => {
          const sStart = s.startDate || fetchedBookingData.checkInDate;
          const sEnd = s.endDate || fetchedBookingData.checkOutDate;
          const sNights = (sStart && sEnd) ? Math.max(1, Math.ceil((new Date(sEnd).getTime() - new Date(sStart).getTime()) / (1000 * 60 * 60 * 24))) : 1;
          let calculatedRate = fetchedBookingData.nightlyRate || 0;
          if (s.nightlyRate != null && s.amount != null && sNights > 0 && Math.abs(Number(s.nightlyRate) * sNights - Number(s.amount)) > 2) {
            calculatedRate = Number(s.amount) / sNights;
          } else if (s.nightlyRate != null) {
            calculatedRate = s.nightlyRate;
          } else if (s.amount != null && s.amount !== fetchedBookingData.totalAmount) {
            calculatedRate = Number(s.amount) / sNights;
          } else if (fetchedBookingData.bookingSources && fetchedBookingData.bookingSources.length === 1 && s.amount === fetchedBookingData.totalAmount && fetchedBookingData.nightlyRate) {
            calculatedRate = fetchedBookingData.nightlyRate;
          } else if (fetchedBookingData.bookingSources == null && s.amount === fetchedBookingData.totalAmount) {
            calculatedRate = fetchedBookingData.nightlyRate || (Number(s.amount) / sNights);
          } else if (s.amount != null) {
            calculatedRate = Number(s.amount) / sNights;
          }
          return { ...s, nightlyRate: calculatedRate };
        }),
        paymentMethod: fetchedBookingData.paymentMethod as PaymentMethod || PaymentMethod.CASH,
        notes: fetchedBookingData.internalNotes || '',
        manualTotal: (() => {
          // Calculate what the total SHOULD be
          const bIn = fetchedBookingData.checkInDate;
          const bOut = fetchedBookingData.checkOutDate;
          const nights = (bIn && bOut) ? Math.max(1, Math.ceil((new Date(bOut).getTime() - new Date(bIn).getTime()) / (1000 * 60 * 60 * 24))) : 1;
          const roomRate = fetchedBookingData.nightlyRate || 0;
          const additionalTotal = (fetchedBookingData.additionalCharges || []).reduce((sum: number, item: any) => sum + (Number(item.amount) || 0), 0);
          
          const sources = fetchedBookingData.bookingSources || [];
          const sourcesSum = sources.length > 0 
            ? sources.reduce((sum: number, s: any) => sum + (Number(s.amount) || 0), 0)
            : (roomRate * nights);
            
          const calculatedTotal = sourcesSum + additionalTotal;
          
          // If the server's total matches our calculation, don't lock it as "manual"
          // This allows the total to update if the user changes the rate or dates.
          return Math.abs(calculatedTotal - (fetchedBookingData.totalAmount || 0)) < 2 ? undefined : fetchedBookingData.totalAmount;
        })(),
        mealPlan: fetchedBookingData.mealPlan || '',
        bookingPackage: fetchedBookingData.bookingPackage || '',
        additionalCharges: fetchedBookingData.additionalCharges || []
      });
      setIsBookingModalOpen(true);
    } catch (error: any) {
      console.error('Error fetching booking for edit:', error.message);
      setEditingBookingId(null);
    }
  }, [isAdmin, setEditingBookingId, setNewBookingData, setIsBookingModalOpen, rooms]);

  const handleSaveBooking = useCallback(async (e: React.FormEvent<HTMLFormElement>, selectedRoom: Room | undefined) => {
    e.preventDefault();
    if (isSavingBooking) return;
    if (!isAdmin) {
      alert("Access Denied: You do not have permission to modify bookings.");
      return;
    }
    const { checkIn, checkOut, guestName, roomRate, advance, paymentMethod, sources, notes, guestEmail, guestPhone, additionalCharges, mealPlan, bookingPackage, hotelId } = newBookingData;
    const room = selectedRoom;
    if (!room) { alert("Selected room not found."); return; }
    if (new Date(checkOut) <= new Date(checkIn)) { alert("Check-out date must be after check-in date."); return; }

    const bookingNights = Math.max(1, Math.ceil((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / (1000 * 60 * 60 * 24)));
    const roomTotal = (roomRate || 0) * bookingNights;
    const additionalTotal = additionalCharges?.reduce((sum, item) => sum + (Number(item.amount) || 0), 0) || 0;

    const formattedSources = sources?.map((s: any) => {
      const srcStart = s.startDate || checkIn;
      const srcEnd = s.endDate || checkOut;
      const srcNights = (srcStart && srcEnd) ? Math.max(1, Math.ceil((new Date(srcEnd).getTime() - new Date(srcStart).getTime()) / (1000 * 60 * 60 * 24))) : bookingNights;
      const amt = s.nightlyRate != null ? (Number(s.nightlyRate) * srcNights) : (Number(s.amount) || 0);
      return { ...s, amount: amt };
    });

    const sourcesSum = formattedSources?.length ? formattedSources.reduce((sum, src) => sum + src.amount, 0) : roomTotal;
    const rawTotal = newBookingData.manualTotal !== undefined && newBookingData.manualTotal !== null ? Number(newBookingData.manualTotal) : (sourcesSum + additionalTotal);
    const bookingTotal = Number.isFinite(rawTotal) && rawTotal >= 0 ? rawTotal : 0;
    const rawAdvance = Number(advance) || 0;
    const safeAdvance = Math.min(Math.max(0, rawAdvance), bookingTotal > 0 ? bookingTotal : Math.max(0, rawAdvance));

    const cleanedPhone = String(guestPhone || '').replace(/[\s-]/g, '');
    const effectiveNightlyRate = Number(roomRate) > 0
      ? Number(roomRate)
      : (bookingNights > 0 && bookingTotal > 0 ? Number((bookingTotal / bookingNights).toFixed(2)) : 1);

    const bookingPayload = {
      fullName: guestName, emailId: guestEmail, mobileNumber: cleanedPhone, hotelId: hotelId ?? DEFAULT_HOTEL_ID, checkInDate: checkIn, checkOutDate: checkOut,
      roomNo: room?.number || '', nightlyRate: effectiveNightlyRate,
      bookingSource: formattedSources?.[0]?.source || newBookingData.source || 'Direct Website',
      bookingSources: formattedSources, advanceAmount: safeAdvance,
      paymentMethod: paymentMethod || PaymentMethod.CASH, internalNotes: notes, totalAmount: bookingTotal, additionalCharges,
      mealPlan, bookingPackage,
      preferredLanguage: (newBookingData as any).preferredLanguage || 'en',
    };

    setIsSavingBooking(true);
    try {
      let response;
      let url = `${API_BASE_URL}/saveBooking`;
      let method = 'POST';
      if (editingBookingId) { url = `${API_BASE_URL}/bookings/${encodeURIComponent(editingBookingId)}`; method = 'PUT'; }

      response = await fetch(url, { 
        method: method, 
        headers: csrfHeaders({ 'Content-Type': 'application/json' }), 
        body: JSON.stringify(bookingPayload),
        redirect: 'manual',
        credentials: 'include'
      });
      if (response.type === 'opaqueredirect' || response.status === 0 || response.status === 302 || response.status === 401) {
        setIsAuthenticated(false);
        setIsUnauthorized(true);
        return;
      }
      if (!response.ok) {
        const rawMsg = await response.text().catch(() => '');
        let serverMsg = rawMsg;
        try {
          const parsed = rawMsg ? JSON.parse(rawMsg) : null;
          if (parsed && typeof parsed === 'object') {
            serverMsg = parsed.message || parsed.error || rawMsg;
          }
        } catch {
          // Plain-text response body
        }
        if (response.status === 409) {
          throw new Error(serverMsg || 'Room already booked for these dates.');
        }
        throw new Error(serverMsg || `Failed to ${editingBookingId ? 'update' : 'save'} booking (HTTP ${response.status}).`);
      }

      addLog(editingBookingId ? 'Update Booking' : 'Create Booking', `${editingBookingId ? 'Updated' : 'Created'} booking for ${guestName}.`);

      if (newBookingData.updateRoomTv !== false && room?.number) {
        try {
          await syncRoomTv({
            roomNumber: room.number,
            hotelId: hotelId ?? DEFAULT_HOTEL_ID,
            welcomeMessage: newBookingData.tvWelcomeMessage,
          });
          addLog('Room TV Sync', `Updated Room ${room.number} TV for ${guestName} (${checkIn} to ${checkOut}).`);
        } catch (tvErr: any) {
          console.warn('Room TV sync skipped/failed:', tvErr?.message || tvErr);
        }
      }
      
      if (!editingBookingId && newBookingData.sendWhatsAppNotification !== false && guestPhone) {
         if (window.confirm(`Are you sure you want to send a WhatsApp booking confirmation to ${guestName}?`)) {
            addLog('WhatsApp Notification', `Sent booking confirmation via WhatsApp to ${guestName} (${guestPhone}).`);
         }
      }

      setIsBookingModalOpen(false); setEditingBookingId(null);
      fetchBookings();
    } catch (error: any) {
      console.error(`Error saving booking:`, error.message);
      alert(`Error saving booking: ${error.message}`);
    } finally {
      setIsSavingBooking(false);
    }
  }, [isAdmin, isSavingBooking, newBookingData, rooms, editingBookingId, addLog, fetchBookings]);

  const handleDeleteBooking = useCallback((bookingId: string) => {
    if (!isAdmin) {
      alert("Access Denied: You do not have permission to delete bookings.");
      return;
    }
    setBookingToDelete(bookingId);
  }, [isAdmin]);

  const confirmDeleteBooking = useCallback(() => {
    if (bookingToDelete) {
      const deletingBooking = bookings.find(b => String(b.id) === String(bookingToDelete));
      const deletingRoom = deletingBooking ? rooms.find(r => String(r.id) === String(deletingBooking.roomId)) : undefined;
      const url = `${API_BASE_URL}/bookings/${encodeURIComponent(bookingToDelete)}`;
      fetch(url, { method: 'DELETE', headers: csrfHeaders(), redirect: 'manual', credentials: 'include' })
        .then(response => { 
          if (response.type === 'opaqueredirect' || response.status === 0 || response.status === 302 || response.status === 401) {
            setIsAuthenticated(false);
            setIsUnauthorized(true);
            return;
          }
          if (!response.ok) throw new Error('Failed'); 
          if (deletingRoom?.number) {
            syncRoomTv({ roomNumber: deletingRoom.number, hotelId: deletingRoom.hotelId ?? DEFAULT_HOTEL_ID }).catch(console.warn);
          }
          fetchBookings(); 
        })
        .catch(error => {
          if (error.message !== 'AUTH_EXPIRED') alert(error.message);
        })
        .finally(() => setBookingToDelete(null));
    }
  }, [bookingToDelete, bookings, rooms, fetchBookings]);

  const handleAddPayment = useCallback(async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (!selectedBooking || isSubmittingPayment) return;
    if (!isAdmin) {
      alert("Access Denied: You do not have permission to add payments.");
      return;
    }
    const formData = new FormData(e.currentTarget);
    const amount = parseFloat(formData.get('amount') as string);
    if (!Number.isFinite(amount) || amount <= 0) {
      alert("Please enter a valid payment amount greater than 0.");
      return;
    }
    const method = formData.get('method') as PaymentMethod;
    const type = formData.get('type') as PaymentType;
    const bookingSource = formData.get('bookingSource') as BookingSource || undefined;

    setIsSubmittingPayment(true);
    try {
      const response = await fetch(`${API_BASE_URL}/bookings/${encodeURIComponent(selectedBooking.id)}/payments`, {
        method: 'POST', headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ bookingId: selectedBooking.id, amount, method, type, bookingSource, date: new Date().toISOString() }),
        redirect: 'manual',
        credentials: 'include'
      });
      if (response.type === 'opaqueredirect' || response.status === 0 || response.status === 302 || response.status === 401) {
        setIsAuthenticated(false);
        setIsUnauthorized(true);
        return;
      }
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.message || `Failed to add payment (${response.status})`);
      }

      await fetchBookingPayments(selectedBooking.id); fetchBookings();
      setIsPaymentModalOpen(false);
    } catch (error: any) { alert(error.message); }
    finally { setIsSubmittingPayment(false); }
  }, [isAdmin, isSubmittingPayment, selectedBooking, fetchBookings, fetchBookingPayments]);

  const bookingsRef = useRef(bookings);
  bookingsRef.current = bookings;

  const updateBookingStatus = useCallback(async (bookingId: string, status: BookingStatus, allowOverride = false) => {
    if (!isAdmin) {
      throw new Error("Access Denied: You do not have permission to update booking statuses.");
    }
    const response = await fetch(`${API_BASE_URL}/bookings/${encodeURIComponent(bookingId)}/status`, {
      method: 'PUT', headers: csrfHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ status, allowOverride }),
      redirect: 'manual',
      credentials: 'include'
    });
    if (response.type === 'opaqueredirect' || response.status === 0 || response.status === 302 || response.status === 401) {
      setIsAuthenticated(false);
      setIsUnauthorized(true);
      throw new Error('Session expired. Please sign in again.');
    }
    if (!response.ok) {
      const errBody = await response.json().catch(() => ({}));
      throw new Error(errBody.message || `Failed to update status (${response.status})`);
    }

    if (status === BookingStatus.CHECKED_OUT) {
      const checkedOutBooking = bookingsRef.current.find(bk => String(bk.id) === String(bookingId));
      if (checkedOutBooking) {
        setHousekeepingTasks(hTasks => {
          const existing = hTasks.find(t => t.roomId === checkedOutBooking.roomId);
          if (existing) return hTasks.map(t => t.roomId === checkedOutBooking.roomId ? { ...t, status: 'Dirty' } : t);
          return [...hTasks, { id: `hk_auto_${Date.now()}`, roomId: checkedOutBooking.roomId, status: 'Dirty', priority: 'High' }];
        });
      }
    }

    fetchBookings();
  }, [isAdmin, fetchBookings]);

  const handleDashboardFilter = useCallback((filter: any) => { setBookingFilter(filter); }, [setBookingFilter]);


  const bookingNights = Math.max(1, Math.ceil((new Date(newBookingData.checkOut).getTime() - new Date(newBookingData.checkIn).getTime()) / (1000 * 60 * 60 * 24)));
  const roomTotal = (newBookingData.roomRate || 0) * bookingNights;
  const additionalTotal = newBookingData.additionalCharges?.reduce((sum, item) => sum + (Number(item.amount) || 0), 0) || 0;
  const sourcesSum = newBookingData.sources?.length ? newBookingData.sources.reduce((sum: number, src: any) => {
    const srcStart = src.startDate || newBookingData.checkIn;
    const srcEnd = src.endDate || newBookingData.checkOut;
    const srcNights = (srcStart && srcEnd) ? Math.max(1, Math.ceil((new Date(srcEnd).getTime() - new Date(srcStart).getTime()) / (1000 * 60 * 60 * 24))) : bookingNights;
    return sum + (src.nightlyRate != null ? (Number(src.nightlyRate) * srcNights) : (Number(src.amount) || 0));
  }, 0) : roomTotal;
  const bookingTotal = newBookingData.manualTotal !== undefined ? newBookingData.manualTotal : (sourcesSum + additionalTotal);

  const editingBooking = editingBookingId ? bookings.find(b => b.id === editingBookingId) : null;
  const totalPaidSoFar = editingBooking?.totalPaid || 0;
  // Use the reliable baseline fetched when the modal opened
  const otherPaymentsTotal = Math.max(0, totalPaidSoFar - originalAdvanceForEditing);
  
  let paidAmount = (Number(newBookingData.advance) || 0) + otherPaymentsTotal;
  let bookingPending = bookingTotal - paidAmount;

  paidAmount = Math.max(0, paidAmount);
  bookingPending = Math.max(0, bookingPending);

  const handleOpenDayDetails = (date: Date) => setDayDetailsDate(date);

  const handleSendReviewRequest = useCallback((b: Booking) => {
    if (window.confirm(`Are you sure you want to send a WhatsApp message for review to ${b.guestName}?`)) {
      addLog('WhatsApp Review Request', `Manually sent checkout review request via WhatsApp to ${b.guestName} (${b.guestPhone || 'No Phone Number'}).`);
      alert(`WhatsApp Review Request sent to ${b.guestName}`);
    }
  }, [addLog]);

  const handleMarkRoomClean = useCallback(async (room: Room) => {
    const api = await import('./services/api');
    await api.updateRoomCleanStatus(room.number, 'CLEAN');
    setRooms(prev => prev.map(r => (r.id === room.id ? { ...r, cleanStatus: 'CLEAN' } : r)));
    setHousekeepingTasks(prev => {
      const exists = prev.find(t => t.roomId === room.id);
      if (exists) return prev.map(t => (t.roomId === room.id ? { ...t, status: 'Clean', lastCleanedAt: new Date().toISOString() } : t));
      return [...prev, { id: `hk_clean_${room.id}`, roomId: room.id, status: 'Clean', priority: 'Normal', lastCleanedAt: new Date().toISOString() }];
    });
  }, []);

  const dashboardProps = {
    isAdmin, currentUser, stats, upcomingArrivals, upcomingDepartures, rooms, availabilityForecast, bookings, housekeepingTasks,
    forecastPage, setForecastPage, handleDashboardFilter, handleEditBooking, handleOpenNewBooking, handleOpenDayDetails,
    today, isRevenueVisible, setIsRevenueVisible: handleToggleRevenue, handleSendReviewRequest,
    onUpdateStatus: updateBookingStatus,
    onOpenRegistration: (booking: Booking) => {
      setBookingDetailsInitialTab('registration');
      setSelectedBooking(booking);
      void fetchBookingPayments(booking.id);
    },
    onAddPayment: async (booking: Booking) => { setBookingDetailsInitialTab('overview'); setSelectedBooking(booking); await fetchBookingPayments(booking.id); setIsPaymentModalOpen(true); },
    onMarkRoomClean: handleMarkRoomClean,
    isLoading: isBookingsLoading,
    error: bookingsError,
    lastFetchedAt: lastBookingsFetchedAt,
    onRefresh: fetchBookings,
  };

  const bookingProps = {
    isAdmin,
    bookings: useMemo(() => {
      if (!bookingFilter) return bookings;
      return bookings.filter(b => {
        if (bookingFilter.status && b.status !== bookingFilter.status) return false;
        if (bookingFilter.type === 'checkin' && bookingFilter.date && b.checkInDate !== bookingFilter.date) return false;
        if (bookingFilter.type === 'pending') {
          if (b.pendingBalance !== undefined) return b.pendingBalance > 0;
          const total = b.totalAmount ?? 0;
          const paid = (b.payments ?? []).reduce((sum, p) => sum + p.amount, 0);
          return (total - paid) > 0;
        }
        return true;
      });
    }, [bookings, bookingFilter]),
    rooms, bookingFilter, setBookingFilter, onOpenNewBooking: handleOpenNewBooking,
    onUpdateStatus: (bookingId: string, status: BookingStatus) => updateBookingStatus(bookingId, status, true),
    onEditBooking: handleEditBooking,
    onAddPayment: async (booking: Booking) => { setSelectedBooking(booking); await fetchBookingPayments(booking.id); setIsPaymentModalOpen(true); },
    onDeleteBooking: handleDeleteBooking
  };

  const calendarProps = {
    isAdmin,
    bookings,
    rooms,
    onEditBooking: handleEditBooking,
    onNewBooking: handleOpenNewBooking,
    onUpdateStatus: updateBookingStatus,
    onOpenRegistration: (booking: Booking) => {
      setBookingDetailsInitialTab('registration');
      setSelectedBooking(booking);
      void fetchBookingPayments(booking.id);
    },
    onAddPayment: async (booking: Booking) => { setBookingDetailsInitialTab('overview'); setSelectedBooking(booking); await fetchBookingPayments(booking.id); setIsPaymentModalOpen(true); },
    isRevenueVisible,
    isLoading: isBookingsLoading,
    error: bookingsError,
    lastFetchedAt: lastBookingsFetchedAt,
    onRefresh: fetchBookings,
  };

  const isVerifying = isAuthenticated && !isRoleVerified && authRetryCount < 6;
  const showLoading = (isAuthLoading && !isAuthenticated) || isPostLoginRefreshing;
  const renderAdminRoute = (element: React.ReactElement) => {
    if (isVerifying) return <PermissionSyncMessage />;
    return isAdmin ? element : <Navigate to="/unauthorized" replace />;
  };

  if (window.location.pathname.startsWith('/tv')) {
    return <TvDisplayPage />;
  }

  if (showLoading && window.location.pathname !== '/login') {
    return (
      <div className="fixed inset-0 bg-white flex flex-col items-center justify-center z-[10000]">
        <div className="w-16 h-16 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin mb-6 shadow-xl"></div>
        <div className="flex flex-col items-center gap-2 text-center px-6">
           <h2 className="text-2xl font-bold text-slate-900 tracking-tight" style={{ fontFamily: '"Playfair Display", serif' }}>KARUNA VILLA</h2>
           <div className="flex items-center gap-2 text-blue-500 text-sm">
             <div className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce"></div>
             <p className="font-semibold tracking-wide uppercase text-[10px]">Synchronizing Permissions...</p>
           </div>
        </div>
        <div className="absolute bottom-10 text-[10px] text-slate-300 uppercase tracking-widest font-semibold">Anurak Labs Security</div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <LanguageProvider>
      <>
        <Routes>
        <Route path="/tv" element={<TvDisplayPage />} />
        <Route path="/login" element={!isAuthenticated ? <LoginPage onLogin={handleLogin} isUnauthorized={isUnauthorized || loginError === 'unauthorized'} errorCode={loginError} /> : <Navigate to="/" replace />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          <Route path="/" element={isAuthenticated ? <DashboardLayout onLogout={handleLogout} onDashboardClick={fetchBookings} onVoiceBooking={handleVoiceCommand} rooms={rooms} currentUser={currentUser} isAdmin={isAdmin} isVerifying={isVerifying} logs={logs} /> : <Navigate to="/login" replace />}>
            <Route index element={<DashboardPage dashboardProps={dashboardProps} />} />
            <Route path="bookings" element={renderAdminRoute(<BookingsPage bookingProps={bookingProps} />)} />
            <Route path="calendar" element={<CalendarPage calendarProps={calendarProps} />} />
            <Route path="rooms" element={<RoomsPage rooms={rooms} setRooms={setRooms} bookings={bookings} housekeepingTasks={housekeepingTasks} setHousekeepingTasks={setHousekeepingTasks} maintenanceTickets={maintenanceTickets} setMaintenanceTickets={setMaintenanceTickets} />} />
            <Route
              path="guests"
              element={
                <GuestsPage
                  isAdmin={isAdmin}
                  onGuestDeleted={fetchBookings}
                  onNewBookingForGuest={(guest) => {
                    handleOpenNewBooking();
                    setNewBookingData((prev) => ({
                      ...prev,
                      guestName: guest.fullName || '',
                      guestPhone: guest.mobile || '',
                      guestEmail: guest.email || '',
                    }));
                  }}
                />
              }
            />
            <Route path="dining" element={<FoodPage rooms={rooms} bookings={bookings} isAdmin={isAdmin} onOrderDelivered={fetchBookings} />} />
            <Route path="marketing" element={renderAdminRoute(<MarketingPage />)} />
            <Route path="house-rules" element={renderAdminRoute(<HouseRulesPage />)} />
            <Route path="finance" element={renderAdminRoute(<FinancePage rooms={rooms} />)} />
            <Route path="logs" element={renderAdminRoute(<LogsPage logs={logs} />)} />
            <Route path="compliance" element={renderAdminRoute(<GuestRegisterPage />)} />
            <Route path="channels" element={<ChannelManagerPage rooms={rooms} bookings={bookings} onRefreshBookings={fetchBookings} />} />
          </Route>
          { }
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        <NewBookingModal
          isOpen={isBookingModalOpen}
          onClose={() => { setIsBookingModalOpen(false); setIsViewOnlyMode(false); }}
          editingBookingId={editingBookingId}
          newBookingData={newBookingData}
          setNewBookingData={setNewBookingData}
          handleSaveBooking={(e, r) => handleSaveBooking(e, r)}
          rooms={rooms}
          bookings={bookings}
          bookingNights={bookingNights}
          bookingTotal={bookingTotal}
          paidAmount={paidAmount}
          bookingPending={bookingPending}
          readOnly={isViewOnlyMode}
          isSubmitting={isSavingBooking}
        />

        {selectedBooking && (
          <BookingDetailsModal
            isOpen={!!selectedBooking}
            onClose={() => { setSelectedBooking(null); setBookingDetailsInitialTab('overview'); }}
            booking={selectedBooking}
            initialTab={bookingDetailsInitialTab}
            payments={currentBookingPayments}
            isLoadingPayments={isLoadingPayments}
            paymentsError={paymentsError}
            onLoadPayments={() => fetchBookingPayments(selectedBooking.id)}
            onAddPayment={(prefill) => {
              setPaymentPrefill(prefill || null);
              setIsPaymentModalOpen(true);
            }}
            onUpdateStatus={isAdmin ? async (status) => {
              await updateBookingStatus(selectedBooking.id, status);
              setSelectedBooking(prev => prev ? { ...prev, status } : null);
            } : undefined}
            onSendReviewRequest={(b) => {
              addLog('WhatsApp Review Request', `Manually sent checkout review request via WhatsApp to ${b.guestName} (${b.guestPhone || 'No Phone Number'}).`);
              alert(`WhatsApp Review Request sent to ${b.guestName}`);
            }}
          />
        )}

        <PaymentModal
          isOpen={isPaymentModalOpen}
          onClose={() => {
            setIsPaymentModalOpen(false);
            setPaymentPrefill(null);
          }}
          selectedBooking={selectedBooking}
          handleAddPayment={handleAddPayment}
          payments={currentBookingPayments}
          isSubmitting={isSubmittingPayment}
          prefill={paymentPrefill}
        />

        <DayDetailsModal
          isOpen={!!dayDetailsDate}
          onClose={() => setDayDetailsDate(null)}
          date={dayDetailsDate}
          rooms={rooms}
          bookings={bookings}
          onEditBooking={handleEditBooking}
          onNewBooking={(date, roomId) => {
            handleOpenNewBooking(date);
            if (roomId) setNewBookingData((prev: any) => ({ ...prev, roomId }));
          }}
        />

        <DeleteConfirmationModal
          isOpen={!!bookingToDelete}
          onClose={() => setBookingToDelete(null)}
          onConfirm={confirmDeleteBooking}
          bookingId={bookingToDelete}
        />
      </>
    </LanguageProvider>
    </MotionConfig>
  );
}
