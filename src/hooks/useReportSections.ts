import { useCallback, useEffect, useState } from 'react';

export function useReportSections<K extends string>(
  storageKey: string,
  defaults: Record<K, boolean>,
) {
  const [sections, setSections] = useState<Record<K, boolean>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Record<K, boolean>>;
        return { ...defaults, ...parsed };
      }
    } catch { /* ignore */ }
    return defaults;
  });

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(sections)); } catch { /* ignore */ }
  }, [storageKey, sections]);

  const set = useCallback((k: K, v: boolean) => setSections((s) => ({ ...s, [k]: v })), []);
  const toggle = useCallback((k: K) => setSections((s) => ({ ...s, [k]: !s[k] })), []);
  const reset = useCallback(() => setSections(defaults), [defaults]);
  const isOn = useCallback((k: K) => !!sections[k], [sections]);

  return { sections, set, toggle, reset, isOn };
}
