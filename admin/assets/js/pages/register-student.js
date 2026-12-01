// admin/js/pages/register-student.js
import { requireAuth } from '../auth.js';
import { setupLayout } from '../layout.js';
import { studentsAPI, classesAPI } from '../api.js';

let step = 1;
const isMobile = () => window.innerWidth < 768;

const formState = {
  fullName: '', dateOfBirth: '', gender: '', bloodGroup: '', religion: '',
  nationality: 'Nigerian', stateOfOrigin: '', localGovernment: '', motherTongue: '',
  studentPhone: '', studentEmail: '', homeAddress: '', class: '', previousSchool: '',
  healthCondition: '',
  parentName: '', parentOccupation: '', parentPhone: '', parentEmail: '',
  hobbies: '', specialInterests: '', emergencyContact: '', emergencyPhone: '',
  guardianName: '', guardianRelationship: '', guardianPhone: '',
  registrationFee: '15000', amountPaid: '', balance: '15000',
  paymentMethod: 'Cash', receiptNo: '', registeredBy: '',
  academicSession: '2025/2026',
};

const fileState = {
  studentPassport: null,
  parentPassport: null,
  guardianPassport: null,
};

document.addEventListener('DOMContentLoaded', async () => {
  setupLayout('register', 'Register Student');

  await requireAuth((admin) => {
    formState.registeredBy = admin?.name || 'Admin';
    initRegisterStudent();
  });
});

function initRegisterStudent() {
  const legacyForm = document.getElementById('studentRegForm');
  const form = document.createElement('form');
  form.id = 'studentRegForm';
  form.className = 'card max-w-3xl mx-auto space-y-5 p-6 sm:p-8 bg-white';
  form.innerHTML = `<div><p class="text-[10px] uppercase tracking-widest font-bold text-royal">NEW STUDENT</p><h2 class="text-xl font-bold text-royal-deep mt-1">Register student</h2><p class="text-sm text-text-soft mt-2">Enter the student’s admission details. The account uses the default password unless you set one below.</p></div><div class="grid grid-cols-1 sm:grid-cols-2 gap-4"><div><label class="form-label" for="registrationAdmission">Admission number *</label><input id="registrationAdmission" class="form-input w-full" maxlength="50" required placeholder="PSS-J/2026/100"></div><div><label class="form-label" for="registrationClass">Class *</label><select id="registrationClass" class="form-input w-full" required><option value="">Loading classes…</option></select></div><div><label class="form-label" for="registrationFirstName">First name *</label><input id="registrationFirstName" class="form-input w-full" maxlength="100" required autocomplete="given-name"></div><div><label class="form-label" for="registrationMiddleName">Middle name</label><input id="registrationMiddleName" class="form-input w-full" maxlength="100" autocomplete="additional-name"></div><div><label class="form-label" for="registrationLastName">Last name *</label><input id="registrationLastName" class="form-input w-full" maxlength="100" required autocomplete="family-name"></div><div><label class="form-label" for="registrationPassword">Password (optional)</label><input id="registrationPassword" class="form-input w-full" type="password" maxlength="128" autocomplete="new-password"><p class="text-xs text-text-soft mt-1">Leave blank to use Password123.</p></div></div><p id="registrationMessage" class="text-sm" role="status" aria-live="polite" hidden></p><div class="flex justify-end gap-3"><a href="/admin/students" class="btn-secondary">Cancel</a><button id="registerStudentSubmit" type="submit" class="btn-primary px-8">Register student</button></div>`;
  legacyForm.replaceWith(form);
  document.getElementById('mobileControls')?.classList.add('hidden');
  document.getElementById('mobileProgressBar')?.classList.add('hidden');
  loadRegistrationClasses();
  form.addEventListener('submit', handleFormSubmit);
}

async function loadRegistrationClasses() {
  const select = document.getElementById('registrationClass');
  try {
    const response = await classesAPI.list();
    const classes = extractClassRecords(response);
    select.replaceChildren(new Option(classes.length ? 'Select a class' : 'No classes available', ''));
    classes.forEach((item) => {
      const id = item.class_id ?? item.classId ?? item.id;
      const name = item.class_name ?? item.className ?? item.name;
      if (id !== undefined && id !== null && name) select.add(new Option(name, String(id)));
    });
    select.disabled = !classes.length;
    if (!classes.length) setRegistrationMessage('No classes are available. Add a class before registering a student.', true);
  } catch (error) {
    select.replaceChildren(new Option('Could not load classes', ''));
    select.disabled = true;
    setRegistrationMessage(error.message || 'Could not load classes. Please refresh and try again.', true);
  }
}

function extractClassRecords(response) {
  let data = response?.data ?? response;
  for (let depth = 0; depth < 4 && data && !Array.isArray(data); depth += 1) {
    for (const key of ['classes', 'items', 'results']) if (Array.isArray(data[key])) return data[key];
    data = data.data;
  }
  return Array.isArray(data) ? data : [];
}

function bindFormInputs() {
  const inputs = document.querySelectorAll('[data-bind]');
  inputs.forEach((input) => {
    const key = input.getAttribute('data-bind');

    input.addEventListener('input', (e) => {
      formState[key] = e.target.value;

      if (key === 'amountPaid' || key === 'registrationFee') {
        const fee = parseFloat(formState.registrationFee) || 0;
        const paid = parseFloat(formState.amountPaid) || 0;
        formState.balance = Math.max(fee - paid, 0).toString();

        const balanceEl = document.getElementById('balanceInput');
        if (balanceEl) {
          balanceEl.value = '₦' + Number(formState.balance).toLocaleString();
        }
      }

      updateSummary();
    });

    input.addEventListener('change', (e) => {
      formState[key] = e.target.value;
      updateSummary();
    });
  });
}

function updateSummary() {
  const sStudent = document.getElementById('sumStudent');
  const sClass = document.getElementById('sumClass');
  const sParent = document.getElementById('sumParent');
  const sContact = document.getElementById('sumContact');

  if (sStudent) sStudent.textContent = formState.fullName || '—';
  if (sClass) sClass.textContent = formState.class || '—';
  if (sParent) sParent.textContent = formState.parentName || '—';
  if (sContact) sContact.textContent = formState.parentPhone || '—';
}

function bindFileInputs() {
  const bindFile = (inputId, previewId, stateKey) => {
    const input = document.getElementById(inputId);
    const preview = document.getElementById(previewId);
    if (!input || !preview) return;

    input.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        fileState[stateKey] = file;
        const url = URL.createObjectURL(file);
        preview.src = url;

        // Also update print preview images if present
        if (stateKey === 'studentPassport') {
          const pStudent = document.getElementById('printStudentPassport');
          if (pStudent) pStudent.src = url;
        } else if (stateKey === 'guardianPassport') {
          const pGuardian = document.getElementById('printGuardianPassport');
          if (pGuardian) pGuardian.src = url;
        }
      }
    });
  };

  bindFile('studentPassportInput', 'studentPassportPreview', 'studentPassport');
  bindFile('parentPassportInput', 'parentPassportPreview', 'parentPassport');
  bindFile('guardianPassportInput', 'guardianPassportPreview', 'guardianPassport');
}

function bindStepNavigation() {
  const nextBtn = document.getElementById('mobileNextBtn');
  const prevBtn = document.getElementById('mobilePrevBtn');
  const submitBtn = document.getElementById('mobileSubmitBtn');

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      if (canGoNext()) {
        step = Math.min(step + 1, 5);
        updateStepUI();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        window.toast.error('Please fill required fields first.');
      }
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      step = Math.max(step - 1, 1);
      updateStepUI();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  if (submitBtn) {
    submitBtn.addEventListener('click', () => {
      document.getElementById('studentRegForm').requestSubmit();
    });
  }
}

function canGoNext() {
  if (step === 1) return formState.fullName && formState.dateOfBirth && formState.gender && formState.class;
  if (step === 2) return formState.parentName && formState.parentPhone && formState.emergencyContact && formState.emergencyPhone;
  return true;
}

function updateStepUI() {
  const mobile = isMobile();
  const mobileControls = document.getElementById('mobileControls');
  const mobileProgress = document.getElementById('mobileProgressBar');
  const brandingHeader = document.getElementById('brandingHeader');

  if (mobile) {
    if (mobileControls) mobileControls.classList.remove('hidden');
    if (mobileProgress) mobileProgress.classList.remove('hidden');

    // Step counter
    const stepText = document.getElementById('stepCounterText');
    const stepPct = document.getElementById('stepPercentText');
    const stepBar = document.getElementById('stepProgressFill');
    if (stepText) stepText.textContent = `Step ${step} of 5`;
    if (stepPct) stepPct.textContent = `${Math.round((step / 5) * 100)}% Complete`;
    if (stepBar) stepBar.style.width = `${(step / 5) * 100}%`;

    // Only show branding header on step 1 on mobile
    if (brandingHeader) {
      if (step === 1) brandingHeader.classList.remove('hidden');
      else brandingHeader.classList.add('hidden');
    }

    // Toggle sections
    for (let s = 1; s <= 5; s++) {
      const sec = document.getElementById(`section${s}`);
      if (sec) {
        if (s === step) sec.classList.remove('hidden');
        else sec.classList.add('hidden');
      }
    }

    // Toggle back / next / submit buttons
    const prevBtn = document.getElementById('mobilePrevBtn');
    const nextBtn = document.getElementById('mobileNextBtn');
    const submitBtn = document.getElementById('mobileSubmitBtn');

    if (prevBtn) prevBtn.classList.toggle('hidden', step === 1);
    if (nextBtn) nextBtn.classList.toggle('hidden', step === 5);
    if (submitBtn) submitBtn.classList.toggle('hidden', step !== 5);
  } else {
    if (mobileControls) mobileControls.classList.add('hidden');
    if (mobileProgress) mobileProgress.classList.add('hidden');
    if (brandingHeader) brandingHeader.classList.remove('hidden');

    // Show all sections on desktop
    for (let s = 1; s <= 5; s++) {
      const sec = document.getElementById(`section${s}`);
      if (sec) sec.classList.remove('hidden');
    }
  }
}

async function handleFormSubmit(e) {
  e.preventDefault();
  const form = e.currentTarget;
  if (!form.reportValidity()) return;
  const button = document.getElementById('registerStudentSubmit');
  button.disabled = true;
  setRegistrationMessage('Registering student…', false);

  try {
    const password = document.getElementById('registrationPassword').value;
    const payload = {
      admission_number: document.getElementById('registrationAdmission').value.trim(),
      first_name: document.getElementById('registrationFirstName').value.trim(),
      middle_name: document.getElementById('registrationMiddleName').value.trim() || null,
      last_name: document.getElementById('registrationLastName').value.trim(),
      class_id: toClassId(document.getElementById('registrationClass').value),
    };
    if (password.trim()) payload.password = password;
    const res = await studentsAPI.registerAdmin(payload);
    const student = res.data?.student || res.data?.data?.student || {};
    const admNo = student.admission_number || payload.admission_number;
    window.toast.success(`Student registered! Admission No: ${admNo}`);

    setTimeout(() => {
      window.location.href = '/admin/students';
    }, 600);
  } catch (err) {
    const status = err.status || err.response?.status;
    const serverMessage = err.response?.data?.message || err.response?.data?.error || err.message;
    const message = status === 409
      ? 'That admission number is already registered. Check the number and try again.'
      : status === 422
        ? serverMessage || 'Some registration details are invalid. Check the class and required fields.'
        : serverMessage || 'Registration failed. Please try again.';
    setRegistrationMessage(message, true);
    window.toast.error(message);
  } finally {
    button.disabled = false;
  }
}

function toClassId(value) { return /^\d+$/.test(value) ? Number(value) : value; }
function setRegistrationMessage(message, isError) {
  const element = document.getElementById('registrationMessage');
  if (!element) return;
  element.textContent = message;
  element.hidden = !message;
  element.className = `text-sm ${isError ? 'text-red-700' : 'text-green-700'}`;
}
