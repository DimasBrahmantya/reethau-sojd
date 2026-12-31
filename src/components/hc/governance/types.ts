export type GovernanceFieldType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "month"
  | "select"
  | "multiselect";

export interface GovernanceOption {
  value: string;
  label: string;
}

export interface GovernanceField {
  name: string;
  label: string;
  type: GovernanceFieldType;
  required?: boolean;
  options?: GovernanceOption[];
  placeholder?: string;
  /** Spans both columns of the form grid. */
  wide?: boolean;
  step?: string;
  defaultValue?: string | number | null;
}

export interface GovernanceTone {
  label: string;
  className: string;
}

export type GovernanceColumnKind =
  | "text"
  | "number"
  | "percent"
  | "date"
  | "badge";

export interface GovernanceColumn {
  key: string;
  label: string;
  kind?: GovernanceColumnKind;
  tones?: Record<string, GovernanceTone>;
  className?: string;
}

export interface GovernanceFilter {
  key: string;
  label: string;
  options: GovernanceOption[];
}

export interface GovernanceStat {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "green" | "amber" | "red" | "blue";
}

export interface GovernanceAttachment {
  id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  uploaded_at: string;
  uploaded_by: string | null;
}

export type GovernanceRow = { id: string } & Record<
  string,
  string | number | boolean | string[] | null
>;

export const TONE_GREEN = "bg-emerald-50 text-emerald-700 border-emerald-200";
export const TONE_AMBER = "bg-amber-50 text-amber-700 border-amber-200";
export const TONE_RED = "bg-red-50 text-red-700 border-red-200";
export const TONE_BLUE = "bg-sky-50 text-sky-700 border-sky-200";
export const TONE_GRAY = "bg-slate-100 text-slate-600 border-slate-200";
