import { requireAuth } from '../auth.js';
import { setupLayout } from '../layout.js';
import { studentsAPI, academicPeriodsAPI, uploadUrl } from '../api.js';

const $ = (id) => document.getElementById(id);
let allResults = [];
let configuredTerms = [];
let configuredSessions = [];
let activePeriod = {};

document.addEventListener('DOMContentLoaded', () => {
  setupLayout('students', 'Uploaded exam results');
  requireAuth(loadStudentResults);
});

async function loadStudentResults() {
  const studentId = new URLSearchParams(window.location.search).get('studentId') || '';
  if (!studentId) return showError('No student was selected. Return to the Students page and try again.');
  try {
    const [studentResponse, resultsResponse, termsResponse, sessionsResponse, activeResponse] = await Promise.all([
      studentsAPI.get(studentId),
      studentsAPI.getResults(studentId),
      academicPeriodsAPI.listTerms().catch(() => null),
      academicPeriodsAPI.listSessions().catch(() => null),
      academicPeriodsAPI.activePeriod().catch(() => null),
    ]);
    configuredTerms = extractTerms(termsResponse);
    configuredSessions = extractRecords(sessionsResponse, 'sessions');
    activePeriod = extractActivePeriod(activeResponse);
    const student = extractStudent(studentResponse);
    if (!student) throw new Error('Student record not found.');
    const results = extractResults(resultsResponse);
    allResults = results;
    renderStudent(student);
    renderResults(results);
  } catch (error) {
    showError(error.message || 'Could not load this student’s uploaded exam results.');
  } finally {
    $('uploadedResultsLoading').hidden = true;
  }
}

function extractStudent(response) {
  let data = response?.data ?? response;
  for (let depth = 0; depth < 4 && data && typeof data === 'object'; depth += 1) {
    if (data.student && typeof data.student === 'object') return data.student;
    if (data.data && typeof data.data === 'object' && !Array.isArray(data.data)) { data = data.data; continue; }
    if (data.student_id != null || data.studentId != null || data.id != null) return data;
    break;
  }
  return null;
}

function extractResults(response) {
  let data = response?.data ?? response;
  for (let depth = 0; depth < 4 && data && !Array.isArray(data); depth += 1) {
    for (const key of ['results', 'grades', 'items']) if (Array.isArray(data[key])) return data[key];
    if (Array.isArray(data.data)) return data.data;
    if (data.data && typeof data.data === 'object') data = data.data;
    else break;
  }
  return Array.isArray(data) ? data : [];
}

function renderStudent(student) {
  const classValue = student.class_name || student.className || student.class || '—';
  $('uploadedStudentName').textContent = student.fullName || student.full_name || student.student_name || [student.firstName || student.first_name, student.middleName || student.middle_name, student.lastName || student.last_name].filter(Boolean).join(' ') || 'Unnamed student';
  $('uploadedStudentAdmission').textContent = student.admissionNumber || student.admission_number || student.registrationNumber || student.registration_number || '—';
  $('uploadedStudentClass').textContent = typeof classValue === 'object' ? classValue.class_name || classValue.className || classValue.name || '—' : classValue;
  const photoUrl = uploadUrl(student.profile_pic || student.profilePic || student.studentPassport || student.student_passport) || '/admin/assets/images/avatars/default_student.png';
  const photoCell = document.createElement('div');
  photoCell.className = 'uploaded-student-photo';
  photoCell.innerHTML = `<span>PHOTO</span><button type="button" id="expandUploadedStudentPhoto" aria-label="Expand ${escapeHtml($('uploadedStudentName').textContent)}’s photo"><img id="uploadedStudentPhoto" src="${escapeHtml(photoUrl)}" alt="${escapeHtml($('uploadedStudentName').textContent)}"></button>`;
  $('uploadedStudentSummary').prepend(photoCell);
  photoCell.querySelector('#uploadedStudentPhoto').addEventListener('error', (event) => {
    event.currentTarget.src = '/admin/assets/images/avatars/default_student.png';
  }, { once: true });
  createPhotoDialog();
  $('expandUploadedStudentPhoto').addEventListener('click', () => {
    $('expandedUploadedStudentPhoto').src = $('uploadedStudentPhoto').src;
    $('expandedUploadedStudentPhoto').alt = $('uploadedStudentPhoto').alt;
    $('uploadedStudentPhotoName').textContent = $('uploadedStudentName').textContent;
    $('uploadedStudentPhotoModal').showModal();
  });
  $('uploadedStudentSummary').hidden = false;
}

function createPhotoDialog() {
  if ($('uploadedStudentPhotoModal')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'uploadedStudentPhotoModal';
  dialog.className = 'uploaded-student-photo-modal';
  dialog.setAttribute('aria-labelledby', 'uploadedStudentPhotoName');
  dialog.innerHTML = `<div class="uploaded-student-photo-modal-card"><header><h2 id="uploadedStudentPhotoName"></h2><button id="closeUploadedStudentPhoto" type="button" aria-label="Close expanded photo">×</button></header><img id="expandedUploadedStudentPhoto" alt=""></div>`;
  document.body.append(dialog);
  dialog.querySelector('#closeUploadedStudentPhoto').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
}

function renderResults(results) {
  const filter = $('uploadedPeriodFilter');
  const selectedPeriod = filter.value || 'all';
  const visibleResults = results.filter((result) => !isNotOffered(result));
  const periods = new Map();
  visibleResults.forEach((result) => {
    const period = periodOf(result);
    if (period.session && period.term) periods.set(period.key, `${period.session} · ${period.term}`);
  });
  configuredSessions.forEach((session) => configuredTerms.forEach((term) => {
    const period = configuredPeriod(session, term);
    if (!periods.has(period.key)) periods.set(period.key, period.label);
  }));
  filter.replaceChildren(new Option('All periods', 'all'));
  [...periods.entries()].forEach(([key, label]) => filter.add(new Option(label, key)));
  filter.value = periods.has(selectedPeriod) ? selectedPeriod : 'all';
  filter.onchange = () => renderResults(allResults);
  const periodResults = filter.value === 'all' ? visibleResults : visibleResults.filter((result) => {
    return periodOf(result).key === filter.value;
  });
  $('uploadedResultsCount').textContent = `${periodResults.length} record${periodResults.length === 1 ? '' : 's'}`;
  $('uploadedResultsRows').innerHTML = periodResults.map((result, index) => {
    const subjectValue = result.subject_name || result.subjectName || result.subject || result.subject_name || '—';
    const subject = typeof subjectValue === 'object' ? subjectValue.subject_name || subjectValue.subjectName || subjectValue.name || '—' : subjectValue;
    const ca = result.totalCA ?? result.total_ca ?? result.ca_score ?? result.caScore ?? componentTotal(result);
    const exam = result.examination ?? result.exam_score ?? result.examScore ?? result.exam ?? '—';
    const total = result.finalTotal ?? result.final_total ?? result.total_score ?? result.totalScore ?? result.total ?? '—';
    const grade = result.grade || '—';
    const resultPeriod = periodOf(result);
    const period = [resultPeriod.term, resultPeriod.session].filter(Boolean).join(' / ') || '—';
    return `<tr><td data-label="S/N">${index + 1}</td><td data-label="Subject"><strong>${escapeHtml(subject)}</strong></td><td data-label="CA / 30">${escapeHtml(ca)}</td><td data-label="Examination / 70">${escapeHtml(exam)}</td><td data-label="Total / 100"><strong>${escapeHtml(total)}</strong></td><td data-label="Grade"><span class="uploaded-grade">${escapeHtml(grade)}</span></td><td data-label="Term / Session">${escapeHtml(period)}</td></tr>`;
  }).join('');
  $('uploadedResultsPanel').hidden = false;
  $('uploadedResultsEmpty').hidden = periodResults.length > 0;
  $('uploadedResultsEmpty').textContent = visibleResults.length ? 'No results are available for this period.' : 'No uploaded exam results are available for this student.';
}

function componentTotal(result) {
  const parts = [result.ca1, result.ca2, result.ca3].map(Number);
  return parts.every(Number.isFinite) ? parts.reduce((sum, score) => sum + score, 0) : '—';
}

function periodLabel(value) {
  if (value && typeof value === 'object') return value.name || value.term_name || value.termName || value.session_name || value.sessionName || value.title || value.id || '';
  return value == null ? '' : String(value);
}

function extractTerms(response) {
  let data = response?.data ?? response;
  for (let depth = 0; depth < 4 && data && !Array.isArray(data); depth += 1) {
    if (Array.isArray(data.terms)) return data.terms;
    data = data.data;
  }
  return Array.isArray(data) ? data : [];
}

function extractRecords(response, key) {
  let data = response?.data ?? response;
  for (let depth = 0; depth < 4 && data && !Array.isArray(data); depth += 1) {
    if (Array.isArray(data[key])) return data[key];
    data = data.data;
  }
  return Array.isArray(data) ? data : [];
}

function extractActivePeriod(response) {
  let data = response?.data ?? response;
  for (let depth = 0; depth < 4 && data?.data && typeof data.data === 'object'; depth += 1) data = data.data;
  return data?.activePeriod || data?.active_period || data?.period || data || {};
}

function periodOf(result) {
  const sessionValue = firstValue(result, ['session_name', 'sessionName', 'academic_session_name', 'academicSessionName', 'session_id', 'sessionId', 'academic_session_id', 'academicSessionId', 'session', 'academic_session', 'academicSession']);
  const termValue = firstValue(result, ['term_name', 'termName', 'academic_term_name', 'academicTermName', 'term_id', 'termId', 'academic_term_id', 'academicTermId', 'term', 'academic_term', 'academicTerm']);
  let session = configuredSessionName(sessionValue);
  let term = configuredTermName(termValue);
  if (!session && !term) {
    session = configuredSessionName(activePeriod.sessionId ?? activePeriod.session_id ?? activePeriod.session?.session_id ?? activePeriod.session?.id, activePeriod.sessionName ?? activePeriod.session_name ?? activePeriod.session?.session_name ?? activePeriod.session?.name);
    term = configuredTermName(activePeriod.termId ?? activePeriod.term_id ?? activePeriod.term?.term_id ?? activePeriod.term?.id, activePeriod.termName ?? activePeriod.term_name ?? activePeriod.term?.term_name ?? activePeriod.term?.name);
  } else {
    if (!session) session = configuredSessionName(activePeriod.sessionId ?? activePeriod.session_id, activePeriod.sessionName ?? activePeriod.session_name);
    if (!term) term = configuredTermName(activePeriod.termId ?? activePeriod.term_id, activePeriod.termName ?? activePeriod.term_name);
  }
  const sessionKey = configuredSessionId(sessionValue) || configuredSessionId(activePeriod.sessionId ?? activePeriod.session_id ?? activePeriod.session?.session_id ?? activePeriod.session?.id) || session;
  const termKey = configuredTermId(termValue) || configuredTermId(activePeriod.termId ?? activePeriod.term_id ?? activePeriod.term?.term_id ?? activePeriod.term?.id) || term;
  return { session, term, key: `${sessionKey}::${termKey}` };
}

function configuredPeriod(sessionRecord, termRecord) {
  const sessionId = sessionRecord.session_id ?? sessionRecord.sessionId ?? sessionRecord.id;
  const termId = termRecord.term_id ?? termRecord.termId ?? termRecord.id;
  const session = sessionRecord.session_name ?? sessionRecord.sessionName ?? sessionRecord.name ?? String(sessionId);
  const term = termRecord.term_name ?? termRecord.termName ?? termRecord.name ?? String(termId);
  return { key: `${sessionId}::${termId}`, label: `${session} · ${term}` };
}

function configuredTermName(value, explicitName = '') {
  if (explicitName) return periodLabel(explicitName);
  if (value && typeof value === 'object') return periodLabel(value);
  if (value == null || value === '') return '';
  const record = configuredTerms.find((item) => String(item.term_id ?? item.termId ?? item.id) === String(value));
  return record ? record.term_name || record.termName || record.name || String(value) : String(value);
}

function configuredSessionName(value, explicitName = '') {
  if (explicitName) return periodLabel(explicitName);
  if (value && typeof value === 'object') return periodLabel(value);
  if (value == null || value === '') return '';
  const record = configuredSessions.find((item) => String(item.session_id ?? item.sessionId ?? item.id) === String(value));
  return record ? record.session_name || record.sessionName || record.name || String(value) : String(value);
}

function configuredTermId(value) {
  if (value && typeof value === 'object') value = value.term_id ?? value.termId ?? value.id ?? '';
  if (value === '' || value == null) return '';
  const record = configuredTerms.find((item) => String(item.term_id ?? item.termId ?? item.id) === String(value) || String(item.term_name ?? item.termName ?? item.name).toLowerCase() === String(value).toLowerCase());
  return record ? String(record.term_id ?? record.termId ?? record.id) : String(value);
}

function configuredSessionId(value) {
  if (value && typeof value === 'object') value = value.session_id ?? value.sessionId ?? value.id ?? '';
  if (value === '' || value == null) return '';
  const record = configuredSessions.find((item) => String(item.session_id ?? item.sessionId ?? item.id) === String(value) || String(item.session_name ?? item.sessionName ?? item.name).toLowerCase() === String(value).toLowerCase());
  return record ? String(record.session_id ?? record.sessionId ?? record.id) : String(value);
}

function firstValue(record, keys) {
  for (const key of keys) if (record?.[key] !== undefined && record[key] !== null && record[key] !== '') return record[key];
  return '';
}

function isNotOffered(result) {
  return result.notOffered === true || result.not_offered === true || result.offered === false || result.status === 'not_offered' || result.status === 'not-offered';
}

function showError(message) {
  $('uploadedResultsError').textContent = message;
  $('uploadedResultsError').hidden = false;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
