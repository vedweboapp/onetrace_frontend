import { Suspense } from "react";
import { EmailTemplatesList } from "@/features/email-templates/components/email-templates-list";

export default function EmailTemplatesPage() {
  return (
    <Suspense fallback={<div className="my-6 h-40 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />}>
      <EmailTemplatesList />
    </Suspense>
  );
}
