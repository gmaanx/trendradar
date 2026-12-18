import { useEffect, useState } from "react";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";

export function useResearch<T>(path: string) {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  const [revision, setRevision] = useState(0);

  function reload() {
    setState({});
    setRevision((value) => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      try {
        const res = await fetch(path, { cache: "no-store", signal });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Unable to load trend data");
        if (!signal.aborted) setState({ data: json });
      } catch (err) {
        if (!signal.aborted) {
          setState({ error: err instanceof Error ? err.message : "Unable to load trend data" });
        }
      }
    }

    void load();
    window.addEventListener(DATA_CHANGED_EVENT, reload);
    return () => {
      controller.abort();
      window.removeEventListener(DATA_CHANGED_EVENT, reload);
    };
  }, [path, revision]);

  return { ...state, reload };
}
