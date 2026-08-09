import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDocument, DEFAULT_RESUME_DATA } from '@resume/core';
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

test('createResumePdf returns a non-empty PDF', async () => {
  const pdf = await createResumePdf({
    resume: DEFAULT_RESUME_DATA,
    source: 'library',
  });
  assert.ok(pdf.byteLength > 100);
  const header = Buffer.from(pdf.subarray(0, 5)).toString('ascii');
  assert.equal(header, '%PDF-');
});
