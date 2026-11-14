export class AppError extends Error {
  readonly statusCode: number;
  readonly expose: boolean;

  constructor(message: string, statusCode = 400, expose = true) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.expose = expose;
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(message, 404);
    this.name = 'NotFoundError';
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400);
    this.name = 'ValidationError';
  }
}

/** 400 with per-field messages: { error, fields }. */
export class FieldsValidationError extends AppError {
  readonly fields: Record<string, string>;

  constructor(message: string, fields: Record<string, string>) {
    super(message, 400);
    this.name = 'FieldsValidationError';
    this.fields = fields;
  }
}
