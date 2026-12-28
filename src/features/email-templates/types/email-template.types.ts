export type EmailTemplateAttachment = {
  id: string;
  name: string;
  size: number;
  type: string;
  blob: Blob;
};

export type EmailTemplate = {
  id: number;
  name: string;
  module: string;
  moduleLabel: string;
  folder: string;
  subject: string;
  body: string;
  attachments: EmailTemplateAttachment[];
  createdBy: string;
  modifiedBy: string;
  createdAt: string;
  updatedAt: string;
  usage: number;
};

export type EmailTemplateInput = Pick<
  EmailTemplate,
  "name" | "module" | "moduleLabel" | "folder" | "subject" | "body" | "attachments"
>;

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
