import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type FlowBlock,
  type ResumeDocument,
  LAYOUT_PROFILE,
  PX_TO_PT,
  SECTION_LABELS,
  estimateTextWidthPx,
  htmlToPlainText,
  wrapTextLines,
  type SectionKey,
} from '@resume/core';

const FONT_REGULAR = 'Inter';
const FONT_BOLD = 'Inter-Bold';
const FONT_ITALIC = 'Inter-Italic';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveFontPath(filename: string): string {
  const candidates = [
    path.join(__dirname, '..', 'fonts', filename),
    path.join(__dirname, 'fonts', filename),
    path.join(process.cwd(), 'packages/pdf/fonts', filename),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

function registerFonts(pdf: PDFKit.PDFDocument): void {
  pdf.registerFont(FONT_REGULAR, resolveFontPath('Inter-Regular.ttf'));
  pdf.registerFont(FONT_BOLD, resolveFontPath('Inter-Bold.ttf'));
  pdf.registerFont(FONT_ITALIC, resolveFontPath('Inter-Italic.ttf'));
}

function setPdfFont(pdf: PDFKit.PDFDocument, weight: 'regular' | 'bold' | 'italic' = 'regular'): void {
  if (weight === 'bold') pdf.font(FONT_BOLD);
  else if (weight === 'italic') pdf.font(FONT_ITALIC);
  else pdf.font(FONT_REGULAR);
}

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
  options?: {
    color?: string;
    lineGap?: number;
    weight?: 'regular' | 'bold' | 'italic';
  }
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
  setPdfFont(doc, options?.weight ?? 'regular');
  doc.fontSize(fontSizePt).fillColor(options?.color ?? LAYOUT_PROFILE.colors.text);
  for (const line of lines) {
    doc.text(line || ' ', x, cursorY, { width: maxWidthPt, lineBreak: false });
    cursorY += lineHeight;
  }
  return Math.max(lineHeight, cursorY - y);
}

function drawDashedRule(
  pdf: PDFKit.PDFDocument,
  x: number,
  y: number,
  widthPt: number,
  color: string
): void {
  pdf
    .save()
    .strokeColor(color)
    .lineWidth(0.6)
    .dash(3, { space: 2 })
    .moveTo(x, y)
    .lineTo(x + widthPt, y)
    .stroke()
    .undash()
    .restore();
}

function drawChipRow(
  pdf: PDFKit.PDFDocument,
  labels: string[],
  x: number,
  y: number,
  maxWidthPt: number
): number {
  const { fonts, spacing, colors } = LAYOUT_PROFILE;
  const fontSizePt = pxToPt(fonts.tagPx);
  const padX = pxToPt(spacing.chipPadXPx);
  const padY = pxToPt(spacing.chipPadYPx);
  const gap = pxToPt(spacing.chipGapPx);
  const chipH = fontSizePt + padY * 2;
  const radius = Math.min(chipH / 2, pxToPt(12));

  let cursorX = x;
  let cursorY = y;
  let rows = 1;

  setPdfFont(pdf, 'regular');
  pdf.fontSize(fontSizePt);

  for (const raw of labels) {
    const label = raw.trim();
    if (!label) continue;
    const textW = pxToPt(estimateTextWidthPx(label, fonts.tagPx));
    const chipW = textW + padX * 2;

    if (cursorX > x && cursorX + chipW > x + maxWidthPt) {
      cursorX = x;
      cursorY += chipH + gap;
      rows += 1;
    }

    pdf
      .roundedRect(cursorX, cursorY, chipW, chipH, radius)
      .fillColor(colors.chipBg)
      .fill()
      .roundedRect(cursorX, cursorY, chipW, chipH, radius)
      .strokeColor(colors.chipBorder)
      .lineWidth(0.6)
      .stroke();

    setPdfFont(pdf, 'regular');
    pdf
      .fontSize(fontSizePt)
      .fillColor(colors.accent)
      .text(label, cursorX + padX, cursorY + padY, { lineBreak: false });

    cursorX += chipW + gap;
  }

  return rows * chipH + (rows - 1) * gap;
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
  const { fonts, spacing, colors } = LAYOUT_PROFILE;
  let used = 0;

  switch (block.kind) {
    case 'header': {
      setPdfFont(pdf, 'bold');
      pdf
        .fontSize(pxToPt(fonts.namePx))
        .fillColor(colors.text)
        .text(data.personalInfo.name || 'Resume', x, y, { width: maxWidthPt, lineBreak: false });
      used += pxToPt(fonts.namePx) * 1.15;

      setPdfFont(pdf, 'bold');
      pdf
        .fontSize(pxToPt(fonts.titlePx))
        .fillColor(colors.accent)
        .text((data.personalInfo.title || '').toUpperCase(), x, y + used, {
          width: maxWidthPt,
          lineBreak: false,
          characterSpacing: 1.6,
        });
      used += pxToPt(fonts.titlePx) * 1.35 + pxToPt(spacing.contactGapYPx);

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
          { color: colors.muted }
        );
        if (data.personalInfo.email) {
          safeLink(pdf, x, contactTop, maxWidthPt * 0.4, contactH, `mailto:${data.personalInfo.email}`);
        }
        for (const link of data.personalInfo.links) {
          safeLink(pdf, x, contactTop, maxWidthPt, contactH, link.url);
        }
        used += contactH;
      }

      used += pxToPt(spacing.headerPaddingBottomPx);
      const ruleY = y + used;
      pdf
        .moveTo(x, ruleY)
        .lineTo(x + maxWidthPt, ruleY)
        .strokeColor(colors.accent)
        .lineWidth(pxToPt(spacing.headerBorderPx))
        .stroke();
      used += pxToPt(spacing.headerBorderPx) + pxToPt(spacing.headerMarginBottomPx);
      break;
    }
    case 'heading': {
      const label = block.section ? SECTION_LABELS[block.section as SectionKey] : 'Section';
      const fontSizePt = pxToPt(fonts.headingPx);
      setPdfFont(pdf, 'bold');
      pdf
        .fontSize(fontSizePt)
        .fillColor(colors.text)
        .text(label.toUpperCase(), x, y, {
          width: maxWidthPt,
          lineBreak: false,
          characterSpacing: 1.8,
        });
      used += fontSizePt * 1.35 + pxToPt(spacing.headingPadBottomPx);
      pdf
        .moveTo(x, y + used)
        .lineTo(x + maxWidthPt, y + used)
        .strokeColor(colors.accent)
        .lineWidth(pxToPt(spacing.headingBorderPx))
        .stroke();
      used += pxToPt(spacing.headingBorderPx) + pxToPt(spacing.headingBottomPx);
      break;
    }
    case 'about': {
      const padY = pxToPt(spacing.aboutPadYPx);
      const padLeft = pxToPt(spacing.aboutPadLeftPx);
      const barW = pxToPt(spacing.aboutAccentBarPx);
      const innerX = x + barW + padLeft;
      const innerW = Math.max(20, maxWidthPt - barW - padLeft);
      const plain = htmlToPlainText(data.about);
      const quoted = plain ? `"${plain}"` : '""';
      const fontSizePt = pxToPt(fonts.bodyPx);
      const lines = wrapTextLines(
        quoted,
        innerW / PX_TO_PT,
        fonts.bodyPx,
        LAYOUT_PROFILE.avgCharFactor
      );
      const lineH = fontSizePt * spacing.aboutLineHeight;
      const textH = Math.max(lineH, Math.max(1, lines.length) * lineH);
      const bandH = textH + padY * 2;

      pdf.rect(x, y, maxWidthPt, bandH).fillColor(colors.aboutBg).fill();
      pdf.rect(x, y, barW, bandH).fillColor(colors.accent).fill();
      drawWrapped(pdf, quoted, innerX, y + padY, innerW, fontSizePt, {
        color: colors.aboutText,
        lineGap: spacing.aboutLineHeight,
        weight: 'italic',
      });
      used += bandH;
      break;
    }
    case 'experience': {
      const item = data.experience.find((e) => e.id === block.entryId);
      if (!item) break;
      const leftW = maxWidthPt * 0.62;
      const rightW = maxWidthPt * 0.36;
      const rightX = x + maxWidthPt - rightW;

      setPdfFont(pdf, 'bold');
      pdf
        .fontSize(pxToPt(fonts.bodyPx))
        .fillColor(colors.text)
        .text(item.role || '', x, y, { width: leftW, lineBreak: false });
      setPdfFont(pdf, 'regular');
      pdf
        .fontSize(pxToPt(fonts.metaPx))
        .fillColor(colors.mutedSoft)
        .text(item.period || '', rightX, y, { width: rightW, align: 'right', lineBreak: false });

      let metaH = pxToPt(fonts.bodyPx) * 1.25;
      const secondTop = y + metaH;
      if (item.roleSubtitle) {
        setPdfFont(pdf, 'regular');
        pdf
          .fontSize(pxToPt(fonts.metaPx))
          .fillColor(colors.accent)
          .text(item.roleSubtitle, x, secondTop, { width: leftW, lineBreak: false });
      }
      if (item.company) {
        setPdfFont(pdf, 'bold');
        pdf
          .fontSize(pxToPt(fonts.metaPx))
          .fillColor(colors.muted)
          .text(item.company, rightX, secondTop, { width: rightW, align: 'right', lineBreak: false });
      }
      if (item.roleSubtitle || item.company) {
        metaH += pxToPt(fonts.metaPx) * 1.3;
      }
      used += metaH + pxToPt(2);

      for (const bullet of item.bullets) {
        used +=
          pxToPt(spacing.bulletLineGapPx) +
          drawWrapped(
            pdf,
            `• ${bullet}`,
            x + pxToPt(spacing.bulletIndentPx),
            y + used,
            maxWidthPt - pxToPt(spacing.bulletIndentPx),
            pxToPt(fonts.bulletPx),
            { color: colors.aboutText, lineGap: spacing.bulletLineHeight }
          );
      }

      used += pxToPt(spacing.entryRuleGapPx) * 0.55;
      drawDashedRule(pdf, x, y + used, maxWidthPt, colors.rule);
      used += pxToPt(spacing.entryRuleGapPx) * 0.45;
      break;
    }
    case 'project': {
      const item = data.projects.find((e) => e.id === block.entryId);
      if (!item) break;
      setPdfFont(pdf, 'bold');
      pdf
        .fontSize(pxToPt(fonts.bodyPx))
        .fillColor(colors.text)
        .text(item.title || '', x, y, { width: maxWidthPt, lineBreak: false });
      used += pxToPt(fonts.bodyPx) * 1.25;

      if (item.description) {
        used += drawWrapped(pdf, item.description, x, y + used, maxWidthPt, pxToPt(fonts.metaPx), {
          color: colors.muted,
        });
      }
      for (const bullet of item.bullets) {
        used +=
          pxToPt(spacing.bulletLineGapPx) +
          drawWrapped(
            pdf,
            `• ${bullet}`,
            x + pxToPt(spacing.bulletIndentPx),
            y + used,
            maxWidthPt - pxToPt(spacing.bulletIndentPx),
            pxToPt(fonts.bulletPx),
            { color: colors.aboutText, lineGap: spacing.bulletLineHeight }
          );
      }
      if (item.tags.length) {
        used += pxToPt(4) + drawChipRow(pdf, item.tags, x, y + used + pxToPt(2), maxWidthPt);
      }
      if (item.deployment?.url) {
        const top = y + used + pxToPt(4);
        const h = drawWrapped(
          pdf,
          `Deployment: ${item.deployment.url}`,
          x,
          top,
          maxWidthPt,
          pxToPt(fonts.metaPx),
          { color: colors.accent }
        );
        safeLink(pdf, x, top, maxWidthPt, h, item.deployment.url);
        used += pxToPt(4) + h;
      }
      used += pxToPt(spacing.entryGapPx);
      break;
    }
    case 'education': {
      const item = data.education.find((e) => e.id === block.entryId);
      if (!item) break;
      const leftW = maxWidthPt * 0.7;
      const rightW = maxWidthPt * 0.28;
      const rightX = x + maxWidthPt - rightW;

      setPdfFont(pdf, 'bold');
      pdf
        .fontSize(pxToPt(fonts.bodyPx))
        .fillColor(colors.text)
        .text(item.degree || '', x, y, { width: leftW, lineBreak: false });
      setPdfFont(pdf, 'regular');
      pdf
        .fontSize(pxToPt(fonts.metaPx))
        .fillColor(colors.mutedSoft)
        .text(item.period || '', rightX, y, { width: rightW, align: 'right', lineBreak: false });
      used += pxToPt(fonts.bodyPx) * 1.25;

      if (item.institution) {
        setPdfFont(pdf, 'regular');
        pdf
          .fontSize(pxToPt(fonts.metaPx))
          .fillColor(colors.muted)
          .text(item.institution, x, y + used, { width: maxWidthPt, lineBreak: false });
        used += pxToPt(fonts.metaPx) * 1.4;
      }
      used += pxToPt(spacing.entryGapPx);
      break;
    }
    case 'certificate': {
      const item = data.certificates.find((e) => e.id === block.entryId);
      if (!item) break;
      setPdfFont(pdf, 'bold');
      pdf
        .fontSize(pxToPt(fonts.bodyPx))
        .fillColor(colors.text)
        .text(item.title || '', x, y, { width: maxWidthPt, lineBreak: false });
      used += pxToPt(fonts.bodyPx) * 1.25;

      setPdfFont(pdf, 'regular');
      pdf
        .fontSize(pxToPt(fonts.metaPx))
        .fillColor(colors.muted)
        .text(`${item.issuer || ''}  ·  ${item.date || ''}`, x, y + used, {
          width: maxWidthPt,
          lineBreak: false,
        });
      used += pxToPt(fonts.metaPx) * 1.3;

      if (item.link) {
        const top = y + used;
        setPdfFont(pdf, 'regular');
        pdf.fillColor(colors.accent).fontSize(pxToPt(fonts.metaPx)).text('View', x, top, {
          lineBreak: false,
        });
        const h = pxToPt(fonts.metaPx) * 1.3;
        safeLink(pdf, x, top, 40, h, item.link);
        used += h;
      }
      used += pxToPt(spacing.entryGapPx);
      break;
    }
    case 'skills': {
      const labels = data.skills.map((s) => s.label).filter(Boolean);
      used += drawChipRow(pdf, labels.length ? labels : ['Skills'], x, y, maxWidthPt);
      used += pxToPt(4);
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

  registerFonts(pdf);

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
