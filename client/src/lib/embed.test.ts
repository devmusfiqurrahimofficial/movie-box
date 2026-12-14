import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archiveEmbed, embedUrl } from './embed.ts';

test('Drive and MEGA file links become their embed players', () => {
  const id = '1AbC_def-GHIjkl0123456789';
  assert.equal(embedUrl(`https://drive.google.com/file/d/${id}/view?usp=sharing`), `https://drive.google.com/file/d/${id}/preview`);
  assert.equal(embedUrl(`https://drive.google.com/file/d/${id}`), `https://drive.google.com/file/d/${id}/preview`);
  assert.equal(embedUrl(`https://drive.google.com/open?id=${id}&authuser=0`), `https://drive.google.com/file/d/${id}/preview`);
  assert.equal(embedUrl('https://mega.nz/file/AbCd1234#KeyKeyKeyKeyKeyKey_-12'), 'https://mega.nz/embed/AbCd1234#KeyKeyKeyKeyKeyKey_-12');
});

test('anything else is not embedded', () => {
  for (const url of [
    'https://drive.google.com/drive/folders/1AbC_def-GHIjkl0123456789',
    'https://drive.google.com.evil.com/file/d/1AbC_def-GHIjkl0123456789/view',
    'http://drive.google.com/file/d/1AbC_def-GHIjkl0123456789/view',
    'https://drive.google.com/file/d/1AbC"onload=x/view',
    'https://mega.nz/folder/AbCd1234#KeyKeyKeyKeyKeyKey12',
    'https://mega.nz/file/AbCd1234#Key"><script>',
    'https://pixeldrain.com/u/abc123',
    'javascript:alert(1)',
  ]) {
    assert.equal(embedUrl(url), null, url);
  }
});

test('archive ids are checked before use', () => {
  assert.equal(archiveEmbed('his_girl_friday'), 'https://archive.org/embed/his_girl_friday');
  assert.equal(archiveEmbed('../x'), null);
  assert.equal(archiveEmbed('a b'), null);
});
