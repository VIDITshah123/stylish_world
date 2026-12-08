import { ERROR_CODES } from "@stylish-world/shared";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const Errors = {
  validation: (message: string, details?: Record<string, unknown>) =>
    new AppError(400, ERROR_CODES.VALIDATION_ERROR, message, details),
  unauthenticated: (message = "Authentication required") =>
    new AppError(401, ERROR_CODES.UNAUTHENTICATED, message),
  forbidden: (message = "You don't have permission to perform this action") =>
    new AppError(403, ERROR_CODES.FORBIDDEN, message),
  stepUpRequired: (
    message = "Recent sign-in required for this sensitive action",
  ) => new AppError(403, ERROR_CODES.STEP_UP_REQUIRED, message),
  notFound: (message = "Resource not found") =>
    new AppError(404, ERROR_CODES.NOT_FOUND, message),
  conflict: (message: string, details?: Record<string, unknown>) =>
    new AppError(409, ERROR_CODES.CONFLICT, message, details),
  invalidState: (message: string, details?: Record<string, unknown>) =>
    new AppError(409, ERROR_CODES.INVALID_STATE_TRANSITION, message, details),
  outOfStock: (variantId: string, message = "Insufficient stock") =>
    new AppError(409, ERROR_CODES.OUT_OF_STOCK, message, { variantId }),
  businessRule: (message: string, details?: Record<string, unknown>) =>
    new AppError(422, ERROR_CODES.BUSINESS_RULE, message, details),
};
