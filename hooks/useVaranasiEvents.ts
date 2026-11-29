import { useState, useEffect, useCallback } from 'react';
import { getVaranasiEvents, VaranasiEventsResponse } from '../services/marketApi';

export interface UseVaranasiEventsResult {
  data: VaranasiEventsResponse | null;
  isLoading: boolean;
  error: string | null;
  refresh: (force?: boolean) => Promise<void>;
}

// Module-level shared cache & in-flight deduplication so DashboardPage and VaranasiEventsCard
// share a single network request and lifecycle.
let cachedData: VaranasiEventsResponse | null = null;
let cachedAt = 0;
let inflightPromise: Promise<VaranasiEventsResponse> | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000;

export function useVaranasiEvents(): UseVaranasiEventsResult {
  const [data, setData] = useState<VaranasiEventsResponse | null>(cachedData);
  const [isLoading, setIsLoading] = useState<boolean>(!cachedData);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && cachedData && now - cachedAt < CACHE_TTL_MS) {
      setData(cachedData);
      setIsLoading(false);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      if (!inflightPromise || force) {
        inflightPromise = getVaranasiEvents(force).finally(() => {
          inflightPromise = null;
        });
      }
      const res = await inflightPromise;
      cachedData = res;
      cachedAt = Date.now();
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load Varanasi events feed.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  return { data, isLoading, error, refresh: load };
}
