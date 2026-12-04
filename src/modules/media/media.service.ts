import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MediaPurpose, UserRole } from '@prisma/client';
import { randomUUID } from 'crypto';
import { extname } from 'path';
import { SupabaseService } from '../../common/services/supabase.service';
import { formatFileSizeLabel } from '../../common/utils/sanitize.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

const ALLOWED_MIMES_BY_PURPOSE: Record<MediaPurpose, string[]> = {
  school_logo: [
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/svg+xml',
  ],
  avatar: ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'],
  post_attachment: [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
  ],
  ad_media: [
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'video/mp4',
  ],
};

const MAX_BYTES_BY_PURPOSE: Record<MediaPurpose, number> = {
  school_logo: 5 * 1024 * 1024,
  avatar: 5 * 1024 * 1024,
  post_attachment: 10 * 1024 * 1024,
  ad_media: 15 * 1024 * 1024,
};

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly supabaseService: SupabaseService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  async uploadFile(
    userId: string,
    file: Express.Multer.File | undefined,
    purpose: MediaPurpose,
  ) {
    if (!file) {
      throw new BadRequestException({
        code: 'FILE_REQUIRED',
        message: 'A valid file upload is required.',
      });
    }

    const allowedMimes = ALLOWED_MIMES_BY_PURPOSE[purpose];
    if (!allowedMimes.includes(file.mimetype)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: `Unsupported file type "${file.mimetype}" for ${purpose}. Allowed: ${allowedMimes.join(', ')}`,
      });
    }

    const maxBytes = Math.min(
      MAX_BYTES_BY_PURPOSE[purpose],
      this.configService.get<number>('maxUploadSizeBytes') || 10 * 1024 * 1024,
    );
    if (file.size <= 0 || file.size > maxBytes) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: `File size must be between 1 byte and ${formatFileSizeLabel(maxBytes)}.`,
      });
    }

    this.validateFileSignature(file.buffer, file.mimetype);

    const isPublic = purpose !== MediaPurpose.post_attachment;
    const bucket = isPublic
      ? this.supabaseService.getPublicBucket()
      : this.supabaseService.getPrivateBucket();

    const safeExt = this.resolveExtension(file.originalname, file.mimetype);
    const storagePath = `${purpose}/${userId}/${randomUUID()}${safeExt}`;

    const uploaded = await this.supabaseService.uploadFile({
      bucket,
      path: storagePath,
      buffer: file.buffer,
      contentType: file.mimetype,
      isPublic,
    });

    const sizeLabel = formatFileSizeLabel(file.size);
    const record = await this.prisma.mediaFile.create({
      data: {
        uploadedById: userId,
        purpose,
        bucket,
        storagePath: uploaded.storagePath,
        publicUrl: uploaded.publicUrl,
        fileName: file.originalname,
        fileSizeBytes: file.size,
        fileSizeLabel: sizeLabel,
        mimeType: file.mimetype,
      },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'MEDIA_UPLOADED',
      resourceType: 'media_file',
      resourceId: record.id,
      metadata: { purpose, mimeType: file.mimetype, sizeBytes: file.size },
    });

    return {
      id: record.id,
      url: uploaded.publicUrl,
      storagePath: record.storagePath,
      fileName: record.fileName,
      fileSizeLabel: record.fileSizeLabel,
      fileSizeBytes: record.fileSizeBytes,
      mimeType: record.mimeType,
    };
  }

  async getSignedUrl(mediaId: string) {
    const file = await this.prisma.mediaFile.findUnique({
      where: { id: mediaId },
    });
    if (!file) {
      throw new NotFoundException({
        code: 'MEDIA_NOT_FOUND',
        message: 'Media file not found.',
      });
    }

    const signedUrl = await this.supabaseService.createSignedUrl(
      file.bucket,
      file.storagePath,
      3600,
    );
    return { id: file.id, url: signedUrl, expiresInSeconds: 3600 };
  }

  async resolveAttachmentUrl(
    storagePath: string | null | undefined,
    fallbackUrl: string,
  ): Promise<string> {
    if (!storagePath || !this.supabaseService.isConfigured()) {
      return fallbackUrl;
    }
    try {
      return await this.supabaseService.createSignedUrl(
        this.supabaseService.getPrivateBucket(),
        storagePath,
        3600,
      );
    } catch {
      return fallbackUrl;
    }
  }

  async deleteMedia(mediaId: string, actorId: string, actorRole: UserRole) {
    const file = await this.prisma.mediaFile.findUnique({
      where: { id: mediaId },
    });
    if (!file) {
      throw new NotFoundException({
        code: 'MEDIA_NOT_FOUND',
        message: 'Media file not found.',
      });
    }

    if (file.uploadedById !== actorId && actorRole !== UserRole.super_admin) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You are not authorized to delete this media file.',
      });
    }

    await this.supabaseService.deleteFile(file.bucket, file.storagePath);
    await this.prisma.mediaFile.delete({ where: { id: mediaId } });

    await this.auditService.log({
      actorId,
      action: 'MEDIA_DELETED',
      resourceType: 'media_file',
      resourceId: mediaId,
    });

    return { deleted: true };
  }

  private validateFileSignature(buffer: Buffer, mimeType: string): void {
    if (!buffer || buffer.length < 4) {
      throw new BadRequestException({
        code: 'INVALID_FILE_CONTENT',
        message: 'Uploaded file appears to be empty or corrupted.',
      });
    }

    const headerHex = buffer.subarray(0, 4).toString('hex').toLowerCase();
    if (mimeType === 'application/pdf') {
      if (buffer.subarray(0, 4).toString('utf8') !== '%PDF') {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'File content does not match PDF format.',
        });
      }
    } else if (mimeType === 'image/png') {
      if (headerHex !== '89504e47') {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'File content does not match PNG format.',
        });
      }
    } else if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
      if (!headerHex.startsWith('ffd8ff')) {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'File content does not match JPEG format.',
        });
      }
    } else if (mimeType === 'image/webp') {
      const riff = buffer.subarray(0, 4).toString('ascii');
      const webp = buffer.subarray(8, 12).toString('ascii');
      if (riff !== 'RIFF' || (buffer.length >= 12 && webp !== 'WEBP')) {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'File content does not match WebP format.',
        });
      }
    } else if (mimeType === 'video/mp4') {
      const ftyp = buffer.subarray(4, 8).toString('ascii');
      if (buffer.length >= 8 && ftyp !== 'ftyp') {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'File content does not match MP4 format.',
        });
      }
    } else if (mimeType === 'image/svg+xml') {
      const preview = buffer.subarray(0, 512).toString('utf8').toLowerCase();
      if (!preview.includes('<svg') || preview.includes('<script')) {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'Invalid or unsafe SVG content.',
        });
      }
    }
  }

  private resolveExtension(originalName: string, mimeType: string): string {
    const ext = extname(originalName).toLowerCase();
    if (ext && ext.length <= 8) return ext;
    switch (mimeType) {
      case 'application/pdf':
        return '.pdf';
      case 'image/png':
        return '.png';
      case 'image/webp':
        return '.webp';
      case 'image/svg+xml':
        return '.svg';
      case 'video/mp4':
        return '.mp4';
      default:
        return '.jpg';
    }
  }
}
