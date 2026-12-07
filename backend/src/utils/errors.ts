import type { ApiErrorCode } from '@analyst/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ApiErrorCode;
  public readonly details?: string[];
  public readonly suggestions?: string[];

  constructor(options: {
    message: string;
    statusCode: number;
    code: ApiErrorCode;
    details?: string[];
    suggestions?: string[];
  }) {
    super(options.message);
    this.name = 'AppError';
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.details = options.details;
    this.suggestions = options.suggestions;
  }
}

export class UnsafeSqlError extends AppError {
  constructor(message: string, details?: string[]) {
    super({
      message,
      statusCode: 400,
      code: 'UNSAFE_SQL_BLOCKED',
      details,
      suggestions: [
        'Show monthly onboarding applications by customer segment.',
        'Which branches have the highest rejection rate?',
        'Compare retail and SME onboarding volumes.',
        'Show the top five customers by transaction value.'
      ]
    });
    this.name = 'UnsafeSqlError';
  }
}

export class InvalidQuestionError extends AppError {
  constructor(message: string, suggestions?: string[]) {
    super({
      message,
      statusCode: 422,
      code: 'INVALID_QUESTION',
      suggestions: suggestions ?? [
        'Show monthly onboarding applications by customer segment.',
        'Which branches have the highest rejection rate?',
        'Compare retail and SME onboarding volumes.',
        'Show the top five customers by transaction value.'
      ]
    });
    this.name = 'InvalidQuestionError';
  }
}
