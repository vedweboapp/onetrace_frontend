"use client";

import * as React from "react";
import { fetchModuleNames, type ModuleNameItem } from "@/features/modules/api/modules.api";
import { fetchEmailVariables } from "@/features/email-templates/api/email-variables.api";
import type { EmailVariableGroup } from "@/features/email-templates/types/email-template.types";

export function useEmailModules() {
  const [modules, setModules] = React.useState<ModuleNameItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    fetchModuleNames()
      .then((items) => {
        if (cancelled) return;
        setModules(items.filter((m) => m && m.value));
        setError(false);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = React.useCallback(() => {
    setLoading(true);
    setError(false);
    setAttempt((n) => n + 1);
  }, []);

  return { modules, loading, error, retry };
}

export type EmailVariablesState = {
  groups: EmailVariableGroup[];
  loading: boolean;
  error: boolean;
  retry: () => void;
};

export function useEmailVariables(moduleName: string, moduleLabel: string): EmailVariablesState {
  const [attempt, setAttempt] = React.useState(0);
  const [result, setResult] = React.useState<{ key: string; groups: EmailVariableGroup[]; error: boolean }>({
    key: "",
    groups: [],
    error: false,
  });
  const requestKey = moduleName ? `${moduleName}#${attempt}` : "";
  const labelRef = React.useRef(moduleLabel);
  React.useEffect(() => {
    labelRef.current = moduleLabel;
  }, [moduleLabel]);

  React.useEffect(() => {
    if (!moduleName) return;
    let cancelled = false;
    fetchEmailVariables(moduleName, labelRef.current)
      .then((groups) => {
        if (!cancelled) setResult({ key: requestKey, groups, error: false });
      })
      .catch(() => {
        if (!cancelled) setResult({ key: requestKey, groups: [], error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [moduleName, requestKey]);

  const retry = React.useCallback(() => setAttempt((n) => n + 1), []);
  const ready = Boolean(requestKey) && result.key === requestKey;
  const groups = React.useMemo(
    () =>
      ready
        ? result.groups.map((g) => (g.key === "__primary" && moduleLabel ? { ...g, label: moduleLabel } : g))
        : [],
    [ready, result.groups, moduleLabel],
  );

  return { groups, loading: Boolean(requestKey) && !ready, error: ready && result.error, retry };
}
