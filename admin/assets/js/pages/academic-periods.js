import { requireAuth } from '../auth.js';
import { setupLayout } from '../layout.js';
import { academicPeriodsAPI, adminSecurityAPI } from '../api.js';

const $ = (id) => document.getElementById(id);
let sessions = [];
let terms = [];

document.addEventListener('DOMContentLoaded', async () => {
  setupLayout('settings', 'Settings');
  const admin = await requireAuth();
  if (!admin) return;
  $('createSessionForm').addEventListener('submit', (event) => createRecord(event, 'session'));
  $('createTermForm').addEventListener('submit', (event) => createRecord(event, 'term'));
  $('activePeriodForm').addEventListener('submit', saveActivePeriod);
  $('adminPasswordForm').addEventListener('submit', updateAdminPassword);
  $('activeSession').addEventListener('change', renderActiveLabel);
  $('activeTerm').addEventListener('change', renderActiveLabel);
  await loadAll();
});

async function loadAll() {
  setMessage('Loading academic periods…');
  try {
    const [sessionResponse, termResponse, activeResponse] = await Promise.all([
      academicPeriodsAPI.listSessions(), academicPeriodsAPI.listTerms(), academicPeriodsAPI.activePeriod(),
    ]);
    sessions = findRecords(sessionResponse, 'sessions');
    terms = findRecords(termResponse, 'terms');
    const active = findObject(activeResponse);
    const period = active.activePeriod || active.active_period || active.period || active;
    const sessionId = pick(period, 'sessionId', 'session_id') || pick(period.session || {}, 'sessionId', 'session_id', 'id');
    const termId = pick(period, 'termId', 'term_id') || pick(period.term || {}, 'termId', 'term_id', 'id');
    renderLists();
    renderSelect($('activeSession'), sessions, 'session', sessionId);
    renderSelect($('activeTerm'), terms, 'term', termId);
    renderActiveLabel();
    setMessage('Academic periods loaded.', false);
  } catch (error) {
    setMessage(error.message || 'Could not load academic periods. Please try again.');
  }
}

async function updateAdminPassword(event) {
  event.preventDefault();
  const currentPassword = $('currentAdminPassword').value;
  const newPassword = $('newAdminPassword').value;
  const confirmation = $('confirmAdminPassword').value;
  if (newPassword.length < 8) return setPasswordMessage('The new password must contain at least 8 characters.', true);
  if (newPassword.length > 128) return setPasswordMessage('The new password must be 128 characters or fewer.', true);
  if (newPassword !== confirmation) return setPasswordMessage('The new password and confirmation do not match.', true);
  if (currentPassword === newPassword) return setPasswordMessage('Choose a new password that differs from your current password.', true);

  const button = $('updateAdminPassword');
  button.disabled = true;
  button.textContent = 'Updating…';
  setPasswordMessage('Updating your password…', false);
  try {
    await adminSecurityAPI.changePassword(currentPassword, newPassword);
    $('adminPasswordForm').reset();
    setPasswordMessage('Your password was updated successfully.', false, true);
  } catch (error) {
    let message = error.message || 'Could not update your password. Please try again.';
    if (error.status === 401 || error.status === 403) message = 'Your current password could not be verified.';
    else if (error.status === 404) message = 'Password changes are not available yet. Please contact the system administrator.';
    else if (error.status === 400 || error.status === 422) message = error.message || 'The password does not meet the account requirements.';
    setPasswordMessage(message, true);
  } finally {
    button.disabled = false;
    button.textContent = 'Update password';
  }
}

function setPasswordMessage(message, isError, isSuccess = false) {
  const element = $('passwordMessage');
  element.textContent = message;
  element.hidden = false;
  element.classList.toggle('is-error', isError);
  element.classList.toggle('is-success', isSuccess);
}

async function createRecord(event, type) {
  event.preventDefault();
  const isSession = type === 'session';
  const input = $(isSession ? 'newSessionName' : 'newTermName');
  const name = input.value.trim();
  if (!name) return setMessage(`Enter a ${type} name.`);
  const button = event.submitter;
  button.disabled = true;
  try {
    await (isSession ? academicPeriodsAPI.createSession(name) : academicPeriodsAPI.createTerm(name));
    input.value = '';
    await loadAll();
    setMessage(`${isSession ? 'Session' : 'Term'} added successfully.`, false);
  } catch (error) {
    setMessage(readableError(error, type));
  } finally { button.disabled = false; }
}

async function saveActivePeriod(event) {
  event.preventDefault();
  const sessionId = $('activeSession').value;
  const termId = $('activeTerm').value;
  if (!sessions.some((item) => String(idOf(item, 'session')) === sessionId) || !terms.some((item) => String(idOf(item, 'term')) === termId)) {
    return setMessage('Choose a valid session and term from the lists.');
  }
  const button = $('saveActivePeriod');
  button.disabled = true;
  try {
    await academicPeriodsAPI.setActivePeriod(toId(sessionId), toId(termId));
    await loadAll();
    setMessage('Active results period updated.', false);
  } catch (error) {
    setMessage(readableError(error, 'period'));
  } finally { button.disabled = false; }
}

function renderLists() {
  $('sessionList').innerHTML = sessions.length ? sessions.map((item) => `<li>${escapeHtml(nameOf(item, 'session'))}</li>`).join('') : '<li>No sessions created yet.</li>';
  $('termList').innerHTML = terms.length ? terms.map((item) => `<li>${escapeHtml(nameOf(item, 'term'))}</li>`).join('') : '<li>No terms created yet.</li>';
}
function renderSelect(select, records, type, selected) {
  select.replaceChildren(new Option(`Select ${type}`, ''));
  records.forEach((record) => {
    const id = idOf(record, type);
    if (id !== '') select.add(new Option(nameOf(record, type), String(id)));
  });
  select.value = selected == null ? '' : String(selected);
  select.disabled = records.length === 0;
}
function renderActiveLabel() {
  const session = sessions.find((item) => String(idOf(item, 'session')) === $('activeSession').value);
  const term = terms.find((item) => String(idOf(item, 'term')) === $('activeTerm').value);
  $('activePeriodLabel').textContent = session && term ? `Current results period: ${nameOf(session, 'session')} · ${nameOf(term, 'term')}` : 'No active results period is configured.';
}
function findRecords(response, key) {
  let data = response?.data ?? response;
  for (let i = 0; i < 4 && data && !Array.isArray(data); i += 1) {
    if (Array.isArray(data[key])) return data[key];
    data = data.data;
  }
  return Array.isArray(data) ? data : [];
}
function findObject(response) {
  let data = response?.data ?? response;
  for (let i = 0; i < 4 && data?.data && typeof data.data === 'object'; i += 1) data = data.data;
  return data || {};
}
function idOf(item, type) { return pick(item, `${type}Id`, `${type}_id`, 'id'); }
function nameOf(item, type) { return pick(item, `${type}Name`, `${type}_name`, 'name') || 'Unnamed'; }
function pick(item, ...keys) { for (const key of keys) if (item?.[key] !== undefined && item[key] !== null) return item[key]; return ''; }
function toId(value) { return /^\d+$/.test(value) ? Number(value) : value; }
function readableError(error, type) {
  const message = error.message || 'The request could not be completed.';
  if (error.status === 409 || /already exists|duplicate|unique/i.test(message)) return `That ${type} name already exists. Choose a different name.`;
  if (error.status === 400 || error.status === 422) return type === 'period' ? 'The selected session or term is invalid. Choose both again and retry.' : message || `The ${type} name is invalid. Check it and try again.`;
  return message;
}
function setMessage(message, isError = true) {
  const element = $('periodMessage');
  element.textContent = message;
  element.hidden = false;
  element.className = `settings-message${isError ? ' is-error' : ' is-success'}`;
}
function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
