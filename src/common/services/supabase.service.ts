import {
  Injectable,
  InternalServerErrorException,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseService implements OnModuleInit {
  private readonly logger = new Logger(SupabaseService.name);
  private adminClient: SupabaseClient | null = null;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const url = this.configService.get<string>('supabase.url');
    const secretKey =
      this.configService.get<string>('supabase.secretKey') ||
      this.configService.get<string>('supabase.serviceRoleKey');

    if (!url || !secretKey) {
      return;
    }

    try {
      await this.ensureDefaultBuckets();
    } catch (error) {
      this.logger.warn(
        `Supabase storage initialization check failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  getPublicBucket(): string {
    return (
      this.configService.get<string>('supabase.publicBucket') || 'nbi-public'
    );
  }

  getPrivateBucket(): string {
    return (
      this.configService.get<string>('supabase.privateBucket') || 'nbi-private'
    );
  }

  isConfigured(): boolean {
    const url = this.configService.get<string>('supabase.url');
    const secretKey =
      this.configService.get<string>('supabase.secretKey') ||
      this.configService.get<string>('supabase.serviceRoleKey');
    return Boolean(url && secretKey);
  }

  getAdminClient(): SupabaseClient {
    if (this.adminClient) {
      return this.adminClient;
    }

    const url = this.configService.get<string>('supabase.url');
    const secretKey =
      this.configService.get<string>('supabase.secretKey') ||
      this.configService.get<string>('supabase.serviceRoleKey');

    if (!url || !secretKey) {
      throw new ServiceUnavailableException({
        code: 'STORAGE_NOT_CONFIGURED',
        message:
          'Supabase credentials (SUPABASE_URL and SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY) are not configured.',
      });
    }

    this.adminClient = createClient(url, secretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    return this.adminClient;
  }

  async checkStorageHealth(): Promise<'connected' | 'not_configured' | 'error'> {
    if (!this.isConfigured()) {
      return 'not_configured';
    }
    try {
      const client = this.getAdminClient();
      const { error } = await client.storage.listBuckets();
      return error ? 'error' : 'connected';
    } catch {
      return 'error';
    }
  }

  async ensureDefaultBuckets(): Promise<void> {
    const client = this.getAdminClient();
    const { data: buckets, error } = await client.storage.listBuckets();
    if (error) {
      this.logger.warn(`Unable to list Supabase storage buckets: ${error.message}`);
      return;
    }

    const existing = new Set((buckets || []).map((b) => b.name));
    const publicBucket = this.getPublicBucket();
    const privateBucket = this.getPrivateBucket();

    if (!existing.has(publicBucket)) {
      const { error: createErr } = await client.storage.createBucket(publicBucket, {
        public: true,
        fileSizeLimit: 5 * 1024 * 1024,
        allowedMimeTypes: [
          'image/png',
          'image/jpeg',
          'image/jpg',
          'image/webp',
          'image/svg+xml',
        ],
      });
      if (createErr) {
        this.logger.warn(
          `Could not auto-create bucket "${publicBucket}": ${createErr.message}`,
        );
      } else {
        this.logger.log(`Created Supabase public storage bucket "${publicBucket}"`);
      }
    }

    if (!existing.has(privateBucket)) {
      const { error: createErr } = await client.storage.createBucket(privateBucket, {
        public: false,
        fileSizeLimit: 10 * 1024 * 1024,
        allowedMimeTypes: [
          'application/pdf',
          'image/png',
          'image/jpeg',
          'image/jpg',
          'image/webp',
        ],
      });
      if (createErr) {
        this.logger.warn(
          `Could not auto-create bucket "${privateBucket}": ${createErr.message}`,
        );
      } else {
        this.logger.log(`Created Supabase private storage bucket "${privateBucket}"`);
      }
    }
  }

  async uploadFile(params: {
    bucket: string;
    path: string;
    buffer: Buffer;
    contentType: string;
    isPublic: boolean;
  }): Promise<{ storagePath: string; publicUrl: string | null }> {
    const client = this.getAdminClient();
    const { error } = await client.storage
      .from(params.bucket)
      .upload(params.path, params.buffer, {
        contentType: params.contentType,
        upsert: false,
      });

    if (error) {
      throw new InternalServerErrorException({
        code: 'STORAGE_UPLOAD_FAILED',
        message: `Failed to upload file to Supabase Storage: ${error.message}`,
      });
    }

    if (params.isPublic) {
      const { data } = client.storage.from(params.bucket).getPublicUrl(params.path);
      return {
        storagePath: params.path,
        publicUrl: data.publicUrl,
      };
    }

    const signedUrl = await this.createSignedUrl(params.bucket, params.path, 3600);
    return {
      storagePath: params.path,
      publicUrl: signedUrl,
    };
  }

  async createSignedUrl(
    bucket: string,
    path: string,
    expiresInSeconds = 3600,
  ): Promise<string> {
    const client = this.getAdminClient();
    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUrl(path, expiresInSeconds);

    if (error || !data?.signedUrl) {
      throw new InternalServerErrorException({
        code: 'STORAGE_SIGNED_URL_FAILED',
        message: `Failed to create signed URL: ${error?.message || 'Unknown error'}`,
      });
    }

    return data.signedUrl;
  }

  async deleteFile(bucket: string, path: string): Promise<void> {
    const client = this.getAdminClient();
    const { error } = await client.storage.from(bucket).remove([path]);
    if (error) {
      throw new InternalServerErrorException({
        code: 'STORAGE_DELETE_FAILED',
        message: `Failed to delete file from Supabase Storage: ${error.message}`,
      });
    }
  }
}
