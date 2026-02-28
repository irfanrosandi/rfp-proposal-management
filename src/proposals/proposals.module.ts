import { Module } from '@nestjs/common';
import { ProposalsController } from './proposals.controller';
import { ProposalsService } from './proposals.service';
import { GeminiModule } from '../gemini/gemini.module';
import { PdfModule } from '../pdf/pdf.module';

@Module({
  imports: [GeminiModule, PdfModule],
  controllers: [ProposalsController],
  providers: [ProposalsService],
})
export class ProposalsModule {}
