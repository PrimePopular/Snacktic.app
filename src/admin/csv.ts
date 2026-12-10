/** Saves rows as a spreadsheet file (CSV that opens in Excel, Google Sheets or Numbers). Works on a phone: the file goes to Downloads. */
export function downloadCsv(filename: string, rows: ReadonlyArray<ReadonlyArray<string | number>>): void {
  const cell = (v: string | number) => {
    const text = String(v);
    // a leading = + - @ can be run as a formula by a spreadsheet, so make it plain text
    const safe = /^[=+\-@]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const body = rows.map((r) => r.map(cell).join(',')).join('\r\n');
  const blob = new Blob([`﻿${body}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
