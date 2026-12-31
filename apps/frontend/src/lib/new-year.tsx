import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { FestiveProvider } from "@handysolver/festive";

const APP = "kss-whatsapp-crm";
const API_URL = "https://festival-api-coral.vercel.app";
const FETCH_TIMEOUT_MS = 8000;
const DATE_CHECK_MS = 60000;

const NewYearContext = createContext<string | null>(null);

/** The year to greet ("2027") while a New Year festival is on, otherwise null. */
export const useNewYear = () => useContext(NewYearContext);

/** The user's local date as YYYY-MM-DD (toISOString would give the UTC date). */
function localDate(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function useNewYearLookup() {
  // Read once, before any redirect drops the query string.
  const [preview] = useState(() => new URLSearchParams(window.location.search).get("festival")?.trim() ?? "");
  const [state, setState] = useState<{ settled: boolean; year: string | null }>({ settled: false, year: null });

  useEffect(() => {
    // A preview of another festival belongs to the festive package alone.
    if (preview && !preview.startsWith("new-year")) {
      setState({ settled: true, year: null });
      return;
    }
    let loadedFor = "";
    let request: AbortController | undefined;
    const check = async () => {
      const date = localDate();
      if (date === loadedFor) return;
      loadedFor = date;
      request?.abort();
      const mine = (request = new AbortController());
      const timeout = window.setTimeout(() => mine.abort(), FETCH_TIMEOUT_MS);
      let year: string | null = null;
      try {
        const query = new URLSearchParams({ app: APP, date });
        if (preview) query.set("festival", preview);
        const res = await fetch(`${API_URL}/api/festival?${query}`, { signal: mine.signal, credentials: "omit" });
        const id: unknown = res.ok ? (await res.json())?.festival?.id : null;
        year = typeof id === "string" ? /^new-year-(\d{4})$/.exec(id)?.[1] ?? null : null;
      } catch {
        loadedFor = ""; // offline or too slow: the normal navbar now, another try later
      } finally {
        window.clearTimeout(timeout);
      }
      if (request === mine) setState({ settled: true, year });
    };
    void check();
    const timer = window.setInterval(() => void check(), DATE_CHECK_MS);
    return () => {
      window.clearInterval(timer);
      const last = request;
      request = undefined;
      last?.abort();
    };
  }, [preview]);

  return state;
}

/**
 * Festival decoration for the app. New Year has its own navbar design, so the package's version is
 * switched off for it (and until we know which festival is on). Other festivals are left to the package.
 */
export function FestivalProvider({ children }: { children: ReactNode }) {
  const { settled, year } = useNewYearLookup();
  return (
    <NewYearContext.Provider value={year}>
      <FestiveProvider app={APP} apiUrl={API_URL} disabled={!settled || year !== null}>
        {children}
      </FestiveProvider>
    </NewYearContext.Provider>
  );
}
