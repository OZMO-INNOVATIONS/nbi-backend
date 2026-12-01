import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { WorkspacesController } from './workspaces.controller';
import { WorkspacesRepository } from './workspaces.repository';
import { WorkspacesService } from './workspaces.service';

@Module({
  imports: [MediaModule],
  controllers: [WorkspacesController],
  providers: [WorkspacesRepository, WorkspacesService],
  exports: [WorkspacesService, WorkspacesRepository],
})
export class WorkspacesModule {}
