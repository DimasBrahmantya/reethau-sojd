export interface OrgChartDepartmentItem {
  id: string;
  code?: string | null;
  name: string;
}

export interface OrgChartPositionItem {
  positionId: string;
  positionCode?: string | null;
  positionName: string;
  departmentId: string;
  departmentCode?: string | null;
  departmentName: string | null;
  parentPositionId: string | null;
  functionalParentId?: string | null;
  functionalParentName?: string | null;
  grade?: string | null;
  workLocation?: string | null;
  nodeType?: "structural" | "assistant";
  level: number | null;
  sortOrder: number;
  holderNames: string[];
  isVacant: boolean;
  activeJdVersion: number | null;
  activeJdCode: string | null;
  draftJdVersion: number | null;
}

export type OrgChartIssueCode =
  | "SELF_PARENT"
  | "ORPHAN_PARENT"
  | "CYCLE"
  | "INVALID_DEPARTMENT"
  | "MULTIPLE_ROOTS"
  | "NO_ROOT";

export interface OrgChartValidationIssue {
  code: OrgChartIssueCode;
  severity: "error" | "warning";
  positionId: string | null;
  positionName: string | null;
  message: string;
}

export interface OrgChartTreeNode {
  item: OrgChartPositionItem;
  depth: number;
  children: OrgChartTreeNode[];
  hasError: boolean;
  issueCodes: OrgChartIssueCode[];
}

export interface OrgChartGraphEdge {
  id: string;
  source: string;
  target: string;
  kind?: "structural" | "functional";
}

export interface OrgChartStats {
  total: number;
  filled: number;
  vacant: number;
  rootCount: number;
  maxDepth: number;
}

export interface OrgChartBuildResult {
  roots: OrgChartTreeNode[];
  flatNodes: OrgChartTreeNode[];
  edges: OrgChartGraphEdge[];
  issues: OrgChartValidationIssue[];
  hasErrors: boolean;
  hasWarnings: boolean;
  stats: OrgChartStats;
}

export interface PositionedOrgNode {
  id: string;
  node: OrgChartTreeNode;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OrgChartGradeBand {
  label: string;
  gradeNumber: number;
  yTop: number;
  yBottom: number;
  labelY: number;
}

export interface OrgChartLayoutResult {
  nodes: PositionedOrgNode[];
  edges: OrgChartGraphEdge[];
  gradeBands: OrgChartGradeBand[];
  width: number;
  height: number;
}
