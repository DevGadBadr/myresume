export const dynamic = 'force-dynamic';

import PrintContent from '@/components/PrintContent';
import { buildDocument } from '@resume/core';
import { getResumeData } from '@/lib/resume-store';
import { normalizePrintSource } from '@/lib/pdf/print-source';
import { normalizeColorTheme } from '@/lib/theme';

interface PrintPageProps {
  searchParams?: Promise<{
    template?: string;
    theme?: string;
    source?: string;
  }>;
}

/** Optional browser preview of print packing (PDF no longer uses this route). */
export default async function PrintPage({ searchParams }: PrintPageProps) {
  const params = searchParams ? await searchParams : {};
  const theme = normalizeColorTheme(params.theme);
  const source = normalizePrintSource(params.source);
  const resumeData = await getResumeData();
  const document = buildDocument(resumeData, {
    mode: 'print',
    source,
    templateId: params.template,
  });

  return (
    <PrintContent
      data={document.data}
      hideContactInfo={document.meta.hideContactInfo}
      theme={theme}
    />
  );
}
