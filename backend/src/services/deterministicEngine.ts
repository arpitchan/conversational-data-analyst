import type { ChartSpec, KpiCardData, TableColumn, ValueFormat } from '@analyst/shared';
import type { SqlRow } from './queryExecutor.js';
import { formatCurrency, formatNumber, formatPercent, toNumber } from '../utils/formatters.js';
import { InvalidQuestionError, UnsafeSqlError } from '../utils/errors.js';

export interface DeterministicQueryPlan {
  intentId: string;
  sql: string;
  bindings?: readonly (string | number)[];
  tableTitle: string;
  tableColumns: TableColumn[];
  followUpSuggestions: string[];
  buildPresentation: (rows: SqlRow[]) => {
    answerText: string;
    kpis: KpiCardData[];
    chart: ChartSpec | null;
  };
}

const CHART_COLORS = {
  teal: '#0f766e',
  indigo: '#4f46e5',
  amber: '#d97706',
  rose: '#e11d48',
  emerald: '#059669',
  sky: '#0284c7',
  slate: '#475569'
} as const;

const WORD_TO_NUM: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fifteen: 15,
  twenty: 20
};

function extractTopN(question: string, fallback = 5): number {
  const digitMatch = /\b(?:top|first|highest|best|largest|bottom|worst)\s+(\d{1,2})\b/i.exec(question);
  if (digitMatch && digitMatch[1]) {
    return Math.max(1, Math.min(25, Number.parseInt(digitMatch[1], 10)));
  }

  const wordMatch = /\b(?:top|first|highest|best|largest)\s+(one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)\b/i.exec(
    question
  );
  if (wordMatch && wordMatch[1]) {
    return WORD_TO_NUM[wordMatch[1].toLowerCase()] ?? fallback;
  }

  return fallback;
}

const DESTRUCTIVE_PROMPT_PATTERN =
  /\b(drop\s+table|delete\s+from|truncate\s+table|alter\s+table|insert\s+into|update\s+\w+\s+set|pragma\b|sqlite_master|information_schema|pg_catalog|union\s+select|--|;\s*(?:drop|delete|update|insert))\b/i;

const BANKING_DOMAIN_HINT =
  /\b(branch|branches|customer|customers|client|clients|onboard|onboarding|application|applications|segment|segments|retail|sme|corporate|wealth|transaction|transactions|payment|payments|wire|card|deposit|fx|loan|reject|rejection|rejections|approve|approval|approved|pending|review|kyc|risk|channel|channels|merchant|region|regions|processing|sla|flagged|reversed|volume|volumes|value|spend|revenue|overview|summary|kpi|bank|banking|credit)\b/i;

export function buildDeterministicPlan(rawQuestion: string): DeterministicQueryPlan {
  const question = rawQuestion.trim();
  const q = question.toLowerCase();

  // 1. Block obvious destructive / SQL-injection natural-language attempts immediately
  if (DESTRUCTIVE_PROMPT_PATTERN.test(question)) {
    throw new UnsafeSqlError(
      'Destructive, administrative, or schema-inspection queries are blocked. This analyst only supports read-only business questions.'
    );
  }

  // 2. Reject out-of-domain / gibberish questions gracefully
  if (question.length < 4 || !BANKING_DOMAIN_HINT.test(q)) {
    throw new InvalidQuestionError(
      'I can only answer analytical questions about the banking datasets (branches, customers, onboarding applications, and transactions). Try one of the suggested business questions below.'
    );
  }

  // 3. Monthly onboarding applications by customer segment
  if (
    (q.includes('month') || q.includes('trend') || q.includes('over time')) &&
    (q.includes('onboard') || q.includes('application')) &&
    (q.includes('segment') || (!q.includes('retail') && !q.includes('sme')))
  ) {
    return {
      intentId: 'monthly_onboarding_by_segment',
      sql: `
        SELECT
          application_month,
          SUM(CASE WHEN customer_segment = 'Retail' THEN 1 ELSE 0 END) AS retail,
          SUM(CASE WHEN customer_segment = 'SME' THEN 1 ELSE 0 END) AS sme,
          SUM(CASE WHEN customer_segment = 'Corporate' THEN 1 ELSE 0 END) AS corporate,
          SUM(CASE WHEN customer_segment = 'Wealth' THEN 1 ELSE 0 END) AS wealth,
          COUNT(*) AS total_applications
        FROM onboarding_applications
        GROUP BY application_month
        ORDER BY application_month ASC
      `,
      tableTitle: 'Monthly Onboarding Applications by Customer Segment',
      tableColumns: [
        { key: 'application_month', label: 'Month', format: 'text', align: 'left' },
        { key: 'retail', label: 'Retail', format: 'number', align: 'right' },
        { key: 'sme', label: 'SME', format: 'number', align: 'right' },
        { key: 'corporate', label: 'Corporate', format: 'number', align: 'right' },
        { key: 'wealth', label: 'Wealth', format: 'number', align: 'right' },
        { key: 'total_applications', label: 'Total', format: 'number', align: 'right' }
      ],
      followUpSuggestions: [
        'Compare retail and SME onboarding volumes.',
        'Which branches have the highest rejection rate?',
        'What are the top onboarding rejection reasons?'
      ],
      buildPresentation: (rows) => {
        const totalApps = rows.reduce((sum, r) => sum + toNumber(r.total_applications), 0);
        const totalRetail = rows.reduce((sum, r) => sum + toNumber(r.retail), 0);
        const totalSme = rows.reduce((sum, r) => sum + toNumber(r.sme), 0);
        const totalCorp = rows.reduce((sum, r) => sum + toNumber(r.corporate), 0);
        const totalWealth = rows.reduce((sum, r) => sum + toNumber(r.wealth), 0);
        const peakRow = rows.reduce(
          (best, r) => (toNumber(r.total_applications) > toNumber(best?.total_applications) ? r : best),
          rows[0]
        );
        const avgPerMonth = rows.length > 0 ? totalApps / rows.length : 0;

        const segmentTotals = [
          { name: 'Retail', count: totalRetail },
          { name: 'SME', count: totalSme },
          { name: 'Corporate', count: totalCorp },
          { name: 'Wealth', count: totalWealth }
        ].sort((a, b) => b.count - a.count);
        const leader = segmentTotals[0]!;

        return {
          answerText: `Across ${rows.length} months, the bank received ${formatNumber(totalApps)} onboarding applications (averaging ${avgPerMonth.toFixed(1)} per month). ${leader.name} led overall demand with ${formatNumber(leader.count)} applications (${((leader.count / Math.max(1, totalApps)) * 100).toFixed(1)}% share), followed by ${segmentTotals[1]!.name} (${formatNumber(segmentTotals[1]!.count)}). Monthly volume peaked in ${String(peakRow?.application_month ?? 'N/A')} with ${formatNumber(toNumber(peakRow?.total_applications))} applications.`,
          kpis: [
            {
              id: 'total-apps',
              label: 'Total Applications',
              value: totalApps,
              formattedValue: formatNumber(totalApps),
              format: 'number',
              subtitle: `Across ${rows.length} months`
            },
            {
              id: 'leading-segment',
              label: 'Leading Segment',
              value: leader.name,
              formattedValue: `${leader.name} (${formatNumber(leader.count)})`,
              format: 'text',
              subtitle: `${((leader.count / Math.max(1, totalApps)) * 100).toFixed(1)}% of total volume`
            },
            {
              id: 'peak-month',
              label: 'Peak Month',
              value: String(peakRow?.application_month ?? '—'),
              formattedValue: String(peakRow?.application_month ?? '—'),
              format: 'text',
              subtitle: `${formatNumber(toNumber(peakRow?.total_applications))} applications`
            },
            {
              id: 'monthly-avg',
              label: 'Monthly Average',
              value: Number(avgPerMonth.toFixed(1)),
              formattedValue: avgPerMonth.toFixed(1),
              format: 'number',
              subtitle: 'Applications per month'
            }
          ],
          chart: {
            type: 'line',
            title: 'Monthly Onboarding Applications by Customer Segment',
            subtitle: 'Application counts by month across all four segments',
            xKey: 'application_month',
            xLabel: 'Month',
            yLabel: 'Applications',
            valueFormat: 'number',
            series: [
              { key: 'retail', label: 'Retail', color: CHART_COLORS.teal },
              { key: 'sme', label: 'SME', color: CHART_COLORS.indigo },
              { key: 'corporate', label: 'Corporate', color: CHART_COLORS.amber },
              { key: 'wealth', label: 'Wealth', color: CHART_COLORS.rose }
            ],
            data: rows
          }
        };
      }
    };
  }

  // 4. Branches with highest rejection rate (or approval rate by branch)
  if (
    (q.includes('reject') || q.includes('decline') || q.includes('approval rate')) &&
    (q.includes('branch') || q.includes('region') || q.includes('which')) &&
    !q.includes('reason') &&
    !q.includes('why')
  ) {
    return {
      intentId: 'branch_rejection_rates',
      sql: `
        SELECT
          b.branch_name,
          b.region,
          COUNT(oa.id) AS total_applications,
          SUM(CASE WHEN oa.status = 'Rejected' THEN 1 ELSE 0 END) AS rejected_applications,
          SUM(CASE WHEN oa.status = 'Approved' THEN 1 ELSE 0 END) AS approved_applications,
          ROUND(
            CAST(100.0 * SUM(CASE WHEN oa.status = 'Rejected' THEN 1 ELSE 0 END) / NULLIF(COUNT(oa.id), 0) AS NUMERIC),
            2
          ) AS rejection_rate_pct
        FROM onboarding_applications oa
        INNER JOIN branches b ON oa.branch_id = b.id
        GROUP BY b.id, b.branch_name, b.region
        ORDER BY rejection_rate_pct DESC, rejected_applications DESC
      `,
      tableTitle: 'Onboarding Rejection Rate by Branch',
      tableColumns: [
        { key: 'branch_name', label: 'Branch', format: 'text', align: 'left' },
        { key: 'region', label: 'Region', format: 'text', align: 'left' },
        { key: 'total_applications', label: 'Total Apps', format: 'number', align: 'right' },
        { key: 'approved_applications', label: 'Approved', format: 'number', align: 'right' },
        { key: 'rejected_applications', label: 'Rejected', format: 'number', align: 'right' },
        { key: 'rejection_rate_pct', label: 'Rejection Rate', format: 'percent', align: 'right' }
      ],
      followUpSuggestions: [
        'What are the top onboarding rejection reasons?',
        'Show average onboarding processing time by branch.',
        'Which branches process the highest transaction value?'
      ],
      buildPresentation: (rows) => {
        const highest = rows[0];
        const lowest = rows[rows.length - 1];
        const totalApps = rows.reduce((sum, r) => sum + toNumber(r.total_applications), 0);
        const totalRejected = rows.reduce((sum, r) => sum + toNumber(r.rejected_applications), 0);
        const networkRate = totalApps > 0 ? (100 * totalRejected) / totalApps : 0;
        const second = rows[1];

        return {
          answerText: `${String(highest?.branch_name ?? 'N/A')} has the highest onboarding rejection rate at ${formatPercent(toNumber(highest?.rejection_rate_pct))} (${formatNumber(toNumber(highest?.rejected_applications))} rejected out of ${formatNumber(toNumber(highest?.total_applications))} applications), followed by ${String(second?.branch_name ?? 'N/A')} at ${formatPercent(toNumber(second?.rejection_rate_pct))}. Across the entire ${rows.length}-branch network, the average rejection rate is ${formatPercent(networkRate)}, with ${String(lowest?.branch_name ?? 'N/A')} achieving the lowest rate at ${formatPercent(toNumber(lowest?.rejection_rate_pct))}.`,
          kpis: [
            {
              id: 'highest-branch',
              label: 'Highest Rejection Rate',
              value: toNumber(highest?.rejection_rate_pct),
              formattedValue: formatPercent(toNumber(highest?.rejection_rate_pct)),
              format: 'percent',
              subtitle: String(highest?.branch_name ?? '—')
            },
            {
              id: 'network-avg',
              label: 'Network Rejection Rate',
              value: Number(networkRate.toFixed(1)),
              formattedValue: formatPercent(networkRate),
              format: 'percent',
              subtitle: `${formatNumber(totalRejected)} of ${formatNumber(totalApps)} apps`
            },
            {
              id: 'lowest-branch',
              label: 'Lowest Rejection Rate',
              value: toNumber(lowest?.rejection_rate_pct),
              formattedValue: formatPercent(toNumber(lowest?.rejection_rate_pct)),
              format: 'percent',
              subtitle: String(lowest?.branch_name ?? '—')
            },
            {
              id: 'total-rejected',
              label: 'Total Rejected',
              value: totalRejected,
              formattedValue: formatNumber(totalRejected),
              format: 'number',
              subtitle: `Across ${rows.length} branches`
            }
          ],
          chart: {
            type: 'bar',
            title: 'Onboarding Rejection Rate by Branch (%)',
            subtitle: 'Branches ranked from highest to lowest rejection rate',
            xKey: 'branch_name',
            xLabel: 'Branch',
            yLabel: 'Rejection Rate (%)',
            valueFormat: 'percent',
            series: [{ key: 'rejection_rate_pct', label: 'Rejection Rate (%)', color: CHART_COLORS.rose }],
            data: rows
          }
        };
      }
    };
  }

  // 5. Compare Retail and SME onboarding volumes
  if (
    q.includes('retail') &&
    q.includes('sme') &&
    (q.includes('onboard') || q.includes('application') || q.includes('volume') || q.includes('compare'))
  ) {
    return {
      intentId: 'compare_retail_sme_onboarding',
      sql: `
        SELECT
          application_month,
          SUM(CASE WHEN customer_segment = 'Retail' THEN 1 ELSE 0 END) AS retail_applications,
          SUM(CASE WHEN customer_segment = 'SME' THEN 1 ELSE 0 END) AS sme_applications,
          SUM(CASE WHEN customer_segment = 'Retail' AND status = 'Approved' THEN 1 ELSE 0 END) AS retail_approved,
          SUM(CASE WHEN customer_segment = 'SME' AND status = 'Approved' THEN 1 ELSE 0 END) AS sme_approved
        FROM onboarding_applications
        WHERE customer_segment IN ('Retail', 'SME')
        GROUP BY application_month
        ORDER BY application_month ASC
      `,
      tableTitle: 'Retail vs SME Monthly Onboarding Volumes',
      tableColumns: [
        { key: 'application_month', label: 'Month', format: 'text', align: 'left' },
        { key: 'retail_applications', label: 'Retail Volume', format: 'number', align: 'right' },
        { key: 'sme_applications', label: 'SME Volume', format: 'number', align: 'right' },
        { key: 'retail_approved', label: 'Retail Approved', format: 'number', align: 'right' },
        { key: 'sme_approved', label: 'SME Approved', format: 'number', align: 'right' }
      ],
      followUpSuggestions: [
        'Show monthly onboarding applications by customer segment.',
        'Compare onboarding channels across all segments.',
        'Average onboarding processing time by customer segment.'
      ],
      buildPresentation: (rows) => {
        const retailTotal = rows.reduce((s, r) => s + toNumber(r.retail_applications), 0);
        const smeTotal = rows.reduce((s, r) => s + toNumber(r.sme_applications), 0);
        const retailApproved = rows.reduce((s, r) => s + toNumber(r.retail_approved), 0);
        const smeApproved = rows.reduce((s, r) => s + toNumber(r.sme_approved), 0);
        const retailApprovalPct = retailTotal > 0 ? (100 * retailApproved) / retailTotal : 0;
        const smeApprovalPct = smeTotal > 0 ? (100 * smeApproved) / smeTotal : 0;
        const ratio = smeTotal > 0 ? retailTotal / smeTotal : 0;
        const diff = retailTotal - smeTotal;

        return {
          answerText: `Retail onboarding volume totaled ${formatNumber(retailTotal)} applications compared to ${formatNumber(smeTotal)} for SME (${diff >= 0 ? `Retail leads by ${formatNumber(diff)} applications` : `SME leads by ${formatNumber(Math.abs(diff))} applications`}, a ${ratio.toFixed(2)}x Retail-to-SME ratio). Retail achieved a ${formatPercent(retailApprovalPct)} approval rate versus ${formatPercent(smeApprovalPct)} for SME.`,
          kpis: [
            {
              id: 'retail-volume',
              label: 'Retail Volume',
              value: retailTotal,
              formattedValue: formatNumber(retailTotal),
              format: 'number',
              subtitle: `${formatPercent(retailApprovalPct)} approval rate`
            },
            {
              id: 'sme-volume',
              label: 'SME Volume',
              value: smeTotal,
              formattedValue: formatNumber(smeTotal),
              format: 'number',
              subtitle: `${formatPercent(smeApprovalPct)} approval rate`
            },
            {
              id: 'retail-sme-ratio',
              label: 'Retail / SME Ratio',
              value: Number(ratio.toFixed(2)),
              formattedValue: `${ratio.toFixed(2)}x`,
              format: 'text',
              subtitle: `${diff >= 0 ? '+' : ''}${formatNumber(diff)} net difference`
            },
            {
              id: 'combined-volume',
              label: 'Combined Volume',
              value: retailTotal + smeTotal,
              formattedValue: formatNumber(retailTotal + smeTotal),
              format: 'number',
              subtitle: 'Retail + SME applications'
            }
          ],
          chart: {
            type: 'bar',
            title: 'Retail vs SME Onboarding Volume by Month',
            subtitle: 'Side-by-side monthly application counts',
            xKey: 'application_month',
            xLabel: 'Month',
            yLabel: 'Applications',
            valueFormat: 'number',
            series: [
              { key: 'retail_applications', label: 'Retail', color: CHART_COLORS.teal },
              { key: 'sme_applications', label: 'SME', color: CHART_COLORS.indigo }
            ],
            data: rows
          }
        };
      }
    };
  }

  // 6. Top N customers by transaction value
  if (
    (q.includes('customer') || q.includes('client')) &&
    (q.includes('transaction') || q.includes('value') || q.includes('spend') || q.includes('top') || q.includes('highest'))
  ) {
    const topN = extractTopN(question, 5);
    return {
      intentId: 'top_customers_by_transaction_value',
      sql: `
        SELECT
          c.customer_code,
          c.full_name,
          c.segment,
          b.branch_name,
          COUNT(t.id) AS transaction_count,
          ROUND(CAST(SUM(t.amount) AS NUMERIC), 2) AS total_transaction_value,
          ROUND(CAST(AVG(t.amount) AS NUMERIC), 2) AS avg_transaction_value
        FROM transactions t
        INNER JOIN customers c ON t.customer_id = c.id
        INNER JOIN branches b ON c.branch_id = b.id
        WHERE t.status = 'Completed'
        GROUP BY c.id, c.customer_code, c.full_name, c.segment, b.branch_name
        ORDER BY total_transaction_value DESC
        LIMIT ?
      `,
      bindings: [topN],
      tableTitle: `Top ${topN} Customers by Completed Transaction Value`,
      tableColumns: [
        { key: 'customer_code', label: 'Code', format: 'text', align: 'left' },
        { key: 'full_name', label: 'Customer', format: 'text', align: 'left' },
        { key: 'segment', label: 'Segment', format: 'text', align: 'left' },
        { key: 'branch_name', label: 'Home Branch', format: 'text', align: 'left' },
        { key: 'transaction_count', label: 'Txns', format: 'number', align: 'right' },
        { key: 'total_transaction_value', label: 'Total Value', format: 'currency', align: 'right' },
        { key: 'avg_transaction_value', label: 'Avg Value', format: 'currency', align: 'right' }
      ],
      followUpSuggestions: [
        'Show monthly transaction value trends across 2025.',
        'Break down transaction value by transaction type.',
        'Which branches process the most transaction value?'
      ],
      buildPresentation: (rows) => {
        const leader = rows[0];
        const combinedValue = rows.reduce((s, r) => s + toNumber(r.total_transaction_value), 0);
        const combinedCount = rows.reduce((s, r) => s + toNumber(r.transaction_count), 0);
        const avgPerTxn = combinedCount > 0 ? combinedValue / combinedCount : 0;

        return {
          answerText: `${String(leader?.full_name ?? 'N/A')} (${String(leader?.segment ?? '')}) ranks #1 by completed transaction value at ${formatCurrency(toNumber(leader?.total_transaction_value))} across ${formatNumber(toNumber(leader?.transaction_count))} transactions. Together, the top ${rows.length} customers generated ${formatCurrency(combinedValue)} across ${formatNumber(combinedCount)} completed transactions (averaging ${formatCurrency(avgPerTxn)} per transaction).`,
          kpis: [
            {
              id: 'top-customer',
              label: '#1 Customer Value',
              value: toNumber(leader?.total_transaction_value),
              formattedValue: formatCurrency(toNumber(leader?.total_transaction_value)),
              format: 'currency',
              subtitle: String(leader?.full_name ?? '—')
            },
            {
              id: 'combined-top-value',
              label: `Top ${rows.length} Combined Value`,
              value: combinedValue,
              formattedValue: formatCurrency(combinedValue),
              format: 'currency',
              subtitle: 'Completed transactions'
            },
            {
              id: 'combined-tx-count',
              label: 'Total Transactions',
              value: combinedCount,
              formattedValue: formatNumber(combinedCount),
              format: 'number',
              subtitle: `Across top ${rows.length} customers`
            },
            {
              id: 'avg-tx-size',
              label: 'Avg Transaction Size',
              value: avgPerTxn,
              formattedValue: formatCurrency(avgPerTxn),
              format: 'currency',
              subtitle: 'Mean value per transaction'
            }
          ],
          chart: {
            type: 'bar',
            title: `Top ${rows.length} Customers by Transaction Value (USD)`,
            subtitle: 'Ranked by total completed transaction value',
            xKey: 'full_name',
            xLabel: 'Customer',
            yLabel: 'Transaction Value ($)',
            valueFormat: 'currency',
            series: [
              { key: 'total_transaction_value', label: 'Total Value', color: CHART_COLORS.teal }
            ],
            data: rows
          }
        };
      }
    };
  }

  // 7. Rejection reasons breakdown
  if ((q.includes('reject') || q.includes('decline')) && (q.includes('reason') || q.includes('why') || q.includes('cause'))) {
    return {
      intentId: 'onboarding_rejection_reasons',
      sql: `
        SELECT
          COALESCE(rejection_reason, 'Unspecified') AS rejection_reason,
          COUNT(*) AS rejected_count,
          ROUND(CAST(AVG(processing_days) AS NUMERIC), 1) AS avg_processing_days
        FROM onboarding_applications
        WHERE status = 'Rejected'
        GROUP BY rejection_reason
        ORDER BY rejected_count DESC
      `,
      tableTitle: 'Onboarding Applications by Rejection Reason',
      tableColumns: [
        { key: 'rejection_reason', label: 'Rejection Reason', format: 'text', align: 'left' },
        { key: 'rejected_count', label: 'Rejected Apps', format: 'number', align: 'right' },
        { key: 'avg_processing_days', label: 'Avg Days to Decision', format: 'number', align: 'right' }
      ],
      followUpSuggestions: [
        'Which branches have the highest rejection rate?',
        'Show monthly onboarding applications by customer segment.',
        'Compare onboarding channels across all segments.'
      ],
      buildPresentation: (rows) => {
        const total = rows.reduce((s, r) => s + toNumber(r.rejected_count), 0);
        const top = rows[0];
        const share = total > 0 ? (100 * toNumber(top?.rejected_count)) / total : 0;

        return {
          answerText: `"${String(top?.rejection_reason ?? 'N/A')}" is the leading cause of onboarding rejections with ${formatNumber(toNumber(top?.rejected_count))} cases (${formatPercent(share)} of all ${formatNumber(total)} rejected applications).`,
          kpis: [
            {
              id: 'top-reason',
              label: 'Top Rejection Driver',
              value: String(top?.rejection_reason ?? '—'),
              formattedValue: String(top?.rejection_reason ?? '—'),
              format: 'text',
              subtitle: `${formatNumber(toNumber(top?.rejected_count))} cases (${formatPercent(share)})`
            },
            {
              id: 'total-rejections',
              label: 'Total Rejections',
              value: total,
              formattedValue: formatNumber(total),
              format: 'number',
              subtitle: `Across ${rows.length} reason categories`
            }
          ],
          chart: {
            type: 'bar',
            title: 'Rejected Onboarding Applications by Reason',
            xKey: 'rejection_reason',
            yLabel: 'Rejected Applications',
            valueFormat: 'number',
            series: [{ key: 'rejected_count', label: 'Rejected Count', color: CHART_COLORS.rose }],
            data: rows
          }
        };
      }
    };
  }

  // 8. Monthly transaction volume / value trend
  if (
    (q.includes('month') || q.includes('trend') || q.includes('over time')) &&
    (q.includes('transaction') || q.includes('payment') || q.includes('value') || q.includes('revenue'))
  ) {
    return {
      intentId: 'monthly_transaction_trend',
      sql: `
        SELECT
          transaction_month,
          COUNT(*) AS transaction_count,
          ROUND(CAST(SUM(amount) AS NUMERIC), 2) AS total_value,
          ROUND(CAST(AVG(amount) AS NUMERIC), 2) AS avg_value
        FROM transactions
        WHERE status = 'Completed'
        GROUP BY transaction_month
        ORDER BY transaction_month ASC
      `,
      tableTitle: 'Monthly Completed Transaction Volume & Value',
      tableColumns: [
        { key: 'transaction_month', label: 'Month', format: 'text', align: 'left' },
        { key: 'transaction_count', label: 'Transactions', format: 'number', align: 'right' },
        { key: 'total_value', label: 'Total Value', format: 'currency', align: 'right' },
        { key: 'avg_value', label: 'Avg Ticket', format: 'currency', align: 'right' }
      ],
      followUpSuggestions: [
        'Show the top five customers by transaction value.',
        'Break down transaction value by transaction type.',
        'Show flagged and reversed transactions by branch.'
      ],
      buildPresentation: (rows) => {
        const totalValue = rows.reduce((s, r) => s + toNumber(r.total_value), 0);
        const totalCount = rows.reduce((s, r) => s + toNumber(r.transaction_count), 0);
        const peak = rows.reduce(
          (best, r) => (toNumber(r.total_value) > toNumber(best?.total_value) ? r : best),
          rows[0]
        );

        return {
          answerText: `Completed transactions totaled ${formatCurrency(totalValue)} across ${formatNumber(totalCount)} payments over ${rows.length} months. Monthly transaction value peaked in ${String(peak?.transaction_month ?? 'N/A')} at ${formatCurrency(toNumber(peak?.total_value))}.`,
          kpis: [
            {
              id: 'total-tx-value',
              label: 'Total Transaction Value',
              value: totalValue,
              formattedValue: formatCurrency(totalValue),
              format: 'currency',
              subtitle: 'Completed transactions'
            },
            {
              id: 'total-tx-count',
              label: 'Transaction Count',
              value: totalCount,
              formattedValue: formatNumber(totalCount),
              format: 'number',
              subtitle: `Across ${rows.length} months`
            },
            {
              id: 'peak-tx-month',
              label: 'Peak Value Month',
              value: String(peak?.transaction_month ?? '—'),
              formattedValue: String(peak?.transaction_month ?? '—'),
              format: 'text',
              subtitle: formatCurrency(toNumber(peak?.total_value))
            },
            {
              id: 'monthly-avg-val',
              label: 'Avg Monthly Value',
              value: rows.length > 0 ? totalValue / rows.length : 0,
              formattedValue: formatCurrency(rows.length > 0 ? totalValue / rows.length : 0),
              format: 'currency',
              subtitle: 'Per month'
            }
          ],
          chart: {
            type: 'line',
            title: 'Monthly Completed Transaction Value (USD)',
            subtitle: 'Total settled value per month',
            xKey: 'transaction_month',
            xLabel: 'Month',
            yLabel: 'Total Value ($)',
            valueFormat: 'currency',
            series: [{ key: 'total_value', label: 'Transaction Value', color: CHART_COLORS.indigo }],
            data: rows
          }
        };
      }
    };
  }

  // 9. Flagged / reversed transactions (compliance & risk monitoring)
  if (q.includes('flag') || q.includes('revers') || q.includes('suspicious') || q.includes('fraud')) {
    return {
      intentId: 'flagged_transactions_by_branch',
      sql: `
        SELECT
          b.branch_name,
          b.region,
          SUM(CASE WHEN t.status = 'Flagged' THEN 1 ELSE 0 END) AS flagged_count,
          SUM(CASE WHEN t.status = 'Reversed' THEN 1 ELSE 0 END) AS reversed_count,
          ROUND(CAST(SUM(CASE WHEN t.status IN ('Flagged', 'Reversed') THEN t.amount ELSE 0 END) AS NUMERIC), 2) AS exception_value
        FROM transactions t
        INNER JOIN branches b ON t.branch_id = b.id
        GROUP BY b.id, b.branch_name, b.region
        ORDER BY exception_value DESC
      `,
      tableTitle: 'Flagged & Reversed Transactions by Branch',
      tableColumns: [
        { key: 'branch_name', label: 'Branch', format: 'text', align: 'left' },
        { key: 'region', label: 'Region', format: 'text', align: 'left' },
        { key: 'flagged_count', label: 'Flagged', format: 'number', align: 'right' },
        { key: 'reversed_count', label: 'Reversed', format: 'number', align: 'right' },
        { key: 'exception_value', label: 'Exception Value', format: 'currency', align: 'right' }
      ],
      followUpSuggestions: [
        'Show customer distribution by risk tier.',
        'Which branches have the highest rejection rate?',
        'Show the top five customers by transaction value.'
      ],
      buildPresentation: (rows) => {
        const flagged = rows.reduce((s, r) => s + toNumber(r.flagged_count), 0);
        const reversed = rows.reduce((s, r) => s + toNumber(r.reversed_count), 0);
        const totalValue = rows.reduce((s, r) => s + toNumber(r.exception_value), 0);
        const top = rows[0];

        return {
          answerText: `There are ${formatNumber(flagged)} flagged and ${formatNumber(reversed)} reversed transactions totaling ${formatCurrency(totalValue)} in exception exposure. ${String(top?.branch_name ?? 'N/A')} accounts for the largest exception value at ${formatCurrency(toNumber(top?.exception_value))}.`,
          kpis: [
            {
              id: 'flagged-total',
              label: 'Flagged Transactions',
              value: flagged,
              formattedValue: formatNumber(flagged),
              format: 'number'
            },
            {
              id: 'reversed-total',
              label: 'Reversed Transactions',
              value: reversed,
              formattedValue: formatNumber(reversed),
              format: 'number'
            },
            {
              id: 'exception-value',
              label: 'Total Exception Value',
              value: totalValue,
              formattedValue: formatCurrency(totalValue),
              format: 'currency'
            }
          ],
          chart: {
            type: 'bar',
            title: 'Flagged & Reversed Transaction Count by Branch',
            xKey: 'branch_name',
            yLabel: 'Transactions',
            valueFormat: 'number',
            series: [
              { key: 'flagged_count', label: 'Flagged', color: CHART_COLORS.rose },
              { key: 'reversed_count', label: 'Reversed', color: CHART_COLORS.amber }
            ],
            data: rows
          }
        };
      }
    };
  }

  // 10. Transactions by type / payment rail or merchant category
  if (
    (q.includes('transaction') || q.includes('payment') || q.includes('wire') || q.includes('card')) &&
    (q.includes('type') || q.includes('rail') || q.includes('method') || q.includes('category') || q.includes('merchant') || q.includes('breakdown') || q.includes('break down'))
  ) {
    const byMerchant = q.includes('merchant') || q.includes('category');
    const groupCol = byMerchant ? 'merchant_category' : 'transaction_type';
    const label = byMerchant ? 'Merchant Category' : 'Transaction Type';

    return {
      intentId: byMerchant ? 'transactions_by_merchant_category' : 'transactions_by_type',
      sql: `
        SELECT
          ${groupCol} AS category,
          COUNT(*) AS transaction_count,
          ROUND(CAST(SUM(amount) AS NUMERIC), 2) AS total_value,
          ROUND(CAST(AVG(amount) AS NUMERIC), 2) AS avg_value
        FROM transactions
        WHERE status = 'Completed'
        GROUP BY ${groupCol}
        ORDER BY total_value DESC
      `,
      tableTitle: `Completed Transactions by ${label}`,
      tableColumns: [
        { key: 'category', label, format: 'text', align: 'left' },
        { key: 'transaction_count', label: 'Txns', format: 'number', align: 'right' },
        { key: 'total_value', label: 'Total Value', format: 'currency', align: 'right' },
        { key: 'avg_value', label: 'Avg Ticket', format: 'currency', align: 'right' }
      ],
      followUpSuggestions: [
        'Show monthly transaction value trends.',
        'Show the top five customers by transaction value.',
        'Which branches process the most transaction value?'
      ],
      buildPresentation: (rows) => {
        const totalValue = rows.reduce((s, r) => s + toNumber(r.total_value), 0);
        const top = rows[0];
        const share = totalValue > 0 ? (100 * toNumber(top?.total_value)) / totalValue : 0;

        return {
          answerText: `${String(top?.category ?? 'N/A')} leads completed transaction volume with ${formatCurrency(toNumber(top?.total_value))} (${formatPercent(share)} of the ${formatCurrency(totalValue)} total) across ${formatNumber(toNumber(top?.transaction_count))} transactions.`,
          kpis: [
            {
              id: 'top-cat',
              label: `Top ${label}`,
              value: String(top?.category ?? '—'),
              formattedValue: String(top?.category ?? '—'),
              format: 'text',
              subtitle: `${formatCurrency(toNumber(top?.total_value))} (${formatPercent(share)})`
            },
            {
              id: 'total-val',
              label: 'Total Settled Value',
              value: totalValue,
              formattedValue: formatCurrency(totalValue),
              format: 'currency',
              subtitle: `${rows.length} categories`
            }
          ],
          chart: {
            type: 'bar',
            title: `Completed Transaction Value by ${label}`,
            xKey: 'category',
            yLabel: 'Total Value ($)',
            valueFormat: 'currency',
            series: [{ key: 'total_value', label: 'Total Value', color: CHART_COLORS.indigo }],
            data: rows
          }
        };
      }
    };
  }

  // 11. Transaction value by branch or region
  if (
    (q.includes('branch') || q.includes('region')) &&
    (q.includes('transaction') || q.includes('value') || q.includes('volume') || q.includes('performance'))
  ) {
    const byRegion = q.includes('region') && !q.includes('branch');
    const groupExpr = byRegion ? 'b.region' : 'b.branch_name';
    const label = byRegion ? 'Region' : 'Branch';

    return {
      intentId: byRegion ? 'transactions_by_region' : 'transactions_by_branch',
      sql: `
        SELECT
          ${groupExpr} AS location_name,
          COUNT(t.id) AS transaction_count,
          ROUND(CAST(SUM(t.amount) AS NUMERIC), 2) AS total_value,
          ROUND(CAST(AVG(t.amount) AS NUMERIC), 2) AS avg_value
        FROM transactions t
        INNER JOIN branches b ON t.branch_id = b.id
        WHERE t.status = 'Completed'
        GROUP BY ${groupExpr}
        ORDER BY total_value DESC
      `,
      tableTitle: `Completed Transaction Value by ${label}`,
      tableColumns: [
        { key: 'location_name', label, format: 'text', align: 'left' },
        { key: 'transaction_count', label: 'Transactions', format: 'number', align: 'right' },
        { key: 'total_value', label: 'Total Value', format: 'currency', align: 'right' },
        { key: 'avg_value', label: 'Avg Value', format: 'currency', align: 'right' }
      ],
      followUpSuggestions: [
        'Which branches have the highest rejection rate?',
        'Show the top five customers by transaction value.',
        'Show flagged and reversed transactions by branch.'
      ],
      buildPresentation: (rows) => {
        const top = rows[0];
        const total = rows.reduce((s, r) => s + toNumber(r.total_value), 0);

        const pluralLabel = byRegion ? 'regions' : 'branches';
        return {
          answerText: `${String(top?.location_name ?? 'N/A')} leads all ${pluralLabel} with ${formatCurrency(toNumber(top?.total_value))} in completed transaction value across ${formatNumber(toNumber(top?.transaction_count))} transactions (out of ${formatCurrency(total)} network-wide).`,
          kpis: [
            {
              id: 'leading-loc',
              label: `Top ${label}`,
              value: toNumber(top?.total_value),
              formattedValue: formatCurrency(toNumber(top?.total_value)),
              format: 'currency',
              subtitle: String(top?.location_name ?? '—')
            },
            {
              id: 'network-val',
              label: 'Network Total Value',
              value: total,
              formattedValue: formatCurrency(total),
              format: 'currency',
              subtitle: `${rows.length} ${label.toLowerCase()}s`
            }
          ],
          chart: {
            type: 'bar',
            title: `Completed Transaction Value by ${label} (USD)`,
            xKey: 'location_name',
            yLabel: 'Total Value ($)',
            valueFormat: 'currency',
            series: [{ key: 'total_value', label: 'Total Value', color: CHART_COLORS.emerald }],
            data: rows
          }
        };
      }
    };
  }

  // 12. Onboarding channels comparison
  if (q.includes('channel') || q.includes('mobile app') || q.includes('web portal')) {
    return {
      intentId: 'onboarding_by_channel',
      sql: `
        SELECT
          channel,
          COUNT(*) AS total_applications,
          SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved_applications,
          SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) AS rejected_applications,
          ROUND(
            CAST(100.0 * SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0) AS NUMERIC),
            1
          ) AS approval_rate_pct
        FROM onboarding_applications
        GROUP BY channel
        ORDER BY total_applications DESC
      `,
      tableTitle: 'Onboarding Applications by Submission Channel',
      tableColumns: [
        { key: 'channel', label: 'Channel', format: 'text', align: 'left' },
        { key: 'total_applications', label: 'Total Apps', format: 'number', align: 'right' },
        { key: 'approved_applications', label: 'Approved', format: 'number', align: 'right' },
        { key: 'rejected_applications', label: 'Rejected', format: 'number', align: 'right' },
        { key: 'approval_rate_pct', label: 'Approval Rate', format: 'percent', align: 'right' }
      ],
      followUpSuggestions: [
        'Show monthly onboarding applications by customer segment.',
        'Average onboarding processing time by customer segment.',
        'Which branches have the highest rejection rate?'
      ],
      buildPresentation: (rows) => {
        const top = rows[0];
        const total = rows.reduce((s, r) => s + toNumber(r.total_applications), 0);

        return {
          answerText: `${String(top?.channel ?? 'N/A')} is the highest-volume onboarding channel with ${formatNumber(toNumber(top?.total_applications))} applications (${formatPercent((100 * toNumber(top?.total_applications)) / Math.max(1, total))} of total) and a ${formatPercent(toNumber(top?.approval_rate_pct))} approval rate.`,
          kpis: [
            {
              id: 'top-channel',
              label: 'Top Channel',
              value: String(top?.channel ?? '—'),
              formattedValue: String(top?.channel ?? '—'),
              format: 'text',
              subtitle: `${formatNumber(toNumber(top?.total_applications))} applications`
            },
            {
              id: 'total-channel-apps',
              label: 'Total Applications',
              value: total,
              formattedValue: formatNumber(total),
              format: 'number',
              subtitle: `Across ${rows.length} channels`
            }
          ],
          chart: {
            type: 'bar',
            title: 'Onboarding Volume by Channel',
            xKey: 'channel',
            yLabel: 'Applications',
            valueFormat: 'number',
            series: [
              { key: 'approved_applications', label: 'Approved', color: CHART_COLORS.emerald },
              { key: 'rejected_applications', label: 'Rejected', color: CHART_COLORS.rose }
            ],
            data: rows
          }
        };
      }
    };
  }

  // 13. Processing time / SLA analysis
  if (q.includes('processing') || q.includes('sla') || q.includes('turnaround') || q.includes('slowest') || q.includes('fastest') || q.includes('days')) {
    const byBranch = q.includes('branch');
    return {
      intentId: byBranch ? 'processing_time_by_branch' : 'processing_time_by_segment',
      sql: byBranch
        ? `
          SELECT
            b.branch_name AS group_name,
            COUNT(oa.id) AS total_applications,
            ROUND(CAST(AVG(oa.processing_days) AS NUMERIC), 1) AS avg_processing_days,
            MAX(oa.processing_days) AS max_processing_days
          FROM onboarding_applications oa
          INNER JOIN branches b ON oa.branch_id = b.id
          GROUP BY b.id, b.branch_name
          ORDER BY avg_processing_days DESC
        `
        : `
          SELECT
            customer_segment AS group_name,
            COUNT(*) AS total_applications,
            ROUND(CAST(AVG(processing_days) AS NUMERIC), 1) AS avg_processing_days,
            MAX(processing_days) AS max_processing_days
          FROM onboarding_applications
          GROUP BY customer_segment
          ORDER BY avg_processing_days DESC
        `,
      tableTitle: `Average Onboarding Processing Time by ${byBranch ? 'Branch' : 'Customer Segment'}`,
      tableColumns: [
        { key: 'group_name', label: byBranch ? 'Branch' : 'Segment', format: 'text', align: 'left' },
        { key: 'total_applications', label: 'Applications', format: 'number', align: 'right' },
        { key: 'avg_processing_days', label: 'Avg Days', format: 'number', align: 'right' },
        { key: 'max_processing_days', label: 'Max Days', format: 'number', align: 'right' }
      ],
      followUpSuggestions: [
        'Which branches have the highest rejection rate?',
        'Compare retail and SME onboarding volumes.',
        'Compare onboarding channels across all segments.'
      ],
      buildPresentation: (rows) => {
        const slowest = rows[0];
        const fastest = rows[rows.length - 1];

        return {
          answerText: `${String(slowest?.group_name ?? 'N/A')} has the longest average onboarding turnaround at ${toNumber(slowest?.avg_processing_days).toFixed(1)} days, while ${String(fastest?.group_name ?? 'N/A')} is fastest at ${toNumber(fastest?.avg_processing_days).toFixed(1)} days.`,
          kpis: [
            {
              id: 'slowest-sla',
              label: 'Longest Avg Turnaround',
              value: toNumber(slowest?.avg_processing_days),
              formattedValue: `${toNumber(slowest?.avg_processing_days).toFixed(1)} days`,
              format: 'text',
              subtitle: String(slowest?.group_name ?? '—')
            },
            {
              id: 'fastest-sla',
              label: 'Fastest Avg Turnaround',
              value: toNumber(fastest?.avg_processing_days),
              formattedValue: `${toNumber(fastest?.avg_processing_days).toFixed(1)} days`,
              format: 'text',
              subtitle: String(fastest?.group_name ?? '—')
            }
          ],
          chart: {
            type: 'bar',
            title: `Average Onboarding Processing Days by ${byBranch ? 'Branch' : 'Segment'}`,
            xKey: 'group_name',
            yLabel: 'Days',
            valueFormat: 'number',
            series: [{ key: 'avg_processing_days', label: 'Avg Days', color: CHART_COLORS.amber }],
            data: rows
          }
        };
      }
    };
  }

  // 14. Onboarding summary across all customer segments
  if (q.includes('onboard') || q.includes('application')) {
    return {
      intentId: 'onboarding_summary_by_segment',
      sql: `
        SELECT
          customer_segment,
          COUNT(*) AS total_applications,
          SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved,
          SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) AS rejected,
          SUM(CASE WHEN status IN ('Pending', 'In Review') THEN 1 ELSE 0 END) AS in_progress,
          ROUND(
            CAST(100.0 * SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0) AS NUMERIC),
            1
          ) AS approval_rate_pct
        FROM onboarding_applications
        GROUP BY customer_segment
        ORDER BY total_applications DESC
      `,
      tableTitle: 'Onboarding Applications Summary by Customer Segment',
      tableColumns: [
        { key: 'customer_segment', label: 'Segment', format: 'text', align: 'left' },
        { key: 'total_applications', label: 'Total', format: 'number', align: 'right' },
        { key: 'approved', label: 'Approved', format: 'number', align: 'right' },
        { key: 'rejected', label: 'Rejected', format: 'number', align: 'right' },
        { key: 'in_progress', label: 'Pending / Review', format: 'number', align: 'right' },
        { key: 'approval_rate_pct', label: 'Approval Rate', format: 'percent', align: 'right' }
      ],
      followUpSuggestions: [
        'Show monthly onboarding applications by customer segment.',
        'Compare retail and SME onboarding volumes.',
        'Which branches have the highest rejection rate?'
      ],
      buildPresentation: (rows) => {
        const total = rows.reduce((s, r) => s + toNumber(r.total_applications), 0);
        const approved = rows.reduce((s, r) => s + toNumber(r.approved), 0);
        const rejected = rows.reduce((s, r) => s + toNumber(r.rejected), 0);
        const top = rows[0];

        return {
          answerText: `Across all segments, the bank processed ${formatNumber(total)} onboarding applications: ${formatNumber(approved)} approved (${formatPercent((100 * approved) / Math.max(1, total))}) and ${formatNumber(rejected)} rejected. ${String(top?.customer_segment ?? 'N/A')} leads volume with ${formatNumber(toNumber(top?.total_applications))} applications.`,
          kpis: [
            {
              id: 'all-apps',
              label: 'Total Applications',
              value: total,
              formattedValue: formatNumber(total),
              format: 'number'
            },
            {
              id: 'approved-apps',
              label: 'Approved',
              value: approved,
              formattedValue: formatNumber(approved),
              format: 'number',
              subtitle: formatPercent((100 * approved) / Math.max(1, total))
            },
            {
              id: 'rejected-apps',
              label: 'Rejected',
              value: rejected,
              formattedValue: formatNumber(rejected),
              format: 'number',
              subtitle: formatPercent((100 * rejected) / Math.max(1, total))
            }
          ],
          chart: {
            type: 'bar',
            title: 'Onboarding Applications by Segment & Outcome',
            xKey: 'customer_segment',
            yLabel: 'Applications',
            valueFormat: 'number',
            series: [
              { key: 'approved', label: 'Approved', color: CHART_COLORS.emerald },
              { key: 'rejected', label: 'Rejected', color: CHART_COLORS.rose },
              { key: 'in_progress', label: 'Pending / Review', color: CHART_COLORS.amber }
            ],
            data: rows
          }
        };
      }
    };
  }

  // 15. Customer distribution by risk tier, KYC status, or segment
  if (q.includes('customer') || q.includes('client') || q.includes('kyc') || q.includes('risk')) {
    const dim = q.includes('kyc')
      ? { col: 'kyc_status', label: 'KYC Status' }
      : q.includes('risk')
        ? { col: 'risk_tier', label: 'Risk Tier' }
        : { col: 'segment', label: 'Customer Segment' };

    return {
      intentId: `customers_by_${dim.col}`,
      sql: `
        SELECT
          ${dim.col} AS category,
          COUNT(*) AS customer_count
        FROM customers
        GROUP BY ${dim.col}
        ORDER BY customer_count DESC
      `,
      tableTitle: `Customers by ${dim.label}`,
      tableColumns: [
        { key: 'category', label: dim.label, format: 'text', align: 'left' },
        { key: 'customer_count', label: 'Customers', format: 'number', align: 'right' }
      ],
      followUpSuggestions: [
        'Show the top five customers by transaction value.',
        'Show flagged and reversed transactions by branch.',
        'Show monthly onboarding applications by customer segment.'
      ],
      buildPresentation: (rows) => {
        const total = rows.reduce((s, r) => s + toNumber(r.customer_count), 0);
        const top = rows[0];
        return {
          answerText: `The bank currently serves ${formatNumber(total)} active customers. By ${dim.label.toLowerCase()}, ${String(top?.category ?? 'N/A')} is the largest group with ${formatNumber(toNumber(top?.customer_count))} customers (${formatPercent((100 * toNumber(top?.customer_count)) / Math.max(1, total))}).`,
          kpis: [
            {
              id: 'total-customers',
              label: 'Active Customers',
              value: total,
              formattedValue: formatNumber(total),
              format: 'number'
            },
            {
              id: 'top-cust-group',
              label: `Largest ${dim.label}`,
              value: String(top?.category ?? '—'),
              formattedValue: `${String(top?.category ?? '—')} (${formatNumber(toNumber(top?.customer_count))})`,
              format: 'text'
            }
          ],
          chart: {
            type: 'bar',
            title: `Customer Distribution by ${dim.label}`,
            xKey: 'category',
            yLabel: 'Customers',
            valueFormat: 'number',
            series: [{ key: 'customer_count', label: 'Customers', color: CHART_COLORS.sky }],
            data: rows
          }
        };
      }
    };
  }

  // 16. Fallback banking executive summary (for broad questions like "overview of banking data" / "summary")
  return {
    intentId: 'banking_executive_summary',
    sql: `
      SELECT
        b.branch_name,
        b.region,
        COUNT(DISTINCT c.id) AS active_customers,
        COUNT(t.id) AS completed_transactions,
        ROUND(CAST(COALESCE(SUM(t.amount), 0) AS NUMERIC), 2) AS total_transaction_value
      FROM branches b
      LEFT JOIN customers c ON c.branch_id = b.id
      LEFT JOIN transactions t ON t.customer_id = c.id AND t.status = 'Completed'
      GROUP BY b.id, b.branch_name, b.region
      ORDER BY total_transaction_value DESC
    `,
    tableTitle: 'Branch Network Executive Overview',
    tableColumns: [
      { key: 'branch_name', label: 'Branch', format: 'text', align: 'left' },
      { key: 'region', label: 'Region', format: 'text', align: 'left' },
      { key: 'active_customers', label: 'Customers', format: 'number', align: 'right' },
      { key: 'completed_transactions', label: 'Transactions', format: 'number', align: 'right' },
      { key: 'total_transaction_value', label: 'Total Value', format: 'currency', align: 'right' }
    ],
    followUpSuggestions: [
      'Show monthly onboarding applications by customer segment.',
      'Which branches have the highest rejection rate?',
      'Compare retail and SME onboarding volumes.',
      'Show the top five customers by transaction value.'
    ],
    buildPresentation: (rows) => {
      const totalVal = rows.reduce((s, r) => s + toNumber(r.total_transaction_value), 0);
      const totalCust = rows.reduce((s, r) => s + toNumber(r.active_customers), 0);
      const totalTx = rows.reduce((s, r) => s + toNumber(r.completed_transactions), 0);
      const top = rows[0];

      return {
        answerText: `Across ${rows.length} banking branches, ${formatNumber(totalCust)} active customers completed ${formatNumber(totalTx)} transactions worth ${formatCurrency(totalVal)}. ${String(top?.branch_name ?? 'N/A')} leads network volume at ${formatCurrency(toNumber(top?.total_transaction_value))}.`,
        kpis: [
          {
            id: 'overview-branches',
            label: 'Branches',
            value: rows.length,
            formattedValue: formatNumber(rows.length),
            format: 'number'
          },
          {
            id: 'overview-customers',
            label: 'Active Customers',
            value: totalCust,
            formattedValue: formatNumber(totalCust),
            format: 'number'
          },
          {
            id: 'overview-tx',
            label: 'Completed Txns',
            value: totalTx,
            formattedValue: formatNumber(totalTx),
            format: 'number'
          },
          {
            id: 'overview-val',
            label: 'Total Settled Value',
            value: totalVal,
            formattedValue: formatCurrency(totalVal),
            format: 'currency'
          }
        ],
        chart: {
          type: 'bar',
          title: 'Completed Transaction Value by Branch (USD)',
          xKey: 'branch_name',
          yLabel: 'Total Value ($)',
          valueFormat: 'currency',
          series: [{ key: 'total_transaction_value', label: 'Transaction Value', color: CHART_COLORS.teal }],
          data: rows
        }
      };
    }
  };
}

export function inferFormatFromKey(key: string): ValueFormat {
  const lower = key.toLowerCase();
  if (lower.includes('pct') || lower.includes('rate') || lower.includes('percent') || lower.includes('share')) {
    return 'percent';
  }
  if (lower.includes('amount') || lower.includes('value') || lower.includes('limit') || lower.includes('revenue')) {
    return 'currency';
  }
  if (lower.includes('count') || lower.includes('total') || lower.includes('days') || lower.includes('volume') || lower.includes('apps')) {
    return 'number';
  }
  return 'text';
}
