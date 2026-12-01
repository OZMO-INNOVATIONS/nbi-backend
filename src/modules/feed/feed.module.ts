import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { FeedController } from './feed.controller';
import { FeedRepository } from './feed.repository';
import { FeedService } from './feed.service';

@Module({
  imports: [MediaModule, NotificationsModule],
  controllers: [FeedController],
  providers: [FeedRepository, FeedService],
  exports: [FeedService],
})
export class FeedModule {}
