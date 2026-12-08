import { describe, expect, it } from 'vitest';
import { parseJsonResponse } from './llmEngine.js';

describe('parseJsonResponse', () => {
  it('accepts null values for optional JSON fields commonly emitted by Gemini/OpenAI', () => {
    const raw = JSON.stringify({
      valid: true,
      rejectionMessage: null,
      sql: 'SELECT branch_name, region FROM branches ORDER BY branch_name ASC',
      title: 'Branch Directory',
      summaryIntro: 'Lists all banking branches.',
      chartType: 'none',
      xKey: null,
      yKeys: null,
      valueFormat: null,
      followUpSuggestions: ['Which branches have the highest rejection rate?']
    });

    const parsed = parseJsonResponse(raw);
    expect(parsed.valid).toBe(true);
    expect(parsed.rejectionMessage).toBeNull();
    expect(parsed.yKeys).toEqual([]);
    expect(parsed.valueFormat).toBe('number');
  });

  it('strips markdown code fences before parsing', () => {
    const raw = '```json\n{"valid":false,"rejectionMessage":"Out of scope"}\n```';
    const parsed = parseJsonResponse(raw);
    expect(parsed.valid).toBe(false);
    expect(parsed.rejectionMessage).toBe('Out of scope');
  });
});
