export type ApiErrorCode =
  | 'INVALID_QUESTION'
  | 'VALIDATION_ERROR'
  | 'UNSAFE_SQL_BLOCKED'
  | 'QUERY_EXECUTION_ERROR'
  | 'DATABASE_ERROR'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type ValueFormat = 'number' | 'currency' | 'percent' | 'text' | 'date';

export type QueryEngineUsed = 'openai' | 'gemini' | 'deterministic';

export interface ColumnSchema {
  name: string;
  type: string;
  description: string;
  exampleValues?: string[];
}

export interface TableSchema {
  name: string;
  displayName: string;
  description: string;
  rowCount: number;
  columns: ColumnSchema[];
}

export interface SchemaOverview {
  databaseClient: 'sqlite3' | 'pg';
  aiMode: QueryEngineUsed | 'hybrid';
  tables: TableSchema[];
  sampleQuestions: string[];
}

export interface KpiCardData {
  id: string;
  label: string;
  value: number | string;
  formattedValue: string;
  format: ValueFormat;
  subtitle?: string;
  trend?: {
    direction: 'up' | 'down' | 'neutral';
    label: string;
  };
}

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
}

export interface ChartSpec {
  type: 'bar' | 'line';
  title: string;
  subtitle?: string;
  xKey: string;
  xLabel?: string;
  yLabel?: string;
  valueFormat: ValueFormat;
  stacked?: boolean;
  series: ChartSeries[];
  data: Array<Record<string, string | number | null>>;
}

export interface TableColumn {
  key: string;
  label: string;
  format: ValueFormat;
  align?: 'left' | 'right';
}

export interface TableSpec {
  title: string;
  columns: TableColumn[];
  rows: Array<Record<string, string | number | null>>;
}

export interface AnalystQueryRequest {
  question: string;
}

export interface AnalystQueryResult {
  id: string;
  question: string;
  answerText: string;
  datasetsUsed: string[];
  generatedSql: string;
  engine: QueryEngineUsed;
  engineNote?: string;
  kpis: KpiCardData[];
  chart: ChartSpec | null;
  table: TableSpec | null;
  rowCount: number;
  truncated: boolean;
  executionTimeMs: number;
  followUpSuggestions: string[];
  createdAt: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: {
    requestId: string;
    timestamp: string;
  };
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: ApiErrorCode;
    message: string;
    details?: string[];
    suggestions?: string[];
  };
  meta?: {
    requestId: string;
    timestamp: string;
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;
