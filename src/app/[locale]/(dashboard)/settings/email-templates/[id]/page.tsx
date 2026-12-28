import { EmailTemplateDetail } from "@/features/email-templates/components/email-template-detail";

export default async function EmailTemplateDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EmailTemplateDetail templateId={id} />;
}
