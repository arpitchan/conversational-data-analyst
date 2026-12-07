import type {
  AnalystQueryResult,
  ApiErrorCode,
  ApiResponse,
  SchemaOverview
} from '@analyst/shared';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? '/api';

export class ApiClientError extends Error {
  public readonly code: ApiErrorCode;
  public readonly details?: string[];
  public readonly suggestions?: string[];

  constructor(options: {
    message: string;
    code: ApiErrorCode;
    details?: string[];
    suggestions?: string[];
  }) {
    super(options.message);
    this.name = 'ApiClientError';
    this.code = options.code;
    this.details = options.details;
    this.suggestions = options.suggestions;
  }
}

async function parseApiResponse<T>(response: Response): Promise<T> {
  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiClientError({
      code: 'INTERNAL_ERROR',
      message: `Server returned an unreadable response (HTTP ${response.status}).`
    });
  }

  if (!response.ok || !payload.success) {
    if (payload && !payload.success) {
      throw new ApiClientError({
        code: payload.error.code,
        message: payload.error.message,
        details: payload.error.details,
        suggestions: payload.error.suggestions
      });
    }
    throw new ApiClientError({
      code: 'INTERNAL_ERROR',
      message: `Request failed with status ${response.status}.`
    });
  }

  return payload.data;
}

export async function fetchSchemaOverview(): Promise<SchemaOverview> {
  try {
    const response = await fetch(`${API_BASE_URL}/schema`, {
      method: 'GET',
      headers: { Accept: 'application/json' }
    });
    return await parseApiResponse<SchemaOverview>(response);
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }
    throw new ApiClientError({
      code: 'INTERNAL_ERROR',
      message: 'Unable to reach the analytics backend. Verify the API server is running.'
    });
  }
}

export async function submitAnalystQuestion(question: string): Promise<AnalystQueryResult> {
  try {
    const response = await fetch(`${API_BASE_URL}/query`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ question })
    });
    return await parseApiResponse<AnalystQueryResult>(response);
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }
    throw new ApiClientError({
      code: 'INTERNAL_ERROR',
      message: 'Network error while contacting the analytics API. Please check your connection and try again.'
    });
  }
}
