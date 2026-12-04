'use strict';

const API_BASE = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  ? '/api-proxy'
  : 'https://api.phronesis-sunesis.com.ng';
const form = document.getElementById('crecheReportForm');
const classSelect = document.getElementById('classId');
const termSelect = document.getElementById('termId');
const saveButton = document.getElementById('saveReportButton');
const message = document.getElementById('pageMessage');
let activePeriod = {};
let csrfToken = null;

initialize();

async function initialize() {
  const [classesResult, periodsResult] = await Promise.allSettled([loadClasses(), loadPeriods()]);
  if (classesResult.status === 'rejected') {
    setMessage(`Could not load classes: ${classesResult.reason.message || 'Please refresh the page.'}`, true);
  }
  if (periodsResult.status === 'rejected') {
    setMessage(`Could not load academic terms: ${periodsResult.reason.message || 'Please refresh the page.'}`, true);
  }
  updatePreview();
}

async function loadClasses() {
  const data = unwrap(await apiRequest('/results/classes'));
  const rows = Array.isArray(data) ? data : data.classes || data.items || [];
  classSelect.replaceChildren(new Option(rows.length ? 'Select a class' : 'No classes available', ''));
  rows.forEach((item) => {
    const id = item.classId ?? item.class_id ?? item.id;
    const name = item.className ?? item.class_name ?? item.name;
    if (id != null && name) classSelect.add(new Option(name, String(id)));
  });
  classSelect.disabled = rows.length === 0;
  if (!rows.length) throw new Error('No classes are available.');
}

async function loadPeriods() {
  const data = unwrap(await apiRequest('/result-checker/periods'));
  const rows = Array.isArray(data.terms) ? data.terms : [];
  activePeriod = data.activePeriod || data.active_period || data.period || {};
  termSelect.replaceChildren(new Option(rows.length ? 'Select a term' : 'No terms available', ''));
  rows.forEach((item) => {
    const id = item.termId ?? item.term_id ?? item.id;
    const name = item.termName ?? item.term_name ?? item.name;
    if (id != null && name) termSelect.add(new Option(name, String(id)));
  });
  const activeTermId = activePeriod.termId ?? activePeriod.term_id ?? activePeriod.term?.term_id ?? activePeriod.term?.id;
  if ([...termSelect.options].some((option) => option.value === String(activeTermId ?? ''))) termSelect.value = String(activeTermId);
  termSelect.disabled = rows.length === 0;
  if (!rows.length) throw new Error('No academic terms are available.');
}

form.addEventListener('input', updatePreview);
form.addEventListener('change', updatePreview);
document.getElementById('printReportButton').addEventListener('click', () => {
  updatePreview();
  window.print();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const formData = new FormData(form);
  const selectedTerm = termSelect.selectedOptions[0];
  const sessionId = activePeriod.sessionId ?? activePeriod.session_id ?? activePeriod.session?.session_id ?? activePeriod.session?.id;
  const payload = {
    classId: Number(formData.get('classId')),
    sessionId: sessionId == null || sessionId === '' ? null : Number(sessionId),
    termId: Number(formData.get('termId')),
    admissionNumber: String(formData.get('admissionNumber')).trim(),
    childName: String(formData.get('childName')).trim(),
    age: String(formData.get('age')).trim(),
    oralSpeechWork: String(formData.get('oralSpeechWork')).trim(),
    independence: String(formData.get('independence')).trim(),
    controlOfMovement: String(formData.get('controlOfMovement')).trim(),
    oralNumberWork: String(formData.get('oralNumberWork')).trim(),
    responsibility: String(formData.get('responsibility')).trim(),
    sociability: String(formData.get('sociability')).trim(),
    nurseryRhymes: String(formData.get('nurseryRhymes')).trim(),
    singing: String(formData.get('singing')).trim(),
    games: String(formData.get('games')).trim(),
    teacherRemarks: String(formData.get('teacherRemarks')).trim(),
    conduct: String(formData.get('conduct')).trim(),
    schoolCloses: formData.get('schoolCloses'),
    schoolReopens: formData.get('schoolReopens'),
    nextTermFee: String(formData.get('nextTermFee')).trim(),
  };
  if (!Number.isFinite(payload.classId) || !Number.isFinite(payload.termId)) {
    setMessage('Choose a valid class and term before saving.', true);
    return;
  }

  saveButton.disabled = true;
  saveButton.textContent = 'Saving report…';
  setMessage('', false);
  try {
    const response = await apiRequest('/creche-reports', { method: 'POST', body: payload });
    const saved = unwrap(response);
    setMessage(saved.message || 'Pre-Nursery report saved successfully. You can now print the report.', false);
  } catch (error) {
    setMessage(error.message || 'Could not save the Pre-Nursery report.', true);
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = 'Save report';
  }
  updatePreview();
  if (selectedTerm?.textContent) document.querySelector('[data-print="termName"]').textContent = selectedTerm.textContent;
});

function updatePreview() {
  const data = new FormData(form);
  for (const [key, value] of data.entries()) {
    const target = document.querySelector(`[data-print="${key}"]`);
    if (target) target.textContent = String(value).trim() || '—';
  }
  const selectedTerm = termSelect.selectedOptions[0];
  document.querySelector('[data-print="termName"]').textContent = selectedTerm && termSelect.value ? selectedTerm.textContent : '—';
  for (const dateField of ['schoolCloses', 'schoolReopens']) {
    const target = document.querySelector(`[data-print="${dateField}"]`);
    if (target && data.get(dateField)) target.textContent = formatDate(data.get(dateField));
  }
}

async function apiRequest(path, { method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && method !== 'HEAD') {
    csrfToken ||= await getCsrfToken();
    if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
  }
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseToken = response.headers.get('X-CSRF-Token');
  if (responseToken) csrfToken = responseToken;
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok || data?.success === false) {
    throw new Error(data?.message || data?.error || (typeof data === 'string' ? data : '') || response.statusText || 'Request failed');
  }
  return data;
}

async function getCsrfToken() {
  try {
    const response = await fetch(`${API_BASE}/`, { credentials: 'include', headers: { Accept: 'application/json' } });
    const token = response.headers.get('X-CSRF-Token');
    if (token) return token;
    if (response.ok && (response.headers.get('content-type') || '').includes('application/json')) return (await response.json()).csrfToken || null;
  } catch (_) { /* Public form routes may not require a CSRF token. */ }
  return null;
}

function unwrap(response) {
  let data = response?.data ?? response;
  for (let depth = 0; depth < 4 && data?.data && typeof data.data === 'object'; depth += 1) data = data.data;
  return data || {};
}

function formatDate(raw) {
  const date = new Date(`${raw}T00:00:00`);
  return Number.isNaN(date.getTime()) ? raw : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'numeric', year: 'numeric' }).format(date);
}

function setMessage(text, isError) {
  message.textContent = text;
  message.classList.toggle('is-error', isError);
  message.hidden = !text;
}
