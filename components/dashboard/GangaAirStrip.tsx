import React, { useEffect, useState } from 'react';
import { Waves, Wind, RefreshCw, AlertTriangle, CheckCircle2, Ban, Flame, SlidersHorizontal } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { GangaAirConditions, getMarketConditions, updateGhatStatus } from '../../services/gangaAirApi';

interface Props {
  isAdmin?: boolean;
}

const GangaAirStrip: React.FC<Props> = ({ isAdmin = true }) => {
  const { theme } = useTheme();
  const night = theme === 'night';

  const [data, setData] = useState<GangaAirConditions | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showOverride, setShowOverride] = useState(false);
  const [noteInput, setNoteInput] = useState('');

  const load = async (force = false) => {
    setLoading(true);
    try {
      const res = await getMarketConditions(force);
      setData(res);
      setNoteInput(res.manualNote || '');
      window.dispatchEvent(new CustomEvent('karuna:ghat-status-updated', { detail: res }));
    } catch {
      // Silently ignore if endpoint unavailable
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(true);
  }, []);

  if (!data) return null;

  const handleOverride = async (patch: {
    boatsRunning?: boolean | null;
    aartiVenue?: 'Ghat' | 'Rooftop' | null;
    note?: string;
    clearOverride?: boolean;
  }) => {
    setSaving(true);
    try {
      const updated = await updateGhatStatus({
        boatsRunning: patch.clearOverride ? undefined : (patch.boatsRunning ?? data.boatsRunning),
        aartiVenue: patch.clearOverride ? undefined : (patch.aartiVenue ?? (data.aartiVenue === 'Rooftop' ? 'Rooftop' : 'Ghat')),
        note: patch.clearOverride ? '' : (patch.note ?? noteInput),
        clearOverride: patch.clearOverride,
      });
      setData(updated);
      setNoteInput(updated.manualNote || '');
      window.dispatchEvent(new CustomEvent('karuna:ghat-status-updated', { detail: updated }));
    } catch {
      // Ignore error
    } finally {
      setSaving(false);
    }
  };

  const riverTone =
    data.riverState === 'FLOOD'
      ? night ? 'bg-rose-950/60 border-rose-500/40 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-800'
      : data.riverState === 'HIGH'
      ? night ? 'bg-amber-950/50 border-amber-500/35 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'
      : night ? 'bg-sky-950/40 border-sky-500/30 text-sky-200' : 'bg-sky-50 border-sky-200 text-sky-800';

  const aqi = data.usAqi;
  const aqiTone =
    typeof aqi === 'number' && aqi >= 151
      ? night ? 'bg-rose-950/60 border-rose-500/40 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-800'
      : typeof aqi === 'number' && aqi >= 101
      ? night ? 'bg-amber-950/50 border-amber-500/35 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'
      : night ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-800';

  return (
    <section
      aria-label="Ganga River and Air Quality Watch"
      className={`rounded-2xl border px-4 py-3 transition ${
        night
          ? 'bg-slate-900/75 border-slate-800 text-slate-100'
          : 'bg-white/90 border-slate-200/90 text-slate-900 shadow-sm'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`text-[10px] font-bold uppercase tracking-widest mr-1 ${night ? 'text-[#D4AF37]' : 'text-amber-700'}`}>
            Ganga &amp; Air Watch
          </span>

          {/* River Level */}
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold ${riverTone}`}>
            <Waves size={12} />
            River: {data.riverState}
            {data.riverRatio != null ? ` (${data.riverRatio}×)` : ''}
          </span>

          {/* Boats Status */}
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold ${
              data.boatsRunning
                ? night ? 'bg-emerald-950/50 border-emerald-500/35 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : night ? 'bg-rose-950/60 border-rose-500/45 text-rose-200' : 'bg-rose-100 border-rose-300 text-rose-800'
            }`}
          >
            {data.boatsRunning ? <CheckCircle2 size={12} /> : <Ban size={12} />}
            {data.boatsRunning ? 'Boats running' : 'Boats suspended'}
          </span>

          {/* Aarti Venue */}
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold ${
              night ? 'bg-slate-800 border-slate-700 text-amber-200' : 'bg-amber-50/70 border-amber-200 text-amber-900'
            }`}
          >
            <Flame size={12} className="text-amber-500" />
            Aarti: {data.aartiVenue === 'Rooftop' ? 'Rooftops' : 'Dashashwamedh Ghat'}
          </span>

          {/* AQI */}
          {typeof aqi === 'number' && (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold ${aqiTone}`}>
              <Wind size={12} />
              AQI {aqi} · {(data.aqiBand || 'GOOD').replace('_', ' ')}
              {data.pm25 != null ? ` (PM2.5 ${data.pm25})` : ''}
            </span>
          )}

          {data.manualOverrideActive && (
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${night ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
              Manual override
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {data.fetchedAt && (
            <span className={`text-[10px] font-medium hidden sm:inline mr-1 ${night ? 'text-slate-400' : 'text-slate-400'}`}>
              Updated{' '}
              {new Date(data.fetchedAt).toLocaleTimeString('en-IN', {
                hour: 'numeric',
                minute: '2-digit',
                hour12: true,
                timeZone: 'Asia/Kolkata',
              })}
            </span>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowOverride((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                night
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:border-[#D4AF37]/50'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <SlidersHorizontal size={12} /> Ghat Switch
            </button>
          )}
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading}
            title="Refresh river & AQI forecast"
            className={`p-1.5 rounded-lg border transition ${
              night ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-slate-200 hover:bg-slate-100 text-slate-600'
            }`}
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Gentle AQI / Manual Note Row */}
      {(data.aqiTip || data.manualNote) && (
        <div className={`mt-2 text-xs flex flex-wrap items-center gap-2 ${night ? 'text-amber-200/90' : 'text-amber-800'}`}>
          <AlertTriangle size={13} className="shrink-0 text-amber-500" />
          <span>{data.manualNote || data.aqiTip}</span>
        </div>
      )}

      {/* Admin Manual Override Controls */}
      {isAdmin && showOverride && (
        <div
          className={`mt-3 pt-3 border-t flex flex-wrap items-center gap-2.5 text-xs ${
            night ? 'border-slate-800' : 'border-slate-100'
          }`}
        >
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleOverride({ boatsRunning: !data.boatsRunning })}
            className={`px-3 py-1.5 rounded-lg font-bold transition ${
              data.boatsRunning
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            {data.boatsRunning ? 'Suspend Boats (DM Ban)' : 'Resume Boats'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void handleOverride({ aartiVenue: data.aartiVenue === 'Rooftop' ? 'Ghat' : 'Rooftop' })
            }
            className={`px-3 py-1.5 rounded-lg border font-semibold transition ${
              night
                ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            Move Aarti to {data.aartiVenue === 'Rooftop' ? 'Ghat' : 'Rooftop'}
          </button>
          <input
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Optional guest/staff note..."
            className={`flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border text-xs ${
              night ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleOverride({ note: noteInput })}
            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800"
          >
            Save Note
          </button>
          {data.manualOverrideActive && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleOverride({ clearOverride: true })}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                night ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Reset to Auto
            </button>
          )}
        </div>
      )}
    </section>
  );
};

export default GangaAirStrip;
