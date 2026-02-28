import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class CreateProposalDto {
  @ApiProperty({
    description: 'Name of the proposal',
    example: 'My Test Proposal',
  })
  @IsString()
  @IsNotEmpty()
  name: string;
}
