import { BadRequestException } from '@nestjs/common';
import { Request } from 'express';

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'text/plain',
];

export const ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.txt'];

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

export const MAX_DOCUMENTS_PER_PROPOSAL = 10;

export function fileFilter(
  _req: Request,
  file: Express.Multer.File,
  callback: (error: Error | null, acceptFile: boolean) => void,
) {
  const ext = file.originalname
    .toLowerCase()
    .slice(file.originalname.lastIndexOf('.'));
  const mimeAllowed = ALLOWED_MIME_TYPES.includes(file.mimetype);
  const extAllowed = ALLOWED_EXTENSIONS.includes(ext);

  if (!mimeAllowed || !extAllowed) {
    return callback(
      new BadRequestException(
        `File type not allowed. Allowed types: ${ALLOWED_EXTENSIONS.join(', ')}`,
      ),
      false,
    );
  }

  callback(null, true);
}
