import { Module } from '@nestjs/common';
import { EventsSseController, HealthController } from './events-sse.controller';

@Module({
  controllers: [EventsSseController, HealthController],
})
export class AppModule {}
