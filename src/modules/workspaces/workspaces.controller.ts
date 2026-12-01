import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import {
  AddWorkspaceMemberDto,
  CheckSubdomainQueryDto,
  CreateWorkspaceDto,
} from './dto/workspaces.dto';
import { WorkspacesService } from './workspaces.service';

@ApiTags('Workspaces')
@ApiBearerAuth()
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspacesService: WorkspacesService) {}

  @Get()
  @ApiOperation({ summary: 'List workspaces owned or managed by the authenticated user' })
  async list(@CurrentUser() user: AuthenticatedUser) {
    return this.workspacesService.listUserWorkspaces(user.id);
  }

  @Get('metadata')
  @ApiOperation({ summary: 'Get dropdown metadata for workspace creation' })
  getMetadata() {
    return this.workspacesService.getMetadata();
  }

  @Get('check-subdomain')
  @ApiOperation({ summary: 'Check availability of a workspace URL slug' })
  async checkSubdomain(@Query() query: CheckSubdomainQueryDto) {
    return this.workspacesService.checkSubdomain(query.workspaceName);
  }

  @Post('create')
  @UseGuards(RolesGuard, PermissionsGuard)
  @Roles(UserRole.institution, UserRole.super_admin)
  @RequirePermissions('workspace:create')
  @UseInterceptors(FileInterceptor('schoolLogo'))
  @ApiConsumes('multipart/form-data', 'application/json')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create an institution workspace (supports multipart logo upload or JSON)',
  })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateWorkspaceDto,
    @UploadedFile() schoolLogo?: Express.Multer.File,
  ) {
    return this.workspacesService.createWorkspace(user.id, dto, schoolLogo);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get workspace details and active members' })
  async getOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspacesService.getWorkspaceDetails(id, user.id, user.role);
  }

  @Get(':id/members')
  @ApiOperation({ summary: 'List workspace members' })
  async getMembers(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const details = await this.workspacesService.getWorkspaceDetails(
      id,
      user.id,
      user.role,
    );
    return details.members;
  }

  @Post(':id/members')
  @UseGuards(RolesGuard)
  @Roles(UserRole.institution, UserRole.super_admin)
  @ApiOperation({ summary: 'Add or update a member in an institution workspace' })
  async addMember(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AddWorkspaceMemberDto,
  ) {
    return this.workspacesService.addMember(id, user.id, user.role, dto);
  }

  @Delete(':id/members/:memberId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.institution, UserRole.super_admin)
  @ApiOperation({ summary: 'Remove a member from an institution workspace' })
  async removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspacesService.removeMember(id, memberId, user.id, user.role);
  }
}
