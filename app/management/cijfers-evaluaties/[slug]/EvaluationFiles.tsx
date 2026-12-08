'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type FileLink = { title: string; href: string; size: string };

export default function EvaluationFiles({ files, season, year }: {
  files: FileLink[];
  season?: string;
  year: number;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function upload(file?: File) {
    if (!file || !season || busy) return;
    setError('');
    setNotice('');
    if (!file.size || file.size > 4 * 1024 * 1024) {
      setError('Kies een bestand van maximaal 4 MB.');
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      body.append('file', file);
      const query = new URLSearchParams({ season, year: String(year) });
      const response = await fetch(`/api/feestdagen/documenten?${query}`, { method: 'POST', body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Uploaden is niet gelukt. Probeer opnieuw.');
      setNotice('Bestand toegevoegd.');
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error && !(reason instanceof SyntaxError)
        ? reason.message : 'Uploaden is niet gelukt. Probeer opnieuw.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="bestanden" className="relative rounded-xl border border-[#e5ded5] bg-white shadow-sm">
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl py-2 pl-3 pr-14 text-[13px] text-[#1a1815] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#36533a] [&::-webkit-details-marker]:hidden">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-90"><path d="m9 5 7 7-7 7" /></svg>
          <span className="font-bold">Bestanden</span>
          <span className="text-xs text-[#756d64]">({files.length})</span>
        </summary>
        <ul className="grid list-none gap-x-5 border-t border-[#e5ded5] px-3 py-1 sm:grid-cols-2">
          {files.length ? files.map(file => (
            <li key={file.href} className="flex min-w-0 items-center gap-2 border-b border-[#e5ded5]/50 last:border-0">
              <span title={file.title} className="min-w-0 flex-1 truncate text-xs leading-5 text-[#1a1815]">{file.title}</span>
              <span className="hidden shrink-0 text-[10px] text-[#756d64] md:block">{file.size}</span>
              <a href={file.href} download aria-label={`Download ${file.title}`} title={`Download ${file.title}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#36533a] hover:bg-[#c3d3bc]/30 focus-visible:outline-2 focus-visible:outline-[#36533a]">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></svg>
              </a>
            </li>
          )) : <li className="py-2 text-xs text-[#756d64]">Nog geen bestanden.</li>}
        </ul>
      </details>
      {season && <>
        <input ref={input} type="file" className="hidden" aria-label="Bestand uploaden" accept=".pdf,.docx,.xlsx,.csv,.jpg,.jpeg,.png,.webp,.gif" disabled={busy} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          void upload(file);
        }} />
        <button type="button" disabled={busy} aria-label="Bestand uploaden" title="Bestand uploaden (max. 4 MB)" onClick={() => input.current?.click()} className="absolute right-2 top-1 flex h-9 w-9 items-center justify-center rounded-md text-[#36533a] hover:bg-[#c3d3bc]/30 focus-visible:outline-2 focus-visible:outline-[#36533a] disabled:opacity-40">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4" /></svg>
        </button>
      </>}
      <div role="status" className="text-xs text-[#36533a]">{(busy || notice) && <p className="px-3 pb-2">{busy ? 'Uploaden…' : notice}</p>}</div>
      {error && <p role="alert" className="px-3 pb-2 text-xs text-[#ad302b]">{error}</p>}
    </section>
  );
}
