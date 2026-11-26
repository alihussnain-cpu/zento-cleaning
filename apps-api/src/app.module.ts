import { Module } from '@nestjs/common';
import { ZentoController } from './zento.controller.js';
@Module({ controllers: [ZentoController] })
export class AppModule {}
