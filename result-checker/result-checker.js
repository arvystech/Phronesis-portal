// result-checker/result-checker.js
// Phronesis-Sunesis School of Excellence — Student Result Checker Portal
// Plain Vanilla JS: validation, PIN visibility toggle, loading/error states,
// and a cleanly isolated hook for future backend API integration.

'use strict';

/* ──────────────────────────────────────────────────────────────────────────
   FUTURE BACKEND API INTEGRATION LAYER
   Replace the body of fetchStudentResult() once the live result-checking
   endpoint is ready. Keep UI & validation logic separate below.
   ────────────────────────────────────────────────────────────────────────── */
class ResultServiceUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ResultServiceUnavailableError';
  }
}

/**
 * Future integration point for verifying student credentials and retrieving results.
 * @param {{ registrationNumber: string, pin: string, session: string }} payload
 * @returns {Promise<never>}
 */
async function fetchStudentResult(payload) {
  // Brief async delay so loading/disabled button states are visibly exercised
  // without faking an API endpoint or returning fabricated student records.
  await new Promise((resolve) => setTimeout(resolve, 450));

  void payload;
  throw new ResultServiceUnavailableError(
    'The online result-checking service is not yet connected. Please check back later or contact the school administration for assistance.'
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   UI & VALIDATION CONTROLLER
   ────────────────────────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('resultCheckerForm');
  const regNoInput = document.getElementById('registrationNumber');
  const pinInput = document.getElementById('resultPin');
  const sessionSelect = document.getElementById('academicSession');

  const regNoField = document.getElementById('regNoField');
  const pinField = document.getElementById('pinField');
  const sessionField = document.getElementById('sessionField');

  const regNoError = document.getElementById('regNoError');
  const pinError = document.getElementById('pinError');
  const sessionError = document.getElementById('sessionError');

  const togglePinBtn = document.getElementById('togglePinBtn');
  const eyeIconShow = document.getElementById('eyeIconShow');
  const eyeIconHide = document.getElementById('eyeIconHide');

  const submitBtn = document.getElementById('checkResultBtn');
  const submitSpinner = document.getElementById('submitBtnSpinner');
  const submitText = document.getElementById('submitBtnText');

  const statusAlert = document.getElementById('formStatusAlert');
  const statusMessage = document.getElementById('formStatusMessage');

  let isSubmitting = false;

  // ── Field Error Helpers ────────────────────────────────────────────────
  function setFieldError(fieldEl, errorEl, message) {
    if (!fieldEl || !errorEl) return;
    if (message) {
      fieldEl.classList.add('has-error');
      errorEl.textContent = message;
      errorEl.hidden = false;
    } else {
      fieldEl.classList.remove('has-error');
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
  }

  function showFormAlert(message, variant = 'error') {
    if (!statusAlert || !statusMessage) return;
    statusAlert.classList.toggle('is-info', variant === 'info');
    statusMessage.textContent = message;
    statusAlert.hidden = false;
  }

  function clearFormAlert() {
    if (!statusAlert || !statusMessage) return;
    statusAlert.hidden = true;
    statusAlert.classList.remove('is-info');
    statusMessage.textContent = '';
  }

  function setSubmitting(loading) {
    isSubmitting = loading;
    if (submitBtn) submitBtn.disabled = loading;
    if (submitSpinner) submitSpinner.hidden = !loading;
    if (submitText) submitText.textContent = loading ? 'CHECKING RESULT...' : 'CHECK RESULT';
  }

  // ── PIN Show / Hide Toggle ─────────────────────────────────────────────
  if (togglePinBtn && pinInput) {
    togglePinBtn.addEventListener('click', () => {
      const isCurrentlyHidden = pinInput.type === 'password';
      pinInput.type = isCurrentlyHidden ? 'text' : 'password';

      togglePinBtn.setAttribute('aria-pressed', String(isCurrentlyHidden));
      togglePinBtn.setAttribute('aria-label', isCurrentlyHidden ? 'Hide Result PIN' : 'Show Result PIN');
      togglePinBtn.title = isCurrentlyHidden ? 'Hide Result PIN' : 'Show Result PIN';

      if (eyeIconShow) eyeIconShow.hidden = isCurrentlyHidden;
      if (eyeIconHide) eyeIconHide.hidden = !isCurrentlyHidden;
    });
  }

  // ── Trim Registration Number & Live Error Clearing ─────────────────────
  if (regNoInput) {
    regNoInput.addEventListener('blur', () => {
      regNoInput.value = regNoInput.value.trim();
    });
    regNoInput.addEventListener('input', () => {
      if (regNoInput.value.trim()) {
        setFieldError(regNoField, regNoError, '');
      }
      clearFormAlert();
    });
  }

  if (pinInput) {
    pinInput.addEventListener('input', () => {
      if (pinInput.value.trim()) {
        setFieldError(pinField, pinError, '');
      }
      clearFormAlert();
    });
  }

  if (sessionSelect) {
    sessionSelect.addEventListener('change', () => {
      if (sessionSelect.value) {
        setFieldError(sessionField, sessionError, '');
      }
      clearFormAlert();
    });
  }

  // ── Validation ─────────────────────────────────────────────────────────
  function validateForm() {
    const trimmedRegNo = (regNoInput?.value || '').trim();
    if (regNoInput) regNoInput.value = trimmedRegNo;

    const pinValue = (pinInput?.value || '').trim();
    const sessionValue = (sessionSelect?.value || '').trim();

    let firstInvalid = null;

    if (!trimmedRegNo) {
      setFieldError(regNoField, regNoError, 'Please enter your registration number.');
      firstInvalid = firstInvalid || regNoInput;
    } else {
      setFieldError(regNoField, regNoError, '');
    }

    if (!pinValue) {
      setFieldError(pinField, pinError, 'Please enter your result PIN.');
      firstInvalid = firstInvalid || pinInput;
    } else {
      setFieldError(pinField, pinError, '');
    }

    if (!sessionValue) {
      setFieldError(sessionField, sessionError, 'Please select an academic session.');
      firstInvalid = firstInvalid || sessionSelect;
    } else {
      setFieldError(sessionField, sessionError, '');
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return null;
    }

    return {
      registrationNumber: trimmedRegNo,
      pin: pinValue,
      session: sessionValue,
    };
  }

  // ── Form Submission ────────────────────────────────────────────────────
  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (isSubmitting) return;

      clearFormAlert();
      const credentials = validateForm();
      if (!credentials) return;

      setSubmitting(true);
      try {
        await fetchStudentResult(credentials);
      } catch (error) {
        if (error instanceof ResultServiceUnavailableError) {
          showFormAlert(error.message, 'info');
        } else {
          showFormAlert(
            error?.message || 'Unable to check your result right now. Please try again shortly.',
            'error'
          );
        }
      } finally {
        setSubmitting(false);
      }
    });
  }
});
