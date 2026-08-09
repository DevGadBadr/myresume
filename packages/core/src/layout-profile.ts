/** Shared layout tokens — FE CSS and PDF/measure must stay aligned. */

export const MM_TO_PX = 96 / 25.4;
export const PX_TO_PT = 72 / 96;

export const LAYOUT_PROFILE = {
  pageWidthMm: 210,
  pageHeightMm: 297,
  defaultMarginMm: 12,
  /** Root rem size used for gap/spacer conversion. */
  rootFontPx: 16,
  stackGapRem: 0.85,
  compactStackGapRem: 0.75,
  spacerLineRem: 1.25,
  /** Average glyph width as a fraction of font size (Inter-like). */
  avgCharFactor: 0.52,
  /** Font sizes aligned to web Tailwind classes (text-4xl / text-sm / text-xs). */
  fonts: {
    namePx: 36,
    titlePx: 14,
    contactPx: 14,
    bodyPx: 14,
    bulletPx: 12,
    headingPx: 14,
    metaPx: 12,
    tagPx: 12,
  },
  colors: {
    text: '#111827',
    muted: '#4B5563',
    mutedSoft: '#6B7280',
    accent: '#8B0000',
    aboutBg: '#fdf5f5',
    aboutText: '#374151',
    /** Opaque approximations of web `bg-[#8B000008]` / `border-[#8B000040]` for pdfkit. */
    chipBg: '#FDF2F2',
    chipBorder: '#D4A0A0',
    rule: '#E5E7EB',
    paper: '#FFFFFF',
  },
  spacing: {
    headerBottomPx: 12,
    headerBorderPx: 2,
    headerPaddingBottomPx: 16,
    headerMarginBottomPx: 24,
    contactRowPx: 22,
    contactGapYPx: 4,
    headingBottomPx: 6,
    headingBorderPx: 2,
    headingPadBottomPx: 4,
    entryGapPx: 8,
    entryRuleGapPx: 16,
    bulletIndentPx: 12,
    bulletLineGapPx: 4,
    aboutLineHeight: 1.45,
    aboutPadYPx: 8,
    aboutPadLeftPx: 12,
    aboutAccentBarPx: 4,
    chipPadXPx: 10,
    chipPadYPx: 4,
    chipGapPx: 6,
    chipRadiusPx: 999,
    bulletLineHeight: 1.4,
    bodyLineHeight: 1.4,
  },
} as const;

export type LayoutDensity = 'comfortable' | 'compact';

export function stackGapPx(density: LayoutDensity): number {
  const rem =
    density === 'compact' ? LAYOUT_PROFILE.compactStackGapRem : LAYOUT_PROFILE.stackGapRem;
  return rem * LAYOUT_PROFILE.rootFontPx;
}

export function spacerHeightPx(lines: number): number {
  return Math.max(0, lines) * LAYOUT_PROFILE.spacerLineRem * LAYOUT_PROFILE.rootFontPx;
}

/** Approximate width of a string at a given font size (Inter-like). */
export function estimateTextWidthPx(text: string, fontSizePx: number): number {
  return text.length * fontSizePx * LAYOUT_PROFILE.avgCharFactor;
}

/** Chip row height for wrapping skill/tag pills. */
export function measureChipRowsHeight(labels: string[], maxWidthPx: number): number {
  const { fonts, spacing } = LAYOUT_PROFILE;
  const chipH = fonts.tagPx + spacing.chipPadYPx * 2;
  const labelsClean = labels.map((l) => l.trim()).filter(Boolean);
  if (labelsClean.length === 0) return chipH;

  let rowWidth = 0;
  let rows = 1;
  for (const label of labelsClean) {
    const chipW =
      estimateTextWidthPx(label, fonts.tagPx) + spacing.chipPadXPx * 2;
    const next = rowWidth === 0 ? chipW : rowWidth + spacing.chipGapPx + chipW;
    if (next > maxWidthPx && rowWidth > 0) {
      rows += 1;
      rowWidth = chipW;
    } else {
      rowWidth = next;
    }
  }
  return rows * chipH + (rows - 1) * spacing.chipGapPx;
}
