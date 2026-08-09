import PDFDocument from 'pdfkit';
import {
  type FlowBlock,
  type ResumeDocument,
  LAYOUT_PROFILE,
  PX_TO_PT,
  SECTION_LABELS,
  htmlToPlainText,
  wrapTextLines,
  type SectionKey,
} from '@resume/core';

function pxToPt(px: number): number {
  return px * PX_TO_PT;
}

function mmToPt(mm: number): number {
  return (mm / 25.4) * 72;
}

function safeLink(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  w: number,
  h: number,
  url: string | undefined
) {
  if (!url || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) {
    return;
  }
  if (w <= 0 || h <= 0) return;
  doc.link(x, y, w, h, url);
}

function drawWrapped(
  doc: PDFKit.PDFDocument,
  text: string,
  x: number,
  y: number,
  maxWidthPt: number,
  fontSizePt: number,
  options?: { color?: string; lineGap?: number }
): number {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(maxWidthPt) || maxWidthPt <= 0) {
    return 0;
  }
  const maxWidthPx = maxWidthPt / PX_TO_PT;
  const fontSizePx = fontSizePt / PX_TO_PT;
  const lines = wrapTextLines(
    htmlToPlainText(text),
    maxWidthPx,
    fontSizePx,
    LAYOUT_PROFILE.avgCharFactor
  );
  const lineHeight = fontSizePt * (options?.lineGap ?? 1.35);
  let cursorY = y;
  doc.font('Helvetica').fontSize(fontSizePt).fillColor(options?.color ?? '#111827');
  for (const line of lines) {
    doc.text(line || ' ', x, cursorY, { width: maxWidthPt, lineBreak: false });
    cursorY += lineHeight;
  }
  return Math.max(lineHeight, cursorY - y);
}

function blockById(docModel: ResumeDocument, id: string): FlowBlock | undefined {
  return docModel.blocks.find((block) => block.id === id);
}

function renderBlock(
  pdf: PDFKit.PDFDocument,
  docModel: ResumeDocument,
  block: FlowBlock,
  x: number,
  y: number,
  maxWidthPt: number
): number {
  const data = docModel.data;
  const hideContact = docModel.meta.hideContactInfo;
  const { fonts } = LAYOUT_PROFILE;
  let used = 0;

  switch (block.kind) {
    case 'header': {
      pdf.font('Helvetica-Bold').fontSize(pxToPt(fonts.namePx)).fillColor('#111827');
      pdf.text(data.personalInfo.name || 'Resume', x, y, { width: maxWidthPt, lineBreak: false });
      used += pxToPt(fonts.namePx) * 1.25;
      pdf.font('Helvetica-Bold').fontSize(pxToPt(fonts.titlePx)).fillColor('#8B0000');
      pdf.text((data.personalInfo.title || '').toUpperCase(), x, y + used, {
        width: maxWidthPt,
        lineBreak: false,
        characterSpacing: 1.2,
      });
      used += pxToPt(fonts.titlePx) * 1.4 + 4;
      if (!hideContact) {
        const contactParts: string[] = [];
        if (data.personalInfo.email) contactParts.push(data.personalInfo.email);
        if (data.personalInfo.location) contactParts.push(data.personalInfo.location);
        contactParts.push(...data.personalInfo.phones.filter(Boolean));
        for (const link of data.personalInfo.links) {
          contactParts.push(link.label || link.url);
        }
        const contactTop = y + used;
        const contactH = drawWrapped(
          pdf,
          contactParts.join('  ·  '),
          x,
          contactTop,
          maxWidthPt,
          pxToPt(fonts.contactPx),
          { color: '#4B5563' }
        );
        if (data.personalInfo.email) {
          safeLink(pdf, x, contactTop, maxWidthPt * 0.4, contactH, `mailto:${data.personalInfo.email}`);
        }
        for (const link of data.personalInfo.links) {
          safeLink(pdf, x, contactTop, maxWidthPt, contactH, link.url);
        }
        used += contactH + 6;
      }
      break;
    }
    case 'heading': {
      const label = block.section ? SECTION_LABELS[block.section as SectionKey] : 'Section';
      pdf
        .moveTo(x, y + pxToPt(fonts.headingPx) + 2)
        .lineTo(x + maxWidthPt, y + pxToPt(fonts.headingPx) + 2)
        .strokeColor('#8B0000')
        .lineWidth(0.8)
        .stroke();
      pdf.font('Helvetica-Bold').fontSize(pxToPt(fonts.headingPx)).fillColor('#8B0000');
      pdf.text(label.toUpperCase(), x, y, { width: maxWidthPt, lineBreak: false });
      used += pxToPt(fonts.headingPx) * 1.6 + 4;
      break;
    }
    case 'about': {
      used += drawWrapped(pdf, data.about, x, y, maxWidthPt, pxToPt(fonts.bodyPx), {
        color: '#374151',
        lineGap: LAYOUT_PROFILE.spacing.aboutLineHeight,
      });
      break;
    }
    case 'experience': {
      const item = data.experience.find((e) => e.id === block.entryId);
      if (!item) break;
      pdf.font('Helvetica-Bold').fontSize(pxToPt(fonts.bodyPx)).fillColor('#111827');
      pdf.text(item.role || '', x, y, { width: maxWidthPt * 0.65, lineBreak: false });
      pdf.font('Helvetica').fontSize(pxToPt(fonts.metaPx)).fillColor('#6B7280');
      pdf.text(item.period || '', x, y, { width: maxWidthPt, align: 'right', lineBreak: false });
      used += pxToPt(fonts.bodyPx) * 1.25;
      const sub = [item.company, item.roleSubtitle].filter(Boolean).join(' — ');
      if (sub) {
        pdf.font('Helvetica').fontSize(pxToPt(fonts.metaPx)).fillColor('#4B5563');
        pdf.text(sub, x, y + used, { width: maxWidthPt, lineBreak: false });
        used += pxToPt(fonts.metaPx) * 1.3;
      }
      for (const bullet of item.bullets) {
        used +=
          2 +
          drawWrapped(pdf, `• ${bullet}`, x + 8, y + used, maxWidthPt - 8, pxToPt(fonts.bulletPx), {
            color: '#374151',
            lineGap: LAYOUT_PROFILE.spacing.bulletLineHeight,
          });
      }
      used += 4;
      break;
    }
    case 'project': {
      const item = data.projects.find((e) => e.id === block.entryId);
      if (!item) break;
      pdf.font('Helvetica-Bold').fontSize(pxToPt(fonts.bodyPx)).fillColor('#111827');
      pdf.text(item.title || '', x, y, { width: maxWidthPt, lineBreak: false });
      used += pxToPt(fonts.bodyPx) * 1.25;
      if (item.description) {
        used += drawWrapped(pdf, item.description, x, y + used, maxWidthPt, pxToPt(fonts.metaPx), {
          color: '#4B5563',
        });
      }
      for (const bullet of item.bullets) {
        used +=
          2 +
          drawWrapped(pdf, `• ${bullet}`, x + 8, y + used, maxWidthPt - 8, pxToPt(fonts.bulletPx), {
            color: '#374151',
          });
      }
      if (item.tags.length) {
        pdf.font('Helvetica').fontSize(pxToPt(fonts.tagPx)).fillColor('#8B0000');
        pdf.text(item.tags.join('  ·  '), x, y + used + 2, { width: maxWidthPt, lineBreak: false });
        used += pxToPt(fonts.tagPx) * 1.5 + 4;
      }
      if (item.deployment?.url) {
        const top = y + used + 4;
        const h = drawWrapped(
          pdf,
          `Deployment: ${item.deployment.url}`,
          x,
          top,
          maxWidthPt,
          pxToPt(fonts.metaPx),
          { color: '#8B0000' }
        );
        safeLink(pdf, x, top, maxWidthPt, h, item.deployment.url);
        used += 4 + h;
      }
      used += 4;
      break;
    }
    case 'education': {
      const item = data.education.find((e) => e.id === block.entryId);
      if (!item) break;
      pdf.font('Helvetica-Bold').fontSize(pxToPt(fonts.bodyPx)).fillColor('#111827');
      pdf.text(item.degree || '', x, y, { width: maxWidthPt * 0.7, lineBreak: false });
      pdf.font('Helvetica').fontSize(pxToPt(fonts.metaPx)).fillColor('#6B7280');
      pdf.text(item.period || '', x, y, { width: maxWidthPt, align: 'right', lineBreak: false });
      used += pxToPt(fonts.bodyPx) * 1.25;
      pdf.font('Helvetica').fontSize(pxToPt(fonts.metaPx)).fillColor('#4B5563');
      pdf.text(item.institution || '', x, y + used, { width: maxWidthPt, lineBreak: false });
      used += pxToPt(fonts.metaPx) * 1.4 + 4;
      break;
    }
    case 'certificate': {
      const item = data.certificates.find((e) => e.id === block.entryId);
      if (!item) break;
      pdf.font('Helvetica-Bold').fontSize(pxToPt(fonts.bodyPx)).fillColor('#111827');
      pdf.text(item.title || '', x, y, { width: maxWidthPt, lineBreak: false });
      used += pxToPt(fonts.bodyPx) * 1.25;
      pdf.font('Helvetica').fontSize(pxToPt(fonts.metaPx)).fillColor('#4B5563');
      pdf.text(`${item.issuer || ''}  ·  ${item.date || ''}`, x, y + used, {
        width: maxWidthPt,
        lineBreak: false,
      });
      used += pxToPt(fonts.metaPx) * 1.3;
      if (item.link) {
        const top = y + used;
        pdf.fillColor('#8B0000').text('View', x, top, { lineBreak: false });
        const h = pxToPt(fonts.metaPx) * 1.3;
        safeLink(pdf, x, top, 40, h, item.link);
        used += h;
      }
      used += 4;
      break;
    }
    case 'skills': {
      const labels = data.skills.map((s) => s.label).filter(Boolean).join('  ·  ');
      used += drawWrapped(pdf, labels, x, y, maxWidthPt, pxToPt(fonts.tagPx), {
        color: '#8B0000',
      });
      used += 4;
      break;
    }
    case 'spacer': {
      used += pxToPt((block.spacerLines ?? 0) * LAYOUT_PROFILE.spacerLineRem * LAYOUT_PROFILE.rootFontPx);
      break;
    }
    default:
      break;
  }

  return used;
}

/**
 * Render a ResumeDocument to PDF bytes (vector text + real links).
 */
export async function renderResumePdf(docModel: ResumeDocument): Promise<Uint8Array> {
  const pageWidth = mmToPt(docModel.meta.pageWidthMm);
  const pageHeight = mmToPt(docModel.meta.pageHeightMm);
  const margin = docModel.meta.margins;
  const contentX = mmToPt(margin.left);
  const contentTop = mmToPt(margin.top);
  const contentWidth = pageWidth - mmToPt(margin.left) - mmToPt(margin.right);
  const gapPt = pxToPt(docModel.meta.gapPx);

  const pdf = new PDFDocument({
    size: [pageWidth, pageHeight],
    margin: 0,
    autoFirstPage: false,
    info: {
      Title: docModel.data.personalInfo.name
        ? `${docModel.data.personalInfo.name} — Resume`
        : 'Resume',
      Author: docModel.data.personalInfo.name || undefined,
    },
  });

  const chunks: Buffer[] = [];
  pdf.on('data', (chunk: Buffer) => chunks.push(chunk));

  const done = new Promise<Uint8Array>((resolve, reject) => {
    pdf.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
    pdf.on('error', reject);
  });

  for (const page of docModel.pages) {
    pdf.addPage({ size: [pageWidth, pageHeight], margin: 0 });
    let y = contentTop;
    for (const id of page.blockIds) {
      const block = blockById(docModel, id);
      if (!block) continue;
      const used = renderBlock(pdf, docModel, block, contentX, y, contentWidth);
      const measured = docModel.metrics[id] ?? used / PX_TO_PT;
      const step = Math.max(used, pxToPt(measured));
      y += (Number.isFinite(step) ? step : used) + gapPt;
    }
  }

  if (docModel.pages.length === 0) {
    pdf.addPage({ size: [pageWidth, pageHeight], margin: 0 });
  }

  pdf.end();
  return done;
}
