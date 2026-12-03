'use strict';

const REPORT_STORAGE_KEY = 'phronesisResultCard';
const SCHOOL = {
  name: 'PHRONESIS-SUNESIS SCHOOL OF EXCELLENCE',
  address: '29, Edgerly Road, Calabar, Cross River State',
  contact: 'Tel: +234 706 300 3093  |  Email: info@phronesis-sunesis.com.ng',
  website: 'phronesis-sunesis.com.ng',
  motto: 'MODELLING EXCELLENCE',
  logoPath: '../admin/assets/images/logo/logo.png',
};
const RATING_KEY = [
  { score: 5, label: 'Excellent' }, { score: 4, label: 'Very Good' }, { score: 3, label: 'Good' },
  { score: 2, label: 'Poor' }, { score: 1, label: 'Very Poor' },
];
const CHARACTER_TRAITS = ['Punctuality', 'Diction', 'Neatness', 'Honesty', 'Leadership', 'Team Spirit', 'Listening', 'Perseverance', 'Politeness'];
const PSYCHOMOTOR_SKILLS = ['Handwriting', 'Fluency', 'Sports', 'Music'];

document.addEventListener('DOMContentLoaded', () => {
  let reportCard;
  try {
    const savedReport = sessionStorage.getItem(REPORT_STORAGE_KEY);
    if (savedReport) reportCard = JSON.parse(savedReport);
    sessionStorage.removeItem(REPORT_STORAGE_KEY);
  } catch (_) { /* The page below will show a clear missing-data message. */ }

  if (!reportCard || typeof reportCard !== 'object') {
    showLoadError('No checked result is available in this tab. Return to the Results Checker and check your result again.');
    return;
  }
  renderReportCard(reportCard);
  setupActions(reportCard);
});

const $ = (id) => document.getElementById(id);
const value = (record, ...keys) => {
  for (const key of keys) if (record?.[key] !== undefined && record[key] !== null && record[key] !== '') return record[key];
  return '';
};
const escapeHtml = (input) => String(input ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const asNumber = (input) => {
  if (input === '' || input == null) return null;
  const number = Number(input);
  return Number.isFinite(number) ? number : null;
};
const displayNumber = (input) => asNumber(input) === null ? '—' : String(input);

function renderReportCard(data) {
  const student = data.student || {};
  const fullName = value(data, 'fullName', 'full_name') || [student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' ') || 'Student';
  const admission = value(data, 'admissionNumber', 'admission_number') || value(student, 'admission_number', 'admissionNumber');
  const className = value(data, 'className', 'class_name') || value(student, 'class_name', 'className');
  const session = value(data, 'sessionName', 'session_name');
  const term = value(data, 'termName', 'term_name');
  const teacher = value(data, 'classTeacher', 'class_teacher', 'classTeacherName') || value(student, 'class_teacher_name', 'classTeacherName');
  const rawPosition = value(data, 'classPosition', 'position', 'rank');
  const outOf = value(data, 'positionOutOf', 'classSize', 'class_size', 'noInClass') || value(student, 'class_size', 'classSize');
  const issueDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  const position = rawPosition === '' ? '—' : `${formatPosition(rawPosition)}${outOf ? ` out of ${escapeHtml(outOf)}` : ''}`;
  const subjects = (Array.isArray(data.subjects) ? data.subjects : []).filter((subject) => !isNotOffered(subject)).map(normalizeSubject);
  const cumulative = normalizeCumulative(data.cumulativeReport || data.cumulative_report, subjects);
  const hasClassPosition = classHasPositions(className);
  const standing = hasClassPosition
    ? position
    : (cumulative.overallMaximum > 0 ? gradeDetails(cumulative.averagePercentage).remark : '—');
  const adminRemark = value(data, 'administratorRemark', 'administrator_remark') || value(student, 'administrator_remark', 'administratorRemark');
  const promotion = value(data, 'promotionDecision', 'promotion_decision') || value(student, 'promotion_decision', 'promotionDecision');
  const report = {
    student: {
      fullName,
      admissionNo: admission,
      currentClass: className,
      positionInClass: standing,
      classTeacher: teacher,
      resumptionDate: '11th January, 2027',
      nextTermFee: '₦35,000',
      passportUrl: imageUrl(value(data, 'passportUrl', 'passport_url', 'profilePic', 'profile_pic') || value(student, 'profile_pic', 'profilePic')),
    },
    period: {
      term: term ? String(term).toUpperCase() : '—',
      session: session ? `${session} ACADEMIC SESSION`.toUpperCase() : '—',
      issueDate,
    },
    subjects,
    cumulative,
    teacherComment: value(data, 'teacherComment', 'teacher_comment'),
    administratorRemark: adminRemark,
    promotionDecision: promotion,
  };

  setText('schoolName', SCHOOL.name);
  setText('schoolAddress', SCHOOL.address);
  setText('schoolContact', `${SCHOOL.contact}  |  Web: ${SCHOOL.website}`);
  setText('schoolMotto', SCHOOL.motto);
  setText('reportPeriod', `${report.period.term} · ${report.period.session}`);
  if ($('schoolLogo')) $('schoolLogo').src = SCHOOL.logoPath;

  setText('studentFullName', report.student.fullName);
  setText('studentAdmissionNo', report.student.admissionNo || '—');
  setText('studentClass', report.student.currentClass || '—');
  setText('studentPositionLabel', hasClassPosition ? 'POSITION IN CLASS' : 'PERFORMANCE');
  setText('studentPosition', report.student.positionInClass);
  setText('studentTeacher', report.student.classTeacher || '—');
  setText('studentResumption', report.student.resumptionDate);
  setText('studentNextTermFee', report.student.nextTermFee);
  setText('studentIssueDate', issueDate);
  const passport = $('studentPassport');
  if (passport) {
    passport.src = report.student.passportUrl || '../admin/assets/images/avatars/default_student.png';
    passport.alt = `${fullName} passport photograph`;
    passport.addEventListener('error', () => { passport.src = '../admin/assets/images/avatars/default_student.png'; }, { once: true });
  }

  renderSubjects(subjects);
  setText('cumTest1', `${cumulative.firstTestTotal} / ${cumulative.firstTestMaximum}`);
  setText('cumTest2', `${cumulative.secondTestTotal} / ${cumulative.secondTestMaximum}`);
  setText('cumAssessment', `${cumulative.assessmentTotal} / ${cumulative.assessmentMaximum}`);
  setText('cumExam', `${cumulative.examinationTotal} / ${cumulative.examinationMaximum}`);
  setText('cumOverall', `${cumulative.totalScore} / ${cumulative.overallMaximum}`);
  setText('cumAverage', `${cumulative.averagePercentage.toFixed(2)}%`);

  renderRatings('characterTableBody', CHARACTER_TRAITS, 'trait');
  renderRatings('psychomotorTableBody', PSYCHOMOTOR_SKILLS, 'skill');
  $('ratingKeyList').innerHTML = RATING_KEY.map((item) => `<li><span class="rc-key-score">${item.score}</span><span class="rc-key-desc">${escapeHtml(item.label)}</span></li>`).join('');

  setText('teacherComment', report.teacherComment || '—');
  setText('headmistressRemark', report.administratorRemark || '—');
  setText('promotionStatus', report.promotionDecision || '—');
  setText('headmistressName', 'Mr. Isaac Centurion');
  setText('headmistressPosition', 'School Administrator');
  setText('reportIssueDate', `Issued: ${issueDate}`);
}

function normalizeSubject(subject) {
  const firstTest = asNumber(value(subject, 'firstTest', 'ca1')) ?? 0;
  const secondTest = asNumber(value(subject, 'secondTest', 'ca2')) ?? 0;
  const assessment = asNumber(value(subject, 'assessment', 'ca3')) ?? 0;
  const exam = asNumber(value(subject, 'examination', 'exam', 'exam_score')) ?? 0;
  const total = asNumber(value(subject, 'finalTotal', 'total', 'total_score')) ?? firstTest + secondTest + assessment + exam;
  const gradeInfo = gradeDetails(total);
  return {
    name: value(subject, 'subject_name', 'subjectName', 'name') || 'Subject',
    firstTest, secondTest, assessment, exam, total,
    grade: value(subject, 'grade') || gradeInfo.grade,
    classAverage: asNumber(value(subject, 'classAverage', 'class_average')),
    remark: value(subject, 'remarks', 'remark') || gradeInfo.remark,
  };
}

function normalizeCumulative(cumulative, subjects) {
  const calculated = {
    firstTestTotal: subjects.reduce((sum, subject) => sum + subject.firstTest, 0),
    firstTestMaximum: subjects.length * 10,
    secondTestTotal: subjects.reduce((sum, subject) => sum + subject.secondTest, 0),
    secondTestMaximum: subjects.length * 10,
    assessmentTotal: subjects.reduce((sum, subject) => sum + subject.assessment, 0),
    assessmentMaximum: subjects.length * 10,
    examinationTotal: subjects.reduce((sum, subject) => sum + subject.exam, 0),
    examinationMaximum: subjects.length * 70,
    totalScore: subjects.reduce((sum, subject) => sum + subject.total, 0),
    overallMaximum: subjects.length * 100,
  };
  const firstTestTotal = asNumber(value(cumulative, 'firstTestTotal', 'first_test_total')) ?? calculated.firstTestTotal;
  const firstTestMaximum = asNumber(value(cumulative, 'firstTestMaximum', 'firstTestMax', 'first_test_maximum')) ?? calculated.firstTestMaximum;
  const secondTestTotal = asNumber(value(cumulative, 'secondTestTotal', 'secondTest_total', 'second_test_total')) ?? calculated.secondTestTotal;
  const secondTestMaximum = asNumber(value(cumulative, 'secondTestMaximum', 'secondTestMax', 'second_test_maximum')) ?? calculated.secondTestMaximum;
  const assessmentTotal = asNumber(value(cumulative, 'assessmentTotal', 'assessment_total')) ?? calculated.assessmentTotal;
  const assessmentMaximum = asNumber(value(cumulative, 'assessmentMaximum', 'assessmentMax', 'assessment_maximum')) ?? calculated.assessmentMaximum;
  const examinationTotal = asNumber(value(cumulative, 'examinationTotal', 'examTotal', 'examination_total')) ?? calculated.examinationTotal;
  const examinationMaximum = asNumber(value(cumulative, 'examinationMaximum', 'examMaximum', 'examination_maximum')) ?? calculated.examinationMaximum;
  const totalScore = asNumber(value(cumulative, 'totalScore', 'overallTotal', 'total_score')) ?? calculated.totalScore;
  const overallMaximum = asNumber(value(cumulative, 'overallMaximum', 'overallMax', 'overall_maximum')) ?? calculated.overallMaximum;
  const averagePercentage = asNumber(value(cumulative, 'averagePercentage', 'average_percentage')) ?? (overallMaximum ? (totalScore / overallMaximum) * 100 : 0);
  return { firstTestTotal, firstTestMaximum, secondTestTotal, secondTestMaximum, assessmentTotal, assessmentMaximum, examinationTotal, examinationMaximum, totalScore, overallMaximum, averagePercentage };
}

function renderSubjects(subjects) {
  const body = $('academicTableBody');
  if (!subjects.length) {
    body.innerHTML = '<tr><td colspan="9">No subject results are available for this period.</td></tr>';
    return;
  }
  body.innerHTML = subjects.map((subject) => {
    const grade = escapeHtml(subject.grade);
    const average = subject.classAverage === null ? '—' : `${subject.classAverage.toFixed(2)}%`;
    return `<tr><td class="rc-subj-name" data-label="Subject">${escapeHtml(subject.name)}</td><td data-label="1st Test (10%)">${escapeHtml(subject.firstTest)}</td><td data-label="2nd Test (10%)">${escapeHtml(subject.secondTest)}</td><td data-label="Assessment (10%)">${escapeHtml(subject.assessment)}</td><td data-label="Examination (70%)">${escapeHtml(subject.exam)}</td><td class="rc-cell-total" data-label="Total (100%)">${escapeHtml(subject.total)}</td><td class="rc-cell-grade rc-grade-${grade}" data-label="Grade">${grade}</td><td data-label="Class Avg (%)">${escapeHtml(average)}</td><td class="rc-cell-remark rc-grade-${grade}" data-label="Remark">${escapeHtml(subject.remark)}</td></tr>`;
  }).join('');
}

function renderRatings(elementId, labels, kind) {
  const body = $(elementId);
  body.innerHTML = labels.map((label, index) => `<tr><td class="col-sn">${index + 1}</td><td>${escapeHtml(label)}</td><td class="col-val">N/A</td></tr>`).join('');
}

function gradeDetails(total) {
  if (total >= 80) return { grade: 'A', remark: 'EXCELLENT' };
  if (total >= 70) return { grade: 'B', remark: 'VERY GOOD' };
  if (total >= 60) return { grade: 'C', remark: 'GOOD' };
  if (total >= 50) return { grade: 'D', remark: 'PASS' };
  if (total >= 40) return { grade: 'E', remark: 'FAIR' };
  return { grade: 'F', remark: 'FAIL' };
}
function classHasPositions(className) {
  const name = String(className || '').trim().toLowerCase();
  return !/^(?:toddler|reception|nu(?:r)?sery\s*[12]|s{2,3}\s*[23])(?:\b|$)/i.test(name);
}
function isNotOffered(subject) { return subject.notOffered === true || subject.not_offered === true || subject.offered === false || ['not_offered', 'not-offered'].includes(String(subject.status || '').toLowerCase()); }
function formatPosition(position) {
  if (typeof position === 'string' && /\d+(st|nd|rd|th)$/i.test(position.trim())) return position.trim();
  const number = Number(position);
  if (!Number.isFinite(number) || number < 1) return String(position || '—');
  const lastTwo = number % 100;
  const suffix = lastTwo >= 11 && lastTwo <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[number % 10] || 'th';
  return `${number}${suffix}`;
}
function imageUrl(raw) {
  if (!raw) return '';
  const path = String(raw).trim();
  const uploadsBase = 'https://api.phronesis-sunesis.com.ng/uploads/';
  if (/^https?:\/\//i.test(path)) {
    try {
      const parsed = new URL(path);
      if (parsed.hostname === 'portal.phronesis-sunesis.com.ng' && /^\/uploads\//i.test(parsed.pathname)) {
        return `${uploadsBase}${parsed.pathname.replace(/^\/uploads\//i, '')}${parsed.search}${parsed.hash}`;
      }
      return path;
    } catch (_) {
      return path;
    }
  }
  return `${uploadsBase}${path.replace(/^\/?uploads\//i, '')}`;
}
function setText(id, input) { const element = $(id); if (element) element.textContent = input == null || input === '' ? '—' : String(input); }

function setupActions(reportCard) {
  $('printReportBtn')?.addEventListener('click', () => triggerPrint(reportCard, false));
  $('downloadPdfBtn')?.addEventListener('click', () => triggerPrint(reportCard, true));
  $('dismissHelperBtn')?.addEventListener('click', () => { $('pdfHelperBanner').hidden = true; });
}
function triggerPrint(reportCard, showBanner) {
  const originalTitle = document.title;
  const student = reportCard.student || {};
  const admission = value(reportCard, 'admissionNumber', 'admission_number') || value(student, 'admission_number', 'admissionNumber') || 'STUDENT';
  const name = value(reportCard, 'fullName', 'full_name') || [student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' ') || 'Report';
  document.title = `Phronesis_Report_Card_${String(admission).replace(/[^a-zA-Z0-9_-]+/g, '-')}_${name.trim().replace(/\s+/g, '_')}`;
  if (showBanner) $('pdfHelperBanner').hidden = false;
  window.print();
  window.setTimeout(() => { document.title = originalTitle; }, 500);
}
function showLoadError(message) {
  const sheet = document.querySelector('.rc-sheet');
  if (sheet) sheet.hidden = true;
  document.querySelector('.rc-action-bar')?.setAttribute('hidden', '');
  const notice = document.createElement('section');
  notice.className = 'rc-load-error';
  notice.innerHTML = `<h1>Report card unavailable</h1><p>${escapeHtml(message)}</p><a href="../result-checker/">Return to Results Checker</a>`;
  document.querySelector('.rc-page-wrap')?.prepend(notice);
}
