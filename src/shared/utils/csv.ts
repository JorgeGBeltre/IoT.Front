/**
 * Neutraliza prefijos de fórmulas de hoja de cálculo (OWASP CSV Formula Injection)
 * preservando números negativos simples (como coordenadas GPS `-69.931212`).
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '""';
  }
  const raw = String(value);
  const trimmed = raw.trimStart();
  const startsWithFormulaTrigger =
    raw.startsWith('\t') ||
    raw.startsWith('\r') ||
    trimmed.startsWith('=') ||
    trimmed.startsWith('+') ||
    trimmed.startsWith('@') ||
    (trimmed.startsWith('-') && !/^-\d+(\.\d+)?$/.test(trimmed));

  const neutralized = startsWithFormulaTrigger ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/**
 * Descarga un archivo CSV con BOM UTF-8 mediante Blob + URL.createObjectURL
 * evitando truncamiento por `#` en `data:text/csv` + `encodeURI()`.
 */
export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<unknown>>
): void {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  const csvBody = '\uFEFF' + [headerLine, ...bodyLines].join('\r\n');
  const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = filename.replace(/[^a-zA-Z0-9._-]+/g, '_');
  link.setAttribute('href', objectUrl);
  link.setAttribute('download', safeName.endsWith('.csv') ? safeName : `${safeName}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
