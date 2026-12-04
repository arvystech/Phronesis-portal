import { requireAuth } from '../auth.js';
import { setupLayout } from '../layout.js';
import { academicPeriodsAPI, resultCheckerAPI } from '../api.js';

const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const RESULT_CHECKER_URL = 'https://portal.phronesis-sunesis.com.ng/result-checker';
let page = 1;
let totalPages = 1;
let generatedPins = [];
let listedPins = [];
let sessions = [];
let terms = [];
let pinSearchTimer = null;

document.addEventListener('DOMContentLoaded', async () => {
  setupLayout('result-checker', 'Results Checker');
  if (!await requireAuth()) return;
  $('generatePinsForm').addEventListener('submit', generatePins);
  $('refreshPins').addEventListener('click', () => refreshPinResults());
  $('previousPinsPage').addEventListener('click', () => { if (page > 1) loadPins(page - 1); });
  $('nextPinsPage').addEventListener('click', () => { if (page < totalPages) loadPins(page + 1); });
  $('pinFilters').addEventListener('submit', (event) => event.preventDefault());
  $('pinFilters').addEventListener('change', (event) => {
    if (event.target.id !== 'pinSearch') refreshPinResults(1);
  });
  $('pinSearch').addEventListener('input', () => {
    clearTimeout(pinSearchTimer);
    pinSearchTimer = setTimeout(() => refreshPinResults(1), 250);
  });
  $('pinsRows').addEventListener('click', handlePinAction);
  $('copyGeneratedPins').addEventListener('click', copyPins);
  $('downloadGeneratedPins').addEventListener('click', downloadPins);
  $('printGeneratedPins').addEventListener('click', printAllUnusedPins);
  $('printListedPins').addEventListener('click', printAllUnusedPins);
  await Promise.all([loadPeriods(), loadPins()]);
});

async function loadPeriods() {
  try {
    const [sessionResponse, termResponse] = await Promise.all([academicPeriodsAPI.listSessions(), academicPeriodsAPI.listTerms()]);
    sessions = records(sessionResponse, 'sessions');
    terms = records(termResponse, 'terms');
    fillSelect($('filterSession'), sessions, 'session', 'All sessions');
    fillSelect($('filterTerm'), terms, 'term', 'All terms');
  } catch (error) {
    setMessage(error.message || 'Could not load session and term filters.', 'error');
  }
}

function fillSelect(select, rows, type, label) {
  const previous = select.value;
  const idKey = type === 'session' ? ['session_id', 'sessionId', 'id'] : ['term_id', 'termId', 'id'];
  const nameKey = type === 'session' ? ['session_name', 'sessionName', 'name'] : ['term_name', 'termName', 'name'];
  select.innerHTML = `<option value="">${label}</option>` + rows.map((row) => {
    const id = pick(row, ...idKey);
    const name = pick(row, ...nameKey);
    return id == null || !name ? '' : `<option value="${esc(id)}">${esc(name)}</option>`;
  }).join('');
  if ([...select.options].some((option) => option.value === previous)) select.value = previous;
}

async function generatePins(event) {
  event.preventDefault();
  const quantity = Number($('pinQuantity').value);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500) return setMessage('Enter a quantity from 1 to 500.', 'error');
  const button = $('generatePinsButton');
  button.disabled = true;
  button.textContent = 'Generating…';
  try {
    const response = await resultCheckerAPI.generatePins(quantity);
    const data = objectData(response);
    generatedPins = Array.isArray(data.pins) ? data.pins : Array.isArray(data.data?.pins) ? data.data.pins : [];
    if (!generatedPins.length) throw new Error('The server did not return the generated PINs. Refresh the list and contact support if needed.');
    $('generatedPinsRows').innerHTML = generatedPins.map((pin) => `<tr><td>${esc(pick(pin, 'pin_id', 'pinId'))}</td><td><code>${esc(pinValue(pin))}</code></td></tr>`).join('');
    $('generatedPinsPanel').hidden = false;
    setMessage(`${generatedPins.length} PIN${generatedPins.length === 1 ? '' : 's'} generated. Their returned values are shown below and in the PIN register.`, 'success');
    await loadPins(1);
  } catch (error) {
    setMessage(error.message || 'Could not generate PINs.', 'error');
  } finally {
    button.disabled = false;
    button.textContent = 'Generate PINs';
  }
}

async function loadPins(requestedPage = page) {
  page = requestedPage;
  $('pinsRows').innerHTML = '<tr><td colspan="7" class="rc-admin-empty">Loading PINs…</td></tr>';
  try {
    const response = await resultCheckerAPI.listPins({
      page,
      limit: Number($('pinLimit').value) || 20,
      sessionId: $('filterSession').value,
      termId: $('filterTerm').value,
      status: $('filterStatus').value,
    });
    const data = objectData(response);
    const pins = Array.isArray(data.pins) ? data.pins : Array.isArray(data.data?.pins) ? data.data.pins : [];
    listedPins = pins;
    const pagination = data.pagination || data.data?.pagination || {};
    page = Number(pagination.page) || requestedPage;
    totalPages = Math.max(1, Number(pagination.totalPages ?? pagination.total_pages ?? pagination.pages) || 1);
    $('pinsPageSummary').textContent = `Page ${page} of ${totalPages}${pagination.total != null ? ` · ${pagination.total} PINs` : ''}`;
    $('previousPinsPage').disabled = page <= 1;
    $('nextPinsPage').disabled = page >= totalPages;
    if (!pins.length) {
      $('pinsRows').innerHTML = '<tr><td colspan="7" class="rc-admin-empty">No PINs found for these filters.</td></tr>';
      return;
    }
    $('pinsRows').innerHTML = pins.map(renderPin).join('');
  } catch (error) {
    listedPins = [];
    $('pinsRows').innerHTML = `<tr><td colspan="7" class="rc-admin-empty">${esc(error.message || 'Could not load PINs.')}</td></tr>`;
    setMessage(error.message || 'Could not load PINs.', 'error');
  }
}

function refreshPinResults(requestedPage = page) {
  const query = $('pinSearch').value.trim();
  if (query) return searchPins(query);
  return loadPins(requestedPage);
}

async function searchPins(query) {
  $('pinsRows').innerHTML = '<tr><td colspan="7" class="rc-admin-empty">Searching all PIN pages…</td></tr>';
  $('previousPinsPage').disabled = true;
  $('nextPinsPage').disabled = true;
  try {
    const allPins = [];
    let requestedPage = 1;
    let searchTotalPages = 1;
    let total = null;
    do {
      const response = await resultCheckerAPI.listPins({
        page: requestedPage,
        limit: 100,
        sessionId: $('filterSession').value,
        termId: $('filterTerm').value,
        status: $('filterStatus').value,
      });
      const data = objectData(response);
      const batch = Array.isArray(data.pins) ? data.pins : Array.isArray(data.data?.pins) ? data.data.pins : [];
      allPins.push(...batch);
      const pagination = data.pagination || data.data?.pagination || {};
      searchTotalPages = Math.max(1, Number(pagination.totalPages ?? pagination.total_pages ?? pagination.pages) || 1);
      if (pagination.total != null) total = Number(pagination.total);
      requestedPage += 1;
    } while (requestedPage <= searchTotalPages);

    const normalizedQuery = query.toLowerCase();
    const matches = allPins.filter((pin) => {
      const pinText = pinValue(pin).toLowerCase();
      const admission = String(pick(pin, 'admission_number', 'admissionNumber') || '').toLowerCase();
      return pinText.includes(normalizedQuery) || admission.includes(normalizedQuery);
    });
    listedPins = matches;
    page = 1;
    totalPages = 1;
    $('pinsPageSummary').textContent = `${matches.length} match${matches.length === 1 ? '' : 'es'} for “${query}”${total != null ? ` · searched ${total} PINs` : ` · searched ${allPins.length} PINs`}`;
    $('previousPinsPage').disabled = true;
    $('nextPinsPage').disabled = true;
    $('pinsRows').innerHTML = matches.length
      ? matches.map(renderPin).join('')
      : '<tr><td colspan="7" class="rc-admin-empty">No PIN or admission number matches this search.</td></tr>';
  } catch (error) {
    listedPins = [];
    $('pinsRows').innerHTML = `<tr><td colspan="7" class="rc-admin-empty">${esc(error.message || 'Could not search PINs.')}</td></tr>`;
    setMessage(error.message || 'Could not search PINs.', 'error');
  }
}

function renderPin(pin) {
  const id = pick(pin, 'pin_id', 'pinId', 'id');
  const status = String(pick(pin, 'status', 'pin_status') || (pin.revoked ? 'revoked' : pin.used ? 'used' : 'unused')).toLowerCase();
  const value = pinValue(pin);
  const session = pick(pin, 'session_name', 'sessionName') || pick(pin.session || {}, 'session_name', 'sessionName', 'name') || '—';
  const term = pick(pin, 'term_name', 'termName') || pick(pin.term || {}, 'term_name', 'termName', 'name') || '—';
  const student = pick(pin, 'admission_number', 'admissionNumber', 'student_name', 'studentName') || '—';
  const created = formatDate(pick(pin, 'created_at', 'createdAt'));
  const canReset = id != null && status !== 'unused';
  return `<tr><td>${esc(id)}</td><td><code class="rc-pin-value">${esc(value || (pin.pinAvailable === false ? 'Unavailable' : 'Not returned'))}</code></td><td><span class="rc-pin-status" data-status="${esc(status)}">${esc(status)}</span></td><td>${esc(session)} / ${esc(term)}</td><td>${esc(student)}</td><td>${esc(created)}</td><td>${canReset ? `<button class="rc-revoke-button" style="border-color:#d4b15a;color:#17338f" type="button" data-reset-pin="${esc(id)}">Reset for reuse</button>` : '—'}</td></tr>`;
}

async function handlePinAction(event) {
  const button = event.target.closest('[data-reset-pin]');
  if (!button) return;
  const pinId = button.dataset.resetPin;
  if (!window.confirm(`Reset PIN ${pinId}? This clears its student and period assignment so it can be assigned again.`)) return;
  button.disabled = true;
  try {
    await resultCheckerAPI.revokePin(pinId);
    setMessage(`PIN ${pinId} reset and available for assignment again.`, 'success');
    await refreshPinResults(page);
  } catch (error) {
    button.disabled = false;
    const payload = error.response?.data || {};
    const code = payload.code || payload.errorCode || payload.error;
    if (error.response?.status === 409 && code === 'PIN_ALREADY_UNUSED') {
      setMessage(`PIN ${pinId} is already unused and available for assignment.`, 'error');
      await refreshPinResults(page);
    } else if (error.response?.status === 404 || code === 'PIN_NOT_FOUND') {
      setMessage(`PIN ${pinId} could not be found. The PIN list has been refreshed.`, 'error');
      await refreshPinResults(page);
    } else {
      setMessage(error.message || 'Could not reset this PIN for reuse.', 'error');
    }
  }
}

async function copyPins() {
  const content = generatedPins.map((pin) => `${pick(pin, 'pin_id', 'pinId')}\t${pinValue(pin)}`).join('\n');
  try {
    await navigator.clipboard.writeText(content);
    setMessage('Generated PIN IDs and plaintext copied.', 'success');
  } catch (_) { setMessage('Clipboard access was blocked. Select and copy the PINs from the table.', 'error'); }
}

function downloadPins() {
  const rows = [['pin_id', 'pin'], ...generatedPins.map((pin) => [pick(pin, 'pin_id', 'pinId'), pinValue(pin)])];
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `result-checker-pins-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

async function printAllUnusedPins() {
  const printable = window.open('', '_blank');
  if (!printable) return setMessage('Allow pop-ups to download the unused PIN cards.', 'error');
  printable.document.write('<!doctype html><title>Preparing PIN cards</title><p style="font:16px Arial,sans-serif;padding:24px">Loading all unused PINs…</p>');
  printable.document.close();
  setMessage('Loading all unused PINs for the PDF…', 'success');

  try {
    const pins = [];
    let requestedPage = 1;
    let totalPages = 1;
    do {
      const response = await resultCheckerAPI.listPins({ page: requestedPage, limit: 100, status: 'unused' });
      const data = objectData(response);
      const batch = Array.isArray(data.pins) ? data.pins : Array.isArray(data.data?.pins) ? data.data.pins : [];
      pins.push(...batch);
      const pagination = data.pagination || data.data?.pagination || {};
      totalPages = Math.max(1, Number(pagination.totalPages ?? pagination.total_pages ?? pagination.pages) || 1);
      requestedPage += 1;
    } while (requestedPage <= totalPages);

    const printablePins = pins.filter((pin) => pinValue(pin));
    if (!printablePins.length) {
      printable.close();
      return setMessage('There are no unused PIN values available to print.', 'error');
    }
    printPins(printablePins, 'All unused result PINs', printable);
    setMessage(`Prepared ${printablePins.length} unused PIN cards. Choose Save as PDF in the print dialog.`, 'success');
  } catch (error) {
    printable.close();
    setMessage(error.message || 'Could not load all unused PINs for printing.', 'error');
  }
}

function printPins(pins, title, printableWindow = null) {
  pins = pins.filter((pin) => pinValue(pin));
  if (!pins.length) return setMessage('There are no PIN values to print on this page.', 'error');
  const printable = printableWindow || window.open('', '_blank');
  if (!printable) return setMessage('Allow pop-ups to print the PIN list.', 'error');
  printable.opener = null;
  const cards = pins.map((pin) => {
    const session = pick(pin, 'session_name', 'sessionName') || pick(pin.session || {}, 'session_name', 'sessionName', 'name');
    const term = pick(pin, 'term_name', 'termName') || pick(pin.term || {}, 'term_name', 'termName', 'name');
    const period = [session, term].filter(Boolean).join(' · ');
    const reference = pick(pin, 'pin_id', 'pinId');
    return `<article class="pin-card"><div class="card-top"><img src="/admin/assets/images/logo/logo.png" alt=""><div><strong>PHRONESIS-SUNESIS</strong><span>SCHOOL OF EXCELLENCE</span></div><i></i></div><div class="card-label">STUDENT RESULT ACCESS</div><h2>RESULT CHECK PIN</h2><div class="pin-code">${esc(pinValue(pin) || 'UNAVAILABLE')}</div><div class="card-period">${esc(period || 'Academic result access')}</div><div class="card-rule"></div><p>Visit <strong>${esc(RESULT_CHECKER_URL)}</strong> and enter your admission number, this PIN, session ID and term ID.</p><footer><span>Keep this PIN private</span><span>REF ${esc(reference)}</span></footer></article>`;
  }).join('');
  printable.document.open();
  printable.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:A4 portrait;margin:11mm}*{box-sizing:border-box}body{margin:0;color:#13265f;font-family:Arial,Helvetica,sans-serif}.sheet-title{margin:0 0 8mm;font-size:15px;letter-spacing:.02em}.pin-grid{display:grid;grid-template-columns:1fr 1fr;gap:7mm}.pin-card{position:relative;min-height:76mm;padding:7mm;border:1px solid #d9d2bc;border-radius:4mm;background:linear-gradient(145deg,#fff 0%,#fffdf7 100%);break-inside:avoid;overflow:hidden}.pin-card:after{position:absolute;right:-15mm;top:-21mm;width:56mm;height:56mm;border:1px solid rgba(194,157,63,.25);border-radius:50%;content:""}.card-top{display:flex;align-items:center;gap:3mm;padding-bottom:3mm;border-bottom:1px solid #c5a34b}.card-top img{width:12mm;height:12mm;object-fit:contain}.card-top strong,.card-top span{display:block}.card-top strong{font-family:Georgia,serif;font-size:9pt;letter-spacing:.04em}.card-top span{margin-top:1mm;color:#69758e;font-size:6.5pt;letter-spacing:.14em}.card-top i{width:7mm;height:7mm;margin-left:auto;border-radius:50%;background:#c5a34b}.card-label{margin-top:5mm;color:#a47c20;font-size:6.5pt;font-weight:bold;letter-spacing:.2em}.pin-card h2{margin:1.5mm 0 3mm;font-family:Georgia,serif;font-size:14pt}.pin-code{padding:3.5mm 2mm;border-radius:2mm;background:#10276b;color:#fff;text-align:center;font-family:'Courier New',monospace;font-size:17pt;font-weight:bold;letter-spacing:.11em}.card-period{margin-top:3mm;color:#253968;text-align:center;font-size:8pt;font-weight:bold}.card-rule{height:1px;margin:4mm 0 2mm;background:#e7e9ed}.pin-card p{margin:0;color:#5c6880;font-size:7pt;line-height:1.5}.pin-card p strong{color:#1e326e}.pin-card footer{display:flex;justify-content:space-between;gap:3mm;margin-top:4mm;color:#93701f;font-size:6pt;font-weight:bold;letter-spacing:.08em;text-transform:uppercase}@media screen{body{max-width:210mm;margin:16px auto;padding:10mm;background:#f1f3f7}.sheet-title{color:#14275e}}@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}.sheet-title{display:none}.pin-grid{gap:6mm}}</style></head><body><h1 class="sheet-title">${esc(title)} · ${pins.length} access cards</h1><main class="pin-grid">${cards}</main><script>window.onload=()=>window.print()<\/script></body></html>`);
  printable.document.write('<style>@media print{.pin-grid{display:block;font-size:0}.pin-card{display:inline-block;vertical-align:top;width:calc(50% - 3mm);margin:0 3mm 6mm 0;font-size:initial;break-inside:avoid;page-break-inside:avoid}}</style>');
  printable.document.close();
}

function pinValue(pin) {
  if (pin?.pinAvailable === false || pin?.pin_available === false) return '';
  return String(pin?.pin ?? '');
}

function records(response, key) {
  const data = objectData(response);
  return Array.isArray(data[key]) ? data[key] : Array.isArray(data.data?.[key]) ? data.data[key] : [];
}
function objectData(response) {
  let data = response?.data ?? response ?? {};
  for (let i = 0; i < 3 && data?.data && typeof data.data === 'object'; i += 1) data = data.data;
  return data || {};
}
function pick(object, ...keys) { for (const key of keys) if (object?.[key] != null) return object[key]; return ''; }
function formatDate(value) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString(); }
function setMessage(message, type = '') {
  const element = $('rcAdminMessage');
  element.textContent = message;
  element.className = `rc-admin-message${type ? ` is-${type}` : ''}`;
  element.hidden = !message;
}
