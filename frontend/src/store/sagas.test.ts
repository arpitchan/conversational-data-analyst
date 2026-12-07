import { describe, expect, it, vi } from 'vitest';
import { call, put } from 'redux-saga/effects';
import type { AnalystQueryResult } from '@analyst/shared';
import { ApiClientError, submitAnalystQuestion } from '../api/client';
import {
  submitQuestionFailed,
  submitQuestionRequested,
  submitQuestionSucceeded
} from './chatSlice';
import { handleSubmitQuestion } from './sagas';

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    submitAnalystQuestion: vi.fn()
  };
});

describe('handleSubmitQuestion saga', () => {
  it('calls API and dispatches submitQuestionSucceeded on valid response', () => {
    const question = 'Show the top five customers by transaction value.';
    const gen = handleSubmitQuestion(submitQuestionRequested({ question }));

    expect(gen.next().value).toEqual(call(submitAnalystQuestion, question));

    const mockResult: AnalystQueryResult = {
      id: 'res-42',
      question,
      answerText: 'Top customer generated $2.4M.',
      datasetsUsed: ['transactions', 'customers'],
      generatedSql: 'SELECT full_name FROM customers LIMIT 5',
      engine: 'deterministic',
      kpis: [],
      chart: null,
      table: null,
      rowCount: 5,
      truncated: false,
      executionTimeMs: 6,
      followUpSuggestions: [],
      createdAt: '2026-01-01T00:00:00.000Z'
    };

    expect(gen.next(mockResult).value).toEqual(put(submitQuestionSucceeded(mockResult)));
    expect(gen.next().done).toBe(true);
  });

  it('dispatches structured submitQuestionFailed on ApiClientError', () => {
    const question = 'DROP TABLE customers';
    const gen = handleSubmitQuestion(submitQuestionRequested({ question }));

    gen.next();
    const apiErr = new ApiClientError({
      code: 'UNSAFE_SQL_BLOCKED',
      message: 'Unsafe SQL blocked.',
      suggestions: ['Which branches have the highest rejection rate?']
    });

    expect(gen.throw(apiErr).value).toEqual(
      put(
        submitQuestionFailed({
          question,
          error: {
            code: 'UNSAFE_SQL_BLOCKED',
            message: 'Unsafe SQL blocked.',
            details: undefined,
            suggestions: ['Which branches have the highest rejection rate?']
          }
        })
      )
    );
    expect(gen.next().done).toBe(true);
  });
});
