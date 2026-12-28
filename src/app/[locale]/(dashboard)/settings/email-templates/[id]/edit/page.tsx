import { EmailTemplateFormScreen } from "@/features/email-templates/components/email-template-form-screen";

export default async function EditEmailTemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EmailTemplateFormScreen templateId={id} />;
}
