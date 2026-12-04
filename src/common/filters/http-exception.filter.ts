import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { ApiErrorResponse } from '../interfaces/api-response.interface';

interface ExceptionBody {
  code?: string;
  message?: string | string[];
  details?: Record<string, unknown>;
}

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected error occurred.';
    let details: Record<string, unknown> | undefined;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const res = exception.getResponse();

      if (typeof res === 'string') {
        message = res;
        code = this.mapStatusToCode(statusCode);
      } else if (typeof res === 'object' && res !== null) {
        const body = res as ExceptionBody;
        code = body.code || this.mapStatusToCode(statusCode);
        if (Array.isArray(body.message)) {
          code = 'VALIDATION_ERROR';
          message = 'Please check the submitted fields.';
          details = { validationErrors: body.message };
        } else {
          message = body.message || exception.message;
          details = body.details;
        }
      }
    } else if (exception instanceof Prisma.PrismaClientInitializationError) {
      statusCode = HttpStatus.SERVICE_UNAVAILABLE;
      code = 'DATABASE_UNAVAILABLE';
      message =
        'Database connection is not configured or unavailable. Verify DATABASE_URL.';
      this.logger.error(
        `Prisma initialization error on ${request.method} ${request.url}: ${exception.message}`,
      );
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (['P1001', 'P1002', 'P1008', 'P1017'].includes(exception.code)) {
        statusCode = HttpStatus.SERVICE_UNAVAILABLE;
        code = 'DATABASE_UNAVAILABLE';
        message =
          'Database connection is temporarily unavailable. Please verify DATABASE_URL and try again.';
        this.logger.error(
          `Prisma connection error ${exception.code} on ${request.method} ${request.url}: ${exception.message}`,
        );
      } else if (exception.code === 'P2002') {
        statusCode = HttpStatus.CONFLICT;
        code = 'UNIQUE_CONSTRAINT_VIOLATION';
        const target = (exception.meta?.target as string[] | undefined) || [];
        message = 'A record with this unique value already exists.';
        details = { fields: target };
      } else if (exception.code === 'P2025') {
        statusCode = HttpStatus.NOT_FOUND;
        code = 'RECORD_NOT_FOUND';
        message = 'Requested resource was not found.';
      } else if (exception.code === 'P2003') {
        statusCode = HttpStatus.BAD_REQUEST;
        code = 'FOREIGN_KEY_VIOLATION';
        message = 'Referenced resource does not exist.';
      } else {
        this.logger.error(
          `Prisma error ${exception.code} on ${request.method} ${request.url}`,
          exception.message,
        );
      }
    } else if (exception instanceof Prisma.PrismaClientRustPanicError) {
      statusCode = HttpStatus.SERVICE_UNAVAILABLE;
      code = 'DATABASE_UNAVAILABLE';
      message = 'Database service error occurred. Please try again shortly.';
      this.logger.error(
        `Prisma panic on ${request.method} ${request.url}: ${exception.message}`,
      );
    } else {
      this.logger.error(
        `Unhandled exception on ${request.method} ${request.url}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const payload: ApiErrorResponse = {
      status: 'error',
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    };

    response.status(statusCode).json(payload);
  }

  private mapStatusToCode(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'VALIDATION_ERROR';
      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';
      case HttpStatus.CONFLICT:
        return 'CONFLICT';
      case HttpStatus.GONE:
        return 'EXPIRED';
      case 423:
        return 'MAX_ATTEMPTS_EXCEEDED';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'RATE_LIMIT_EXCEEDED';
      default:
        return 'INTERNAL_SERVER_ERROR';
    }
  }
}
