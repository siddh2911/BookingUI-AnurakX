import React, { useState } from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  BedDouble,
  Users,
  CreditCard,
  Calendar,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Utensils,
  Globe,
  Sparkles,
  Lock,
  BookOpen,
  Shield,
  X,
} from 'lucide-react';
import { NavLink, Link } from 'react-router-dom';
import { User } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../hooks/useTheme';

interface SidebarProps {
  currentUser: User;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (isOpen: boolean) => void;
  onLogout: () => void;
  onDashboardClick?: () => void;
  isAdmin?: boolean;
  isVerifying?: boolean;
}

interface NavItem {
  to: string;
  icon: React.ReactNode;
  label: string;
  exact?: boolean;
  restricted?: boolean;
}

const Sidebar: React.FC<SidebarProps> = ({
  currentUser,
  isSidebarOpen,
  setIsSidebarOpen,
  onLogout,
  onDashboardClick,
  isAdmin = false,
  isVerifying,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const { t } = useLanguage();
  const { theme } = useTheme();
  const night = theme === 'night';

  const sections: Array<{ title: string; items: NavItem[] }> = [
    {
      title: 'Operations',
      items: [
        { to: '/', icon: <LayoutDashboard size={18} />, label: t('dashboard'), exact: true },
        { to: '/calendar', icon: <Calendar size={18} />, label: t('calendar') },
        { to: '/bookings', icon: <CalendarDays size={18} />, label: t('bookings'), restricted: true },
        { to: '/guests', icon: <Users size={18} />, label: t('guests') },
        { to: '/compliance', icon: <Shield size={18} />, label: 'Guest Register', restricted: true },
      ],
    },
    {
      title: 'Property',
      items: [
        { to: '/rooms', icon: <BedDouble size={18} />, label: t('rooms') },
        { to: '/dining', icon: <Utensils size={18} />, label: t('dining') },
        { to: '/house-rules', icon: <BookOpen size={18} />, label: 'House Rules', restricted: true },
      ],
    },
    {
      title: 'Growth & Finance',
      items: [
        { to: '/finance', icon: <CreditCard size={18} />, label: t('finance'), restricted: true },
        { to: '/channels', icon: <Globe size={18} />, label: 'Channels' },
        { to: '/marketing', icon: <Sparkles size={18} />, label: 'Marketing Assistant', restricted: true },
      ],
    },
  ];

  const handleNavClick = (to: string) => {
    if (to === '/') onDashboardClick?.();
    if (window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
  };

  return (
    <aside
      aria-label="Primary navigation"
      className={`
        fixed inset-y-0 left-0 z-40 w-[272px] max-w-[85vw] flex flex-col backdrop-blur-2xl border-r transition-all duration-300 ease-in-out
        ${night
          ? 'bg-slate-950/95 border-[#D4AF37]/20 text-slate-100 shadow-[4px_0_36px_-8px_rgba(0,0,0,0.6)]'
          : 'bg-white/95 border-[#D4AF37]/25 text-[#0f172a] shadow-[4px_0_32px_-12px_rgba(15,23,42,0.08)]'
        }
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        md:relative md:translate-x-0
        ${collapsed ? 'md:w-20' : 'md:w-64'}
      `}
      style={{ fontFamily: '"Inter", sans-serif' }}
    >
      {/* Signature Gold Top Accent Hairline */}
      <div
        className="h-[2px] w-full shrink-0"
        style={{ background: 'linear-gradient(90deg, transparent, #D4AF37, transparent)' }}
      />

      {/* Brand Header */}
      <div
        className={`h-24 flex flex-col justify-center px-4 border-b relative shrink-0 ${
          night ? 'border-slate-800/80' : 'border-slate-200/70'
        }`}
      >
        {!collapsed ? (
          <div className="flex items-center justify-center w-full px-2">
            <Link
              to="/"
              onClick={() => handleNavClick('/')}
              className="flex flex-col items-center hover:opacity-90 transition-opacity gap-1.5"
            >
              <span
                className={`text-xl font-semibold tracking-[0.22em] leading-none text-center ${
                  night ? 'text-white' : 'text-[#0f172a]'
                }`}
                style={{ fontFamily: '"Playfair Display", serif' }}
              >
                KARUNA VILLA
              </span>
              <div
                className="w-12 h-[1px]"
                style={{ background: 'linear-gradient(90deg, transparent, #D4AF37, transparent)' }}
              />
              <span
                className="text-[10px] uppercase tracking-[0.28em] font-semibold"
                style={{ color: night ? '#D4AF37' : '#B5952F' }}
              >
                Varanasi · ERP
              </span>
            </Link>
          </div>
        ) : (
          <div className="flex items-center justify-center w-full h-full">
            <Link
              to="/"
              onClick={() => handleNavClick('/')}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center text-base font-semibold tracking-wider transition-all ${
                night
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#F3D778] hover:border-[#D4AF37]'
                  : 'bg-[#D4AF37]/10 border-[#D4AF37]/35 text-[#0f172a] hover:border-[#D4AF37]'
              }`}
              style={{ fontFamily: '"Playfair Display", serif' }}
              title="Karuna Villa"
            >
              KV
            </Link>
          </div>
        )}

        <button
          type="button"
          onClick={() => setIsSidebarOpen(false)}
          aria-label="Close sidebar"
          className={`md:hidden flex items-center justify-center w-9 h-9 rounded-full transition absolute right-3 top-1/2 -translate-y-1/2 border ${
            night
              ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
              : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
          }`}
        >
          <X size={16} />
        </button>

        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={`hidden md:flex items-center justify-center w-7 h-7 rounded-full transition absolute -right-3.5 top-1/2 -translate-y-1/2 border shadow-md z-50 ${
            night
              ? 'bg-slate-900 border-[#D4AF37]/35 text-slate-300 hover:text-[#D4AF37] hover:border-[#D4AF37]'
              : 'bg-white border-[#D4AF37]/35 text-slate-500 hover:text-[#0f172a] hover:border-[#D4AF37]'
          }`}
        >
          {collapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
        </button>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 px-3 py-5 space-y-5 overflow-y-auto custom-scrollbar">
        {sections.map((section) => (
          <div key={section.title} className="space-y-1">
            {!collapsed && (
              <div
                className={`px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] ${
                  night ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {section.title}
              </div>
            )}

            {section.items.map((link) => {
              const isRestricted = Boolean(link.restricted);

              if (isVerifying && isRestricted) {
                return (
                  <div
                    key={link.to}
                    className="block opacity-70 group relative"
                    title={`${link.label} (Verifying permissions...)`}
                  >
                    <div
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                        night
                          ? 'text-slate-400 bg-slate-900/60 border-slate-800'
                          : 'text-slate-500 bg-slate-50/70 border-slate-100'
                      } ${collapsed ? 'justify-center px-2' : ''}`}
                    >
                      <div className="shrink-0">{link.icon}</div>
                      {!collapsed && (
                        <>
                          <span className="whitespace-nowrap truncate">{link.label}</span>
                          <div className="ml-auto w-3.5 h-3.5 border-2 border-slate-300 border-t-[#D4AF37] rounded-full animate-spin shrink-0" />
                        </>
                      )}
                    </div>
                  </div>
                );
              }

              if (!isAdmin && isRestricted) {
                return (
                  <div
                    key={link.to}
                    className="block opacity-45 cursor-not-allowed group relative"
                    title={`${link.label} (Admin Access Required)`}
                  >
                    <div
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium ${
                        night ? 'text-slate-500' : 'text-slate-400'
                      } ${collapsed ? 'justify-center px-2' : ''}`}
                    >
                      <div className="shrink-0">{link.icon}</div>
                      {!collapsed && (
                        <>
                          <span className="whitespace-nowrap truncate">{link.label}</span>
                          <Lock size={12} className="ml-auto opacity-70 shrink-0" />
                        </>
                      )}
                      {collapsed && (
                        <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl border border-slate-700 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50 pointer-events-none">
                          {link.label} (Restricted)
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              return (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.exact}
                  className="block"
                  onClick={() => handleNavClick(link.to)}
                >
                  {({ isActive }) => (
                    <div
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all duration-200 group relative border ${
                        isActive
                          ? night
                            ? 'bg-gradient-to-r from-[#D4AF37]/20 to-[#B5952F]/10 border-[#D4AF37]/45 text-[#F3D778] shadow-sm'
                            : 'bg-[#0f172a] border-[#0f172a] text-white shadow-md shadow-slate-900/15'
                          : night
                          ? 'text-slate-400 border-transparent hover:bg-slate-900 hover:text-slate-100'
                          : 'text-[#475569] border-transparent hover:bg-[#FAFAFA] hover:text-[#0f172a] hover:border-[#D4AF37]/25'
                      } ${collapsed ? 'justify-center px-2' : ''}`}
                    >
                      {/* Subtle Gold Active Bar */}
                      {!collapsed && (
                        <span
                          className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full transition-all duration-200 ${
                            isActive ? 'opacity-100' : 'opacity-0'
                          }`}
                          style={{ background: 'linear-gradient(180deg, #F3D778, #D4AF37, #B5952F)' }}
                        />
                      )}

                      <div
                        className={`shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                          isActive ? '' : 'opacity-80 group-hover:opacity-100'
                        }`}
                        style={isActive ? { color: '#D4AF37' } : undefined}
                      >
                        {link.icon}
                      </div>

                      {!collapsed && (
                        <span className="text-[13px] font-medium whitespace-nowrap truncate tracking-tight">
                          {link.label}
                        </span>
                      )}

                      {collapsed && (
                        <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-[#0f172a] text-white text-xs font-semibold rounded-lg shadow-xl border border-[#D4AF37]/30 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50 pointer-events-none">
                          {link.label}
                        </div>
                      )}
                    </div>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Profile Footer */}
      <div
        className={`p-3.5 border-t shrink-0 ${
          night ? 'border-slate-800/80 bg-slate-900/50' : 'border-slate-200/70 bg-[#FAFAFA]/80'
        }`}
      >
        <div className={`flex items-center w-full ${collapsed ? 'justify-center flex-col gap-3' : 'gap-3'}`}>
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center font-semibold text-slate-950 shadow-sm shrink-0 text-sm ring-2 ring-[#D4AF37]/30"
            style={{
              background: 'linear-gradient(135deg, #F3D778, #D4AF37, #B5952F)',
              fontFamily: '"Playfair Display", serif',
            }}
          >
            {(currentUser.name || 'U').charAt(0).toUpperCase()}
          </div>

          {!collapsed && (
            <>
              <div className="flex flex-col flex-1 min-w-0">
                <span
                  className={`text-[13px] font-semibold truncate tracking-tight ${
                    night ? 'text-white' : 'text-[#0f172a]'
                  }`}
                  title={currentUser.name}
                >
                  {currentUser.name}
                </span>
                <span
                  className="text-[10px] font-semibold uppercase tracking-[0.14em] truncate"
                  style={{ color: night ? '#D4AF37' : '#B5952F' }}
                >
                  {currentUser.role}
                </span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Sign Out"
                className={`w-8 h-8 flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                  night
                    ? 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/10'
                    : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                }`}
                title="Sign Out"
              >
                <LogOut size={16} strokeWidth={2.2} />
              </button>
            </>
          )}

          {collapsed && (
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign Out"
              className={`w-9 h-9 flex items-center justify-center rounded-full transition-colors border shrink-0 ${
                night
                  ? 'border-slate-700 bg-slate-900 text-slate-400 hover:text-rose-400'
                  : 'border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-200'
              }`}
              title="Sign Out"
            >
              <LogOut size={16} strokeWidth={2.2} />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
