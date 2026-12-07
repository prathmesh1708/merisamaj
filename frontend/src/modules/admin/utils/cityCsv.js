/**
 * CSV helpers for the admin City Management page (Export / Import).
 * Files open directly in Excel / Google Sheets; Excel users "Save As → CSV" to import.
 */

export const CITY_CSV_COLUMNS = ['City / Village', 'City Code / Pin Code', 'District', 'State', 'Country', 'Status', 'Communities', 'Members'];

// Header names accepted on import (lower-case, spaces/punctuation removed) → field
const HEADER_ALIASES = {
  name: ['cityname', 'city', 'name', 'cityvillage', 'village', 'villagename', 'citydistrict'],
  district: ['district', 'districtname'],
  code: ['citycodepincode', 'citycode', 'code', 'pincode', 'pin', 'postalcode', 'zip'],
  state: ['state', 'statename'],
  country: ['country'],
  status: ['status', 'active']
};
const normHeader = (h) => String(h || '').toLowerCase().replace(/[^a-z]/g, '');

// A cell starting with = + - @ would run as a formula in Excel — keep it as text
const safeCell = (value) => {
  const s = value === null || value === undefined ? '' : String(value);
  const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
};

export const citiesToCsv = (cities) => {
  const lines = [CITY_CSV_COLUMNS.map(safeCell).join(',')];
  cities.forEach((c) => {
    lines.push([
      c.name, c.code || '', c.district || '', c.state || '', c.country || '', c.status || (c.isActive ? 'Active' : 'Disabled'),
      c.communitiesCount ?? '', c.membersCount ?? ''
    ].map(safeCell).join(','));
  });
  return `\uFEFF${lines.join('\r\n')}\r\n`; // BOM so Excel reads Hindi / special letters correctly
};

export const SAMPLE_CITY_CSV = `\uFEFF${[
  'City / Village,City Code / Pin Code,District,State,Country,Status',
  'Indore,452001,Indore,Madhya Pradesh,India,Active',
  'Barwaha,451115,Khargone,Madhya Pradesh,India,Active',
  'Jaipur,302001,Jaipur,Rajasthan,India,Active'
].join('\r\n')}\r\n`;

export const downloadTextFile = (text, fileName, type = 'text/csv;charset=utf-8') => {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** RFC-4180 style parser: quoted cells, "" escapes, commas / new lines inside quotes. */
const parseCsvText = (text) => {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const src = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i += 1; } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',' || ch === ';' || ch === '\t') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
};

/**
 * CSV text → { rows: [{ line, name, code, district, state, country, status }], error }
 * Needs a header row with at least a City Name column.
 */
export const parseCitiesCsv = (text) => {
  const all = parseCsvText(text);
  const headerIndex = all.findIndex(r => r.some(c => String(c).trim()));
  if (headerIndex === -1) return { rows: [], error: 'The file is empty.' };

  const header = all[headerIndex].map(normHeader);
  const col = {};
  Object.entries(HEADER_ALIASES).forEach(([field, aliases]) => {
    const idx = header.findIndex(h => aliases.includes(h));
    if (idx !== -1) col[field] = idx;
  });
  // Older files had only a "District" column for the city name
  if (col.name === undefined && col.district !== undefined) { col.name = col.district; delete col.district; }
  if (col.name === undefined) {
    return { rows: [], error: 'No "City Name" column found. The first row must be the column names — download the sample file to see the format.' };
  }

  const rows = [];
  for (let i = headerIndex + 1; i < all.length; i += 1) {
    const r = all[i];
    if (!r.some(c => String(c).trim())) continue; // blank line
    const get = (field) => (col[field] === undefined ? '' : String(r[col[field]] ?? '').trim().replace(/^'/, ''));
    rows.push({ line: i + 1, name: get('name'), code: get('code'), district: get('district'), state: get('state'), country: get('country'), status: get('status') });
  }
  if (!rows.length) return { rows: [], error: 'The file has column names but no city rows.' };
  return { rows, error: '' };
};
