import { Module } from '@nestjs/common';
import { RootController, SystemController } from './system.controller';

@Module({
  controllers: [RootController, SystemController],
})
export class SystemModule {}
