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
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { UploadMediaDto } from './dto/media.dto';
import { MediaService } from './media.service';

@ApiTags('Media Storage')
@ApiBearerAuth()
@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('upload')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('media:upload')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Upload school logo, avatar, or post attachment to Supabase Storage' })
  async upload(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadMediaDto,
  ) {
    return this.mediaService.uploadFile(user.id, file, dto.purpose);
  }

  @Get(':id/signed-url')
  @ApiOperation({ summary: 'Generate a temporary signed URL for a private media file' })
  async getSignedUrl(@Param('id', ParseUUIDPipe) id: string) {
    return this.mediaService.getSignedUrl(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an uploaded media file' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mediaService.deleteMedia(id, user.id, user.role);
  }
}
