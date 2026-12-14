'use client';

import { useState } from 'react';
import { ArchiveImport } from '@/components/admin/archive';
import { buttonClass, ErrorNote, inputClass } from '@/components/admin/ui';
import { adminFetch, AdminApiError } from '@/lib/admin-client';

const EXAMPLE = `[
  {
    "tmdbId": 550,
    "published": true,
    "links": [
      { "label": "Drive 1080p", "url": "https://drive.google.com/file/d/…", "quality": "1080p", "size": "2.1 GB" }
    ]
  }
]`;
const MAX_BYTES = 1_000_000;

export default function ImportPage() {
  return (
    <div className="space-y-12">
      <h1 className="text-2xl font-bold">Import</h1>
      <ArchiveImport />
      <LinkImport />
    </div>
  );
}

function LinkImport() {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; updated: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BYTES) return setError('File is larger than 1 MB.');
    setText(await file.text());
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    let items: unknown;
    try {
      const parsed: unknown = JSON.parse(text);
      // Accept a bare array or { items: [...] }.
      items = Array.isArray(parsed) ? parsed : (parsed as { items?: unknown }).items;
    } catch {
      return setError('That is not valid JSON.');
    }
    if (!Array.isArray(items) || items.length === 0) return setError('Expected a non-empty array of titles.');
    if (items.length > 500) return setError('At most 500 titles per import.');
    setBusy(true);
    try {
      setResult(await adminFetch('/admin/links/import', { method: 'POST', body: JSON.stringify({ items }) }));
    } catch (err) {
      setError((err as AdminApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="max-w-3xl space-y-4">
      <h2 className="text-xl font-bold">Your own links (JSON)</h2>
      <p className="text-sm text-muted">
        Paste JSON or choose a .json file (max 500 titles). It is all-or-nothing: if any item is invalid, nothing is saved.
        Existing titles have their link list replaced.
      </p>
      <label className="block text-sm">
        JSON file
        <input type="file" accept="application/json,.json" onChange={(e) => onFile(e.target.files?.[0])} className="mt-1 block text-sm" />
      </label>
      <label className="block text-sm">
        JSON
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={14}
          spellCheck={false}
          placeholder={EXAMPLE}
          className={`${inputClass} mt-1 h-auto w-full py-2 font-mono text-xs`}
        />
      </label>
      <ErrorNote message={error} />
      {result && (
        <p role="status" className="text-sm text-ok">
          Imported {result.total} titles: {result.created} new, {result.updated} updated.
        </p>
      )}
      <button type="submit" disabled={busy || !text.trim()} className={buttonClass}>
        {busy ? 'Importing…' : 'Import'}
      </button>
    </form>
  );
}
