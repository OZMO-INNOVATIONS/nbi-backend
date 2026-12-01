import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import {
  ApiSuccessResponse,
  isPaginatedPayload,
  isServiceResultWithMessage,
} from '../interfaces/api-response.interface';

@Injectable()
export class ResponseTransformInterceptor<T>
  implements NestInterceptor<T, ApiSuccessResponse<unknown>>
{
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiSuccessResponse<unknown>> {
    return next.handle().pipe(
      map((payload: unknown) => {
        const timestamp = new Date().toISOString();

        if (
          typeof payload === 'object' &&
          payload !== null &&
          'status' in payload &&
          (payload as { status: string }).status === 'success' &&
          'data' in payload
        ) {
          return payload as ApiSuccessResponse<unknown>;
        }

        if (isPaginatedPayload(payload)) {
          return {
            status: 'success',
            ...(payload.message ? { message: payload.message } : {}),
            data: payload.items,
            meta: {
              timestamp,
              pagination: payload.pagination,
            },
          };
        }

        if (isServiceResultWithMessage(payload)) {
          return {
            status: 'success',
            message: payload.message,
            data: payload.data,
            meta: { timestamp },
          };
        }

        return {
          status: 'success',
          data: payload ?? {},
          meta: { timestamp },
        };
      }),
    );
  }
}
