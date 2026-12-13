export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }

  static badRequest(code: string, message: string): AppError {
    return new AppError(400, code, message);
  }

  static unauthorized(code: string, message: string): AppError {
    return new AppError(401, code, message);
  }

  static forbidden(code: string, message: string): AppError {
    return new AppError(403, code, message);
  }

  static notFound(code: string, message: string): AppError {
    return new AppError(404, code, message);
  }

  static conflict(code: string, message: string): AppError {
    return new AppError(409, code, message);
  }

  static unsupportedMediaType(code: string, message: string): AppError {
    return new AppError(415, code, message);
  }

  static payloadTooLarge(code: string, message: string): AppError {
    return new AppError(413, code, message);
  }

  static badGateway(code: string, message: string): AppError {
    return new AppError(502, code, message);
  }

  static tooManyRequests(code: string, message: string): AppError {
    return new AppError(429, code, message);
  }
}
