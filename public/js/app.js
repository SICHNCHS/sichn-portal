/**
 * SICHN Online Internship Application Portal
 * Comprehensive Client Application Script
 * Enterprise PGME Grade Architecture
 */

(function () {
  'use strict';

  // State Management
  const state = {
    currentStep: 1,
    totalSteps: 7,
    config: null,
    files: {
      cnic: null,
      resume: null,
      photo: null,
      enrollment: null,
      transcript: null,
      experience: null
    },
    trackingData: null
  };

  // Toast Notification Helper (XSS-safe text rendering)
  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icon = type === 'success' ? 'fa-circle-check' : type === 'error' ? 'fa-triangle-exclamation' : 'fa-circle-info';
    const iconEl = document.createElement('i');
    iconEl.className = `fa-solid ${icon}`;
    const spanEl = document.createElement('span');
    spanEl.textContent = String(message || '');
    toast.appendChild(iconEl);
    toast.appendChild(spanEl);
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 4500);
  }

  // Fetch Institutional Config
  async function loadConfig() {
    try {
      const res = await fetch('/api/config');
      const data = await res.json();
      if (data.success) {
        state.config = data.config;
        populateDepartmentOptions();
      }
    } catch (e) {
      console.warn('Failed to fetch config, using fallbacks', e);
    }
  }

  // Populate Departments dynamically based on selected Category
  function populateDepartmentOptions() {
    const categorySelect = document.getElementById('category');
    const deptSelect = document.getElementById('preferred_department');
    if (!categorySelect || !deptSelect) return;

    const selectedCategory = categorySelect.value;
    deptSelect.innerHTML = '<option value="">-- Select Preferred Department --</option>';

    if (!state.config || !state.config.departments_by_category) {
      // Fallback
      deptSelect.innerHTML += `
        <option value="Neonatal Intensive Care Unit (NICU)">Neonatal Intensive Care Unit (NICU)</option>
        <option value="Pediatric Intensive Care Unit (PICU)">Pediatric Intensive Care Unit (PICU)</option>
        <option value="Pediatric Emergency Medicine (PEM)">Pediatric Emergency Medicine (PEM)</option>
      `;
      return;
    }

    const depts = state.config.departments_by_category[selectedCategory] || [];
    depts.forEach(d => {
      const opt = document.createElement('option');
      opt.value = d;
      opt.textContent = d;
      deptSelect.appendChild(opt);
    });
  }

  // Step Navigation
  function updateStepperUI() {
    const progressFill = document.getElementById('stepperProgressFill');
    if (progressFill) {
      const percent = ((state.currentStep - 1) / (state.totalSteps - 1)) * 100;
      progressFill.style.width = `${percent}%`;
    }

    document.querySelectorAll('.step-item').forEach(el => {
      const stepNum = parseInt(el.dataset.step, 10);
      el.classList.remove('active', 'completed');
      if (stepNum === state.currentStep) {
        el.classList.add('active');
      } else if (stepNum < state.currentStep) {
        el.classList.add('completed');
      }
    });

    document.querySelectorAll('.wizard-section').forEach(sec => {
      sec.classList.add('hidden');
    });

    const activeSec = document.getElementById(`step-${state.currentStep}`);
    if (activeSec) {
      activeSec.classList.remove('hidden');
      window.scrollTo({ top: 380, behavior: 'smooth' });
    }

    if (state.currentStep === 6) {
      populateReviewSection();
    }
  }

  // Validation Engine for each step
  function validateCurrentStep() {
    let isValid = true;
    const currentContainer = document.getElementById(`step-${state.currentStep}`);
    if (!currentContainer) return true;

    // Reset validations
    currentContainer.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));
    currentContainer.querySelectorAll('.invalid-feedback').forEach(el => el.remove());

    function markInvalid(el, msg) {
      isValid = false;
      el.classList.add('is-invalid');
      const err = document.createElement('div');
      err.className = 'invalid-feedback';
      err.textContent = msg;
      el.parentNode.appendChild(err);
    }

    // Step 1: Personal Information Validation
    if (state.currentStep === 1) {
      const fullName = document.getElementById('full_name');
      if (!fullName.value.trim()) markInvalid(fullName, 'Official Full Name is required.');

      const fatherName = document.getElementById('father_name');
      if (!fatherName.value.trim()) markInvalid(fatherName, "Father's Name is required.");

      const cnic = document.getElementById('cnic');
      const cleanCnic = cnic.value.replace(/[^0-9]/g, '');
      if (cleanCnic.length !== 13) {
        markInvalid(cnic, 'CNIC/B-Form must be 13 digits (e.g. 42101-1234567-1).');
      }

      const dob = document.getElementById('dob');
      if (!dob.value) {
        markInvalid(dob, 'Date of Birth is required.');
      }

      const gender = document.getElementById('gender');
      if (!gender.value) {
        markInvalid(gender, 'Please select your gender.');
      }

      const mobile = document.getElementById('mobile');
      const cleanMobile = mobile.value.replace(/[^0-9]/g, '');
      if (cleanMobile.length < 10 || cleanMobile.length > 12) {
        markInvalid(mobile, 'Valid mobile number is required (e.g. 0300-1234567).');
      }

      const email = document.getElementById('email');
      if (!/^\S+@\S+\.\S+$/.test(email.value)) {
        markInvalid(email, 'Please provide a valid email address.');
      }

      const permAddress = document.getElementById('permanent_address');
      if (!permAddress.value.trim()) markInvalid(permAddress, 'Permanent Address is required.');

      const currAddress = document.getElementById('current_address');
      if (!currAddress.value.trim()) markInvalid(currAddress, 'Current Address is required.');

      const emerContact = document.getElementById('emergency_contact');
      if (!emerContact.value.trim()) markInvalid(emerContact, 'Emergency contact number is required.');
    }

    // Step 2: Academic Information Validation
    if (state.currentStep === 2) {
      const qual = document.getElementById('qualification');
      if (!qual.value) markInvalid(qual, 'Please select current/highest qualification.');

      const degree = document.getElementById('degree_name');
      if (!degree.value.trim()) markInvalid(degree, 'Degree/Program Name is required.');

      const inst = document.getElementById('institute_name');
      if (!inst.value.trim()) markInvalid(inst, 'University/Institute name is required.');

      const city = document.getElementById('institute_city');
      if (!city.value.trim()) markInvalid(city, 'Institute City is required.');

      const yrAdm = document.getElementById('year_admission');
      if (!yrAdm.value) markInvalid(yrAdm, 'Year of admission is required.');

      const yrComp = document.getElementById('year_completion');
      if (!yrComp.value) markInvalid(yrComp, 'Year of completion is required.');

      const marks = document.getElementById('marks_cgpa');
      if (!marks.value.trim()) markInvalid(marks, 'Marks or CGPA is required.');

      const enrolled = document.getElementById('is_enrolled');
      if (!enrolled.value) markInvalid(enrolled, 'Enrollment status is required.');
    }

    // Step 3: Internship Details Validation
    if (state.currentStep === 3) {
      const cat = document.getElementById('category');
      if (!cat.value) markInvalid(cat, 'Please select an internship category.');

      const dept = document.getElementById('preferred_department');
      if (!dept.value) markInvalid(dept, 'Preferred department is required.');

      const loc = document.getElementById('preferred_location');
      if (!loc.value) markInvalid(loc, 'Preferred hospital location is required.');

      const dur = document.getElementById('preferred_duration');
      if (!dur.value) markInvalid(dur, 'Preferred duration is required.');

      const sdate = document.getElementById('preferred_start_date');
      if (!sdate.value) markInvalid(sdate, 'Preferred starting date is required.');

      const prev = document.getElementById('has_previous_internship');
      if (!prev.value) markInvalid(prev, 'Please indicate if you completed an internship before.');

      if (prev.value === 'Yes') {
        const details = document.getElementById('previous_internship_details');
        if (!details.value.trim()) {
          markInvalid(details, 'Please specify your previous internship details.');
        }
      }

      const why = document.getElementById('why_join');
      if (!why.value.trim() || why.value.trim().length < 20) {
        markInvalid(why, 'Please write why you want to join SICHN (minimum 20 characters).');
      }
    }

    // Step 4: Documents Upload Validation
    if (state.currentStep === 4) {
      // Check mandatory documents
      const mandatoryDocs = [
        { key: 'cnic', label: 'CNIC / B-Form' },
        { key: 'resume', label: 'Updated Resume / CV' },
        { key: 'photo', label: 'Passport Size Photograph' },
        { key: 'transcript', label: 'Latest Academic Transcript' }
      ];

      for (const doc of mandatoryDocs) {
        if (!state.files[doc.key]) {
          showToast(`Please upload your ${doc.label} (PDF/JPG/PNG).`, 'error');
          const dropzone = document.getElementById(`dropzone-${doc.key}`);
          if (dropzone) dropzone.style.borderColor = '#ef4444';
          isValid = false;
        }
      }
    }

    // Step 5: Declaration Validation
    if (state.currentStep === 5) {
      const decl = document.getElementById('declaration_agreed');
      if (!decl.checked) {
        markInvalid(decl, 'You must agree to the official declaration to proceed.');
      }

      const sig = document.getElementById('digital_signature');
      if (!sig.value.trim()) {
        markInvalid(sig, 'Full Name is required as your electronic signature.');
      }
    }

    if (!isValid) {
      showToast('Please correct the highlighted fields before proceeding.', 'error');
    }

    return isValid;
  }

  // Populate Review Section (Step 6)
  function populateReviewSection() {
    const rFullName = document.getElementById('rev_full_name');
    const rFatherName = document.getElementById('rev_father_name');
    const rCnic = document.getElementById('rev_cnic');
    const rDob = document.getElementById('rev_dob');
    const rGender = document.getElementById('rev_gender');
    const rMobile = document.getElementById('rev_mobile');
    const rEmail = document.getElementById('rev_email');
    const rPermAddress = document.getElementById('rev_perm_address');
    const rCurrAddress = document.getElementById('rev_curr_address');
    const rEmerContact = document.getElementById('rev_emergency');

    if (rFullName) rFullName.textContent = document.getElementById('full_name').value;
    if (rFatherName) rFatherName.textContent = document.getElementById('father_name').value;
    if (rCnic) rCnic.textContent = document.getElementById('cnic').value;
    if (rDob) rDob.textContent = document.getElementById('dob').value;
    if (rGender) rGender.textContent = document.getElementById('gender').value;
    if (rMobile) rMobile.textContent = document.getElementById('mobile').value;
    if (rEmail) rEmail.textContent = document.getElementById('email').value;
    if (rPermAddress) rPermAddress.textContent = document.getElementById('permanent_address').value;
    if (rCurrAddress) rCurrAddress.textContent = document.getElementById('current_address').value;
    if (rEmerContact) rEmerContact.textContent = `${document.getElementById('emergency_contact').value} (${document.getElementById('emergency_relation').value || 'Guardian'})`;

    // Academic
    document.getElementById('rev_qualification').textContent = document.getElementById('qualification').value;
    document.getElementById('rev_degree').textContent = document.getElementById('degree_name').value;
    document.getElementById('rev_institute').textContent = `${document.getElementById('institute_name').value}, ${document.getElementById('institute_city').value}`;
    document.getElementById('rev_duration').textContent = `${document.getElementById('year_admission').value} - ${document.getElementById('year_completion').value}`;
    document.getElementById('rev_marks').textContent = document.getElementById('marks_cgpa').value;
    document.getElementById('rev_enrolled').textContent = document.getElementById('is_enrolled').value;

    // Internship
    document.getElementById('rev_category').textContent = document.getElementById('category').value;
    document.getElementById('rev_dept').textContent = document.getElementById('preferred_department').value;
    document.getElementById('rev_location').textContent = document.getElementById('preferred_location').value;
    document.getElementById('rev_intern_duration').textContent = document.getElementById('preferred_duration').value;
    document.getElementById('rev_start_date').textContent = document.getElementById('preferred_start_date').value;
    document.getElementById('rev_prev_intern').textContent = document.getElementById('has_previous_internship').value;
    document.getElementById('rev_why_join').textContent = document.getElementById('why_join').value;

    // Documents
    const docsContainer = document.getElementById('rev_documents_list');
    if (docsContainer) {
      docsContainer.innerHTML = '';
      const docLabels = {
        cnic: 'CNIC / B-Form',
        resume: 'Curriculum Vitae (CV)',
        photo: 'Passport Photograph',
        enrollment: 'Student ID / Enrollment Cert',
        transcript: 'Academic Transcript',
        experience: 'Previous Internship Cert'
      };

      for (const [key, label] of Object.entries(docLabels)) {
        const file = state.files[key];
        const item = document.createElement('div');
        item.className = 'flex items-center justify-between p-2.5 bg-[#f4faf6] border border-[#d6e7dd] rounded-lg text-sm';
        item.innerHTML = `
          <div class="flex items-center gap-2">
            <i class="fa-solid ${file ? 'fa-file-circle-check text-[#00A651]' : 'fa-circle-xmark text-slate-400'}"></i>
            <span class="font-medium text-[#0f2419]">${label}</span>
          </div>
          <div>
            ${file ? `<span class="text-xs bg-[#e6f7ee] text-[#006b34] border border-[#a7e3c3] px-2 py-0.5 rounded font-mono">${file.name}</span>` : `<span class="text-xs text-slate-400 italic">Not Attached</span>`}
          </div>
        `;
        docsContainer.appendChild(item);
      }
    }

    // Signature
    document.getElementById('rev_signature').textContent = document.getElementById('digital_signature').value;
    document.getElementById('rev_sig_date').textContent = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  // Handle Drag & Drop File Uploads
  function setupFileUploads() {
    ['cnic', 'resume', 'photo', 'enrollment', 'transcript', 'experience'].forEach(key => {
      const dropzone = document.getElementById(`dropzone-${key}`);
      const input = document.getElementById(`file-${key}`);
      if (!dropzone || !input) return;

      dropzone.addEventListener('click', () => input.click());

      dropzone.addEventListener('dragover', e => {
        e.preventDefault();
        dropzone.classList.add('dragover');
      });

      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));

      dropzone.addEventListener('drop', e => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
          handleFileSelect(key, e.dataTransfer.files[0]);
        }
      });

      input.addEventListener('change', e => {
        if (e.target.files.length > 0) {
          handleFileSelect(key, e.target.files[0]);
        }
      });
    });
  }

  function compressImageIfNeeded(file, maxDimension = 1200, quality = 0.8) {
    return new Promise((resolve) => {
      if (!file.type || !file.type.startsWith('image/')) {
        return resolve(null);
      }
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        let width = img.width;
        let height = img.height;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  function updateFileDropzoneUI(key, fileName, sizeStr) {
    const dropzone = document.getElementById(`dropzone-${key}`);
    if (dropzone) {
      dropzone.classList.add('has-file');
      dropzone.style.borderColor = '#00A651';
    }

    const previewContainer = document.getElementById(`preview-${key}`);
    if (previewContainer) {
      previewContainer.innerHTML = `
        <div class="file-preview-badge">
          <i class="fa-solid fa-file-circle-check text-[#00A651] text-lg"></i>
          <span class="truncate max-w-xs font-semibold">${fileName}</span>
          <span class="text-xs text-slate-500">(${sizeStr})</span>
          <button type="button" class="ml-2 text-red-500 hover:text-red-700 remove-doc-btn" data-key="${key}" title="Remove file">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
      `;

      previewContainer.querySelector('.remove-doc-btn').addEventListener('click', ev => {
        ev.stopPropagation();
        state.files[key] = null;
        if (dropzone) {
          dropzone.classList.remove('has-file');
          dropzone.style.borderColor = '#94a3b8';
        }
        previewContainer.innerHTML = '';
        const inp = document.getElementById(`file-${key}`);
        if (inp) inp.value = '';
      });
    }
  }

  function handleFileSelect(key, file) {
    // Validate file size (max 8MB)
    if (file.size > 8 * 1024 * 1024) {
      showToast(`File "${file.name}" exceeds maximum allowed size of 8MB.`, 'error');
      return;
    }

    // Validate type
    const validTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (!validTypes.includes(file.type)) {
      showToast(`Invalid file type. Please upload PDF, JPG, or PNG files only.`, 'error');
      return;
    }

    // If it's an image, optimize it before saving to stay under serverless payload limits
    if (file.type.startsWith('image/')) {
      compressImageIfNeeded(file).then(compressedData => {
        if (compressedData) {
          const estimatedSize = Math.round((compressedData.length * 3) / 4);
          const sizeStr = (estimatedSize / 1024).toFixed(1) + ' KB';
          state.files[key] = {
            name: file.name,
            size: sizeStr,
            type: 'image/jpeg',
            data: compressedData
          };
          updateFileDropzoneUI(key, file.name, sizeStr);
          showToast(`Document "${file.name}" optimized and ready for submission.`, 'success');
          saveDraft();
          return;
        }

        // Fallback for images where canvas failed
        readFileStandard(key, file);
      });
      return;
    }

    // For PDFs, read standard
    readFileStandard(key, file);
  }

  function readFileStandard(key, file) {
    const reader = new FileReader();
    reader.onload = function (e) {
      const sizeStr = (file.size / 1024).toFixed(1) + ' KB';
      state.files[key] = {
        name: file.name,
        size: sizeStr,
        type: file.type,
        data: e.target.result
      };

      updateFileDropzoneUI(key, file.name, sizeStr);
      showToast(`Document "${file.name}" ready for submission.`, 'success');
      saveDraft();
    };
    reader.readAsDataURL(file);
  }

  // Auto-Save Draft to LocalStorage
  function saveDraft() {
    const draft = {
      step: state.currentStep,
      timestamp: new Date().toISOString(),
      fields: {
        full_name: document.getElementById('full_name')?.value || '',
        father_name: document.getElementById('father_name')?.value || '',
        cnic: document.getElementById('cnic')?.value || '',
        dob: document.getElementById('dob')?.value || '',
        gender: document.getElementById('gender')?.value || '',
        mobile: document.getElementById('mobile')?.value || '',
        email: document.getElementById('email')?.value || '',
        permanent_address: document.getElementById('permanent_address')?.value || '',
        current_address: document.getElementById('current_address')?.value || '',
        emergency_contact: document.getElementById('emergency_contact')?.value || '',
        emergency_relation: document.getElementById('emergency_relation')?.value || '',
        qualification: document.getElementById('qualification')?.value || '',
        degree_name: document.getElementById('degree_name')?.value || '',
        institute_name: document.getElementById('institute_name')?.value || '',
        institute_city: document.getElementById('institute_city')?.value || '',
        year_admission: document.getElementById('year_admission')?.value || '',
        year_completion: document.getElementById('year_completion')?.value || '',
        marks_cgpa: document.getElementById('marks_cgpa')?.value || '',
        is_enrolled: document.getElementById('is_enrolled')?.value || '',
        current_year: document.getElementById('current_year')?.value || '',
        category: document.getElementById('category')?.value || '',
        preferred_department: document.getElementById('preferred_department')?.value || '',
        preferred_location: document.getElementById('preferred_location')?.value || '',
        preferred_duration: document.getElementById('preferred_duration')?.value || '',
        preferred_start_date: document.getElementById('preferred_start_date')?.value || '',
        has_previous_internship: document.getElementById('has_previous_internship')?.value || '',
        previous_internship_details: document.getElementById('previous_internship_details')?.value || '',
        why_join: document.getElementById('why_join')?.value || '',
        digital_signature: document.getElementById('digital_signature')?.value || ''
      }
    };
    try {
      localStorage.setItem('sichn_internship_draft_v1', JSON.stringify(draft));
    } catch (e) {
      console.warn('Storage limit reached for draft');
    }
  }

  // Restore Draft if exists
  function checkAndRestoreDraft() {
    try {
      const raw = localStorage.getItem('sichn_internship_draft_v1');
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (draft && draft.fields && draft.fields.full_name) {
        const restoreBanner = document.getElementById('draft-resume-banner');
        if (restoreBanner) {
          restoreBanner.classList.remove('hidden');
          const timeStr = new Date(draft.timestamp).toLocaleString();
          document.getElementById('draft-timestamp').textContent = timeStr;

          document.getElementById('btn-resume-draft').addEventListener('click', () => {
            Object.keys(draft.fields).forEach(id => {
              const el = document.getElementById(id);
              if (el) el.value = draft.fields[id];
            });
            if (draft.fields.category) {
              populateDepartmentOptions();
              const deptEl = document.getElementById('preferred_department');
              if (deptEl) deptEl.value = draft.fields.preferred_department;
            }
            if (draft.fields.has_previous_internship === 'Yes') {
              const cont = document.getElementById('prev_intern_container');
              if (cont) cont.classList.remove('hidden');
            }
            if (draft.fields.is_enrolled === 'Yes') {
              const cyCont = document.getElementById('current_year_container');
              if (cyCont) cyCont.classList.remove('hidden');
            }
            restoreBanner.classList.add('hidden');
            showToast('Draft restored successfully.', 'success');
          });

          document.getElementById('btn-discard-draft').addEventListener('click', () => {
            localStorage.removeItem('sichn_internship_draft_v1');
            restoreBanner.classList.add('hidden');
            showToast('Draft cleared.', 'info');
          });
        }
      }
    } catch (e) {
      console.warn(e);
    }
  }

  // Final Submission to Backend
  async function submitApplication() {
    const submitBtn = document.getElementById('btn-final-submit');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Submitting to PGME...';

    const payload = {
      full_name: document.getElementById('full_name').value.trim(),
      father_name: document.getElementById('father_name').value.trim(),
      cnic: document.getElementById('cnic').value.trim(),
      dob: document.getElementById('dob').value,
      gender: document.getElementById('gender').value,
      mobile: document.getElementById('mobile').value.trim(),
      email: document.getElementById('email').value.trim(),
      permanent_address: document.getElementById('permanent_address').value.trim(),
      current_address: document.getElementById('current_address').value.trim(),
      emergency_contact: document.getElementById('emergency_contact').value.trim(),
      emergency_relation: document.getElementById('emergency_relation').value.trim(),

      qualification: document.getElementById('qualification').value,
      degree_name: document.getElementById('degree_name').value.trim(),
      institute_name: document.getElementById('institute_name').value.trim(),
      institute_city: document.getElementById('institute_city').value.trim(),
      year_admission: parseInt(document.getElementById('year_admission').value, 10),
      year_completion: parseInt(document.getElementById('year_completion').value, 10),
      marks_cgpa: document.getElementById('marks_cgpa').value.trim(),
      is_enrolled: document.getElementById('is_enrolled').value,
      current_year: document.getElementById('current_year').value.trim(),

      category: document.getElementById('category').value,
      preferred_department: document.getElementById('preferred_department').value,
      preferred_location: document.getElementById('preferred_location').value,
      preferred_duration: document.getElementById('preferred_duration').value,
      preferred_start_date: document.getElementById('preferred_start_date').value,
      has_previous_internship: document.getElementById('has_previous_internship').value,
      previous_internship_details: document.getElementById('previous_internship_details').value.trim(),
      why_join: document.getElementById('why_join').value.trim(),

      declaration_agreed: document.getElementById('declaration_agreed').checked ? 1 : 0,
      digital_signature: document.getElementById('digital_signature').value.trim(),

      documents: state.files
    };

    try {
      const jsonPayload = JSON.stringify(payload);
      const payloadSizeMB = (jsonPayload.length / (1024 * 1024)).toFixed(2);
      if (payloadSizeMB > 4.2) {
        throw new Error(`Total attached documents (${payloadSizeMB} MB) exceed the 4.5 MB serverless limit. Please compress your PDF files or upload smaller images.`);
      }

      const response = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: jsonPayload
      });

      const contentType = response.headers.get('content-type') || '';
      let result;
      if (contentType.includes('application/json')) {
        result = await response.json();
      } else {
        const text = await response.text();
        throw new Error(
          response.status === 413
            ? 'Uploaded files exceed serverless payload limit (4.5MB). Please upload smaller documents.'
            : response.status === 404
            ? 'API endpoint not found (404). Please ensure the backend is redeployed.'
            : `Server returned HTTP ${response.status}: ${text.substring(0, 160)}`
        );
      }

      if (!response.ok) {
        throw new Error(result.error || 'Failed to submit application. Please review fields.');
      }

      // Success! Clear draft
      localStorage.removeItem('sichn_internship_draft_v1');

      // Populate Success Step (Step 7)
      document.getElementById('success_tracking_id').textContent = result.tracking_id;
      document.getElementById('slip_tracking_id').textContent = result.tracking_id;
      document.getElementById('slip_barcode_id').textContent = result.tracking_id;
      document.getElementById('slip_full_name').textContent = payload.full_name;
      document.getElementById('slip_father_name').textContent = payload.father_name;
      document.getElementById('slip_cnic').textContent = payload.cnic;
      document.getElementById('slip_category').textContent = payload.category;
      document.getElementById('slip_dept').textContent = payload.preferred_department;
      document.getElementById('slip_location').textContent = payload.preferred_location;
      document.getElementById('slip_duration').textContent = payload.preferred_duration;
      document.getElementById('slip_university').textContent = payload.institute_name;
      document.getElementById('slip_degree').textContent = payload.degree_name;
      document.getElementById('slip_timestamp').textContent = new Date().toLocaleString();
      document.getElementById('slip_signature').textContent = payload.digital_signature;

      state.currentStep = 7;
      updateStepperUI();
      showToast('Application successfully registered with SICHN PGME!', 'success');

    } catch (err) {
      showToast(err.message, 'error');
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Submit Application to PGME';
    }
  }

  // Application Tracker Functionality
  async function trackApplicationStatus(trackingId, verification) {
    const trackBtn = document.getElementById('btn-track-submit');
    const resultBox = document.getElementById('track-results');
    if (trackBtn) {
      trackBtn.disabled = true;
      trackBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Checking PGME Registry...';
    }

    try {
      const url = `/api/applications/track?tracking_id=${encodeURIComponent(trackingId)}&verification=${encodeURIComponent(verification)}`;
      const res = await fetch(url);
      const ct = res.headers.get('content-type') || '';
      let data;
      if (ct.includes('application/json')) {
        data = await res.json();
      } else {
        const text = await res.text();
        throw new Error(`Server returned HTTP ${res.status}: ${text.substring(0, 140)}`);
      }

      if (!res.ok) {
        throw new Error(data.error || 'Application not found.');
      }

      state.trackingData = data.application;
      renderTrackingResult(data.application);
      resultBox.classList.remove('hidden');

    } catch (err) {
      showToast(err.message, 'error');
      resultBox.classList.add('hidden');
    } finally {
      if (trackBtn) {
        trackBtn.disabled = false;
        trackBtn.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i> Track Status';
      }
    }
  }

  function renderTrackingResult(app) {
    document.getElementById('trk-status-badge').textContent = app.status;
    document.getElementById('trk-status-badge').className = `badge-status badge-${getStatusClass(app.status)}`;
    document.getElementById('trk-name').textContent = app.full_name;
    document.getElementById('trk-father').textContent = app.father_name;
    document.getElementById('trk-id').textContent = app.tracking_id;
    document.getElementById('trk-cnic').textContent = app.cnic_masked;
    document.getElementById('trk-category').textContent = app.category;
    document.getElementById('trk-dept').textContent = app.preferred_department;
    document.getElementById('trk-location').textContent = app.preferred_location;
    document.getElementById('trk-remarks').textContent = app.reviewer_remarks;

    // Interview Details
    const interviewAlert = document.getElementById('trk-interview-box');
    if (app.interview_date) {
      interviewAlert.classList.remove('hidden');
      document.getElementById('trk-interview-time').textContent = app.interview_date;
      document.getElementById('trk-interview-venue').textContent = app.interview_venue || 'PGME Secretariat, SICHN Karachi';
    } else {
      interviewAlert.classList.add('hidden');
    }

    // Render Timeline
    const timelineContainer = document.getElementById('trk-timeline-list');
    timelineContainer.innerHTML = '';
    (app.timeline || []).forEach(t => {
      const item = document.createElement('div');
      item.className = 'timeline-item';
      item.innerHTML = `
        <div class="timeline-dot"></div>
        <div class="font-bold text-slate-800 text-sm">${t.title}</div>
        <div class="text-xs text-slate-500">${new Date(t.created_at).toLocaleString()}</div>
        <div class="text-xs text-slate-600 mt-1">${t.description || ''}</div>
      `;
      timelineContainer.appendChild(item);
    });
  }

  function getStatusClass(status) {
    if (status.includes('Pending')) return 'pending';
    if (status.includes('Review')) return 'review';
    if (status.includes('Shortlist')) return 'shortlisted';
    if (status.includes('Interview')) return 'interview';
    if (status.includes('Accept') || status.includes('Offer')) return 'accepted';
    if (status.includes('Reject')) return 'rejected';
    return 'pending';
  }

  // Setup Event Handlers
  function setupEvents() {
    // Stepper click
    document.querySelectorAll('.step-item').forEach(el => {
      el.addEventListener('click', () => {
        const targetStep = parseInt(el.dataset.step, 10);
        if (targetStep < state.currentStep) {
          state.currentStep = targetStep;
          updateStepperUI();
        }
      });
    });

    // Next Step Buttons
    document.querySelectorAll('.btn-next-step').forEach(btn => {
      btn.addEventListener('click', () => {
        if (validateCurrentStep()) {
          saveDraft();
          state.currentStep++;
          updateStepperUI();
        }
      });
    });

    // Previous Step Buttons
    document.querySelectorAll('.btn-prev-step').forEach(btn => {
      btn.addEventListener('click', () => {
        if (state.currentStep > 1) {
          state.currentStep--;
          updateStepperUI();
        }
      });
    });

    // Jump to step links (from review section)
    document.querySelectorAll('.btn-jump-step').forEach(btn => {
      btn.addEventListener('click', e => {
        e.preventDefault();
        const s = parseInt(btn.dataset.step, 10);
        if (s >= 1 && s <= 5) {
          state.currentStep = s;
          updateStepperUI();
        }
      });
    });

    // Category Change -> dynamic departments
    const catEl = document.getElementById('category');
    if (catEl) {
      catEl.addEventListener('change', populateDepartmentOptions);
    }

    // Previous internship conditional display
    const prevInternEl = document.getElementById('has_previous_internship');
    const prevInternCont = document.getElementById('prev_intern_container');
    if (prevInternEl && prevInternCont) {
      prevInternEl.addEventListener('change', () => {
        if (prevInternEl.value === 'Yes') {
          prevInternCont.classList.remove('hidden');
        } else {
          prevInternCont.classList.add('hidden');
        }
      });
    }

    // Currently Enrolled conditional
    const enrolledEl = document.getElementById('is_enrolled');
    const currYearCont = document.getElementById('current_year_container');
    if (enrolledEl && currYearCont) {
      enrolledEl.addEventListener('change', () => {
        if (enrolledEl.value === 'Yes') {
          currYearCont.classList.remove('hidden');
        } else {
          currYearCont.classList.add('hidden');
        }
      });
    }

    // Same as permanent address checkbox
    const sameAddressCheckbox = document.getElementById('same_address');
    if (sameAddressCheckbox) {
      sameAddressCheckbox.addEventListener('change', () => {
        const perm = document.getElementById('permanent_address');
        const curr = document.getElementById('current_address');
        if (sameAddressCheckbox.checked && perm && curr) {
          curr.value = perm.value;
          curr.readOnly = true;
          curr.classList.add('bg-slate-100');
        } else if (curr) {
          curr.readOnly = false;
          curr.classList.remove('bg-slate-100');
        }
      });
    }

    // CNIC Auto-Formatter: 42101-1234567-1
    const cnicInput = document.getElementById('cnic');
    if (cnicInput) {
      cnicInput.addEventListener('input', e => {
        let val = e.target.value.replace(/[^0-9]/g, '');
        if (val.length > 13) val = val.substring(0, 13);
        if (val.length > 5 && val.length <= 12) {
          val = val.substring(0, 5) + '-' + val.substring(5);
        } else if (val.length > 12) {
          val = val.substring(0, 5) + '-' + val.substring(5, 12) + '-' + val.substring(12);
        }
        e.target.value = val;
      });
    }

    // Mobile Auto-Formatter: 0300-1234567
    const mobInput = document.getElementById('mobile');
    if (mobInput) {
      mobInput.addEventListener('input', e => {
        let val = e.target.value.replace(/[^0-9]/g, '');
        if (val.length > 11) val = val.substring(0, 11);
        if (val.length > 4) {
          val = val.substring(0, 4) + '-' + val.substring(4);
        }
        e.target.value = val;
      });
    }

    // SOP Word & Character Counter
    const whyJoinEl = document.getElementById('why_join');
    const whyJoinCounter = document.getElementById('why_join_counter');
    if (whyJoinEl && whyJoinCounter) {
      whyJoinEl.addEventListener('input', () => {
        const text = whyJoinEl.value.trim();
        const chars = text.length;
        const words = text ? text.split(/\s+/).length : 0;
        whyJoinCounter.textContent = `${chars} characters (${words} words)`;
        if (chars < 20) {
          whyJoinCounter.className = 'text-xs text-red-500 font-semibold';
        } else {
          whyJoinCounter.className = 'text-xs text-[#008741] font-medium';
        }
      });
    }

    // Submit Application Button
    const finalSubmitBtn = document.getElementById('btn-final-submit');
    if (finalSubmitBtn) {
      finalSubmitBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to finalize and submit your application to SICHN PGME? Once submitted, your profile will be locked for review.')) {
          submitApplication();
        }
      });
    }

    // Print Slip Button
    const printSlipBtn = document.getElementById('btn-print-slip');
    if (printSlipBtn) {
      printSlipBtn.addEventListener('click', () => window.print());
    }

    // Tracking Form Submit
    const trackForm = document.getElementById('track-form');
    if (trackForm) {
      trackForm.addEventListener('submit', e => {
        e.preventDefault();
        const tid = document.getElementById('track_id_input').value.trim();
        const ver = document.getElementById('track_ver_input').value.trim();
        if (!tid) {
          showToast('Please enter your SICHN Tracking ID.', 'error');
          return;
        }
        trackApplicationStatus(tid, ver);
      });
    }

    // Auto-save on input blur
    document.querySelectorAll('input, select, textarea').forEach(el => {
      el.addEventListener('change', saveDraft);
    });
  }

  // Initialize Application on DOM Ready
  document.addEventListener('DOMContentLoaded', async () => {
    await loadConfig();
    setupFileUploads();
    setupEvents();
    checkAndRestoreDraft();
    updateStepperUI();

    // Deep link handling for #track or #apply
    if (window.location.hash === '#track') {
      const trackTab = document.getElementById('nav-track-tab');
      if (trackTab) trackTab.click();
    }
  });

})();
