import crypto from 'node:crypto';
import type { Knex } from 'knex';
import type {
  AnalystQueryResult,
  ChartSpec,
  KpiCardData,
  QueryEngineUsed,
  SchemaOverview,
  TableColumn
} from '@analyst/shared';
import type { AppEnv } from '../config/env.js';
import { BANKING_SCHEMA_CATALOG } from '../db/schema.js';
import { InvalidQuestionError, UnsafeSqlError } from '../utils/errors.js';
import { formatValue, toNumber, toTitleLabel } from '../utils/formatters.js';
import { buildDeterministicPlan, inferFormatFromKey } from './deterministicEngine.js';
import {
  generatePlanWithGemini,
  generatePlanWithOpenAi,
  resolveActiveAiProvider,
  type LlmQueryPlan
} from './llmEngine.js';
import { executeSafeSelectQuery, type SqlRow } from './queryExecutor.js';

const SERIES_PALETTE = ['#0f766e', '#4f46e5', '#d97706', '#e11d48', '#0284c7'] as const;

export const CURATED_SAMPLE_QUESTIONS: string[] = [
  'Show monthly onboarding applications by customer segment.',
  'Which branches have the highest rejection rate?',
  'Compare retail and SME onboarding volumes.',
  'Show the top five customers by transaction value.',
  'Show monthly transaction value trends across 2025.',
  'What are the top onboarding rejection reasons?',
  'Break down completed transaction value by transaction type.',
  'Show flagged and reversed transactions by branch.'
];

function buildLlmPresentation(
  plan: LlmQueryPlan,
  rows: SqlRow[]
): {
  answerText: string;
  kpis: KpiCardData[];
  chart: ChartSpec | null;
  tableColumns: TableColumn[];
} {
  const sampleRow = rows[0] ?? {};
  const keys = Object.keys(sampleRow);

  const tableColumns: TableColumn[] = keys.map((key) => {
    const val = sampleRow[key];
    const isNumeric = typeof val === 'number';
    const format = isNumeric ? inferFormatFromKey(key) : 'text';
    return {
      key,
      label: toTitleLabel(key),
      format,
      align: isNumeric ? 'right' : 'left'
    };
  });

  const numericCols = tableColumns.filter((c) => c.align === 'right');
  const primaryMetric = numericCols[0];
  const labelCol = tableColumns.find((c) => c.align === 'left') ?? tableColumns[0];

  const kpis: KpiCardData[] = [
    {
      id: 'rows-returned',
      label: 'Records Analyzed',
      value: rows.length,
      formattedValue: formatValue(rows.length, 'number'),
      format: 'number'
    }
  ];

  if (primaryMetric && rows.length > 0) {
    const total = rows.reduce((sum, r) => sum + toNumber(r[primaryMetric.key]), 0);
    const firstVal = toNumber(rows[0]![primaryMetric.key]);
    const firstLabel = labelCol ? String(rows[0]![labelCol.key] ?? '') : '';

    kpis.push({
      id: 'top-result',
      label: `Top ${primaryMetric.label}`,
      value: firstVal,
      formattedValue: formatValue(firstVal, primaryMetric.format),
      format: primaryMetric.format,
      subtitle: firstLabel || undefined
    });

    if (primaryMetric.format !== 'percent') {
      kpis.push({
        id: 'sum-metric',
        label: `Total ${primaryMetric.label}`,
        value: total,
        formattedValue: formatValue(total, primaryMetric.format),
        format: primaryMetric.format
      });
    }
  }

  let chart: ChartSpec | null = null;
  if (plan.chartType !== 'none' && rows.length > 0) {
    const xKey = plan.xKey && keys.includes(plan.xKey) ? plan.xKey : labelCol?.key;
    const validYKeys = plan.yKeys.filter((k) => keys.includes(k));
    const fallbackYKeys = validYKeys.length > 0 ? validYKeys : numericCols.slice(0, 3).map((c) => c.key);

    if (xKey && fallbackYKeys.length > 0) {
      chart = {
        type: plan.chartType,
        title: plan.title ?? 'Query Visualization',
        xKey,
        valueFormat: plan.valueFormat,
        series: fallbackYKeys.map((key, idx) => ({
          key,
          label: toTitleLabel(key),
          color: SERIES_PALETTE[idx % SERIES_PALETTE.length]!
        })),
        data: rows
      };
    }
  }

  const topSummary =
    rows.length > 0 && labelCol && primaryMetric
      ? ` Leading entry: ${String(rows[0]![labelCol.key] ?? '')} (${formatValue(
          toNumber(rows[0]![primaryMetric.key]),
          primaryMetric.format
        )}).`
      : '';

  const answerText =
    rows.length === 0
      ? 'The query executed safely, but no matching records were found for that criteria.'
      : `${plan.summaryIntro ?? `Returned ${rows.length} analytical records.`}${topSummary}`;

  return { answerText, kpis, chart, tableColumns };
}

export async function getSchemaOverview(db: Knex, appEnv: AppEnv): Promise<SchemaOverview> {
  const tables = await Promise.all(
    BANKING_SCHEMA_CATALOG.map(async (tableMeta) => {
      const countRow = await db(tableMeta.name).count<{ cnt: number | string }>('* as cnt').first();
      return {
        ...tableMeta,
        rowCount: toNumber(countRow?.cnt)
      };
    })
  );

  const activeProvider = resolveActiveAiProvider(appEnv);
  return {
    databaseClient: appEnv.DB_CLIENT,
    aiMode: activeProvider === 'deterministic' ? 'deterministic' : activeProvider,
    tables,
    sampleQuestions: CURATED_SAMPLE_QUESTIONS
  };
}

export async function answerNaturalLanguageQuestion(options: {
  question: string;
  db: Knex;
  appEnv: AppEnv;
}): Promise<AnalystQueryResult> {
  const { question, db, appEnv } = options;
  const preferredEngine: QueryEngineUsed = resolveActiveAiProvider(appEnv);
  let fallbackNote: string | undefined;

  // Attempt live LLM provider if configured (OpenAI or Gemini)
  if (preferredEngine === 'openai' || preferredEngine === 'gemini') {
    try {
      const llmPlan =
        preferredEngine === 'openai'
          ? await generatePlanWithOpenAi(question, appEnv)
          : await generatePlanWithGemini(question, appEnv);

      if (!llmPlan.valid) {
        throw new InvalidQuestionError(
          llmPlan.rejectionMessage ??
            'That question cannot be answered using the available banking datasets.'
        );
      }

      if (!llmPlan.sql) {
        throw new Error('LLM did not return a SQL query.');
      }

      const executed = await executeSafeSelectQuery({
        db,
        sql: llmPlan.sql,
        maxRows: appEnv.MAX_QUERY_ROWS,
        timeoutMs: appEnv.QUERY_TIMEOUT_MS
      });

      const presentation = buildLlmPresentation(llmPlan, executed.rows);

      return {
        id: crypto.randomUUID(),
        question,
        answerText: presentation.answerText,
        datasetsUsed: executed.tablesUsed,
        generatedSql: executed.safeSql,
        engine: preferredEngine,
        kpis: presentation.kpis,
        chart: presentation.chart,
        table: {
          title: llmPlan.title ?? 'Query Results',
          columns: presentation.tableColumns,
          rows: executed.rows
        },
        rowCount: executed.rows.length,
        truncated: executed.truncated,
        executionTimeMs: executed.executionTimeMs,
        followUpSuggestions:
          llmPlan.followUpSuggestions.length > 0
            ? llmPlan.followUpSuggestions
            : CURATED_SAMPLE_QUESTIONS.slice(0, 3),
        createdAt: new Date().toISOString()
      };
    } catch (error) {
      // Preserve intentional user-facing validation errors
      if (error instanceof InvalidQuestionError || error instanceof UnsafeSqlError) {
        throw error;
      }
      // Otherwise gracefully fall back to the deterministic engine
      if (appEnv.NODE_ENV !== 'test') {
        const reason = error instanceof Error ? error.message : String(error);
        console.warn(`[AI fallback] ${preferredEngine} failed: ${reason}`);
      }
      fallbackNote = `Live ${preferredEngine.toUpperCase()} provider unavailable; answered via built-in deterministic banking SQL engine.`;
    }
  }

  // Deterministic banking NL-to-SQL engine
  const plan = buildDeterministicPlan(question);
  const executed = await executeSafeSelectQuery({
    db,
    sql: plan.sql,
    bindings: plan.bindings,
    maxRows: appEnv.MAX_QUERY_ROWS,
    timeoutMs: appEnv.QUERY_TIMEOUT_MS
  });

  const presentation = plan.buildPresentation(executed.rows);

  return {
    id: crypto.randomUUID(),
    question,
    answerText: presentation.answerText,
    datasetsUsed: executed.tablesUsed,
    generatedSql: executed.safeSql.replace(/\s+/g, ' ').trim(),
    engine: 'deterministic',
    engineNote: fallbackNote,
    kpis: presentation.kpis,
    chart: presentation.chart,
    table: {
      title: plan.tableTitle,
      columns: plan.tableColumns,
      rows: executed.rows
    },
    rowCount: executed.rows.length,
    truncated: executed.truncated,
    executionTimeMs: executed.executionTimeMs,
    followUpSuggestions: plan.followUpSuggestions,
    createdAt: new Date().toISOString()
  };
}
