import type { EntityAttachment } from "@/shared/attachments/entity-attachment.types";

export type EmailTemplateUserRef = {
  id: number;
  email: string;
  username: string;
};

export type EmailTemplateAttachment = EntityAttachment & { id: number };

export type EmailTemplate = {
  id: number;
  template_name: string;
  module_name: string;
  module_label?: string | null;
  folder?: string | null;
  subject: string;
  /** HTML body. May be omitted on list responses. */
  body?: string;
  variables?: string[];
  attachments?: EmailTemplateAttachment[];
  usage_count?: number;
  is_active?: boolean;
  created_by?: EmailTemplateUserRef | null;
  modified_by?: EmailTemplateUserRef | null;
  created_at?: string;
  modified_at?: string | null;
};

export type EmailTemplatePagination = {
  total_records: number;
  total_pages: number;
  current_page: number;
  page_size: number;
  next: string | null;
  previous: string | null;
};

export type EmailTemplateListResponse = {
  success: boolean;
  message: string;
  data: EmailTemplate[];
  pagination: EmailTemplatePagination;
};

export type EmailTemplateListFilters = {
  search?: string;
  module_name?: string;
  folder?: string;
  is_active?: boolean;
  dropdown?: boolean;
};

export type EmailTemplatePayload = {
  template_name: string;
  module_name: string;
  folder: string;
  subject: string;
  body: string;
  variables: string[];
  is_active?: boolean;
};

export type EmailTemplateFileChanges = {
  attachments?: File[];
  deleted_attachment_ids?: number[];
};

export type EmailTemplateFolder = {
  value: string;
  label: string;
  count?: number;
};

export type EmailTemplateImageUpload = {
  url: string;
  file_name?: string;
};

export type EmailVariable = {
  key: string;
  label: string;
  token: string;
};

export type EmailVariableGroup = {
  key: string;
  label: string;
  variables: EmailVariable[];
};
