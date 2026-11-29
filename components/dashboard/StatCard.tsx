import React, { useState, useRef, useEffect } from 'react';
import { Eye, EyeOff, PieChart, X } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

interface StatCardProps {
  title: string;
  value: string | number;
  period?: string;
  total?: string | number;
  totalTrend?: { value: number; positive: boolean };
  icon: React.ReactNode;
  onClick?: () => void;
  details: { label: string; value: string | number; trend?: { value: number; positive: boolean; display?: string } }[];
  comparatorLabel?: string;
  isRevenueVisible?: boolean;
  setIsRevenueVisible?: (visible: boolean) => void;
  hoverContent?: React.ReactNode;
  taxBadge?: { label: string; value: string };
  trend?: {
    value: number;
    label: string;
    positive?: boolean;
    display?: string;
  };
}

export const StatCard: React.FC<StatCardProps> = ({ title, value, total, totalTrend, icon, onClick, details, comparatorLabel, isRevenueVisible = true, setIsRevenueVisible, hoverContent, trend, taxBadge }) => {
  const { theme } = useTheme();
  const night = theme === 'night';
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (cardRef.current && !cardRef.current.contains(event.target as Node)) {
        setIsDetailsOpen(false);
      }
    };

    if (isDetailsOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isDetailsOpen]);

  const toggleDetails = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsDetailsOpen(!isDetailsOpen);
  };

  const showContent = hoverContent && isRevenueVisible;
  const isExpanded = showContent && isDetailsOpen ? '-translate-y-full opacity-0' : '';
  const overlayExpanded = showContent && isDetailsOpen ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0';

  return (
    <div
      ref={cardRef}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`backdrop-blur-2xl p-6 rounded-2xl border flex flex-col justify-between transition-all duration-500 hover:-translate-y-0.5 group relative overflow-hidden ${
        night
          ? 'bg-slate-900/75 border-slate-700/70 hover:border-[#D4AF37]/50 text-white shadow-lg shadow-black/20'
          : 'bg-white/75 border-white/90 hover:border-[#D4AF37]/50 shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.06)]'
      } ${onClick ? 'cursor-pointer' : ''}`}
      onClick={onClick}
    >
      {/* Soft ambient glow */}
      <div className="absolute -top-10 -right-10 w-28 h-28 bg-gradient-to-br from-blue-400/5 to-violet-400/5 rounded-full blur-3xl group-hover:from-blue-400/15 group-hover:to-violet-400/15 transition-all duration-700"></div>
      <div className="absolute -bottom-8 -left-8 w-20 h-20 bg-gradient-to-tr from-emerald-400/5 to-blue-400/5 rounded-full blur-2xl group-hover:from-emerald-400/10 group-hover:to-blue-400/10 transition-all duration-700"></div>

      <div className="relative z-10 flex flex-col h-full">
        <div className="flex items-center justify-between pb-4">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">{title}</h3>
            {setIsRevenueVisible && (
              <button
                onClick={(e) => { e.stopPropagation(); setIsRevenueVisible(!isRevenueVisible); }}
                className="text-slate-400 hover:text-blue-500 transition-colors p-1 rounded-full hover:bg-slate-50"
                title={isRevenueVisible ? "Hide Value" : "Show Value"}
              >
                {isRevenueVisible ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            )}
            {hoverContent && isRevenueVisible && (
              <button
                onClick={toggleDetails}
                className={`transition-colors p-1 rounded-full hover:bg-slate-100 ${isDetailsOpen ? 'text-blue-500 bg-blue-500/10' : 'text-slate-400 hover:text-blue-500'}`}
                title="View Details"
              >
                {isDetailsOpen ? <X size={14} /> : <PieChart size={14} />}
              </button>
            )}
          </div>
          <div className="p-3 bg-gradient-to-br from-blue-500/10 to-indigo-500/10 text-blue-500 rounded-xl shadow-inner group-hover:scale-110 transition-transform duration-300">
            {icon}
          </div>
        </div>

        <div className="relative flex-1 overflow-hidden">

          <div
            className={`transition-all duration-500 ease-out transform ${isExpanded}`}
          >
            <div
              className="space-y-4"
              title={onClick ? `Click to view details` : ''}
              style={{ cursor: onClick ? 'pointer' : 'default' }}
            >
              <div className="flex justify-between items-end">
                <div>
                  <p className="text-xs text-slate-400 font-medium mb-1">Today</p>
                  <p className="text-3xl font-extrabold text-slate-900 tracking-tight">
                    {isRevenueVisible ? value : <span className="text-slate-300">••••••</span>}
                  </p>
                  <div className={`flex items-center gap-1 mt-1 text-xs font-bold ${trend?.positive ? 'text-emerald-500' : 'text-slate-400'} ${isRevenueVisible && trend ? '' : 'invisible'}`}>
                    <span>{trend?.display || (trend ? (trend.value > 0 ? '+' : '') + trend.value + '%' : '0%')}</span>
                    <span className="text-slate-400 font-medium uppercase text-[9px] tracking-wide">{trend?.label || 'Target'}</span>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-400 font-medium mb-1">All-time</p>
                  <p className="text-sm font-bold text-slate-600 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200 inline-block">
                    {isRevenueVisible ? total : '•••'}
                  </p>
                  <p className={`text-[10px] font-bold mt-1 ${totalTrend?.positive ? 'text-emerald-500' : 'text-rose-500'} ${isRevenueVisible && totalTrend ? '' : 'invisible'}`}>
                    {totalTrend ? (totalTrend.value > 0 ? '+' : '') + totalTrend.value + '%' : '0%'}
                  </p>
                  {isRevenueVisible && taxBadge && (
                    <div className="mt-4 flex flex-col items-end gap-1.5">
                      <div className="flex flex-col items-end">
                        <span className="text-[8px] font-bold uppercase tracking-[0.1em] text-slate-400 mb-0.5">Est. Tax ({taxBadge.label})</span>
                        <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-100/50 px-2.5 py-1 rounded-full shadow-sm">
                          <div className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></div>
                          <span className="text-xs font-black text-rose-600 tracking-tight">{taxBadge.value}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="h-px bg-slate-100 my-4 w-full"></div>

              <div className="grid grid-cols-2 gap-y-6 md:grid-cols-4 md:gap-y-0 md:divide-x md:divide-slate-200">
                {details.map((detail, index) => (
                  <div key={detail.label} className="px-1 flex flex-col items-center justify-start md:first:pl-0 md:last:pr-0">
                    <p className="text-xs md:text-[9px] text-slate-400 font-bold uppercase tracking-wider mb-1 opacity-70">{detail.label}</p>
                    <p className="text-sm md:text-[11px] font-bold text-slate-700 tracking-tight leading-none mb-1">
                      {isRevenueVisible ? detail.value : <span className="text-slate-200">•••</span>}
                    </p>
                    <div className={`h-3 flex items-center justify-center w-full ${isRevenueVisible && detail.trend ? '' : 'invisible'}`}>
                      {detail.trend && (
                        <span className={`text-[10px] md:text-[8px] font-bold ${detail.trend.positive ? 'text-emerald-500' : 'text-rose-500'}`}>
                          {detail.trend.display || `${detail.trend.value > 0 ? '+' : ''}${detail.trend.value}%`}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className={`mt-3 flex items-center justify-center ${comparatorLabel && isRevenueVisible ? '' : 'invisible'}`}>
                <span className="text-[9px] font-medium text-slate-400 italic">
                  {comparatorLabel || 'Placeholder'}
                </span>
              </div>
            </div>
          </div>

          {showContent && (
            <div
              className={`absolute inset-0 transition-all duration-500 ease-out flex flex-col justify-center ${overlayExpanded}`}
              style={{ cursor: onClick ? 'pointer' : 'default' }}
              onClick={(e) => e.stopPropagation()}
            >
              {hoverContent}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
