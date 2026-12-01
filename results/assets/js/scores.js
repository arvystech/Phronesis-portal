import { resultsAPI, escapeHtml, valueOf, uploadUrl } from './api.js';
import { getPortalContext, signOut, studentId, admissionNumber, studentName, subjectId, subjectName, extractRows, errorMessage } from './portal.js';

const SCORE_LIMITS = { ca1: 10, ca2: 10, ca3: 10, examination: 70 };
const SCORE_SAVE_REDIRECT_SECONDS = 4;
let context;
let student;
let subjects = [];
let savedScores = [];
let savedTeacherComment = '';
let redirectInterval;

initialize();

async function initialize() {
  document.getElementById('logoutButton').addEventListener('click', signOut);
  document.getElementById('scoreRows').addEventListener('input', handleScoreInput);
  document.getElementById('scoreRows').addEventListener('change', handleSubjectStatusChange);
  document.getElementById('scoreForm').addEventListener('submit', saveScores);
  createTeacherCommentField();
  document.getElementById('scoreSavedModal').addEventListener('cancel', (event) => event.preventDefault());
  document.getElementById('returnToScoreList').addEventListener('click', returnToScoreEntry);
  try {
    context = await getPortalContext();
    const requestedId = new URLSearchParams(window.location.search).get('student');
    if (!requestedId) return window.location.replace('/results/dashboard');
    const [studentsResponse, subjectsResponse, scoresResponse] = await Promise.all([
      resultsAPI.listStudents(context.classId),
      resultsAPI.listSubjects(context.classId),
      resultsAPI.getScores(context.classId, requestedId),
    ]);
    const students = extractRows(studentsResponse, ['students', 'items']);
    student = students.find((record) => String(studentId(record)) === String(requestedId));
    if (!student) return window.location.replace('/results/dashboard');
    subjects = extractRows(subjectsResponse, ['subjects', 'items']);
    savedScores = extractRows(scoresResponse, ['scores', 'results', 'items']);
    savedTeacherComment = extractTeacherComment(scoresResponse);
    if (!subjects.length) throw new Error('No subjects are assigned to this class.');
    renderPage();
  } catch (error) {
    showMessage(errorMessage(error, 'Could not load this student’s scores.'));
  }
}

function renderPage() {
  const name = studentName(student) || 'Unnamed student';
  const admission = admissionNumber(student) || '—';
  setText('classBadge', context.className || 'Assigned class');
  setText('className', context.className || 'Assigned class');
  document.getElementById('teacherComment').value = savedTeacherComment;
  document.getElementById('teacherCommentCount').textContent = `${savedTeacherComment.length} / 500`;
  renderStudentPhoto();
  setText('studentName', name);
  setText('admissionNumber', admission);
  setText('className', context.className || 'Assigned class');
  document.getElementById('backLink').href = '/results/dashboard';
  const offeringHeader = document.createElement('th');
  offeringHeader.textContent = 'Offering';
  document.querySelector('.score-table thead tr').insertBefore(offeringHeader, document.querySelector('.score-table thead tr').children[2]);
  const periodNames = [context.sessionName, context.termName].filter(Boolean);
  if (periodNames.length) {
    const info = document.createElement('p');
    info.className = 'period-caption';
    info.textContent = periodNames.join(' · ');
    document.querySelector('.portal-heading').append(info);
  }
  document.getElementById('scoreRows').innerHTML = subjects.map((subject, index) => renderSubjectRow(subject, index)).join('');
  renderTotals();
}

function createTeacherCommentField() {
  const panel = document.createElement('section');
  panel.className = 'panel teacher-comment-panel';
  panel.innerHTML = '<div><label class="teacher-comment-label" for="teacherComment">Teacher’s report card comment</label><p class="teacher-comment-hint">This comment will appear on the student’s report card for the active session and term.</p></div><textarea id="teacherComment" maxlength="500" rows="3" placeholder="Write a brief comment about the student’s progress…"></textarea><div class="teacher-comment-footer"><span>Optional · up to 500 characters</span><span id="teacherCommentCount">0 / 500</span></div>';
  const textarea = panel.querySelector('#teacherComment');
  textarea.addEventListener('input', () => { panel.querySelector('#teacherCommentCount').textContent = `${textarea.value.length} / 500`; });
  const form = document.getElementById('scoreForm');
  form.insertBefore(panel, form.firstElementChild);
}

function extractTeacherComment(response) {
  const queue = [response];
  const visited = new Set();
  while (queue.length) {
    const value = queue.shift();
    if (!value || typeof value !== 'object' || visited.has(value)) continue;
    visited.add(value);
    for (const key of ['teacherComment', 'teacher_comment', 'reportCardComment', 'report_card_comment', 'comment']) {
      if (value[key] !== undefined && value[key] !== null) return String(value[key]);
    }
    for (const key of ['data', 'result', 'studentResult', 'student_result', 'student', 'summary']) {
      if (value[key] && typeof value[key] === 'object') queue.push(value[key]);
    }
  }
  return '';
}

function renderStudentPhoto() {
  const photoValue = student.profile_pic || student.profilePic || student.photo;
  const imagePath = photoValue && typeof photoValue === 'object' ? photoValue.url || photoValue.path || photoValue.src : photoValue;
  const imageUrl = uploadUrl(imagePath) || '/admin/assets/images/avatars/default_student.png';
  const photo = document.createElement('div');
  photo.className = 'student-summary-photo';
  photo.innerHTML = `<img id="studentProfilePhoto" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(studentName(student) || 'Student')} passport photo"><span>STUDENT PHOTO</span>`;
  photo.querySelector('#studentProfilePhoto').addEventListener('error', (event) => {
    event.currentTarget.src = '/admin/assets/images/avatars/default_student.png';
  }, { once: true });
  document.querySelector('.student-summary').prepend(photo);
}

function renderSubjectRow(subject, index) {
  const id = subjectId(subject);
  const previous = savedScores.find((score) => String(valueOf(score, 'subjectId', 'subject_id')) === String(id)) || {};
  const subjectLabel = subjectName(subject) || `Subject ${index + 1}`;
  const notOffered = isNotOffered(previous);
  return `<tr data-subject-id="${escapeHtml(id)}" class="${notOffered ? 'is-not-offered' : ''}"><td data-label="S/N">${index + 1}</td><td data-label="Subject"><strong>${escapeHtml(subjectLabel)}</strong></td><td data-label="Offering"><label class="not-offered-control"><input type="checkbox" data-not-offered ${notOffered ? 'checked' : ''}><span>Not offered</span></label></td>${Object.entries(SCORE_LIMITS).map(([field, max]) => `<td data-label="${fieldLabel(field)}"><input class="score-input" name="${field}" type="number" min="0" max="${max}" step="1" value="${previous[field] ?? ''}" ${notOffered ? 'disabled' : ''} aria-label="${escapeHtml(subjectLabel)} ${fieldLabel(field)}" inputmode="numeric"><small>/${max}</small></td>`).join('')}<td data-label="Total CA" class="calculated-cell" data-total-ca></td><td data-label="Final total" class="calculated-cell" data-final-total></td><td data-label="Percentage" class="calculated-cell" data-percentage></td><td data-label="Grade" class="calculated-cell" data-grade></td></tr>`;
}

function handleScoreInput(event) {
  const input = event.target.closest('.score-input');
  if (!input) return;
  const max = Number(input.max);
  const value = Number(input.value);
  input.setCustomValidity(input.value !== '' && (value < 0 || value > max) ? `Enter a score from 0 to ${max}.` : '');
  renderRowTotals(input.closest('tr'));
}

function handleSubjectStatusChange(event) {
  if (!event.target.matches('[data-not-offered]')) return;
  const row = event.target.closest('tr');
  row.classList.toggle('is-not-offered', event.target.checked);
  row.querySelectorAll('.score-input').forEach((input) => { input.disabled = event.target.checked; input.setCustomValidity(''); });
  renderRowTotals(row);
}

function readRow(row) {
  return Object.fromEntries(Object.keys(SCORE_LIMITS).map((field) => [field, row.querySelector(`[name="${field}"]`).value]));
}

function renderRowTotals(row) {
  if (!row) return;
  const isExcluded = row.querySelector('[data-not-offered]').checked;
  const values = readRow(row);
  const hasAnyScore = Object.values(values).some((value) => value !== '');
  const isComplete = validScores(values);
  if (isExcluded || !isComplete) {
    const label = isExcluded ? 'Not offered' : hasAnyScore ? 'Incomplete' : 'Pending';
    ['[data-total-ca]', '[data-final-total]', '[data-percentage]', '[data-grade]'].forEach((selector) => { row.querySelector(selector).textContent = label; });
    return;
  }
  const score = calculateScore(readRow(row));
  row.querySelector('[data-total-ca]').textContent = score.totalCA;
  row.querySelector('[data-final-total]').textContent = score.finalTotal;
  row.querySelector('[data-percentage]').textContent = `${score.percentage}%`;
  row.querySelector('[data-grade]').textContent = score.grade;
}

function renderTotals() { document.querySelectorAll('#scoreRows tr').forEach(renderRowTotals); }

async function saveScores(event) {
  event.preventDefault();
  const rows = [...document.querySelectorAll('#scoreRows tr')];
  const invalid = rows.flatMap((row) => [...row.querySelectorAll('.score-input:not(:disabled)')]).find((input) => input.value !== '' && !input.checkValidity());
  if (invalid) { invalid.reportValidity(); invalid.focus(); return; }
  const incomplete = rows.find((row) => {
    if (row.querySelector('[data-not-offered]').checked) return false;
    const values = readRow(row);
    const hasAnyScore = Object.values(values).some((value) => value !== '');
    return hasAnyScore && !validScores(values);
  });
  if (incomplete) {
    const firstBlank = [...incomplete.querySelectorAll('.score-input')].find((input) => input.value === '');
    showMessage('Finish all four marks for a subject, or clear your new partial entries to leave that subject pending. Other complete subjects can still be saved.');
    firstBlank?.focus();
    return;
  }
  if (context.sessionId === '' || context.sessionId == null || context.termId === '' || context.termId == null) {
    return showMessage('The active session or term is missing from your teacher session. Please contact the administrator.');
  }

  const button = document.querySelector('#scoreForm button[type="submit"]');
  const status = document.getElementById('saveMessage');
  button.disabled = true;
  status.textContent = 'Saving scores...';
  status.classList.remove('is-success');
  try {
    const scoreEntries = rows.filter((row) => !row.querySelector('[data-not-offered]').checked && validScores(readRow(row))).map((row) => {
      const values = readRow(row);
      const rawSubjectId = row.dataset.subjectId;
      const parsedSubjectId = rawSubjectId !== '' && Number.isFinite(Number(rawSubjectId)) ? Number(rawSubjectId) : rawSubjectId;
      return { subjectId: parsedSubjectId, ...Object.fromEntries(Object.entries(values).map(([field, value]) => [field, Number(value)])) };
    });
    const notOfferedSubjectIds = rows.filter((row) => row.querySelector('[data-not-offered]').checked).map((row) => {
      const id = row.dataset.subjectId;
      return id !== '' && Number.isFinite(Number(id)) ? Number(id) : id;
    });
    const teacherComment = document.getElementById('teacherComment').value.trim();
    const commentChanged = teacherComment !== savedTeacherComment.trim();
    if (!scoreEntries.length && !notOfferedSubjectIds.length && !commentChanged) {
      status.textContent = 'Enter complete marks, update the report card comment, or mark a subject as not offered.';
      return;
    }
    await resultsAPI.saveScores(context.classId, studentId(student), { sessionId: context.sessionId, termId: context.termId, scores: scoreEntries, notOfferedSubjectIds, teacherComment });
    savedTeacherComment = teacherComment;
    status.textContent = 'Scores saved successfully.';
    status.classList.add('is-success');
    showSaveSuccess();
  } catch (error) {
    status.textContent = errorMessage(error, 'Could not save scores. Please try again.');
    status.classList.remove('is-success');
  } finally {
    button.disabled = false;
  }
}

function calculateScore(scores) {
  const ca1 = Number(scores.ca1) || 0;
  const ca2 = Number(scores.ca2) || 0;
  const ca3 = Number(scores.ca3) || 0;
  const examination = Number(scores.examination) || 0;
  const totalCA = ca1 + ca2 + ca3;
  const finalTotal = totalCA + examination;
  const grade = finalTotal >= 80 ? 'A' : finalTotal >= 70 ? 'B' : finalTotal >= 60 ? 'C' : finalTotal >= 50 ? 'D' : finalTotal >= 40 ? 'E' : 'F';
  return { totalCA, finalTotal, percentage: finalTotal, grade };
}

function validScores(scores) {
  return Object.entries(SCORE_LIMITS).every(([field, max]) => scores[field] !== '' && Number.isFinite(Number(scores[field])) && Number(scores[field]) >= 0 && Number(scores[field]) <= max);
}
function isNotOffered(score) {
  return score.notOffered === true || score.not_offered === true || score.offered === false || score.status === 'not_offered' || score.status === 'not-offered';
}
function fieldLabel(field) { return ({ ca1: 'CA 1', ca2: 'CA 2', ca3: 'CA 3', examination: 'Examination' })[field] || field; }
function setText(id, text) { document.getElementById(id).textContent = text; }
function showMessage(text) { document.getElementById('saveMessage').textContent = text; }

function showSaveSuccess() {
  let remaining = SCORE_SAVE_REDIRECT_SECONDS;
  const modal = document.getElementById('scoreSavedModal');
  const countdown = document.getElementById('scoreRedirectText');
  const updateCountdown = () => { countdown.textContent = `Returning to the score entry list in ${remaining} second${remaining === 1 ? '' : 's'}...`; };
  updateCountdown();
  modal.showModal();
  redirectInterval = window.setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) return returnToScoreEntry();
    updateCountdown();
  }, 1000);
}

function returnToScoreEntry() {
  window.clearInterval(redirectInterval);
  window.location.replace('/results/dashboard');
}
