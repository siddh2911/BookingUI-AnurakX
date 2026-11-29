import React, { useState, useRef, useEffect } from 'react';
import { Menu, X, Bell, Search, Sun, Moon, AlertTriangle, LayoutDashboard, Calendar, CalendarDays, BedDouble } from 'lucide-react';
import { Outlet, Link, NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import Sidebar from './Sidebar';
import VoiceAssistantDrawer from './VoiceAssistantDrawer';
import { User, Room, AuditLog } from '../types';
import { MOCK_USER } from '../constants';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../hooks/useTheme';

interface DashboardLayoutProps {
    onLogout: () => void;
    onDashboardClick?: () => void;
    onVoiceBooking?: (transcript: string) => Promise<string | undefined>;
    rooms?: Room[];
    currentUser: User;
    isAdmin?: boolean;
    isVerifying?: boolean;
    logs?: AuditLog[];
}

interface Message {
  id: string;
  type: 'user' | 'ai';
  text: string;
  action?: { label: string; onClick: () => void };
}

export default function DashboardLayout({ onLogout, onDashboardClick, onVoiceBooking, rooms, currentUser, isAdmin = false, isVerifying, logs }: DashboardLayoutProps) {
    const location = useLocation();
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [isListening, setIsListening] = useState(false);
    const [isThinking, setIsThinking] = useState(false);
    const [isAssistantOpen, setIsAssistantOpen] = useState(false);
    const [isNotificationOpen, setIsNotificationOpen] = useState(false);
    const notificationRef = useRef<HTMLDivElement>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [liveTranscript, setLiveTranscript] = useState('');
    const recognitionRef = useRef<any>(null);
    const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
    const { language, setLanguage, t } = useLanguage();
    const { theme, toggleTheme } = useTheme();

    const resetSilenceTimer = () => {
        console.log("[DEBUG] resetSilenceTimer called");
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => {
            if (recognitionRef.current) {
                console.log("Silence detected (2s). Stopping...");
                recognitionRef.current.stop();
            }
        }, 2000);
    };

    const handleQuickQuery = async (query: string) => {
        setIsAssistantOpen(true);
        setMessages(prev => [...prev, { id: Date.now().toString(), type: 'user', text: query }]);
        if (onVoiceBooking) {
            setIsThinking(true);
            try {
                const response = await onVoiceBooking(query);
                if (response) {
                    setMessages(prev => [...prev, { id: Date.now().toString() + 'ai', type: 'ai', text: response }]);
                }
            } finally {
                setIsThinking(false);
            }
        }
    };

    const toggleListening = () => {
        if (isListening && recognitionRef.current) {
            recognitionRef.current.stop();
            return; // onend handles the submission
        }

        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert("Voice booking is currently only supported in Chrome or Edge browsers.");
            return;
        }

        const recognition = new SpeechRecognition();
        recognitionRef.current = recognition;
        
        recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
        recognition.continuous = false; // Auto-stop when user stops speaking
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        let finalSentence = '';

        recognition.onstart = () => {
            setIsListening(true);
            setLiveTranscript('');
            resetSilenceTimer();
        };

        recognition.onresult = (event: any) => {
            resetSilenceTimer();
            let interimTranscript = '';
            for (let i = event.resultIndex; i < event.results.length; ++i) {
                if (event.results[i].isFinal) {
                    finalSentence += event.results[i][0].transcript;
                } else {
                    interimTranscript += event.results[i][0].transcript;
                }
            }
            setLiveTranscript(finalSentence + interimTranscript);
        };

        recognition.onerror = (event: any) => {
            if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
            console.error("Speech recognition error", event.error);
            setIsListening(false);
            setLiveTranscript('');
            recognitionRef.current = null;
        };

        recognition.onend = async () => {
            if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
            setIsListening(false);
            const textToProcess = finalSentence || liveTranscript;
            
            if (textToProcess.trim().length > 0) {
                console.log("Recorded Voice (Final):", textToProcess);
                setMessages(prev => [...prev, { id: Date.now().toString(), type: 'user', text: textToProcess }]);
                
                if (onVoiceBooking) {
                    setIsThinking(true);
                    try {
                        const response = await onVoiceBooking(textToProcess);
                        if (response) {
                            setMessages(prev => [...prev, { id: Date.now().toString() + 'ai', type: 'ai', text: response }]);
                        }
                    } catch (err) {
                        setMessages(prev => [...prev, { id: Date.now().toString() + 'ai', type: 'ai', text: "Sorry, I encountered an error." }]);
                    } finally {
                        setIsThinking(false);
                    }
                }
            }
            setLiveTranscript('');
            recognitionRef.current = null;
        };

        recognition.start();
    };

    // Listen for custom event to resume listening


    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (notificationRef.current && !notificationRef.current.contains(event.target as Node)) {
                setIsNotificationOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const formatNotificationTime = (timestamp: string) => {
        const date = new Date(timestamp);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMins = Math.round(diffMs / 60000);
        if (diffMins < 60) return `${diffMins}m ago`;
        const diffHrs = Math.round(diffMins / 60);
        if (diffHrs < 24) return `${diffHrs}h ago`;
        return `${Math.round(diffHrs / 24)}d ago`;
    };

    return (
        <div className={`flex h-screen font-sans relative overflow-hidden transition-colors duration-300 ${theme === 'night' ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'}`}>
            {/* Environmental Background */}
            <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
                <div className={`absolute -top-[10%] -right-[10%] w-[80vw] h-[80vw] rounded-full blur-[120px] transition-all duration-3000 ease-in-out ${theme === 'day' ? 'bg-orange-100/30 opacity-100 shadow-[0_0_100px_rgba(251,146,60,0.1)]' : 'bg-violet-500/8 opacity-60 translate-y-20'}`} />
                <div className={`absolute top-[30%] -left-[10%] w-[60vw] h-[60vw] rounded-full blur-[100px] transition-all duration-3000 ease-in-out ${theme === 'day' ? 'bg-blue-100/20 opacity-100 shadow-[0_0_100px_rgba(59,130,246,0.05)]' : 'bg-blue-500/6 opacity-50 -translate-y-10'}`} />
                <div className={`absolute -bottom-[10%] right-[20%] w-[40vw] h-[40vw] rounded-full blur-[90px] transition-all duration-3000 ease-in-out ${theme === 'day' ? 'bg-purple-50/30 opacity-80' : 'bg-emerald-500/5 opacity-40'}`} />
            </div>

            { }
            {isSidebarOpen && (
                <div
                    className="fixed inset-0 bg-black/50 backdrop-blur-sm z-20 md:hidden transition-opacity"
                    onClick={() => setIsSidebarOpen(false)}
                />
            )}

            <Sidebar
                currentUser={currentUser}
                isSidebarOpen={isSidebarOpen}
                setIsSidebarOpen={setIsSidebarOpen}
                onLogout={onLogout}
                onDashboardClick={onDashboardClick}
                isAdmin={isAdmin}
                isVerifying={isVerifying}
            />

            <div className={`flex-1 flex flex-col h-screen overflow-hidden relative z-10 transition-colors duration-300 ${theme === 'night' ? 'bg-slate-950/20 backdrop-blur-3xl' : 'bg-white/40 backdrop-blur-3xl'}`}>
                { }
                {/* Mobile Luxury Top Bar */}
                <div className={`md:hidden flex items-center justify-between px-4 py-3 shadow-md z-20 border-b border-[#D4AF37]/30 ${theme === 'night' ? 'bg-slate-950 text-white' : 'bg-[#0f172a] text-white'}`}>
                    <Link to="/" onClick={onDashboardClick} className="flex flex-col items-start min-w-0">
                        <span className="font-semibold text-base text-white tracking-[0.2em] leading-none" style={{ fontFamily: '"Playfair Display", serif' }}>KARUNA VILLA</span>
                        <span className="text-[9px] uppercase tracking-[0.26em] font-semibold mt-1" style={{ color: '#D4AF37' }}>Varanasi · ERP</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={toggleTheme}
                            aria-label={theme === 'day' ? 'Switch to Night Mode' : 'Switch to Day Mode'}
                            className="w-10 h-10 rounded-full border border-[#D4AF37]/30 text-slate-200 hover:border-[#D4AF37] hover:text-[#D4AF37] flex items-center justify-center transition-colors"
                            title={theme === 'day' ? 'Switch to Night Mode' : 'Switch to Day Mode'}
                        >
                            {theme === 'day' ? <Moon size={16} /> : <Sun size={16} />}
                        </button>
                        <button
                            type="button"
                            onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
                            aria-label="Switch language"
                            className="w-10 h-10 rounded-full border border-[#D4AF37]/30 text-slate-200 hover:border-[#D4AF37] hover:text-[#D4AF37] flex items-center justify-center text-xs font-bold transition-colors"
                        >
                            {language === 'en' ? 'HI' : 'EN'}
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                            aria-label={isSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
                            className="w-10 h-10 rounded-full border border-[#D4AF37]/30 text-white hover:border-[#D4AF37] hover:text-[#D4AF37] flex items-center justify-center transition-colors"
                        >
                            {isSidebarOpen ? <X size={20} /> : <Menu size={20} />}
                        </button>
                    </div>
                </div>

                { }
                <header className={`hidden md:flex items-center justify-between h-20 px-8 backdrop-blur-2xl border-b z-10 transition-colors duration-300 ${theme === 'night' ? 'bg-slate-950/80 border-slate-800' : 'bg-white/40 border-white/20'}`}>
                    <div className={`flex items-center gap-3 ml-12 backdrop-blur-md border px-4 py-2.5 rounded-full w-96 shadow-sm transition-all duration-300 ${theme === 'night' ? 'bg-slate-900 border-slate-800 text-slate-300 focus-within:border-blue-500/50' : 'bg-white/50 border-slate-200 text-slate-500 focus-within:ring-2 focus-within:ring-blue-500/30 focus-within:bg-white/70 focus-within:border-blue-400/50'}`}>
                        <Search size={18} className={theme === 'night' ? 'text-slate-500' : 'text-slate-400'} />
                        <input
                            type="text"
                            placeholder={t('searchPlaceholder')}
                            className={`bg-transparent border-none outline-none text-sm w-full font-medium ${theme === 'night' ? 'text-slate-200 placeholder:text-slate-600' : 'text-slate-900 placeholder:text-slate-400'}`}
                        />
                    </div>
                    <div className="flex items-center gap-4">
                        <button

                            onClick={toggleTheme}
                            className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${theme === 'night' ? 'border-slate-800 text-slate-400 hover:bg-slate-900 hover:text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-100'}`}
                            title={theme === 'day' ? 'Switch to Night Mode' : 'Switch to Day Mode'}
                        >
                            {theme === 'day' ? <Moon size={18} /> : <Sun size={18} />}
                        </button>
                        <button
                            onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
                            className={`w-10 h-10 rounded-full border flex items-center justify-center text-sm font-bold transition-colors ${theme === 'night' ? 'border-slate-800 text-slate-400 hover:bg-slate-900 hover:text-white' : 'border-slate-200 text-slate-700 hover:bg-slate-100'}`}
                        >
                            {language === 'en' ? 'HI' : 'EN'}
                        </button>
                        
                        {/* Notification Dropdown Container */}
                        <div className="relative" ref={notificationRef}>
                            <button 
                                onClick={() => setIsNotificationOpen(!isNotificationOpen)}
                                className={`p-2 relative transition ${theme === 'night' ? 'text-slate-500 hover:text-blue-400' : 'text-slate-400 hover:text-blue-500'} ${isNotificationOpen ? (theme === 'night' ? 'text-blue-400' : 'text-blue-500') : ''}`}
                            >
                                <Bell size={20} />
                                {logs && logs.length > 0 && (
                                    <span className={`absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border-2 ${theme === 'night' ? 'border-slate-950' : 'border-white'}`}></span>
                                )}
                            </button>

                            {/* Notification Dropdown Panel */}
                            {isNotificationOpen && (
                                <div className={`absolute right-0 mt-3 w-80 rounded-2xl shadow-2xl border overflow-hidden z-50 transform origin-top-right transition-all animate-in slide-in-from-top-2 fade-in duration-200 ${theme === 'night' ? 'bg-slate-900 border-slate-800' : 'bg-white/95 backdrop-blur-3xl border-slate-200'}`}>
                                    <div className={`p-4 border-b flex items-center justify-between ${theme === 'night' ? 'border-slate-800' : 'border-slate-100'}`}>
                                        <h3 className={`font-bold text-sm tracking-wide ${theme === 'night' ? 'text-white' : 'text-slate-900'}`}>Recent Activity</h3>
                                        {logs && logs.length > 0 && (
                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${theme === 'night' ? 'bg-slate-800 text-slate-400 border border-slate-700' : 'bg-slate-100 text-slate-500'}`}>{logs.length}</span>
                                        )}
                                    </div>
                                    <div className="max-h-80 overflow-y-auto">
                                        {logs && logs.length > 0 ? (
                                            logs.slice(0, 5).map(log => (
                                                <div key={log.id} className={`p-4 border-b last:border-0 transition-colors ${theme === 'night' ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-100 hover:bg-slate-50'}`}>
                                                    <div className="flex justify-between items-start mb-1">
                                                        <span className={`text-xs font-semibold capitalize ${theme === 'night' ? 'text-blue-400' : 'text-blue-600'}`}>{log.action.replace(/_/g, ' ').toLowerCase()}</span>
                                                        <span className={`text-[10px] ${theme === 'night' ? 'text-slate-500' : 'text-slate-400'}`}>{formatNotificationTime(log.timestamp)}</span>
                                                    </div>
                                                    <p className={`text-sm ${theme === 'night' ? 'text-slate-300' : 'text-slate-700'}`}>{log.details}</p>
                                                    <p className={`text-[10px] mt-1.5 font-medium ${theme === 'night' ? 'text-slate-600' : 'text-slate-400'}`}>By: {log.user || 'System'}</p>
                                                </div>
                                            ))
                                        ) : (
                                            <div className={`p-8 text-center text-sm ${theme === 'night' ? 'text-slate-600' : 'text-slate-400'}`}>
                                                No recent activity.
                                            </div>
                                        )}
                                    </div>
                                    {logs && logs.length > 0 && (
                                        <div className={`p-3 text-center border-t ${theme === 'night' ? 'border-slate-800 bg-slate-950/50' : 'border-slate-100 bg-slate-50'}`}>
                                            <Link 
                                                to="/logs" 
                                                className="text-xs font-semibold text-blue-500 hover:text-blue-400"
                                                onClick={() => setIsNotificationOpen(false)}
                                            >
                                                View All Logs
                                            </Link>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                <VoiceAssistantDrawer
                    isListening={isListening}
                    isThinking={isThinking}
                    isOpen={isAssistantOpen}
                    setIsOpen={setIsAssistantOpen}
                    onToggleListening={toggleListening}
                    messages={messages}
                    onQuickQuery={handleQuickQuery}
                    theme={theme}
                    liveTranscript={liveTranscript}
                />



                {rooms && rooms.filter(r => r.cleanStatus === 'DIRTY').length > 0 && (
                    <div className={`backdrop-blur-md border px-3 py-2 text-xs md:text-sm font-semibold flex items-center justify-center gap-2 z-20 shadow-sm mx-3 mt-2 md:mx-8 md:mt-4 rounded-xl text-center ${theme === 'night' ? 'bg-red-500/20 border-red-500/30 text-red-300' : 'bg-red-50/90 border-red-200 text-red-700'}`}>
                        <AlertTriangle size={16} className="text-red-500 shrink-0" />
                        <span className="line-clamp-2">Room {rooms.filter(r => r.cleanStatus === 'DIRTY').map(r => r.number).join(', ')} needs housekeeping</span>
                    </div>
                )}

                <main className="flex-1 overflow-y-auto px-3 py-4 pb-24 md:p-8 md:pb-8 relative scroll-smooth">
                    <motion.div
                        key={location.pathname}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22, ease: 'easeOut' }}
                    >
                        <Outlet />
                    </motion.div>
                </main>

                {/* Mobile Bottom Navigation Bar */}
                <nav
                    aria-label="Mobile quick navigation"
                    className={`md:hidden fixed bottom-0 inset-x-0 z-20 border-t backdrop-blur-2xl px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-5 gap-1 ${
                        theme === 'night'
                            ? 'bg-slate-950/95 border-[#D4AF37]/25 text-slate-400'
                            : 'bg-white/95 border-[#D4AF37]/25 text-slate-500 shadow-[0_-4px_24px_-8px_rgba(15,23,42,0.1)]'
                    }`}
                >
                    {[
                        { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
                        { to: '/calendar', label: 'Calendar', icon: Calendar, end: false },
                        ...(isAdmin ? [{ to: '/bookings', label: 'Bookings', icon: CalendarDays, end: false }] : []),
                        { to: '/rooms', label: 'Rooms', icon: BedDouble, end: false },
                    ].map((item) => {
                        const Icon = item.icon;
                        return (
                            <NavLink
                                key={item.to}
                                to={item.to}
                                end={item.end}
                                onClick={item.to === '/' ? onDashboardClick : undefined}
                                className={({ isActive }) =>
                                    `flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-semibold transition-colors min-h-[44px] ${
                                        isActive
                                            ? theme === 'night'
                                                ? 'text-[#D4AF37] bg-[#D4AF37]/10'
                                                : 'text-[#0f172a] bg-[#D4AF37]/15'
                                            : ''
                                    }`
                                }
                            >
                                <Icon size={18} />
                                <span className="mt-0.5 truncate">{item.label}</span>
                            </NavLink>
                        );
                    })}
                    <button
                        type="button"
                        onClick={() => setIsSidebarOpen(true)}
                        className="flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-semibold min-h-[44px]"
                    >
                        <Menu size={18} />
                        <span className="mt-0.5">More</span>
                    </button>
                </nav>
            </div>
        </div>
    );
}
