import { useRef, useState } from 'react';
import { BarChart3, Copy, Download, LineChart as LineChartIcon } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import type { ChartSpec } from '@analyst/shared';
import { downloadChartAsPng, formatAxisTick, formatCellValue } from '../utils/exportHelpers';

interface ChartCardProps {
  messageId: string;
  chart: ChartSpec;
  onCopyChart: (elementId: string, label: string) => void;
}

export function ChartCard({ messageId, chart, onCopyChart }: ChartCardProps) {
  const [chartType, setChartType] = useState<'bar' | 'line'>(chart.type);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const elementId = `chart-canvas-${messageId}`;

  const handleDownload = async () => {
    if (!containerRef.current) {
      return;
    }
    const slug = chart.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    await downloadChartAsPng(containerRef.current, `${slug || 'chart'}.png`);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{chart.title}</h3>
          {chart.subtitle && (
            <p className="mt-0.5 text-xs text-slate-500">{chart.subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Bar / Line switcher */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setChartType('bar')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                chartType === 'bar'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Bar chart"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Bar
            </button>
            <button
              type="button"
              onClick={() => setChartType('line')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                chartType === 'line'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Line chart"
            >
              <LineChartIcon className="h-3.5 w-3.5" />
              Line
            </button>
          </div>

          <button
            type="button"
            onClick={() => onCopyChart(elementId, 'Chart visualization')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Chart
          </button>

          <button
            type="button"
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
            title="Download PNG"
          >
            <Download className="h-3.5 w-3.5" />
            PNG
          </button>
        </div>
      </div>

      <div id={elementId} ref={containerRef} className="h-72 w-full sm:h-80">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'line' ? (
            <LineChart
              data={chart.data}
              margin={{ top: 8, right: 16, left: 8, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey={chart.xKey}
                tick={{ fontSize: 11, fill: '#475569' }}
                angle={chart.data.length > 7 ? -22 : 0}
                textAnchor={chart.data.length > 7 ? 'end' : 'middle'}
                height={chart.data.length > 7 ? 52 : 30}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={(v: number) => formatAxisTick(v, chart.valueFormat)}
                width={64}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#1e293b',
                  borderRadius: '0.5rem',
                  color: '#f8fafc',
                  fontSize: '12px'
                }}
                formatter={(value: unknown, name: unknown) => [
                  formatCellValue(
                    typeof value === 'number' || typeof value === 'string' ? value : null,
                    chart.valueFormat
                  ),
                  String(name ?? '')
                ]}
              />
              {chart.series.length > 1 && <Legend wrapperStyle={{ fontSize: '12px' }} />}
              {chart.series.map((s) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, strokeWidth: 1.5 }}
                  activeDot={{ r: 5 }}
                />
              ))}
            </LineChart>
          ) : (
            <BarChart
              data={chart.data}
              margin={{ top: 8, right: 16, left: 8, bottom: 28 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey={chart.xKey}
                tick={{ fontSize: 11, fill: '#475569' }}
                interval={0}
                angle={chart.data.length > 5 ? -20 : 0}
                textAnchor={chart.data.length > 5 ? 'end' : 'middle'}
                height={chart.data.length > 5 ? 62 : 34}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={(v: number) => formatAxisTick(v, chart.valueFormat)}
                width={64}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#1e293b',
                  borderRadius: '0.5rem',
                  color: '#f8fafc',
                  fontSize: '12px'
                }}
                formatter={(value: unknown, name: unknown) => [
                  formatCellValue(
                    typeof value === 'number' || typeof value === 'string' ? value : null,
                    chart.valueFormat
                  ),
                  String(name ?? '')
                ]}
              />
              {chart.series.length > 1 && <Legend wrapperStyle={{ fontSize: '12px' }} />}
              {chart.series.map((s) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={s.color}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
