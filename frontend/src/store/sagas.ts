import { all, call, delay, put, takeLatest } from 'redux-saga/effects';
import type { PayloadAction } from '@reduxjs/toolkit';
import type { AnalystQueryResult, SchemaOverview } from '@analyst/shared';
import {
  ApiClientError,
  fetchSchemaOverview,
  submitAnalystQuestion
} from '../api/client';
import { copyChartToClipboard, copyTextToClipboard } from '../utils/exportHelpers';
import {
  clearToast,
  copyOutputRequested,
  showToast,
  submitQuestionFailed,
  submitQuestionRequested,
  submitQuestionSucceeded,
  type CopyPayload
} from './chatSlice';
import {
  fetchSchemaFailed,
  fetchSchemaRequested,
  fetchSchemaSucceeded
} from './schemaSlice';

export function* handleFetchSchema() {
  try {
    const overview: SchemaOverview = yield call(fetchSchemaOverview);
    yield put(fetchSchemaSucceeded(overview));
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unable to load database schema.';
    yield put(fetchSchemaFailed(message));
  }
}

export function* handleSubmitQuestion(
  action: PayloadAction<{ question: string; messageId?: string }>
) {
  const question = action.payload.question.trim();
  if (!question) {
    return;
  }

  try {
    const result: AnalystQueryResult = yield call(submitAnalystQuestion, question);
    yield put(submitQuestionSucceeded(result));
  } catch (error) {
    if (error instanceof ApiClientError) {
      yield put(
        submitQuestionFailed({
          question,
          error: {
            code: error.code,
            message: error.message,
            details: error.details,
            suggestions: error.suggestions
          }
        })
      );
      return;
    }

    yield put(
      submitQuestionFailed({
        question,
        error: {
          code: 'INTERNAL_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'An unexpected error occurred while answering your question.'
        }
      })
    );
  }
}

export function* handleCopyOutput(action: PayloadAction<CopyPayload>) {
  try {
    const payload = action.payload;
    if (payload.kind === 'text') {
      yield call(copyTextToClipboard, payload.content);
      yield put(
        showToast({
          id: `toast-${Date.now()}`,
          tone: 'success',
          message: `${payload.label} copied to clipboard.`
        })
      );
    } else {
      const container = document.getElementById(payload.elementId);
      if (!container) {
        throw new Error('Chart container is no longer visible.');
      }
      const mode: 'png' | 'svg' = yield call(copyChartToClipboard, container);
      yield put(
        showToast({
          id: `toast-${Date.now()}`,
          tone: 'success',
          message:
            mode === 'png'
              ? `${payload.label} copied as PNG image.`
              : `${payload.label} copied as SVG graphic.`
        })
      );
    }
  } catch (error) {
    yield put(
      showToast({
        id: `toast-${Date.now()}`,
        tone: 'error',
        message:
          error instanceof Error ? error.message : 'Unable to copy to clipboard.'
      })
    );
  }

  yield delay(2800);
  yield put(clearToast());
}

export function* rootSaga() {
  yield all([
    takeLatest(fetchSchemaRequested.type, handleFetchSchema),
    takeLatest(submitQuestionRequested.type, handleSubmitQuestion),
    takeLatest(copyOutputRequested.type, handleCopyOutput)
  ]);
}
