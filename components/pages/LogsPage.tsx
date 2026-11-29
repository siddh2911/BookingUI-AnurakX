import React, { useState, useEffect, useCallback } from 'react';
import { AuditLog } from '../../types';
import { API_BASE_URL } from '../../constants/api';
import {
    Search,
    Filter,
    Clock,
    Info,
    FileText,
    ChevronLeft,
    ChevronRight,
    RefreshCw,
    Calendar,
} from 'lucide-react';

interface LogsPageProps {
    logs: AuditLog[];
}

const SEVERITY_OPTIONS = ['all', 'INFO', 'WARNING', 'CRITICAL'];
const PAGE_SIZE = 50;

export default function LogsPage({ logs: initialLogs }: LogsPageProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [filterAction, setFilterAction] = useState<string>('all');
    const [filterSeverity, setFilterSeverity] = useState<string>('all');
    const [fromDate, setFromDate] = useState<string>('');
    const [toDate, setToDate] = useState<string>('');
    const [page, setPage] = useState<number>(0);

    const [rows, setRows] = useState<AuditLog[]>(initialLogs);
    const [totalElements, setTotalElements] = useState<number>(initialLogs.length);
    const [totalPages, setTotalPages] = useState<number>(1);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [knownActions, setKnownActions] = useState<string[]>(() =>
        Array.from(new Set(initialLogs.map((l) => l.action)))
    );

    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedSearch(searchTerm);
            setPage(0);
        }, 300);
        return () => clearTimeout(t);
    }, [searchTerm]);

    const loadPagedLogs = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const qs = new URLSearchParams();
            qs.set('page', String(page));
            qs.set('size', String(PAGE_SIZE));
            if (filterAction && filterAction !== 'all') qs.set('action', filterAction);
            if (filterSeverity && filterSeverity !== 'all') qs.set('severity', filterSeverity);
            if (fromDate) qs.set('from', fromDate);
            if (toDate) qs.set('to', toDate);
            if (debouncedSearch.trim()) qs.set('search', debouncedSearch.trim());

            const res = await fetch(`${API_BASE_URL}/api/logs?${qs.toString()}`, {
                credentials: 'include',
                cache: 'no-store',
            });
            if (!res.ok) throw new Error(`Failed to load logs (HTTP ${res.status})`);
            const data = await res.json();
            const rawList = Array.isArray(data) ? data : (Array.isArray(data?.content) ? data.content : []);
            const mapped: AuditLog[] = rawList.map((log: any) => ({
                ...log,
                user: log.userName || log.user || 'System',
                id: String(log.id),
            }));
            setRows(mapped);
            setTotalElements(typeof data?.totalElements === 'number' ? data.totalElements : mapped.length);
            setTotalPages(typeof data?.totalPages === 'number' ? Math.max(1, data.totalPages) : 1);
            setKnownActions((prev) => Array.from(new Set([...prev, ...mapped.map((m) => m.action)])).sort());
        } catch (err: any) {
            setError(err?.message || 'Failed to load system logs.');
        } finally {
            setIsLoading(false);
        }
    }, [page, filterAction, filterSeverity, fromDate, toDate, debouncedSearch]);

    useEffect(() => {
        loadPagedLogs();
    }, [loadPagedLogs]);

    return (
        <div className="flex flex-col gap-6 animate-in fade-in duration-700 pb-10">
            <div className="flex flex-col gap-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1
                            className="text-3xl font-bold text-slate-900 tracking-tight"
                            style={{ fontFamily: '"Playfair Display", serif' }}
                        >
                            System Logs
                        </h1>
                        <p className="text-slate-500 text-sm">
                            Server-persisted audit trail ({totalElements.toLocaleString()} events)
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={loadPagedLogs}
                        className="self-start md:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-sm"
                    >
                        <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
                        Refresh
                    </button>
                </div>

                {/* Filter Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-white/80 backdrop-blur-md p-3.5 rounded-2xl border border-slate-200/70 shadow-sm">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                        <input
                            type="text"
                            placeholder="Search details, action, user..."
                            className="w-full pl-9 pr-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>

                    <div className="relative flex items-center">
                        <Filter size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
                        <select
                            className="w-full pl-8 pr-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 cursor-pointer"
                            value={filterAction}
                            onChange={(e) => {
                                setFilterAction(e.target.value);
                                setPage(0);
                            }}
                        >
                            <option value="all">All Actions</option>
                            {knownActions.map((action) => (
                                <option key={action} value={action}>
                                    {action}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <select
                            className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 cursor-pointer"
                            value={filterSeverity}
                            onChange={(e) => {
                                setFilterSeverity(e.target.value);
                                setPage(0);
                            }}
                        >
                            {SEVERITY_OPTIONS.map((sev) => (
                                <option key={sev} value={sev}>
                                    {sev === 'all' ? 'All Severities' : sev}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="relative flex items-center">
                        <Calendar size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
                        <input
                            type="date"
                            aria-label="From date"
                            value={fromDate}
                            onChange={(e) => {
                                setFromDate(e.target.value);
                                setPage(0);
                            }}
                            className="w-full pl-8 pr-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm text-slate-700"
                        />
                    </div>

                    <div className="relative flex items-center">
                        <Calendar size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
                        <input
                            type="date"
                            aria-label="To date"
                            value={toDate}
                            onChange={(e) => {
                                setToDate(e.target.value);
                                setPage(0);
                            }}
                            className="w-full pl-8 pr-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm text-slate-700"
                        />
                    </div>
                </div>
            </div>

            {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                    {error}
                </div>
            )}

            <div className="bg-white/80 backdrop-blur-2xl rounded-[2rem] border border-white shadow-xl overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                        <thead>
                            <tr className="border-b border-slate-100 bg-slate-50/50">
                                <th className="px-6 py-5 text-left text-[10px] font-black uppercase tracking-widest text-slate-400">
                                    Timestamp
                                </th>
                                <th className="px-6 py-5 text-left text-[10px] font-black uppercase tracking-widest text-slate-400">
                                    Action
                                </th>
                                <th className="px-6 py-5 text-left text-[10px] font-black uppercase tracking-widest text-slate-400">
                                    User
                                </th>
                                <th className="px-6 py-5 text-left text-[10px] font-black uppercase tracking-widest text-slate-400">
                                    Details
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {rows.length > 0 ? (
                                rows.map((log) => (
                                    <tr key={log.id} className="hover:bg-slate-50/50 transition-colors group">
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="flex items-center gap-2">
                                                <Clock size={14} className="text-slate-300" />
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-bold text-slate-700">
                                                        {new Date(log.timestamp).toLocaleDateString()}
                                                    </span>
                                                    <span className="text-[10px] text-slate-400 font-medium">
                                                        {new Date(log.timestamp).toLocaleTimeString()}
                                                    </span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="flex flex-col">
                                                <span
                                                    className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest inline-block ${
                                                        log.severity === 'WARNING'
                                                            ? 'bg-amber-50 text-amber-600 border border-amber-100'
                                                            : log.severity === 'CRITICAL' || log.action.toLowerCase().includes('delete')
                                                                ? 'bg-rose-50 text-rose-600 border border-rose-100'
                                                                : 'bg-blue-50 text-blue-600 border border-blue-100'
                                                    }`}
                                                >
                                                    {log.action}
                                                </span>
                                                {log.severity && (
                                                    <span
                                                        className={`text-[8px] font-bold mt-1 ml-1 ${
                                                            log.severity === 'WARNING'
                                                                ? 'text-amber-500'
                                                                : log.severity === 'CRITICAL'
                                                                    ? 'text-rose-500'
                                                                    : 'text-slate-400'
                                                        }`}
                                                    >
                                                        {log.severity}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="flex items-center gap-2">
                                                <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-black text-slate-500 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                                                    {(log.user || 'S').charAt(0).toUpperCase()}
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-bold text-slate-700">{log.user || 'System'}</span>
                                                    {log.ipAddress && (
                                                        <span className="text-[9px] text-slate-400 font-medium font-mono">
                                                            {log.ipAddress}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-start gap-2">
                                                <Info size={14} className="text-slate-300 mt-1 flex-shrink-0" />
                                                <p className="text-sm text-slate-600 leading-relaxed max-w-xl">{log.details}</p>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={4} className="px-6 py-20 text-center">
                                        <div className="flex flex-col items-center gap-3 opacity-30">
                                            <FileText size={48} className="text-slate-400" />
                                            <p className="text-lg font-bold text-slate-500 tracking-tight">
                                                {isLoading ? 'Loading logs...' : 'No matching logs found'}
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Server-side Pagination */}
                <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/40 text-xs text-slate-600">
                    <span>
                        Page <strong>{page + 1}</strong> of <strong>{totalPages}</strong> · {totalElements.toLocaleString()} total
                    </span>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            disabled={page === 0 || isLoading}
                            onClick={() => setPage((p) => Math.max(0, p - 1))}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold disabled:opacity-40"
                        >
                            <ChevronLeft size={14} /> Prev
                        </button>
                        <button
                            type="button"
                            disabled={page + 1 >= totalPages || isLoading}
                            onClick={() => setPage((p) => p + 1)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold disabled:opacity-40"
                        >
                            Next <ChevronRight size={14} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
