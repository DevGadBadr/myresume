import { NextResponse } from 'next/server';
import { createResumePdf } from '@resume/api/create-pdf';
import { normalizePrintSource } from '@/lib/pdf/print-source';
import { tryNormalizeResumeData } from '@/lib/resume-validation';
import { getResumeData } from '@/lib/resume-store';
import { normalizeColorTheme } from '@/lib/theme';

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as
      | {
          templateId?: string;
          theme?: string;
          source?: string;
          resume?: unknown;
        }
      | null;

    // Theme reserved for future PDF chrome; vector PDF is always print-neutral.
    normalizeColorTheme(body?.theme);
    const source = normalizePrintSource(body?.source);
    const templateId = typeof body?.templateId === 'string' ? body.templateId : undefined;

    let resumeData;
    if (body?.resume !== undefined) {
      const normalized = tryNormalizeResumeData(body.resume);
      if (!normalized.ok) {
        return NextResponse.json(
          { error: 'Invalid resume snapshot', code: 'INVALID_RESUME_PAYLOAD' },
          { status: 400 }
        );
      }
      resumeData = normalized.data;
    } else {
      resumeData = await getResumeData();
    }

    const pdf = await createResumePdf({
      resume: resumeData,
      source,
      templateId,
    });

    return new Response(Buffer.from(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('PDF generation error:', err);
    return NextResponse.json({ error: 'Failed to generate PDF' }, { status: 500 });
  }
}
