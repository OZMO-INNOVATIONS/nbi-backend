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
import { Roles } from '../../common/decorators/roles.decorator';
import { InstitutionAccessGuard } from '../../common/guards/institution-access.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import {
  FollowInstitutionDto,
  GetClassesQueryDto,
  SaveClassDivisionConfigsDto,
  SearchInstitutionsQueryDto,
  UpdateInstitutionClassesDto,
} from './dto/institutions.dto';
import { InstitutionsService } from './institutions.service';

@ApiTags('Institutions')
@ApiBearerAuth()
@Controller('institutions')
export class InstitutionsController {
  constructor(private readonly institutionsService: InstitutionsService) {}

  @Get()
  @ApiOperation({ summary: 'List active institutions with pagination' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SearchInstitutionsQueryDto,
  ) {
    return this.institutionsService.listOrSearch(user.id, query);
  }

  @Get('search')
  @ApiOperation({ summary: 'Search institutions by name, location, city, or pincode' })
  async search(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SearchInstitutionsQueryDto,
  ) {
    return this.institutionsService.listOrSearch(user.id, query);
  }

  @Post('follow')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Follow or unfollow one or multiple institutions' })
  async follow(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: FollowInstitutionDto,
  ) {
    return this.institutionsService.followInstitutions(user.id, dto);
  }

  @Delete('follow/:institutionId')
  @ApiOperation({ summary: 'Unfollow an institution' })
  async unfollow(
    @CurrentUser() user: AuthenticatedUser,
    @Param('institutionId', ParseUUIDPipe) institutionId: string,
  ) {
    return this.institutionsService.unfollowInstitution(user.id, institutionId);
  }

  @Get('classes')
  @ApiOperation({
    summary: 'Get available classes/divisions and saved selection for followed institutions',
  })
  async getFollowedClasses(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: GetClassesQueryDto,
  ) {
    return this.institutionsService.getFollowedInstitutionClasses(
      user.id,
      query.institutionIds,
    );
  }

  @Post('classes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Save selected class and division configurations for followed institutions',
  })
  async saveClasses(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SaveClassDivisionConfigsDto,
  ) {
    return this.institutionsService.saveClassDivisionConfigs(user.id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get institution details' })
  async getOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.institutionsService.getById(id, user.id);
  }

  @Get(':id/classes')
  @ApiOperation({ summary: 'Get classes and divisions configured for an institution' })
  async getInstitutionClasses(@Param('id', ParseUUIDPipe) id: string) {
    return this.institutionsService.getInstitutionClassesById(id);
  }

  @Put(':id/classes')
  @UseGuards(RolesGuard, InstitutionAccessGuard)
  @Roles(UserRole.institution, UserRole.super_admin)
  @ApiOperation({ summary: 'Configure classes and divisions for an institution' })
  async updateInstitutionClasses(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateInstitutionClassesDto,
  ) {
    return this.institutionsService.updateInstitutionClasses(id, user.id, dto);
  }
}
