import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsString } from 'class-validator';

export class AnswerQuestionsDto {
  @ApiProperty({
    description: 'Array of answers corresponding to the clarifying questions',
    example: [
      '$50,000',
      '3 months',
      'Web app + mobile app',
      'Enterprise users',
      'SOC2 compliance',
    ],
    type: [String],
  })
  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1)
  answers: string[];
}
