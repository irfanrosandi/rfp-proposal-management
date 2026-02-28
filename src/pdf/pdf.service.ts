import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import PDFDocument from 'pdfkit';
import { createWriteStream } from 'fs';
import { join, basename } from 'path';

interface QuestionAnswer {
  question: string;
  answer: string;
}

@Injectable()
export class PdfService {
  private readonly logger = new Logger(PdfService.name);
  private readonly storagePath: string;
  private readonly appUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.storagePath = this.configService.get<string>(
      'PDF_STORAGE_PATH',
      './uploads/pdfs',
    );
    this.appUrl = this.configService.get<string>(
      'APP_URL',
      'http://localhost:3001',
    );
  }

  /**
   * Generate a proposal PDF containing the proposal name, summary,
   * questions and answers, and a generation timestamp.
   *
   * @returns The fully qualified URL to access the PDF
   */
  async generateProposalPdf(
    proposalId: string,
    proposalName: string,
    summary: string,
    questionsAndAnswers: QuestionAnswer[],
  ): Promise<string> {
    const timestamp = new Date();
    const filename = basename(`${proposalId}-${timestamp.getTime()}.pdf`);
    const filePath = join(this.storagePath, filename); // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const stream = createWriteStream(filePath); // nosemgrep: javascript.lang.security.audit.detect-non-literal-fs-filename.detect-non-literal-fs-filename

      stream.on('finish', () => {
        const pdfUrl = `${this.appUrl}/pdfs/${filename}`;
        this.logger.log(`PDF generated: ${filePath}`);
        resolve(pdfUrl);
      });

      stream.on('error', (error) => {
        this.logger.error(`PDF generation failed: ${error.message}`);
        reject(error);
      });

      doc.pipe(stream);

      // Title
      doc
        .fontSize(24)
        .font('Helvetica-Bold')
        .text(proposalName, { align: 'center' });
      doc.moveDown();

      // Generation timestamp
      doc
        .fontSize(10)
        .font('Helvetica')
        .text(`Generated: ${timestamp.toISOString()}`, { align: 'right' });
      doc.moveDown(2);

      // Summary section
      doc.fontSize(16).font('Helvetica-Bold').text('RFP Summary');
      doc.moveDown(0.5);
      doc
        .fontSize(12)
        .font('Helvetica')
        .text(summary || 'No summary provided.');
      doc.moveDown(2);

      // Q&A section
      doc.fontSize(16).font('Helvetica-Bold').text('Questions & Answers');
      doc.moveDown(0.5);

      questionsAndAnswers.forEach((qa, index) => {
        doc
          .fontSize(12)
          .font('Helvetica-Bold')
          .text(`Q${index + 1}: ${qa.question}`);
        doc.fontSize(12).font('Helvetica').text(`A: ${qa.answer}`);
        doc.moveDown();
      });

      doc.end();
    });
  }
}
