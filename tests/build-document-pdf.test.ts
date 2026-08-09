import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDocument,
  DEFAULT_RESUME_DATA,
  LAYOUT_PROFILE,
} from '@resume/core';
import { createResumePdf } from '@resume/api/create-pdf';

test('buildDocument packs default resume into one or more pages', () => {
  const doc = buildDocument(DEFAULT_RESUME_DATA, { mode: 'print', source: 'library' });
  assert.ok(doc.pages.length >= 1);
  assert.ok(doc.blocks.length > 0);
  assert.equal(doc.meta.mode, 'print');
  assert.ok(!doc.blocks.some((block) => block.kind === 'sectionActions'));
});

test('buildDocument edit mode includes section action chrome blocks', () => {
  const doc = buildDocument(DEFAULT_RESUME_DATA, { mode: 'edit', source: 'library' });
  assert.ok(doc.blocks.some((block) => block.kind === 'sectionActions'));
});

test('createResumePdf returns a non-empty PDF with Inter fonts', async () => {
  const pdf = await createResumePdf({
    resume: DEFAULT_RESUME_DATA,
    source: 'library',
  });
  assert.ok(pdf.byteLength > 1000);
  const header = Buffer.from(pdf.subarray(0, 5)).toString('ascii');
  assert.equal(header, '%PDF-');
  // Embedded Inter subset typically appears as a font name in the PDF stream
  const asText = Buffer.from(pdf).toString('latin1');
  assert.ok(
    asText.includes('Inter') || asText.includes('Inter-Bold') || asText.includes('Inter-Italic'),
    'PDF should embed Inter font family'
  );
});

test('measure includes decorative chrome for header, about, and skills', () => {
  const doc = buildDocument(DEFAULT_RESUME_DATA, { mode: 'print', source: 'library' });

  const header = doc.blocks.find((b) => b.kind === 'header');
  const about = doc.blocks.find((b) => b.kind === 'about');
  const skills = doc.blocks.find((b) => b.kind === 'skills');
  assert.ok(header && about && skills);

  const headerH = doc.metrics[header.id] ?? 0;
  const aboutH = doc.metrics[about.id] ?? 0;
  const skillsH = doc.metrics[skills.id] ?? 0;

  // Header: large name + title + contact + border/margin chrome
  assert.ok(
    headerH >
      LAYOUT_PROFILE.fonts.namePx +
        LAYOUT_PROFILE.fonts.titlePx +
        LAYOUT_PROFILE.spacing.headerMarginBottomPx,
    `header height ${headerH} should include chrome`
  );

  // About: at least one body line plus vertical pad
  assert.ok(
    aboutH >= LAYOUT_PROFILE.fonts.bodyPx + LAYOUT_PROFILE.spacing.aboutPadYPx * 2,
    `about height ${aboutH} should include pad`
  );

  // Skills: at least one chip row
  const chipH = LAYOUT_PROFILE.fonts.tagPx + LAYOUT_PROFILE.spacing.chipPadYPx * 2;
  assert.ok(skillsH >= chipH, `skills height ${skillsH} should cover chip row`);
});
