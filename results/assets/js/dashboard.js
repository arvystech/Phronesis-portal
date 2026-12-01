import { resultsAPI, escapeHtml, uploadUrl } from './api.js';
import { getPortalContext, signOut, studentId, admissionNumber, studentName, extractRows, errorMessage } from './portal.js';

let roster = [];
let completedIds = new Set();
let inProgressIds = new Set();
let context;
let classSubjectCount = 0;
let passportDialog;
let studentPhotoDialog;
let selectedPassportStudent;
let previewObjectUrl = '';
const DEFAULT_PAGE_SIZE = 20;
let pageSize = DEFAULT_PAGE_SIZE;
let currentPage = 1;

initialize();

async function initialize() {
  document.getElementById('logoutButton').addEventListener('click', signOut);
  createPassportDialog();
  createStudentPhotoDialog();
  document.getElementById('studentRows').addEventListener('click', handleStudentAction);
  document.getElementById('studentRows').addEventListener('error', handleProfileImageError, true);
  document.getElementById('studentSearch').addEventListener('input', () => { currentPage = 1; filterStudents(); });
  document.getElementById('scoreStatusFilter').addEventListener('change', () => { currentPage = 1; filterStudents(); });
  document.getElementById('studentPageSize').value = String(DEFAULT_PAGE_SIZE);
  document.getElementById('studentPageSize').addEventListener('change', (event) => {
    pageSize = Math.max(1, Number(event.target.value) || DEFAULT_PAGE_SIZE);
    currentPage = 1;
    filterStudents();
  });
  document.getElementById('previousStudentsPage').addEventListener('click', () => { if (currentPage > 1) { currentPage -= 1; filterStudents(); } });
  document.getElementById('nextStudentsPage').addEventListener('click', () => { currentPage += 1; filterStudents(); });
  try {
    context = await getPortalContext();
    setText('className', context.className || 'Assigned class');
    renderPeriod();
    const [studentsResponse, standingsResponse, subjectsResponse] = await Promise.all([
      resultsAPI.listStudents(context.classId),
      resultsAPI.standings(context.classId).catch((error) => { showMessage(errorMessage(error, 'Could not determine which students have saved scores.')); return []; }),
      resultsAPI.listSubjects(context.classId).catch(() => []),
    ]);
    classSubjectCount = extractRows(subjectsResponse, ['subjects', 'items']).length;
    roster = extractRows(studentsResponse, ['students', 'items']);
    const standings = extractRows(standingsResponse, ['standings', 'results', 'students', 'items']);
    completedIds = new Set(standings.filter((record) => isComplete(record, classSubjectCount)).map(recordStudentId).filter(Boolean));
    inProgressIds = new Set(standings.filter((record) => isExplicitlyIncomplete(record) && hasSavedScores(record)).map(recordStudentId).filter(Boolean));
    if (inProgressIds.size && ![...document.getElementById('scoreStatusFilter').options].some((option) => option.value === 'in-progress')) {
      document.getElementById('scoreStatusFilter').add(new Option('In progress', 'in-progress'));
    }
    renderStudents();
  } catch (error) {
    showMessage(errorMessage(error, 'Could not load your class roster.'));
  }
}

function renderPeriod() {
  const names = [context.sessionName, context.termName].filter(Boolean);
  if (!names.length) return;
  const caption = document.createElement('p');
  caption.className = 'period-caption';
  caption.textContent = `Results period: ${names.join(' · ')}`;
  document.querySelector('.portal-heading').append(caption);
}

function renderStudents() {
  document.getElementById('studentCount').textContent = roster.length.toLocaleString();
  const tableHeader = document.querySelector('.portal-table thead tr');
  if (!tableHeader.querySelector('[data-photo-column]')) {
    const photoHeader = document.createElement('th');
    photoHeader.textContent = 'Photo';
    photoHeader.dataset.photoColumn = 'true';
    tableHeader.insertBefore(photoHeader, tableHeader.children[1]);
  }
  document.getElementById('studentRows').innerHTML = roster.map((student, index) => {
    const id = studentId(student);
    const admission = admissionNumber(student) || '—';
    const name = studentName(student) || 'Unnamed student';
    const hasResult = completedIds.has(String(id));
    const isInProgress = inProgressIds.has(String(id));
    const badge = isInProgress ? '<span class="result-badge is-pending">In progress</span>' : hasResult ? '<span class="result-badge is-entered">Results entered</span>' : '<span class="result-badge is-missing">Not entered</span>';
    const action = hasResult ? 'Edit scores' : 'Enter scores';
    const link = id !== '' ? `/results/scores?student=${encodeURIComponent(id)}` : '#';
    const passport = student.studentPassport || student.student_passport || student.passportPath || student.passport_path || (typeof student.passport === 'string' ? student.passport : '');
    const profilePicUrl = safeImageUrl(uploadUrl(student.profile_pic || student.profilePic || student.photo)) || '/admin/assets/images/avatars/default_student.png';
    const profilePic = student.profilePicUpdatedAt
      ? `${profilePicUrl}${profilePicUrl.includes('?') ? '&' : '?'}v=${student.profilePicUpdatedAt}`
      : profilePicUrl;
    const hasPassport = Boolean(passport || student.passportUploaded);
    return `<tr data-search-text="${escapeHtml(`${name} ${admission}`.toLowerCase())}" data-score-status="${isInProgress ? 'in-progress' : hasResult ? 'entered' : 'not-entered'}"><td data-label="S/N">${index + 1}</td><td data-label="Photo"><button class="student-photo-trigger" type="button" data-expand-photo="${escapeHtml(profilePic)}" data-photo-name="${escapeHtml(name)}" aria-label="Expand ${escapeHtml(name)}’s photo"><img data-profile-photo src="${escapeHtml(profilePic)}" alt="${escapeHtml(name)}" loading="lazy"></button></td><td data-label="Admission number"><span class="admission-chip">${escapeHtml(admission)}</span></td><td data-label="Student name"><strong>${escapeHtml(name)}</strong></td><td data-label="Result status">${badge}</td><td data-label="Action"><div class="student-actions"><a class="button button-primary" href="${link}" ${id === '' ? 'aria-disabled="true" tabindex="-1"' : ''}>${action} <span aria-hidden="true">→</span></a><button class="button button-secondary" type="button" data-upload-passport="${escapeHtml(id)}" data-student-name="${escapeHtml(name)}" data-passport="${escapeHtml(passport)}" ${id === '' ? 'disabled' : ''}>${hasPassport ? 'Update passport' : 'Upload passport'}</button></div></td></tr>`;
  }).join('');
  document.getElementById('studentEmpty').hidden = roster.length > 0;
  filterStudents();
}

function filterStudents() {
  const query = document.getElementById('studentSearch').value.trim().toLowerCase();
  const status = document.getElementById('scoreStatusFilter').value;
  const matchedRows = [];
  document.querySelectorAll('#studentRows tr').forEach((row) => {
    const matches = row.dataset.searchText.includes(query) && (status === 'all' || row.dataset.scoreStatus === status);
    row.hidden = true;
    if (matches) matchedRows.push(row);
  });
  const totalPages = Math.max(1, Math.ceil(matchedRows.length / pageSize));
  currentPage = Math.min(currentPage, totalPages);
  const start = (currentPage - 1) * pageSize;
  matchedRows.slice(start, start + pageSize).forEach((row) => { row.hidden = false; });
  const visibleCount = Math.min(pageSize, Math.max(0, matchedRows.length - start));
  document.getElementById('studentEmpty').hidden = matchedRows.length > 0;
  document.getElementById('studentEmpty').textContent = 'No students match your search and filter.';
  document.getElementById('studentsPageInfo').textContent = matchedRows.length
    ? `Showing ${start + 1}-${start + visibleCount} of ${matchedRows.length}`
    : 'No students';
  document.getElementById('previousStudentsPage').disabled = currentPage <= 1;
  document.getElementById('nextStudentsPage').disabled = currentPage >= totalPages;
  document.getElementById('studentsPagination').hidden = matchedRows.length === 0;
}

function showMessage(message) {
  const el = document.getElementById('portalMessage') || createMessage();
  el.textContent = message;
  el.hidden = false;
}

function createMessage() {
  const el = document.createElement('p');
  el.id = 'portalMessage';
  el.className = 'form-message is-error';
  el.setAttribute('role', 'alert');
  document.querySelector('.portal-main').prepend(el);
  return el;
}

function setText(id, value) { document.getElementById(id).textContent = value; }

function createPassportDialog() {
  passportDialog = document.createElement('dialog');
  passportDialog.className = 'passport-upload-dialog';
  passportDialog.setAttribute('aria-labelledby', 'passportDialogTitle');
  passportDialog.innerHTML = `<form method="dialog" class="passport-upload-card"><header><div><p class="eyebrow">STUDENT RECORD</p><h2 id="passportDialogTitle">Upload student passport</h2><p id="passportStudentLabel" class="passport-student-label"></p></div><button class="modal-close" type="submit" aria-label="Close">×</button></header><div class="passport-preview-wrap"><img id="passportPreview" alt="Selected student passport preview"><span id="passportPreviewEmpty">Choose an image to preview it</span></div><label class="passport-file-label" for="passportFileInput">Passport image <span>JPEG, PNG or WebP · up to 5 MB</span></label><input id="passportFileInput" type="file" accept="image/jpeg,image/png,image/webp" required><p id="passportUploadMessage" class="passport-upload-message" role="status" aria-live="polite"></p><footer><button id="cancelPassportUpload" class="button button-secondary" type="submit">Cancel</button><button id="savePassportUpload" class="button button-primary" type="button">Upload image</button></footer></form>`;
  document.body.append(passportDialog);
  passportDialog.addEventListener('close', () => {
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = '';
  });
  passportDialog.addEventListener('click', (event) => { if (event.target === passportDialog) closePassportDialog(); });
  passportDialog.querySelector('#cancelPassportUpload').addEventListener('click', closePassportDialog);
  passportDialog.querySelector('.modal-close').addEventListener('click', closePassportDialog);
  passportDialog.querySelector('#passportFileInput').addEventListener('change', previewPassport);
  passportDialog.querySelector('#savePassportUpload').addEventListener('click', savePassport);
}

function handleStudentAction(event) {
  const photoButton = event.target.closest('[data-expand-photo]');
  if (photoButton) {
    const image = studentPhotoDialog.querySelector('#expandedStudentPhoto');
    image.src = photoButton.dataset.expandPhoto;
    image.alt = photoButton.dataset.photoName;
    studentPhotoDialog.querySelector('#expandedStudentPhotoName').textContent = photoButton.dataset.photoName;
    studentPhotoDialog.showModal();
    return;
  }
  const button = event.target.closest('[data-upload-passport]');
  if (!button) return;
  selectedPassportStudent = roster.find((record) => String(studentId(record)) === button.dataset.uploadPassport);
  if (!selectedPassportStudent) return;
  passportDialog.querySelector('#passportStudentLabel').textContent = button.dataset.studentName;
  const currentImage = button.dataset.passport;
  setPassportPreview(currentImage, currentImage ? 'Current passport photo' : 'Choose an image to preview it');
  passportDialog.querySelector('#passportFileInput').value = '';
  passportDialog.querySelector('#passportUploadMessage').textContent = '';
  passportDialog.querySelector('#savePassportUpload').disabled = false;
  passportDialog.querySelector('#savePassportUpload').textContent = 'Upload image';
  passportDialog.showModal();
}

function createStudentPhotoDialog() {
  studentPhotoDialog = document.createElement('dialog');
  studentPhotoDialog.className = 'student-photo-dialog';
  studentPhotoDialog.setAttribute('aria-labelledby', 'expandedStudentPhotoName');
  studentPhotoDialog.innerHTML = `<div class="student-photo-dialog-card"><header><h2 id="expandedStudentPhotoName"></h2><button class="modal-close" type="button" aria-label="Close expanded photo">×</button></header><img id="expandedStudentPhoto" alt=""></div>`;
  document.body.append(studentPhotoDialog);
  studentPhotoDialog.querySelector('.modal-close').addEventListener('click', () => studentPhotoDialog.close());
  studentPhotoDialog.addEventListener('click', (event) => { if (event.target === studentPhotoDialog) studentPhotoDialog.close(); });
}

function safeImageUrl(value) {
  const source = value && typeof value === 'object' ? value.url || value.path || value.profile_pic || value.src : value;
  const url = String(source || '').trim();
  return /^(https?:\/\/|\/)/i.test(url) ? url : '';
}

function handleProfileImageError(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.hasAttribute('data-profile-photo')) return;
  image.removeAttribute('data-profile-photo');
  image.src = '/admin/assets/images/avatars/default_student.png';
  const expandButton = image.closest('[data-expand-photo]');
  if (expandButton) expandButton.dataset.expandPhoto = image.src;
}

function previewPassport(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    event.target.value = '';
    return setPassportMessage('Choose a JPEG, PNG, or WebP image.', true);
  }
  if (file.size > 5 * 1024 * 1024) {
    event.target.value = '';
    return setPassportMessage('The image must be 5 MB or smaller.', true);
  }
  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = URL.createObjectURL(file);
  setPassportPreview(previewObjectUrl, 'Selected passport photo');
  setPassportMessage('', false);
}

async function savePassport() {
  const input = passportDialog.querySelector('#passportFileInput');
  const file = input.files?.[0];
  if (!file) return setPassportMessage('Choose an image before uploading.', true);
  if (!selectedPassportStudent) return;
  const button = passportDialog.querySelector('#savePassportUpload');
  button.disabled = true;
  button.textContent = 'Uploading…';
  setPassportMessage('Uploading passport image…', false);
  try {
    const formData = new FormData();
    formData.append('passport', file);
    const response = await resultsAPI.uploadStudentPassport(context.classId, studentId(selectedPassportStudent), formData);
    let body = response?.data ?? response;
    for (let depth = 0; depth < 3 && body?.data && typeof body.data === 'object'; depth += 1) body = body.data;
    const imageUrl = body?.passportUrl || body?.passport_url || body?.passportPath || body?.passport_path
      || body?.profile_pic || body?.profilePic || body?.student?.profile_pic || body?.student?.profilePic
      || body?.student?.passport_path || body?.student?.passportPath || body?.student?.studentPassport || body?.student?.student_passport;
    if (imageUrl) {
      selectedPassportStudent.profile_pic = imageUrl;
      selectedPassportStudent.profilePic = imageUrl;
      selectedPassportStudent.studentPassport = imageUrl;
      selectedPassportStudent.passport_path = imageUrl;
      selectedPassportStudent.profilePicUpdatedAt = Date.now();
    }
    selectedPassportStudent.passportUploaded = true;
    setPassportMessage('Passport uploaded successfully.', false);
    renderStudents();
    window.setTimeout(closePassportDialog, 900);
  } catch (error) {
    setPassportMessage(error.message || 'Could not upload the passport. Please try again.', true);
    button.disabled = false;
    button.textContent = 'Retry upload';
  }
}

function setPassportPreview(src, message) {
  const image = passportDialog.querySelector('#passportPreview');
  const empty = passportDialog.querySelector('#passportPreviewEmpty');
  image.hidden = !src;
  empty.hidden = Boolean(src);
  empty.textContent = message;
  if (src) image.src = src;
  else image.removeAttribute('src');
}
function setPassportMessage(message, isError) {
  const element = passportDialog.querySelector('#passportUploadMessage');
  element.textContent = message;
  element.classList.toggle('is-error', isError);
  element.classList.toggle('is-success', !isError && Boolean(message));
}
function closePassportDialog(event) {
  event?.preventDefault();
  if (passportDialog.open) passportDialog.close();
  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = '';
}

function recordStudentId(record) { return String(record.studentId ?? record.student_id ?? record.student?.studentId ?? record.student?.student_id ?? record.student?.id ?? record.id ?? ''); }
function isComplete(record, configuredSubjectCount = 0) {
  const statusObject = record.status && typeof record.status === 'object' ? record.status : {};
  const value = statusObject.complete ?? statusObject.isComplete ?? record.complete ?? record.isComplete ?? record.is_complete;
  const label = statusObject.status ?? record.resultStatus ?? record.result_status ?? record.completionStatus ?? record.completion_status ?? record.status;
  if ([true, 1, 'true'].includes(value) || ['complete', 'completed', 'entered', 'submitted'].includes(String(label || '').toLowerCase())) return true;
  const position = record.position ?? record.rank ?? record.classPosition ?? record.class_position;
  if (hasRank(position)) return true;
  const scored = Number(record.enteredSubjects ?? record.entered_subjects ?? record.scoredSubjects ?? record.scored_subjects ?? record.completedSubjects ?? record.completed_subjects ?? statusObject.enteredSubjects ?? statusObject.entered_subjects ?? 0);
  const excluded = Number(record.notOfferedCount ?? record.not_offered_count ?? statusObject.notOfferedCount ?? statusObject.not_offered_count ?? 0);
  const required = Number(record.totalSubjects ?? record.total_subjects ?? record.applicableSubjects ?? record.applicable_subjects ?? statusObject.totalSubjects ?? statusObject.total_subjects ?? configuredSubjectCount);
  if (required > 0 && scored + excluded >= required) return true;
  const entries = record.scores || record.results || record.subjects;
  if (Array.isArray(entries) && entries.length) {
    const applicable = entries.filter((entry) => !isNotOffered(entry));
    return applicable.length > 0 && applicable.every(hasFinalScore);
  }
  return false;
}
function isExplicitlyIncomplete(record) {
  const statusObject = record.status && typeof record.status === 'object' ? record.status : {};
  const value = statusObject.complete ?? statusObject.isComplete ?? record.complete ?? record.isComplete ?? record.is_complete;
  const label = statusObject.status ?? record.resultStatus ?? record.result_status ?? record.completionStatus ?? record.completion_status ?? record.status;
  return value === false || value === 0 || value === 'false' || ['incomplete', 'in_progress', 'in-progress', 'pending'].includes(String(label || '').toLowerCase());
}
function hasSavedScores(record) {
  const count = Number(record.enteredSubjects ?? record.entered_subjects ?? record.scoredSubjects ?? record.scored_subjects ?? 0);
  return count > 0 || (Array.isArray(record.scores) && record.scores.length > 0) || (Array.isArray(record.results) && record.results.length > 0);
}
function hasFinalScore(record) {
  return record.finalTotal != null || record.final_total != null || record.totalScore != null || record.total_score != null || (['ca1', 'ca2', 'ca3', 'examination'].every((key) => record[key] != null) || ['ca_1', 'ca_2', 'ca_3', 'exam_score'].every((key) => record[key] != null));
}
function isNotOffered(record) { return record.notOffered === true || record.not_offered === true || record.offered === false || ['not_offered', 'not-offered'].includes(String(record.status || '').toLowerCase()); }
function hasRank(position) { return position !== undefined && position !== null && (/^\d+(st|nd|rd|th)?$/i.test(String(position).trim()) && Number.parseInt(position, 10) > 0); }
