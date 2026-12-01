import { Injectable, Logger } from '@nestjs/common';
import { AuditRepository, CreateAuditLogInput } from './audit.repository';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly auditRepository: AuditRepository) {}

  async log(input: CreateAuditLogInput): Promise<void> {
    try {
      await this.auditRepository.create(input);
    } catch (error) {
      // Audit logging failure should not crash user requests, but must be logged
      this.logger.warn(
        `Failed to write audit log [${input.action}]: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async listLogs(params: {
    page: number;
    limit: number;
    actorId?: string;
    action?: string;
    resourceType?: string;
  }) {
    return this.auditRepository.findMany(params);
  }
}
