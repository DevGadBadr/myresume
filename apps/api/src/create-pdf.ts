import { buildDocument, type BuildDocumentOptions, type ResumeData } from '@resume/core';
import { renderResumePdf } from '@resume/pdf';

export type CreatePdfInput = {
  resume: ResumeData;
  source?: 'library' | 'template';
  templateId?: string;
};

/** Backend entry: resume data → vector PDF bytes (no browser). */
export async function createResumePdf(input: CreatePdfInput): Promise<Uint8Array> {
  const options: BuildDocumentOptions = {
    mode: 'print',
    source: input.source ?? 'library',
    templateId: input.templateId,
  };
  const document = buildDocument(input.resume, options);
  return renderResumePdf(document);
}
