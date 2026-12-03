'use strict';

const API_BASE = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  ? '/api-proxy'
  : 'https://api.phronesis-sunesis.com.ng';
const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

document.addEventListener('DOMContentLoaded', () => {
  const form = $('resultCheckerForm');
  const pinInput = $('resultPin');
  const resultPanel = $('reportCardResult');
  $('checkResultBtn').disabled = true;
  loadPeriodOptions();
  resultPanel.addEventListener('click', (event) => {
    if (event.target.closest('[data-print-report]')) window.print();
  });
  $('togglePinBtn')?.addEventListener('click', () => {
    const showing = pinInput.type === 'password';
    pinInput.type = showing ? 'text' : 'password';
    $('togglePinBtn').setAttribute('aria-pressed', String(showing));
    $('togglePinBtn').setAttribute('aria-label', showing ? 'Hide Result PIN' : 'Show Result PIN');
    $('eyeIconShow').hidden = showing;
    $('eyeIconHide').hidden = !showing;
  });
  for (const [inputId, errorId, fieldId] of [
    ['registrationNumber', 'regNoError', 'regNoField'], ['resultPin', 'pinError', 'pinField'],
    ['academicSession', 'sessionError', 'sessionField'], ['academicTerm', 'termError', 'termField'],
  ]) {
    const clearError = () => {
      $(fieldId).classList.remove('has-error');
      $(errorId).hidden = true;
      $('formStatusAlert').hidden = true;
    };
    $(inputId).addEventListener('input', clearError);
    $(inputId).addEventListener('change', clearError);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    $('formStatusAlert').hidden = true;
    resultPanel.hidden = true;
    const values = {
      admissionNumber: $('registrationNumber').value.trim(),
      pin: pinInput.value.trim(),
      sessionId: $('academicSession').value,
      termId: $('academicTerm').value,
    };
    const validations = [
      ['registrationNumber', 'regNoError', 'regNoField', values.admissionNumber, 'Please enter your registration number.'],
      ['resultPin', 'pinError', 'pinField', values.pin, 'Please enter your result PIN.'],
      ['academicSession', 'sessionError', 'sessionField', Boolean(values.sessionId), 'Choose an academic session.'],
      ['academicTerm', 'termError', 'termField', Boolean(values.termId), 'Choose an academic term.'],
    ];
    let firstInvalid = null;
    for (const [inputId, errorId, fieldId, valid, message] of validations) {
      $(fieldId).classList.toggle('has-error', !valid);
      $(errorId).textContent = valid ? '' : message;
      $(errorId).hidden = Boolean(valid);
      if (!valid && !firstInvalid) firstInvalid = $(inputId);
    }
    if (firstInvalid) {
      firstInvalid.focus();
      const messages = validations.filter((item) => !item[3]).map((item) => item[4]);
      showStatusAlert(messages.join(' '));
      return;
    }

    const button = $('checkResultBtn');
    button.disabled = true;
    $('submitBtnSpinner').hidden = false;
    $('submitBtnText').textContent = 'CHECKING RESULT...';
    let responseBody = {};
    let responseStatus = 0;
    try {
      const response = await fetch(`${API_BASE}/result-checker/check`, {
        method: 'POST', credentials: 'include',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...values, sessionId: Number(values.sessionId), termId: Number(values.termId) }),
      });
      responseStatus = response.status;
      responseBody = await response.json().catch(() => ({}));
      if (!response.ok || responseBody.success === false) throw new Error(readApiError(responseBody, responseStatus));
      const data = unwrap(responseBody);
      if (!data.reportCard) throw new Error(data.message || 'The result response did not include a report card.');
      try {
        sessionStorage.setItem('phronesisResultCard', JSON.stringify(data.reportCard));
      } catch (_) {
        throw new Error('Your report card could not be opened in this browser. Enable session storage and try again.');
      }
      window.location.assign('/report-card/report-card.html');
    } catch (error) {
      displayApiErrors(responseBody, responseStatus, error);
    } finally {
      button.disabled = false;
      $('submitBtnSpinner').hidden = true;
      $('submitBtnText').textContent = 'CHECK RESULT';
    }
  });
});

function unwrap(payload) {
  let data = payload;
  for (let i = 0; i < 4 && data?.data && typeof data.data === 'object'; i += 1) data = data.data;
  return data || {};
}

async function loadPeriodOptions() {
  const sessionSelect = $('academicSession');
  const termSelect = $('academicTerm');
  try {
    const response = await fetch(`${API_BASE}/result-checker/periods`, {
      method: 'GET', credentials: 'include', headers: { Accept: 'application/json' },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || body.success === false) throw new Error(body.message || body.error || 'Could not load academic periods.');
    const data = unwrap(body);
    const sessions = Array.isArray(data.sessions) ? data.sessions : [];
    const terms = Array.isArray(data.terms) ? data.terms : [];
    if (!sessions.length || !terms.length) throw new Error('No academic sessions or terms are available yet. Please contact the school office.');

    fillPeriodSelect(sessionSelect, sessions, 'session');
    fillPeriodSelect(termSelect, terms, 'term');
    const active = data.activePeriod || data.active_period || data.period || {};
    const activeSessionId = active.sessionId ?? active.session_id ?? active.session?.session_id ?? active.session?.id;
    const activeTermId = active.termId ?? active.term_id ?? active.term?.term_id ?? active.term?.id;
    if ([...sessionSelect.options].some((option) => option.value === String(activeSessionId ?? ''))) sessionSelect.value = String(activeSessionId);
    if ([...termSelect.options].some((option) => option.value === String(activeTermId ?? ''))) termSelect.value = String(activeTermId);
    sessionSelect.disabled = false;
    termSelect.disabled = false;
    $('checkResultBtn').disabled = false;
  } catch (error) {
    sessionSelect.innerHTML = '<option value="">Sessions unavailable</option>';
    termSelect.innerHTML = '<option value="">Terms unavailable</option>';
    $('formStatusMessage').textContent = `${error.message || 'Could not load academic periods.'} Refresh the page to try again.`;
    $('formStatusAlert').hidden = false;
  }
}

function fillPeriodSelect(select, rows, kind) {
  const idKeys = kind === 'session' ? ['session_id', 'sessionId', 'id'] : ['term_id', 'termId', 'id'];
  const nameKeys = kind === 'session' ? ['session_name', 'sessionName', 'name'] : ['term_name', 'termName', 'name'];
  const label = kind === 'session' ? 'Select an academic session' : 'Select an academic term';
  select.innerHTML = `<option value="">${label}</option>` + rows.map((row) => {
    const id = readValue(row, idKeys);
    const name = readValue(row, nameKeys);
    return id == null || !name ? '' : `<option value="${esc(id)}">${esc(name)}</option>`;
  }).join('');
}

function readValue(record, keys) {
  for (const key of keys) if (record?.[key] != null) return record[key];
  return '';
}

function displayApiErrors(body, status, error) {
  const details = collectValidationErrors(body);
  const fieldMap = {
    admissionnumber: ['registrationNumber', 'regNoError', 'regNoField'],
    admission_number: ['registrationNumber', 'regNoError', 'regNoField'],
    registrationnumber: ['registrationNumber', 'regNoError', 'regNoField'],
    registration_number: ['registrationNumber', 'regNoError', 'regNoField'],
    pin: ['resultPin', 'pinError', 'pinField'],
    resultpin: ['resultPin', 'pinError', 'pinField'],
    sessionid: ['academicSession', 'sessionError', 'sessionField'],
    session_id: ['academicSession', 'sessionError', 'sessionField'],
    academicsession: ['academicSession', 'sessionError', 'sessionField'],
    termid: ['academicTerm', 'termError', 'termField'],
    term_id: ['academicTerm', 'termError', 'termField'],
    academicterm: ['academicTerm', 'termError', 'termField'],
  };
  for (const detail of details) {
    const key = String(detail.field || '').replace(/[.\[\]\s]/g, '').toLowerCase();
    const target = fieldMap[key];
    if (!target) continue;
    const [inputId, errorId, fieldId] = target;
    $(fieldId).classList.add('has-error');
    $(errorId).textContent = detail.message;
    $(errorId).hidden = false;
  }
  const message = details.length
    ? details.map((detail) => detail.message).join(' ')
    : readApiError(body, status, error?.message);
  showStatusAlert(message);
}

function collectValidationErrors(body) {
  const data = unwrap(body);
  const source = body?.errors ?? body?.validationErrors ?? body?.validation_errors ?? body?.fieldErrors ?? body?.field_errors ?? body?.details
    ?? data?.errors ?? data?.validationErrors ?? data?.validation_errors ?? data?.fieldErrors ?? data?.field_errors ?? data?.details;
  if (!source) return [];
  if (Array.isArray(source)) {
    return source.map((item) => typeof item === 'string'
      ? { field: '', message: item }
      : { field: item?.field || item?.path || item?.param || '', message: item?.message || item?.msg || item?.error || '' })
      .filter((item) => item.message);
  }
  if (typeof source === 'object') {
    return Object.entries(source).flatMap(([field, value]) => {
      const messages = Array.isArray(value) ? value : [value];
      return messages.map((item) => ({
        field,
        message: typeof item === 'string' ? item : item?.message || item?.msg || item?.error || '',
      })).filter((item) => item.message);
    });
  }
  return typeof source === 'string' ? [{ field: '', message: source }] : [];
}

function readApiError(body, status, fallback = '') {
  const data = unwrap(body);
  const serverMessage = typeof body?.message === 'string' ? body.message
    : typeof body?.error === 'string' ? body.error
      : typeof data?.message === 'string' ? data.message : typeof data?.error === 'string' ? data.error : '';
  const isGeneric = (message) => /please correct the fields marked below|validation failed|invalid input/i.test(message || '');
  if (serverMessage && !isGeneric(serverMessage)) return serverMessage;
  if (fallback && !isGeneric(fallback)) return fallback;
  if (status === 400 || status === 422) return 'Some of the details do not match. Check the admission number, PIN, session, and term, then try again.';
  if (status === 401 || status === 403) return 'The PIN could not be verified for this student and academic period.';
  if (status === 404) return 'No result was found for this student, session, and term.';
  if (status === 409) return 'This PIN is already linked to a different student or academic period.';
  if (status === 429) return 'Too many attempts were made. Please wait a little while before trying again.';
  if (fallback && !isGeneric(fallback)) return fallback;
  if (serverMessage && !isGeneric(serverMessage)) return serverMessage;
  return 'One or more details could not be validated. Check the admission number, PIN, session, and term, then try again.';
}

function showStatusAlert(message) {
  $('formStatusMessage').textContent = message;
  $('formStatusAlert').hidden = false;
  $('formStatusAlert').classList.remove('is-info');
}

function renderReportCard(report, pinStatus) {
  const panel = $('reportCardResult');
  const student = report.student && typeof report.student === 'object' ? report.student : report;
  const studentName = pick(student, 'student_name', 'studentName', 'full_name', 'fullName', 'name') || [student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' ') || 'Student report card';
  const admission = pick(student, 'admission_number', 'admissionNumber', 'registration_number', 'registrationNumber');
  const className = pick(report, 'class_name', 'className') || pick(report.class || {}, 'class_name', 'className', 'name') || pick(student, 'class_name', 'className');
  const session = pick(report, 'session_name', 'sessionName') || pick(report.session || {}, 'session_name', 'sessionName', 'name');
  const term = pick(report, 'term_name', 'termName') || pick(report.term || {}, 'term_name', 'termName', 'name');
  const rows = findResults(report);
  const hiddenKeys = new Set(['student', 'subjects', 'results', 'subjectResults', 'subject_results', 'rows', 'session', 'term', 'class', 'reportCard']);
  const summaries = Object.entries(report).filter(([key, value]) => !hiddenKeys.has(key) && (typeof value !== 'object' || value === null));
  panel.innerHTML = `<header class="rcp-report-heading"><div><p class="rcp-report-kicker">OFFICIAL RESULT</p><h2>${esc(studentName)}</h2></div><button type="button" class="rcp-print-button" data-print-report>Print</button></header>
    <div class="rcp-report-meta">${metaCard('Admission number', admission)}${metaCard('Class', className)}${metaCard('Session', session)}${metaCard('Term', term)}</div>
    ${renderResultsTable(rows)}
    ${summaries.length ? `<dl class="rcp-report-summary">${summaries.map(([key, value]) => `<div><dt>${esc(pretty(key))}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>` : ''}
    ${pinStatus ? `<p class="rcp-pin-note">PIN status: ${esc(typeof pinStatus === 'object' ? pick(pinStatus, 'status', 'message') || 'Verified' : pinStatus)}</p>` : ''}`;
  panel.hidden = false;
  panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function findResults(report) {
  for (const key of ['subjects', 'results', 'subjectResults', 'subject_results', 'rows']) {
    if (Array.isArray(report[key])) return report[key];
  }
  return [];
}
function renderResultsTable(rows) {
  if (!rows.length) return '<p class="rcp-report-empty">The report card has no subject rows.</p>';
  const keys = [...new Set(rows.flatMap((row) => Object.keys(row || {})))].filter((key) => typeof rows.find((row) => row?.[key])?.[key] !== 'object');
  return `<div class="rcp-report-table-wrap"><table class="rcp-report-table"><thead><tr>${keys.map((key) => `<th>${esc(pretty(key))}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${keys.map((key) => `<td>${esc(row?.[key] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function metaCard(label, value) { return `<div><span>${esc(label)}</span><strong>${esc(value || '—')}</strong></div>`; }
function pick(object, ...keys) { for (const key of keys) if (object?.[key] != null && typeof object[key] !== 'object') return object[key]; return ''; }
function pretty(value) { return String(value).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()); }
