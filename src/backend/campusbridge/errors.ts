// Typed errors the API wrapper turns into HTTP status codes. Anything that is
// NOT one of these becomes a generic 500 with a request id — never a stack
// trace, never a crash.

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const badRequest = (message: string, details?: unknown) => new ApiError(400, "bad_request", message, details);
export const unauthorized = (message = "Sign in required.") => new ApiError(401, "unauthorized", message);
export const forbidden = (message = "Your role is not allowed to do this.") => new ApiError(403, "forbidden", message);
export const notFound = (message = "Not found.") => new ApiError(404, "not_found", message);
export const conflict = (message: string) => new ApiError(409, "conflict", message);
