import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

/** 4xx keep their message (safe, client-caused); 5xx and unknown errors become a generic body. Details go to logs only. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const clientError = exposedClientError(exception);
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : (clientError?.status ?? HttpStatus.INTERNAL_SERVER_ERROR);

    if (status >= 500) {
      this.logger.error(
        `${req.method} ${req.path} → ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    if (res.headersSent) return;

    if (status < 500 && exception instanceof HttpException) {
      const body = exception.getResponse();
      res
        .status(status)
        .json(
          typeof body === 'string'
            ? { statusCode: status, message: body }
            : body,
        );
      return;
    }

    if (clientError) {
      res
        .status(status)
        .json({ statusCode: status, message: clientError.message });
      return;
    }

    res
      .status(status)
      .json({ statusCode: status, message: 'Internal server error' });
  }
}

/** http-errors raised by middleware (e.g. body-parser's 413) flag client-safe messages with `expose`. */
function exposedClientError(
  e: unknown,
): { status: number; message: string } | null {
  if (!(e instanceof Error)) return null;
  const { status, expose } = e as Error & {
    status?: unknown;
    expose?: unknown;
  };
  return expose === true &&
    typeof status === 'number' &&
    status >= 400 &&
    status < 500
    ? { status, message: e.message }
    : null;
}
