import type { TableSpec, ValueFormat } from '@analyst/shared';

export function formatCellValue(value: string | number | null, format: ValueFormat): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'string') {
    const num = Number(value);
    if (!Number.isNaN(num) && (format === 'currency' || format === 'number' || format === 'percent')) {
      return formatCellValue(num, format);
    }
    return value;
  }

  switch (format) {
    case 'currency':
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2
      }).format(value);
    case 'percent':
      return `${value.toFixed(1)}%`;
    case 'number':
      return new Intl.NumberFormat('en-US', {
        maximumFractionDigits: Number.isInteger(value) ? 0 : 2
      }).format(value);
    default:
      return String(value);
  }
}

export function formatAxisTick(value: number, format: ValueFormat): string {
  if (format === 'percent') {
    return `${value}%`;
  }
  if (format === 'currency') {
    const abs = Math.abs(value);
    if (abs >= 1_000_000) {
      return `$${(value / 1_000_000).toFixed(1)}M`;
    }
    if (abs >= 1_000) {
      return `$${Math.round(value / 1_000)}k`;
    }
    return `$${value}`;
  }
  return new Intl.NumberFormat('en-US', { notation: 'compact' }).format(value);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function tableToCsv(table: TableSpec): string {
  const header = table.columns.map((c) => escapeCsvCell(c.label)).join(',');
  const body = table.rows.map((row) =>
    table.columns.map((col) => escapeCsvCell(row[col.key])).join(',')
  );
  return [header, ...body].join('\n');
}

export function tableToJson(table: TableSpec): string {
  return JSON.stringify(table.rows, null, 2);
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  // Fallback for environments without async Clipboard API
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', 'true');
  textarea.className = 'fixed -left-[9999px] top-0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!ok) {
    throw new Error('Clipboard copy is not supported in this browser.');
  }
}

async function svgElementToPngBlob(svgElement: SVGSVGElement): Promise<Blob> {
  const cloned = svgElement.cloneNode(true) as SVGSVGElement;
  const rect = svgElement.getBoundingClientRect();
  const width = Math.max(640, Math.round(rect.width || 720));
  const height = Math.max(320, Math.round(rect.height || 360));

  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('width', String(width));
  cloned.setAttribute('height', String(height));

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(cloned);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to render chart SVG to image.'));
      image.src = url;
    });

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }

    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png')
    );

    if (!pngBlob) {
      throw new Error('Failed to encode chart as PNG.');
    }
    return pngBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function copyChartToClipboard(containerElement: HTMLElement): Promise<'png' | 'svg'> {
  const svg = containerElement.querySelector('svg');
  if (!svg) {
    throw new Error('No chart graphic available to copy.');
  }

  try {
    const pngBlob = await svgElementToPngBlob(svg);
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      return 'png';
    }
  } catch {
    // Fall back to copying raw SVG markup if browser restricts image clipboard writes
  }

  const serializer = new XMLSerializer();
  await copyTextToClipboard(serializer.serializeToString(svg));
  return 'svg';
}

export async function downloadChartAsPng(
  containerElement: HTMLElement,
  filename = 'banking-analyst-chart.png'
): Promise<void> {
  const svg = containerElement.querySelector('svg');
  if (!svg) {
    throw new Error('No chart graphic available to download.');
  }

  const pngBlob = await svgElementToPngBlob(svg);
  const url = URL.createObjectURL(pngBlob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    URL.revokeObjectURL(url);
  }
}
