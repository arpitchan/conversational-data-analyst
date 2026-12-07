import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AnalystQueryResult, ApiErrorCode } from '@analyst/shared';

export interface ChatErrorDetail {
  code: ApiErrorCode;
  message: string;
  details?: string[];
  suggestions?: string[];
}

export type ChatMessage =
  | {
      id: string;
      role: 'user';
      question: string;
      createdAt: string;
    }
  | {
      id: string;
      role: 'assistant';
      result: AnalystQueryResult;
      createdAt: string;
    }
  | {
      id: string;
      role: 'error';
      question: string;
      error: ChatErrorDetail;
      createdAt: string;
    };

export type CopyPayload =
  | {
      kind: 'text';
      label: string;
      content: string;
    }
  | {
      kind: 'chart';
      label: string;
      elementId: string;
    };

export interface ToastNotice {
  id: string;
  tone: 'success' | 'error';
  message: string;
}

export interface ChatState {
  messages: ChatMessage[];
  draftQuestion: string;
  isSubmitting: boolean;
  toast: ToastNotice | null;
}

const initialState: ChatState = {
  messages: [],
  draftQuestion: '',
  isSubmitting: false,
  toast: null
};

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    setDraftQuestion(state, action: PayloadAction<string>) {
      state.draftQuestion = action.payload;
    },
    submitQuestionRequested(
      state,
      action: PayloadAction<{ question: string; messageId?: string }>
    ) {
      const trimmed = action.payload.question.trim();
      if (!trimmed) {
        return;
      }
      state.isSubmitting = true;
      state.draftQuestion = '';
      state.messages.push({
        id: action.payload.messageId ?? `user-${Date.now()}`,
        role: 'user',
        question: trimmed,
        createdAt: new Date().toISOString()
      });
    },
    submitQuestionSucceeded(state, action: PayloadAction<AnalystQueryResult>) {
      state.isSubmitting = false;
      state.messages.push({
        id: action.payload.id,
        role: 'assistant',
        result: action.payload,
        createdAt: action.payload.createdAt
      });
    },
    submitQuestionFailed(
      state,
      action: PayloadAction<{ question: string; error: ChatErrorDetail }>
    ) {
      state.isSubmitting = false;
      state.messages.push({
        id: `error-${Date.now()}`,
        role: 'error',
        question: action.payload.question,
        error: action.payload.error,
        createdAt: new Date().toISOString()
      });
    },
    copyOutputRequested(_state, _action: PayloadAction<CopyPayload>) {
      // Handled asynchronously by Redux-Saga
    },
    showToast(state, action: PayloadAction<ToastNotice>) {
      state.toast = action.payload;
    },
    clearToast(state) {
      state.toast = null;
    },
    clearConversation(state) {
      state.messages = [];
      state.isSubmitting = false;
      state.draftQuestion = '';
    }
  }
});

export const {
  setDraftQuestion,
  submitQuestionRequested,
  submitQuestionSucceeded,
  submitQuestionFailed,
  copyOutputRequested,
  showToast,
  clearToast,
  clearConversation
} = chatSlice.actions;

export default chatSlice.reducer;
