// report-card/js/report-card.js
// Phronesis-Sunesis School of Excellence — Official Student Report Sheet
// Structured with clean sample data ready for future backend API integration.

'use strict';

/* ──────────────────────────────────────────────────────────────────────────
   SAMPLE REPORT CARD DATA (Hardcoded until backend results API is wired)
   ────────────────────────────────────────────────────────────────────────── */
const SAMPLE_REPORT_CARD_DATA = {
  school: {
    name: 'PHRONESIS-SUNESIS SCHOOL OF EXCELLENCE',
    address: '29, Edgerly Road, Calabar, Cross River State',
    contact: 'Tel: +234 706 300 3093  |  Email: info@phronesis-sunesis.com.ng',
    website: 'phronesis-sunesis.com.ng',
    motto: 'MODELLING EXCELLENCE',
    logoPath: '../admin/assets/images/logo/logo.png',
  },
  period: {
    term: 'FIRST TERM',
    session: '2026/2027 ACADEMIC SESSION',
    issueDate: '4th December, 2026',
  },
  student: {
    fullName: 'Chinedu David Okafor',
    admissionNo: 'PSS-J/2025/042',
    currentClass: 'JSS 2',
    classArm: 'EXODUS',
    sex: 'Male',
    positionInClass: '4th out of 32',
    resumptionDate: '11th January, 2027',
    nextTermFee: '₦35,000',
    classTeacher: 'Mrs. Eunice Adebayo',
    passportUrl: 'assets/student-passport.png',
  },
  subjects: [
    { name: 'English Language', test1: 8, test2: 9, assessment: 8, exam: 56, classAverage: 74.20 },
    { name: 'Mathematics', test1: 7, test2: 6, assessment: 8, exam: 52, classAverage: 66.85 },
    { name: 'Basic Science', test1: 9, test2: 8, assessment: 9, exam: 58, classAverage: 72.40 },
    { name: 'Basic Technology', test1: 8, test2: 7, assessment: 7, exam: 49, classAverage: 68.10 },
    { name: 'Civic Education', test1: 9, test2: 9, assessment: 8, exam: 59, classAverage: 77.60 },
    { name: 'Social Studies', test1: 7, test2: 8, assessment: 9, exam: 54, classAverage: 75.30 },
    { name: 'Computer Studies', test1: 10, test2: 9, assessment: 9, exam: 61, classAverage: 79.45 },
    { name: 'Christian Religious Studies', test1: 8, test2: 9, assessment: 8, exam: 57, classAverage: 76.90 },
    { name: 'Agricultural Science', test1: 6, test2: 7, assessment: 8, exam: 46, classAverage: 64.75 },
    { name: 'Physical and Health Education', test1: 8, test2: 7, assessment: 7, exam: 50, classAverage: 71.50 },
    { name: 'Cultural and Creative Arts', test1: 9, test2: 8, assessment: 8, exam: 56, classAverage: 78.15 },
    { name: 'Home Economics', test1: 7, test2: 6, assessment: 6, exam: 42, classAverage: 69.80 },
  ],
  characterDevelopment: [
    { trait: 'Punctuality', rating: 5 },
    { trait: 'Diction', rating: 4 },
    { trait: 'Neatness', rating: 5 },
    { trait: 'Honesty', rating: 5 },
    { trait: 'Leadership', rating: 4 },
    { trait: 'Team Spirit', rating: 5 },
    { trait: 'Listening', rating: 4 },
    { trait: 'Perseverance', rating: 5 },
    { trait: 'Politeness', rating: 5 },
  ],
  psychomotorSkills: [
    { skill: 'Handwriting', rating: 4 },
    { skill: 'Fluency', rating: 4 },
    { skill: 'Sports', rating: 5 },
    { skill: 'Music', rating: 4 },
  ],
  ratingKey: [
    { score: 5, label: 'Excellent' },
    { score: 4, label: 'Very Good' },
    { score: 3, label: 'Good' },
    { score: 2, label: 'Poor' },
    { score: 1, label: 'Very Poor' },
  ],
  remarks: {
    teacherComment:
      'Chinedu is an attentive, disciplined, and resourceful student who demonstrates strong analytical ability and active classroom participation. Keep up the commendable effort.',
    headmistressRemark:
      'An impressive academic performance across core subjects with exemplary conduct. Promoted to the next class.',
    promotionStatus: 'Pass',
    headmistressName: 'Mr. Isaac Centurion',
    headmistressPosition: 'School Administrator',
  },
};

/* ──────────────────────────────────────────────────────────────────────────
   GRADING & CALCULATION HELPERS
   Uses Phronesis-Sunesis grade bands: A:80-100, B:70-79, C:60-69, D:50-59, E:40-49, F:0-39
   ────────────────────────────────────────────────────────────────────────── */
function getGradeDetails(totalScore) {
  if (totalScore >= 80) return { grade: 'A', remark: 'Excellent' };
  if (totalScore >= 70) return { grade: 'B', remark: 'Very Good' };
  if (totalScore >= 60) return { grade: 'C', remark: 'Good' };
  if (totalScore >= 50) return { grade: 'D', remark: 'Credit' };
  if (totalScore >= 40) return { grade: 'E', remark: 'Pass' };
  return { grade: 'F', remark: 'Fail' };
}

function computeSubjectMetrics(subjects) {
  let test1Total = 0;
  let test2Total = 0;
  let assessmentTotal = 0;
  let examTotal = 0;
  let overallTotal = 0;

  const computedRows = subjects.map((subject) => {
    const test1 = Number(subject.test1) || 0;
    const test2 = Number(subject.test2) || 0;
    const assessment = Number(subject.assessment) || 0;
    const exam = Number(subject.exam) || 0;
    const total = test1 + test2 + assessment + exam;
    const studentAverage = total; // Out of 100%
    const { grade, remark } = getGradeDetails(total);

    test1Total += test1;
    test2Total += test2;
    assessmentTotal += assessment;
    examTotal += exam;
    overallTotal += total;

    return {
      name: subject.name,
      test1,
      test2,
      assessment,
      exam,
      total,
      grade,
      studentAverage,
      classAverage: Number(subject.classAverage) || 0,
      remark,
    };
  });

  const maxPossible = subjects.length * 100;
  const averagePercentage = maxPossible > 0 ? (overallTotal / maxPossible) * 100 : 0;

  return {
    rows: computedRows,
    cumulative: {
      test1Total,
      test1Max: subjects.length * 10,
      test2Total,
      test2Max: subjects.length * 10,
      assessmentTotal,
      assessmentMax: subjects.length * 10,
      examTotal,
      examMax: subjects.length * 70,
      overallTotal,
      overallMax: maxPossible,
      averagePercentage,
    },
  };
}

/* ──────────────────────────────────────────────────────────────────────────
   RENDERING FUNCTIONS
   ────────────────────────────────────────────────────────────────────────── */
function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function renderReportCard(data) {
  const { school, period, student, subjects, characterDevelopment, psychomotorSkills, ratingKey, remarks } = data;

  // A. School Header
  setText('schoolName', school.name);
  setText('schoolAddress', school.address);
  setText('schoolContact', school.website ? `${school.contact}  |  Web: ${school.website}` : school.contact);
  setText('schoolMotto', school.motto);
  setText('reportPeriod', `${period.term} · ${period.session}`);

  const logoEl = document.getElementById('schoolLogo');
  if (logoEl && school.logoPath) {
    logoEl.src = school.logoPath;
  }

  // B. Student Information & Passport
  setText('studentFullName', student.fullName);
  setText('studentAdmissionNo', student.admissionNo);
  setText('studentClass', student.currentClass);
  setText('studentArm', student.classArm);
  setText('studentSex', student.sex);
  setText('studentPosition', student.positionInClass);
  setText('studentTeacher', student.classTeacher);
  setText('studentResumption', student.resumptionDate);
  setText('studentNextTermFee', student.nextTermFee || '—');
  setText('studentIssueDate', period.issueDate || '—');

  const passportEl = document.getElementById('studentPassport');
  if (passportEl) {
    passportEl.src = student.passportUrl || '../admin/assets/images/avatars/default_student.png';
    passportEl.alt = `${student.fullName} Passport Photograph`;
    passportEl.addEventListener('error', () => {
      passportEl.src = '../admin/assets/images/avatars/default_student.png';
    }, { once: true });
  }

  // C. Academic Performance & G. Cumulative Report
  const { rows, cumulative } = computeSubjectMetrics(subjects);

  const academicBody = document.getElementById('academicTableBody');
  if (academicBody) {
    academicBody.innerHTML = rows.map((row) => `
      <tr>
        <td class="rc-subj-name" data-label="Subject">${escapeHtml(row.name)}</td>
        <td data-label="1st Test (10%)">${row.test1}</td>
        <td data-label="2nd Test (10%)">${row.test2}</td>
        <td data-label="Assessment (10%)">${row.assessment}</td>
        <td data-label="Examination (70%)">${row.exam}</td>
        <td class="rc-cell-total" data-label="Total (100%)">${row.total}</td>
        <td class="rc-cell-grade rc-grade-${escapeHtml(row.grade)}" data-label="Grade">${escapeHtml(row.grade)}</td>
        <td data-label="Class Avg (%)">${row.classAverage.toFixed(2)}%</td>
        <td class="rc-cell-remark rc-grade-${escapeHtml(row.grade)}" data-label="Remark">${escapeHtml(row.remark)}</td>
      </tr>
    `).join('');
  }

  setText('cumTest1', `${cumulative.test1Total} / ${cumulative.test1Max}`);
  setText('cumTest2', `${cumulative.test2Total} / ${cumulative.test2Max}`);
  setText('cumAssessment', `${cumulative.assessmentTotal} / ${cumulative.assessmentMax}`);
  setText('cumExam', `${cumulative.examTotal} / ${cumulative.examMax}`);
  setText('cumOverall', `${cumulative.overallTotal} / ${cumulative.overallMax}`);
  setText('cumAverage', `${cumulative.averagePercentage.toFixed(2)}%`);

  // D. Character Development
  const characterBody = document.getElementById('characterTableBody');
  if (characterBody) {
    characterBody.innerHTML = characterDevelopment.map((item, idx) => `
      <tr>
        <td class="col-sn">${idx + 1}</td>
        <td>${escapeHtml(item.trait)}</td>
        <td class="col-val">${Number(item.rating) || '—'}</td>
      </tr>
    `).join('');
  }

  // E. Psychomotor Skills
  const psychomotorBody = document.getElementById('psychomotorTableBody');
  if (psychomotorBody) {
    psychomotorBody.innerHTML = psychomotorSkills.map((item, idx) => `
      <tr>
        <td class="col-sn">${idx + 1}</td>
        <td>${escapeHtml(item.skill)}</td>
        <td class="col-val">${Number(item.rating) || '—'}</td>
      </tr>
    `).join('');
  }

  // F. Rating Key
  const ratingKeyList = document.getElementById('ratingKeyList');
  if (ratingKeyList) {
    ratingKeyList.innerHTML = ratingKey.map((item) => `
      <li>
        <span class="rc-key-score">${item.score}</span>
        <span class="rc-key-desc">${escapeHtml(item.label)}</span>
      </li>
    `).join('');
  }

  // H. Teacher's Comment, Headmistress' Remark & Signature
  setText('teacherComment', remarks.teacherComment);
  setText('headmistressRemark', remarks.headmistressRemark);
  setText('promotionStatus', remarks.promotionStatus);
  setText('headmistressName', remarks.headmistressName);
  setText('headmistressPosition', remarks.headmistressPosition || 'School Administrator');
  setText('reportIssueDate', `Issued: ${period.issueDate}`);
}

/* ──────────────────────────────────────────────────────────────────────────
   PRINT & PDF EXPORT HANDLERS
   ────────────────────────────────────────────────────────────────────────── */
function triggerPrintWithPdfTitle(data, showPdfBanner) {
  const originalTitle = document.title;
  const safeAdm = String(data.student.admissionNo || 'STUDENT').replace(/[^a-zA-Z0-9_-]+/g, '-');
  const safeName = String(data.student.fullName || 'Report').trim().replace(/\s+/g, '_');
  document.title = `Phronesis_Report_Card_${safeAdm}_${safeName}`;

  const helperBanner = document.getElementById('pdfHelperBanner');
  if (showPdfBanner && helperBanner) {
    helperBanner.hidden = false;
  }

  window.print();

  // Restore document title after print dialog returns
  setTimeout(() => {
    document.title = originalTitle;
  }, 500);
}

function setupActions(data) {
  const printBtn = document.getElementById('printReportBtn');
  const downloadPdfBtn = document.getElementById('downloadPdfBtn');
  const dismissHelperBtn = document.getElementById('dismissHelperBtn');
  const helperBanner = document.getElementById('pdfHelperBanner');

  if (printBtn) {
    printBtn.addEventListener('click', () => {
      triggerPrintWithPdfTitle(data, false);
    });
  }

  if (downloadPdfBtn) {
    downloadPdfBtn.addEventListener('click', () => {
      triggerPrintWithPdfTitle(data, true);
    });
  }

  if (dismissHelperBtn && helperBanner) {
    dismissHelperBtn.addEventListener('click', () => {
      helperBanner.hidden = true;
    });
  }
}

/* ──────────────────────────────────────────────────────────────────────────
   BOOTSTRAP
   ────────────────────────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  renderReportCard(SAMPLE_REPORT_CARD_DATA);
  setupActions(SAMPLE_REPORT_CARD_DATA);
});
