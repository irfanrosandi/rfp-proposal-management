import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { MaxWords } from '../../common/validators/max-words.validator';

export class AssessProposalDto {
  @ApiProperty({
    description: 'Summary of the RFP (under 1000 words)',
    example: 'We need a web application for managing project proposals...',
  })
  @IsString()
  @IsNotEmpty()
  @MaxWords()
  summary: string;
}
