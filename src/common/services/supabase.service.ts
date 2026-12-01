import {
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseService {
  private adminClient: SupabaseClient | null = null;

  constructor(private readonly configService: ConfigService) {}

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

  getAdminClient(): SupabaseClient {
    if (this.adminClient) {
      return this.adminClient;
    }

    const url = this.configService.get<string>('supabase.url');
    const serviceRoleKey = this.configService.get<string>('supabase.serviceRoleKey');

    if (!url || !serviceRoleKey) {
      throw new ServiceUnavailableException({
        code: 'STORAGE_NOT_CONFIGURED',
        message:
          'Supabase storage credentials (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) are not configured.',
      });
    }

    this.adminClient = createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    return this.adminClient;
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
