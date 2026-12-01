import { Global, Module } from '@nestjs/common';
import { CacheService } from './services/cache.service';
import { SupabaseService } from './services/supabase.service';
import { PermissionsGuard } from './guards/permissions.guard';
import { RolesGuard } from './guards/roles.guard';

@Global()
@Module({
  providers: [CacheService, SupabaseService, PermissionsGuard, RolesGuard],
  exports: [CacheService, SupabaseService, PermissionsGuard, RolesGuard],
})
export class CommonModule {}
