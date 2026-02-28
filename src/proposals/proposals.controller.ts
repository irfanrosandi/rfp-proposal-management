import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseUUIDPipe,
  UseInterceptors,
  UploadedFiles,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { extname } from 'path';
import { ProposalsService } from './proposals.service';
import { CreateProposalDto } from './dto/create-proposal.dto';
import { AssessProposalDto } from './dto/assess-proposal.dto';
import { AnswerQuestionsDto } from './dto/answer-questions.dto';
import {
  fileFilter,
  MAX_FILE_SIZE,
} from '../common/validators/file-validation.util';

@ApiTags('Proposals')
@Controller('proposals')
export class ProposalsController {
  constructor(private readonly proposalsService: ProposalsService) {}

  @Get()
  @ApiOperation({
    summary: 'List all proposals sorted by updatedAt descending',
  })
  @ApiResponse({ status: 200, description: 'List of proposals' })
  async listProposals() {
    return this.proposalsService.findAll();
  }

  @Post()
  @ApiOperation({ summary: 'Create a new proposal' })
  @ApiResponse({ status: 201, description: 'Proposal created' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  async createProposal(@Body() dto: CreateProposalDto) {
    return this.proposalsService.create(dto);
  }

  @Post(':id/documents')
  @ApiOperation({ summary: 'Upload documents to a proposal' })
  @ApiConsumes('multipart/form-data')
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        files: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Documents uploaded' })
  @ApiResponse({ status: 400, description: 'File validation error' })
  @ApiResponse({ status: 404, description: 'Proposal not found' })
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          cb(null, process.env.UPLOAD_PATH || './uploads/documents');
        },
        filename: (_req, file, cb) => {
          const uniqueName = `${uuidv4()}${extname(file.originalname)}`;
          cb(null, uniqueName);
        },
      }),
      fileFilter,
      limits: { fileSize: MAX_FILE_SIZE },
    }),
  )
  async uploadDocuments(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.proposalsService.uploadDocuments(id, files);
  }

  @Post(':id/assess')
  @ApiOperation({ summary: 'Assess a proposal with RFP summary' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Assessment complete' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 404, description: 'Proposal not found' })
  @ApiResponse({ status: 502, description: 'Gemini API failure' })
  async assessProposal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssessProposalDto,
  ) {
    return this.proposalsService.assess(id, dto);
  }

  @Post(':id/answer')
  @ApiOperation({ summary: 'Submit answers to clarifying questions' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Answers submitted, PDF generated' })
  @ApiResponse({ status: 400, description: 'Validation or status error' })
  @ApiResponse({ status: 404, description: 'Proposal not found' })
  @ApiResponse({ status: 408, description: 'Timer expired' })
  async answerQuestions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnswerQuestionsDto,
  ) {
    return this.proposalsService.answer(id, dto);
  }

  @Post(':id/quote')
  @ApiOperation({ summary: 'Request a quote for a completed proposal' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Quote requested' })
  @ApiResponse({ status: 400, description: 'Proposal not in COMPLETED status' })
  @ApiResponse({ status: 404, description: 'Proposal not found' })
  async requestQuote(@Param('id', ParseUUIDPipe) id: string) {
    return this.proposalsService.requestQuote(id);
  }
}
