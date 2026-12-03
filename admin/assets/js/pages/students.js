import { requireAuth } from '../auth.js';
import { setupLayout } from '../layout.js';
import { studentsAPI, classesAPI, uploadUrl } from '../api.js';

const $ = (id) => document.getElementById(id);
let students = [];
let classes = [];
let page = 1;
let total = 0;
let totalPages = 1;
let searchTimer;
const NAME_COLLATOR = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

document.addEventListener('DOMContentLoaded', () => {
  setupLayout('students', 'Students');
  requireAuth(initialize);
});

async function initialize() {
  $('studentSearch').addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => { page = 1; loadStudents(); }, 300);
  });
  $('studentClassFilter').addEventListener('change', () => { page = 1; loadStudents(); });
  $('studentStatusFilter').addEventListener('change', () => { page = 1; loadStudents(); });
  $('previousStudentPage').addEventListener('click', () => { if (page > 1) { page -= 1; renderStudents(); } });
  $('nextStudentPage').addEventListener('click', () => { if (page < totalPages) { page += 1; renderStudents(); } });
  $('studentRows').addEventListener('click', handleRowAction);
  $('studentRows').addEventListener('error', handleStudentPhotoError, true);
  createStudentPhotoDialog();
  $('changeClassForm').addEventListener('submit', saveClassChange);
  $('closeChangeClass').addEventListener('click', closeClassModal);
  $('cancelChangeClass').addEventListener('click', closeClassModal);
  $('changeClassModal').addEventListener('click', (event) => {
    if (event.target === $('changeClassModal')) closeClassModal();
  });
  await loadDirectory();
}

async function loadDirectory() {
  try {
    const classResponse = await classesAPI.list().catch(() => null);
    classes = classResponse ? extractRecords(classResponse, ['classes', 'data', 'results']) : [];
    populateClassFilters();
    await loadStudents();
  } catch (error) {
    showDirectoryError(error);
  }
}

async function loadStudents() {
  $('studentLoading').hidden = false;
  $('studentError').hidden = true;
  $('studentRows').replaceChildren();
  try {
    const params = {
      page,
      limit: 50,
      search: $('studentSearch').value.trim(),
      classId: $('studentClassFilter').value,
      status: $('studentStatusFilter').value,
    };
    const studentResponse = await studentsAPI.list(params);
    const firstPage = extractRecords(studentResponse, ['students', 'data', 'results']);
    const pagination = extractPagination(studentResponse);
    const serverPages = Math.max(1, Number(pagination.totalPages ?? pagination.total_pages ?? Math.ceil(Number(pagination.total ?? firstPage.length) / (Number(pagination.limit) || params.limit))));
    students = [...firstPage];
    for (let start = 2; start <= serverPages; start += 4) {
      const pageNumbers = Array.from({ length: Math.min(4, serverPages - start + 1) }, (_, index) => start + index);
      const responses = await Promise.all(pageNumbers.map((pageNumber) => studentsAPI.list({ ...params, page: pageNumber })));
      responses.forEach((response) => students.push(...extractRecords(response, ['students', 'data', 'results'])));
    }
    students = uniqueStudents(students).sort((left, right) => NAME_COLLATOR.compare(studentName(left), studentName(right)));
    total = Number(pagination.total ?? students.length);
    totalPages = Math.max(1, Math.ceil(students.length / params.limit));
    page = Math.min(page, totalPages);
    renderStudents();
  } catch (error) {
    showDirectoryError(error);
  } finally {
    $('studentLoading').hidden = true;
  }
}

function showDirectoryError(error) {
  $('studentError').textContent = error.message || 'Could not load students. Please try again.';
  $('studentError').hidden = false;
}

function showDirectoryFeedback(message) {
  $('studentFeedback').textContent = message;
  $('studentFeedback').hidden = false;
}

function extractPagination(response) {
  let data = response?.data ?? response;
  for (let depth = 0; depth < 4 && data && !Array.isArray(data); depth += 1) {
    if (data.pagination && typeof data.pagination === 'object') return data.pagination;
    data = data.data && typeof data.data === 'object' ? data.data : null;
  }
  return {};
}

function extractRecords(response, keys) {
  let data = response?.data ?? response;
  for (let depth = 0; depth < 4 && data && !Array.isArray(data); depth += 1) {
    const found = keys.find((key) => Array.isArray(data[key]));
    if (found) return data[found];
    if (data.data && typeof data.data === 'object') data = data.data;
    else break;
  }
  return Array.isArray(data) ? data : [];
}

function first(record, keys) {
  for (const key of keys) if (record?.[key] !== undefined && record[key] !== null && record[key] !== '') return record[key];
  return '';
}

function studentId(student) { return first(student, ['student_id', 'studentId', 'id']); }
function studentName(student) {
  return first(student, ['fullName', 'full_name', 'student_name', 'studentName']) ||
    [first(student, ['first_name', 'firstName']), first(student, ['middle_name', 'middleName']), first(student, ['last_name', 'lastName'])].filter(Boolean).join(' ') || 'Unnamed student';
}
function admissionNumber(student) { return first(student, ['admission_number', 'admissionNumber', 'registrationNumber', 'registration_number', 'student_no']) || '—'; }
function classId(student) { return first(student, ['class_id', 'classId']); }
function className(student) {
  const name = first(student, ['class_name', 'className', 'class']);
  if (name && typeof name === 'object') return first(name, ['class_name', 'className', 'name']) || '—';
  return name || classes.find((item) => String(first(item, ['class_id', 'classId', 'id'])) === String(classId(student)))?.class_name || '—';
}

function populateClassFilters() {
  const filters = $('studentClassFilter');
  const selected = filters.value;
  filters.replaceChildren(new Option('All classes', ''));
  classes.forEach((item) => {
    const id = first(item, ['class_id', 'classId', 'id']);
    const name = first(item, ['class_name', 'className', 'name']);
    if (id !== '' && name) filters.add(new Option(name, String(id)));
  });
  if ([...filters.options].some((option) => option.value === selected)) filters.value = selected;

  const target = $('targetClass');
  target.replaceChildren(new Option(classes.length ? 'Select a class' : 'No classes available', ''));
  classes.forEach((item) => {
    const name = first(item, ['class_name', 'className', 'name']);
    const id = first(item, ['class_id', 'classId', 'id']);
    if (name && id !== '') target.add(new Option(name, String(id)));
  });
}

function renderStudents() {
  $('studentCount').textContent = `${total.toLocaleString()} student${total === 1 ? '' : 's'}`;
  const header = document.querySelector('.student-directory-table thead tr');
  if (!header.querySelector('[data-photo-column]')) {
    const photoHeading = document.createElement('th');
    photoHeading.textContent = 'Photo';
    photoHeading.dataset.photoColumn = 'true';
    header.insertBefore(photoHeading, header.children[1]);
  }
  const firstIndex = (page - 1) * 50;
  const pageStudents = students.slice(firstIndex, firstIndex + 50);
  $('studentRows').innerHTML = pageStudents.map((student, index) => renderRow(student, firstIndex + index)).join('');
  $('studentEmpty').hidden = students.length > 0;
  $('studentPagination').hidden = totalPages <= 1;
  $('studentPageInfo').textContent = total ? `Page ${page} of ${totalPages} · ${((page - 1) * 50) + 1}-${Math.min(page * 50, total)} of ${total}` : 'No records';
  $('previousStudentPage').disabled = page <= 1;
  $('nextStudentPage').disabled = page >= totalPages;
}

function uniqueStudents(records) {
  const seen = new Set();
  return records.filter((student) => {
    const id = studentId(student);
    const key = id === '' ? `${admissionNumber(student)}:${studentName(student)}` : String(id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function renderRow(student, index) {
  const id = studentId(student);
  const idValue = escapeHtml(id);
  const name = studentName(student);
  const status = first(student, ['status', 'admissionStatus', 'admission_status']) || 'Active';
  const deleted = String(status).toLowerCase() === 'deleted';
  const photo = uploadUrl(first(student, ['profile_pic', 'profilePic', 'studentPassport', 'student_passport'])) || '/admin/assets/images/avatars/default_student.png';
  const detailsHref = id === '' || deleted ? '#' : `/admin/student-edit?id=${encodeURIComponent(id)}`;
  const resultsHref = id === '' ? '#' : `/admin/student-results?studentId=${encodeURIComponent(id)}`;
  return `<tr>
    <td data-label="S/N">${index + 1}</td>
    <td data-label="Photo"><button class="student-photo-expand" type="button" data-student-photo="${escapeHtml(photo)}" data-student-photo-name="${escapeHtml(name)}" aria-label="Expand ${escapeHtml(name)}’s photo"><img data-student-thumbnail src="${escapeHtml(photo)}" alt="${escapeHtml(name)}" loading="lazy"></button></td>
    <td data-label="Admission number"><strong>${escapeHtml(admissionNumber(student))}</strong></td>
    <td data-label="Student name">${escapeHtml(name)}</td>
    <td data-label="Class">${escapeHtml(className(student))}</td>
    <td data-label="Status"><span class="student-status-badge" data-status="${escapeHtml(String(status).toLowerCase())}">${escapeHtml(status)}</span></td>
    <td class="student-row-action-cell"><div class="student-row-actions">
      <a class="student-icon-action" href="${detailsHref}" title="${deleted ? 'Deleted student' : 'Edit student details'}" aria-label="Edit details for ${escapeHtml(name)}" ${id === '' || deleted ? 'aria-disabled="true" tabindex="-1"' : ''}>${icon('edit')}</a>
      <button class="student-icon-action" type="button" data-action="change-class" data-student-id="${idValue}" data-student-name="${escapeHtml(name)}" title="Change class" aria-label="Change class for ${escapeHtml(name)}" ${id === '' || deleted ? 'disabled' : ''}>${icon('class')}</button>
      <a class="student-icon-action" href="${resultsHref}" title="View exam results" aria-label="View exam results for ${escapeHtml(name)}" ${id === '' ? 'aria-disabled="true" tabindex="-1"' : ''}>${icon('results')}</a>
      ${deleted ? '' : `<button class="student-icon-action student-delete-action" type="button" data-action="delete-student" data-student-id="${idValue}" data-student-name="${escapeHtml(name)}" title="Mark student deleted" aria-label="Mark ${escapeHtml(name)} deleted" ${id === '' ? 'disabled' : ''}>${icon('delete')}</button>`}
    </div></td>
  </tr>`;
}

async function handleRowAction(event) {
  const photoButton = event.target.closest('[data-student-photo]');
  if (photoButton) {
    const image = $('expandedStudentPhoto');
    image.src = photoButton.dataset.studentPhoto;
    image.alt = photoButton.dataset.studentPhotoName;
    $('expandedStudentPhotoName').textContent = photoButton.dataset.studentPhotoName;
    $('studentPhotoModal').showModal();
    return;
  }
  const deleteButton = event.target.closest('[data-action="delete-student"]');
  if (deleteButton) {
    await softDeleteStudent(deleteButton);
    return;
  }
  const button = event.target.closest('[data-action="change-class"]');
  if (!button) return;
  $('changeClassStudentId').value = button.dataset.studentId;
  $('changeClassStudent').textContent = `${button.dataset.studentName} · currently in ${students.find((s) => String(studentId(s)) === button.dataset.studentId) ? className(students.find((s) => String(studentId(s)) === button.dataset.studentId)) : '—'}`;
  $('targetClass').value = '';
  $('changeClassError').hidden = true;
  $('changeClassModal').showModal();
}

async function softDeleteStudent(button) {
  const id = button.dataset.studentId;
  const name = button.dataset.studentName;
  if (!id || !window.confirm(`Mark ${name} as deleted? They will no longer be able to sign in. Their student record and historical results will remain saved.`)) return;
  button.disabled = true;
  $('studentError').hidden = true;
  $('studentFeedback').hidden = true;
  try {
    const response = await studentsAPI.softDelete(id);
    const result = response?.data?.data ?? response?.data ?? response;
    const alreadyDeleted = Boolean(result?.alreadyDeleted);
    showDirectoryFeedback(alreadyDeleted ? `${name} was already marked deleted.` : `${name} marked deleted. Their record and historical results were retained.`);
    await loadStudents();
  } catch (error) {
    button.disabled = false;
    showDirectoryError(error);
  }
}

function createStudentPhotoDialog() {
  if ($('studentPhotoModal')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'studentPhotoModal';
  dialog.className = 'student-photo-modal';
  dialog.setAttribute('aria-labelledby', 'expandedStudentPhotoName');
  dialog.innerHTML = `<div class="student-photo-modal-card"><header><h2 id="expandedStudentPhotoName"></h2><button class="student-icon-action" type="button" data-close-photo aria-label="Close expanded photo">×</button></header><img id="expandedStudentPhoto" alt=""></div>`;
  document.body.append(dialog);
  dialog.querySelector('[data-close-photo]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
}

function handleStudentPhotoError(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.hasAttribute('data-student-thumbnail')) return;
  image.removeAttribute('data-student-thumbnail');
  image.src = '/admin/assets/images/avatars/default_student.png';
  const button = image.closest('[data-student-photo]');
  if (button) button.dataset.studentPhoto = image.src;
}

function closeClassModal() { $('changeClassModal').close(); }

async function saveClassChange(event) {
  event.preventDefault();
  if (!$('changeClassForm').reportValidity()) return;
  const button = $('saveClassChange');
  button.disabled = true;
  $('changeClassError').hidden = true;
  const id = $('changeClassStudentId').value;
  try {
    await studentsAPI.changeClass(id, $('targetClass').value);
    closeClassModal();
    await loadStudents();
  } catch (error) {
    $('changeClassError').textContent = error.message || 'Could not change this student’s class.';
    $('changeClassError').hidden = false;
  } finally {
    button.disabled = false;
  }
}

function icon(type) {
  const paths = {
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
    class: '<path d="M3 5h18v14H3z"/><path d="M7 9h10M7 13h6"/><path d="m16 16 2 2 4-4"/>',
    results: '<path d="M4 19V5"/><path d="M4 19h17"/><path d="m7 15 4-4 3 2 5-6"/><path d="M16 7h3v3"/>',
    delete: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/>',
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[type]}</svg>`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
