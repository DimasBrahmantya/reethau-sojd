export interface OrgChartDepartmentItem {
  id: string;
  name: string;
}

export interface OrgChartPositionItem {
  positionId: string;
  positionName: string;
  departmentId: string;
  departmentName: string | null;
  parentPositionId: string | null;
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

export interface OrgChartLayoutResult {
  nodes: PositionedOrgNode[];
  edges: OrgChartGraphEdge[];
  width: number;
  height: number;
}
