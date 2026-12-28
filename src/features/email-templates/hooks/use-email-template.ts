"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { isApiNotFoundError } from "@/core/errors/api-not-found.util";
import { getApiErrorDisplayMessage } from "@/shared/feedback/app-toast";
import { fetchEmailTemplate } from "@/features/email-templates/api/email-template.api";
import type { EmailTemplate } from "@/features/email-templates/types/email-template.types";

type State = { key: string; template: EmailTemplate | null; error: string | null; notFound: boolean };

export function useEmailTemplate(id: string | undefined) {
  const t = useTranslations("Dashboard.emailTemplates");
  const [attempt, setAttempt] = React.useState(0);
  const [state, setState] = React.useState<State>({ key: "", template: null, error: null, notFound: false });
  const key = id ? `${id}#${attempt}` : "";

  React.useEffect(() => {
    if (!id) return;
    let cancelled = false;
    fetchEmailTemplate(id)
      .then((template) => {
        if (!cancelled) setState({ key, template, error: null, notFound: false });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const notFound = isApiNotFoundError(error);
        setState({
          key,
          template: null,
          notFound,
          error: notFound ? null : getApiErrorDisplayMessage(error, t("loadError")),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [id, key, t]);

  const ready = Boolean(key) && state.key === key;
  const retry = React.useCallback(() => setAttempt((n) => n + 1), []);
  const replace = React.useCallback((template: EmailTemplate) => {
    setState((prev) => (prev.template?.id === template.id ? { ...prev, template } : prev));
  }, []);
  return {
    replace,
    template: ready ? state.template : null,
    loading: Boolean(key) && !ready,
    error: ready ? state.error : null,
    notFound: ready && state.notFound,
    retry,
  };
}
