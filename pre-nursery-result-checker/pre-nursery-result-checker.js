'use strict';

const API_BASE = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  ? '/api-proxy'
  : 'https://api.phronesis-sunesis.com.ng';
const form = document.getElementById('crecheCheckerForm');
const message = document.getElementById('checkerMessage');
const sessionSelect = document.getElementById('sessionId');
const termSelect = document.getElementById('termId');
const checkButton = document.getElementById('checkResultButton');
const resultPanel = document.getElementById('resultPanel');

document.getElementById('printResultButton').addEventListener('click', () => window.print());
document.getElementById('togglePinVisibility').addEventListener('click', (event) => {
  const pinInput = document.getElementById('pin');
  const toggle = event.currentTarget;
  const reveal = pinInput.type === 'password';
  pinInput.type = reveal ? 'text' : 'password';
  toggle.textContent = reveal ? 'Hide' : 'Show';
  toggle.setAttribute('aria-label', reveal ? 'Hide PIN' : 'Show PIN');
  toggle.setAttribute('aria-pressed', String(reveal));
});
loadPeriods();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  resultPanel.hidden = true;
  message.hidden = true;
  if (!form.reportValidity()) return;

  checkButton.disabled = true;
  checkButton.textContent = 'Checking report…';
  try {
    const response = await fetch(`${API_BASE}/result-checker/check`, {
      method: 'POST',
      credentials: 'include',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        admissionNumber: document.getElementById('admissionNumber').value.trim(),
        pin: document.getElementById('pin').value.trim(),
        sessionId: Number(sessionSelect.value),
        termId: Number(termSelect.value),
      }),
    });
    const body = await response.json().catch(() => ({}));
    const data = unwrap(body);
    if (!response.ok || body.success === false) throw new Error(errorMessage(body, response.status));

    const reportCard = data.reportCard || data.report_card || {};
    const report = reportCard.crecheReport || reportCard.creche_report || data.crecheReport || data.creche_report || reportCard;
    if (!hasCrecheFields(report)) {
      throw new Error(data.message || 'A Pre-Nursery progress report was not found for this student and academic period.');
    }
    renderReport(report, reportCard, data);
    resultPanel.hidden = false;
    document.getElementById('resultNotice').textContent = `Report for ${read(reportCard, ['termName', 'term_name']) || selectedText(termSelect)} ${read(reportCard, ['sessionName', 'session_name']) ? `· ${read(reportCard, ['sessionName', 'session_name'])}` : ''}`;
    resultPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    showMessage(error.message || 'Could not check this Pre-Nursery report.', true);
  } finally {
    checkButton.disabled = false;
    checkButton.textContent = 'Check result';
  }
});

async function loadPeriods() {
  checkButton.disabled = true;
  try {
    const response = await fetch(`${API_BASE}/result-checker/periods`, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || body.success === false) throw new Error(body.message || body.error || 'Could not load academic periods.');
    const data = unwrap(body);
    const sessions = Array.isArray(data.sessions) ? data.sessions : [];
    const terms = Array.isArray(data.terms) ? data.terms : [];
    populateSelect(sessionSelect, sessions, 'session');
    populateSelect(termSelect, terms, 'term');
    const active = data.activePeriod || data.active_period || data.period || {};
    const activeSession = active.sessionId ?? active.session_id ?? active.session?.session_id ?? active.session?.id;
    const activeTerm = active.termId ?? active.term_id ?? active.term?.term_id ?? active.term?.id;
    if (activeSession != null) sessionSelect.value = String(activeSession);
    if (activeTerm != null) termSelect.value = String(activeTerm);
    if (!sessions.length || !terms.length) throw new Error('No academic sessions or terms are available. Please contact the school office.');
    sessionSelect.disabled = false;
    termSelect.disabled = false;
    checkButton.disabled = false;
  } catch (error) {
    sessionSelect.replaceChildren(new Option('Sessions unavailable', ''));
    termSelect.replaceChildren(new Option('Terms unavailable', ''));
    showMessage(error.message || 'Could not load academic periods. Refresh to try again.', true);
  }
}

function populateSelect(select, rows, kind) {
  const idKeys = kind === 'session' ? ['session_id', 'sessionId', 'id'] : ['term_id', 'termId', 'id'];
  const nameKeys = kind === 'session' ? ['session_name', 'sessionName', 'name'] : ['term_name', 'termName', 'name'];
  select.replaceChildren(new Option(`Select a ${kind}`, ''));
  rows.forEach((item) => {
    const id = read(item, idKeys);
    const name = read(item, nameKeys);
    if (id != null && name) select.add(new Option(name, String(id)));
  });
}

function renderReport(report, reportCard, responseData) {
  const student = reportCard.student || responseData.student || {};
  const fullName = read(report, ['childName', 'child_name', 'name', 'fullName', 'full_name'])
    || read(student, ['fullName', 'full_name', 'name'])
    || [student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' ')
    || '—';
  const values = {
    childName: fullName,
    admissionNumber: read(report, ['admissionNumber', 'admission_number']) || read(reportCard, ['admissionNumber', 'admission_number']) || read(student, ['admissionNumber', 'admission_number']) || document.getElementById('admissionNumber').value.trim(),
    age: read(report, ['age']) || '—',
    termName: read(reportCard, ['termName', 'term_name']) || read(responseData, ['termName', 'term_name']) || selectedText(termSelect),
    oralSpeechWork: read(report, ['oralSpeechWork', 'oral_speech_work']),
    independence: read(report, ['independence']),
    controlOfMovement: read(report, ['controlOfMovement', 'control_of_movement']),
    oralNumberWork: read(report, ['oralNumberWork', 'oral_number_work']),
    responsibility: read(report, ['responsibility']),
    sociability: read(report, ['sociability']),
    nurseryRhymes: read(report, ['nurseryRhymes', 'nursery_rhymes']),
    singing: read(report, ['singing']),
    games: read(report, ['games']),
    teacherRemarks: read(report, ['teacherRemarks', 'teacher_remarks', 'classTeacherRemarks', 'class_teacher_remarks']),
    conduct: read(report, ['conduct']),
    schoolCloses: formatDate(read(report, ['schoolCloses', 'school_closes'])),
    schoolReopens: formatDate(read(report, ['schoolReopens', 'school_reopens'])),
    nextTermFee: read(report, ['nextTermFee', 'next_term_fee']),
  };
  for (const [key, value] of Object.entries(values)) {
    const target = document.querySelector(`[data-print="${key}"]`);
    if (target) target.textContent = value == null || value === '' ? '—' : String(value);
  }
}

function hasCrecheFields(report) {
  return Boolean(report && typeof report === 'object' && [
    'oralSpeechWork', 'oral_speech_work', 'independence', 'controlOfMovement', 'control_of_movement',
    'oralNumberWork', 'oral_number_work', 'nurseryRhymes', 'nursery_rhymes', 'teacherRemarks', 'teacher_remarks',
  ].some((key) => report[key] !== undefined));
}

function unwrap(payload) {
  let data = payload;
  for (let depth = 0; depth < 4 && data?.data && typeof data.data === 'object'; depth += 1) data = data.data;
  return data || {};
}

function read(record, keys) {
  for (const key of keys) if (record?.[key] !== undefined && record[key] !== null && record[key] !== '') return record[key];
  return '';
}

function selectedText(select) {
  return select.selectedOptions[0]?.textContent || '';
}

function formatDate(raw) {
  if (!raw) return '—';
  const text = String(raw);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00`) : new Date(text);
  return Number.isNaN(date.getTime()) ? text : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'numeric', year: 'numeric' }).format(date);
}

function errorMessage(body, status) {
  if (body.message || body.error) return body.message || body.error;
  if (Array.isArray(body.errors)) return body.errors.map((item) => item.message || item.msg || String(item)).join(' ');
  if (body.errors && typeof body.errors === 'object') return Object.values(body.errors).flat().join(' ');
  if (status === 404) return 'No Pre-Nursery report was found for that admission number, session, and term.';
  if (status === 409) return 'This PIN has already been used for another student or academic period.';
  return 'The details could not be verified. Check your admission number, PIN, session, and term.';
}

function showMessage(text, isError) {
  message.textContent = text;
  message.classList.toggle('is-error', isError);
  message.hidden = !text;
}
