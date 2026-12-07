import { describe, expect, it } from 'vitest';
import type { AnalystQueryResult } from '@analyst/shared';
import chatReducer, {
  clearConversation,
  submitQuestionFailed,
  submitQuestionRequested,
  submitQuestionSucceeded
} from './chatSlice';

const SAMPLE_RESULT: AnalystQueryResult = {
  id: 'res-1',
  question: 'Which branches have the highest rejection rate?',
  answerText: 'Birmingham Colmore has the highest rejection rate.',
  datasetsUsed: ['branches', 'onboarding_applications'],
  generatedSql: 'SELECT branch_name FROM branches LIMIT 10',
  engine: 'deterministic',
  kpis: [],
  chart: null,
  table: null,
  rowCount: 8,
  truncated: false,
  executionTimeMs: 4,
  followUpSuggestions: [],
  createdAt: '2026-01-01T00:00:00.000Z'
};

describe('chatSlice', () => {
  it('appends user question and enters submitting state', () => {
    const state = chatReducer(
      undefined,
      submitQuestionRequested({
        question: '  Compare retail and SME onboarding volumes.  ',
        messageId: 'u-1'
      })
    );

    expect(state.isSubmitting).toBe(true);
    expect(state.draftQuestion).toBe('');
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0]).toMatchObject({
      id: 'u-1',
      role: 'user',
      question: 'Compare retail and SME onboarding volumes.'
    });
  });

  it('appends assistant result and clears submitting flag', () => {
    const submitting = chatReducer(
      undefined,
      submitQuestionRequested({ question: SAMPLE_RESULT.question })
    );
    const next = chatReducer(submitting, submitQuestionSucceeded(SAMPLE_RESULT));

    expect(next.isSubmitting).toBe(false);
    expect(next.messages).toHaveLength(2);
    expect(next.messages[1]?.role).toBe('assistant');
  });

  it('records structured error messages gracefully', () => {
    const submitting = chatReducer(
      undefined,
      submitQuestionRequested({ question: 'Weather in Tokyo?' })
    );
    const failed = chatReducer(
      submitting,
      submitQuestionFailed({
        question: 'Weather in Tokyo?',
        error: {
          code: 'INVALID_QUESTION',
          message: 'Out of domain question.',
          suggestions: ['Which branches have the highest rejection rate?']
        }
      })
    );

    expect(failed.isSubmitting).toBe(false);
    expect(failed.messages[1]?.role).toBe('error');
  });

  it('clears the conversation cleanly', () => {
    const withMsg = chatReducer(
      undefined,
      submitQuestionRequested({ question: 'Show top five customers by transaction value.' })
    );
    const cleared = chatReducer(withMsg, clearConversation());
    expect(cleared.messages).toHaveLength(0);
    expect(cleared.isSubmitting).toBe(false);
  });
});
