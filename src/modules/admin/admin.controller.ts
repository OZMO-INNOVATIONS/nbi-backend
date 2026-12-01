import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AdminService } from './admin.service';
import {
  AdminAuditQueryDto,
  AdminListUsersQueryDto,
  CreateSponsoredAdDto,
  ModerateReportDto,
  SetRolePermissionsDto,
  UpdateInstitutionStatusDto,
  UpdateSponsoredAdDto,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
  UpdateWorkspaceStatusDto,
  UpsertAppConfigDto,
  UpsertCommunityLinkDto,
} from './dto/admin.dto';

@ApiTags('Super Admin')
@ApiBearerAuth()
@UseGuards(RolesGuard, PermissionsGuard)
@Roles(UserRole.super_admin)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard/stats')
  @RequirePermissions('admin:dashboard:read')
  @ApiOperation({ summary: 'Get global platform analytics and counts' })
  async getStats() {
    return this.adminService.getDashboardStats();
  }

  @Get('users')
  @RequirePermissions('admin:users:manage')
  @ApiOperation({ summary: 'List and search platform users' })
  async listUsers(@Query() query: AdminListUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Patch('users/:id/status')
  @RequirePermissions('admin:users:manage')
  @ApiOperation({ summary: 'Update user status (active, suspended, inactive, deleted)' })
  async updateUserStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.adminService.updateUserStatus(id, actor.id, dto);
  }

  @Patch('users/:id/role')
  @RequirePermissions('admin:users:manage')
  @ApiOperation({ summary: 'Update user role' })
  async updateUserRole(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.adminService.updateUserRole(id, actor.id, dto);
  }

  @Get('institutions')
  @RequirePermissions('admin:institutions:manage')
  @ApiOperation({ summary: 'List all institutions including pending approvals' })
  async listInstitutions(@Query() query: PaginationQueryDto) {
    return this.adminService.listInstitutions(query.page ?? 1, query.limit ?? 20);
  }

  @Patch('institutions/:id/status')
  @RequirePermissions('admin:institutions:manage')
  @ApiOperation({ summary: 'Approve, verify, or suspend an institution' })
  async updateInstitutionStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: UpdateInstitutionStatusDto,
  ) {
    return this.adminService.updateInstitutionStatus(id, actor.id, dto);
  }

  @Get('workspaces')
  @RequirePermissions('admin:workspaces:manage')
  @ApiOperation({ summary: 'List all institution workspaces' })
  async listWorkspaces(@Query() query: PaginationQueryDto) {
    return this.adminService.listWorkspaces(query.page ?? 1, query.limit ?? 20);
  }

  @Patch('workspaces/:id/status')
  @RequirePermissions('admin:workspaces:manage')
  @ApiOperation({ summary: 'Update workspace status' })
  async updateWorkspaceStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: UpdateWorkspaceStatusDto,
  ) {
    return this.adminService.updateWorkspaceStatus(id, actor.id, dto);
  }

  @Get('reports')
  @RequirePermissions('admin:reports:manage')
  @ApiOperation({ summary: 'List reported posts for moderation' })
  async listReports(@Query() query: PaginationQueryDto) {
    return this.adminService.listReports(query.page ?? 1, query.limit ?? 20);
  }

  @Patch('reports/:id')
  @RequirePermissions('admin:reports:manage')
  @ApiOperation({ summary: 'Moderate a post report and optionally archive post' })
  async moderateReport(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: ModerateReportDto,
  ) {
    return this.adminService.moderateReport(id, actor.id, dto);
  }

  @Get('ads')
  @RequirePermissions('admin:ads:manage')
  @ApiOperation({ summary: 'List all sponsored advertisements with stats' })
  async listAds() {
    return this.adminService.listAds();
  }

  @Post('ads')
  @RequirePermissions('admin:ads:manage')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a sponsored advertisement' })
  async createAd(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateSponsoredAdDto,
  ) {
    return this.adminService.createAd(actor.id, dto);
  }

  @Put('ads/:id')
  @RequirePermissions('admin:ads:manage')
  @ApiOperation({ summary: 'Update a sponsored advertisement' })
  async updateAd(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: UpdateSponsoredAdDto,
  ) {
    return this.adminService.updateAd(id, actor.id, dto);
  }

  @Delete('ads/:id')
  @RequirePermissions('admin:ads:manage')
  @ApiOperation({ summary: 'Delete a sponsored advertisement' })
  async deleteAd(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.deleteAd(id, actor.id);
  }

  @Post('community-links')
  @RequirePermissions('admin:community:manage')
  @ApiOperation({ summary: 'Create or update a community channel link' })
  async upsertCommunityLink(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: UpsertCommunityLinkDto,
  ) {
    return this.adminService.upsertCommunityLink(actor.id, dto);
  }

  @Delete('community-links/:id')
  @RequirePermissions('admin:community:manage')
  @ApiOperation({ summary: 'Delete a community channel link' })
  async deleteCommunityLink(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.adminService.deleteCommunityLink(id, actor.id);
  }

  @Get('configs')
  @RequirePermissions('admin:config:manage')
  @ApiOperation({ summary: 'List all platform configurations' })
  async listConfigs() {
    return this.adminService.listConfigs();
  }

  @Put('configs/:key')
  @RequirePermissions('admin:config:manage')
  @ApiOperation({ summary: 'Upsert a platform configuration value' })
  async upsertConfig(
    @Param('key') key: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: UpsertAppConfigDto,
  ) {
    return this.adminService.upsertConfig(key, actor.id, dto);
  }

  @Get('roles/permissions')
  @RequirePermissions('admin:config:manage')
  @ApiOperation({ summary: 'List configured RBAC permissions by role' })
  async listRolePermissions() {
    return this.adminService.listRolePermissions();
  }

  @Put('roles/:role/permissions')
  @RequirePermissions('admin:config:manage')
  @ApiOperation({ summary: 'Replace permissions assigned to a specific role' })
  async setRolePermissions(
    @Param('role', new ParseEnumPipe(UserRole)) role: UserRole,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: SetRolePermissionsDto,
  ) {
    return this.adminService.setRolePermissions(role, dto.permissions, actor.id);
  }

  @Get('audit-logs')
  @RequirePermissions('admin:audit:read')
  @ApiOperation({ summary: 'Query immutable security and administrative audit logs' })
  async listAuditLogs(@Query() query: AdminAuditQueryDto) {
    return this.adminService.listAuditLogs(
      query.page ?? 1,
      query.limit ?? 20,
      query.action,
      query.resourceType,
    );
  }
}
