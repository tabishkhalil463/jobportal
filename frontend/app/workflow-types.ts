export type Field = {
  name: string;
  label: string;
  kind: string;
  value: string | number | boolean | string[] | null;
  required: boolean;
  errors: string[];
  help: string;
  attrs: Record<string, string | number>;
  options?: { value: string; label: string }[];
  other?: { name: string; value: string };
};

export type WorkflowForm = {
  title: string;
  submit: string;
  fields: Field[];
  errors: string[];
  flags?: Record<string, string>;
  formsets?: Formset[];
};

export type Formset = {
  title: string;
  prefix: string;
  management: Field[];
  forms: WorkflowForm[];
  empty: WorkflowForm;
  errors: string[];
};

export type WorkflowAction = {
  label: string;
  url: string;
  method: "GET" | "POST";
  confirm?: string;
  download?: boolean;
  options?: string[];
  value?: string;
  jobActive?: boolean;
  icon?: "view" | "edit" | "delete" | "withdraw";
};

export type WorkflowPage = {
  title: string;
  description: string;
  message?: string;
  tableTabs?: boolean;
  applicationDetails?: { firstName: string; lastName: string; email: string; phone: string; role: string; company: string; status: string; resumeName: string; resumeUrl: string | null; statusUrl: string; statuses: string[] };
  forms?: WorkflowForm[];
  facts?: [string, string][];
  actions?: WorkflowAction[];
  tables?: {
    id?: string;
    title: string;
    columns: string[];
    jobListings?: boolean;
    paginate?: boolean;
    rows: { values: string[]; actions?: WorkflowAction[]; statusAction?: WorkflowAction }[];
  }[];
};
