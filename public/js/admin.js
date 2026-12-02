/**
 * SICHN PGME Admin & Reviewer Portal
 * Executive Selection Dashboard & Candidate Management System
 */

(function () {
  'use strict';

  const adminState = {
    token: localStorage.getItem('sichn_admin_token') || null,
    adminUser: null,
    applications: [],
    currentPage: 1,
    totalPages: 1,
    isLoggingOut: false,
    currentFilters: {
      search: '',
      status: 'All',
      category: 'All',
      department: 'All',
      location: 'All'
    },
    activeApplication: null
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Toast Helper (XSS-safe text rendering)
  function showAdminToast(message, type = 'info') {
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

  // API Call Wrapper with Authorization
  async function apiCall(endpoint, options = {}) {
    options.headers = options.headers || {};
    if (adminState.token) {
      options.headers['Authorization'] = `Bearer ${adminState.token}`;
    }
    if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }

    const res = await fetch(endpoint, { ...options, cache: 'no-store' });
    if (res.status === 401) {
      logoutAdmin(true, 'Session expired. Please log in again.');
      throw new Error('Session expired. Please log in again.');
    }
    const ct = res.headers.get('content-type') || '';
    let data;
    if (ct.includes('application/json')) {
      data = await res.json();
    } else {
      const text = await res.text();
      throw new Error(`Unexpected server response (HTTP ${res.status}). Check /api routing.`);
    }
    if (!res.ok) {
      throw new Error(data.error || 'Request failed.');
    }
    return data;
  }

  // Authentication: Check current session
  async function checkAuth() {
    if (!adminState.token) {
      showLoginView();
      return;
    }
    try {
      const data = await apiCall('/api/auth/me');
      adminState.adminUser = data.admin;
      adminState.isLoggingOut = false;
      showDashboardView();
      loadStats();
      loadApplications();
    } catch (e) {
      // Quietly clear expired stored token on page load without jarring logout toast
      logoutAdmin(true);
    }
  }

  // Admin Login
  async function loginAdmin(username, password) {
    const btn = document.getElementById('btn-admin-login');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Authenticating...';

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ username, password })
      });
      const ct = res.headers.get('content-type') || '';
      let data;
      if (ct.includes('application/json')) {
        data = await res.json();
      } else {
        const text = await res.text();
        throw new Error(`Unexpected response from server (HTTP ${res.status}): ${text.replace(/<[^>]+>/g, ' ').trim().substring(0, 120)}`);
      }
      if (!res.ok) throw new Error(data.error || 'Invalid credentials.');

      adminState.token = data.token;
      adminState.adminUser = data.admin;
      adminState.isLoggingOut = false;
      localStorage.setItem('sichn_admin_token', data.token);

      showAdminToast(`Welcome back, ${data.admin.full_name}`, 'success');
      showDashboardView();
      loadStats();
      loadApplications();
    } catch (err) {
      showAdminToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-lock"></i> Secure PGME Login';
    }
  }

  function logoutAdmin(silent = false, customMsg = null) {
    if (adminState.isLoggingOut) return;
    adminState.isLoggingOut = true;

    adminState.token = null;
    adminState.adminUser = null;
    adminState.activeApplication = null;
    localStorage.removeItem('sichn_admin_token');

    const modal = document.getElementById('dossier-modal');
    if (modal) modal.classList.add('hidden');

    const pwd = document.getElementById('admin_password');
    if (pwd) pwd.value = '';

    showLoginView();

    if (customMsg) {
      showAdminToast(customMsg, 'error');
    } else if (!silent) {
      showAdminToast('You have been logged out of PGME portal.', 'info');
    }

    setTimeout(() => {
      adminState.isLoggingOut = false;
    }, 300);
  }

  function showLoginView() {
    document.getElementById('admin-login-view')?.classList.remove('hidden');
    document.getElementById('admin-dashboard-view')?.classList.add('hidden');
    const badge = document.getElementById('admin-user-badge');
    if (badge) {
      badge.classList.add('hidden');
      badge.classList.remove('flex');
    }
  }

  function showDashboardView() {
    document.getElementById('admin-login-view')?.classList.add('hidden');
    document.getElementById('admin-dashboard-view')?.classList.remove('hidden');
    const badge = document.getElementById('admin-user-badge');
    if (badge) {
      badge.classList.remove('hidden');
      badge.classList.add('flex');
    }

    if (adminState.adminUser) {
      document.getElementById('admin-display-name').textContent = adminState.adminUser.full_name;
      document.getElementById('admin-display-role').textContent = adminState.adminUser.department;
    }
  }

  // Load KPI Stats
  async function loadStats() {
    try {
      const data = await apiCall('/api/admin/stats');
      const stats = data.stats;

      document.getElementById('stat-total').textContent = stats.total;
      document.getElementById('stat-pending').textContent = stats.pending;
      document.getElementById('stat-review').textContent = stats.underReview;
      document.getElementById('stat-shortlisted').textContent = stats.shortlisted;
      document.getElementById('stat-accepted').textContent = stats.accepted;
      document.getElementById('stat-rejected').textContent = stats.rejected;

      // Populate Department breakdown preview
      const deptList = document.getElementById('stat-top-depts');
      if (deptList && stats.byDepartment) {
        if (stats.byDepartment.length === 0) {
          deptList.innerHTML = '<p class="text-xs text-[#647e70] italic">No department data available yet.</p>';
        } else {
          deptList.innerHTML = stats.byDepartment.map(d => `
            <div class="flex items-center justify-between text-xs py-1.5 border-b border-[#e6f2eb]">
              <span class="text-[#133020] font-medium truncate max-w-xs">${escapeHtml(d.department || d.preferred_department || 'Unspecified')}</span>
              <span class="font-bold bg-[#e6f7ee] text-[#006b34] px-2 py-0.5 rounded">${d.count}</span>
            </div>
          `).join('');
        }
      }
    } catch (err) {
      console.error('Failed to load stats', err);
    }
  }

  // Load Applications Table
  async function loadApplications() {
    const tableBody = document.getElementById('applications-table-body');
    tableBody.innerHTML = `
      <tr>
        <td colspan="8" class="text-center py-8 text-[#475e52]">
          <i class="fa-solid fa-spinner fa-spin text-2xl text-[#00A651]"></i>
          <p class="mt-2 text-xs">Querying PGME applicant records...</p>
        </td>
      </tr>
    `;

    try {
      const params = new URLSearchParams({
        page: adminState.currentPage,
        limit: 15,
        search: adminState.currentFilters.search,
        status: adminState.currentFilters.status,
        category: adminState.currentFilters.category,
        location: adminState.currentFilters.location
      });

      const data = await apiCall(`/api/admin/applications?${params.toString()}`);
      adminState.applications = data.applications;
      adminState.totalPages = data.totalPages;

      renderTable(data.applications, data.total);
      renderPagination(data.page, data.totalPages, data.total);
    } catch (err) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="8" class="text-center py-6 text-red-600 font-medium">
            <i class="fa-solid fa-triangle-exclamation"></i> ${escapeHtml(err.message)}
          </td>
        </tr>
      `;
    }
  }

  function renderTable(apps, totalCount) {
    const tableBody = document.getElementById('applications-table-body');
    document.getElementById('table-count-label').textContent = `Showing ${apps.length} of ${totalCount} records`;

    if (!apps || apps.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="8" class="text-center py-10 text-[#647e70]">
            <i class="fa-regular fa-folder-open text-4xl mb-2"></i>
            <p>No internship applications match the specified criteria.</p>
          </td>
        </tr>
      `;
      return;
    }

    tableBody.innerHTML = apps.map(app => {
      const statusClass = getStatusBadgeClass(app.status || '');
      const scoreBadge = app.score_total > 0
        ? `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-amber-100 text-amber-800"><i class="fa-solid fa-star text-amber-500 mr-1 text-[10px]"></i> ${app.score_total}/70</span>`
        : `<span class="text-xs text-[#7c9487] italic">Unscored</span>`;

      return `
        <tr class="hover:bg-[#f4fbf7] transition border-b border-[#edf5f0]">
          <td class="font-mono font-bold text-[#008741] text-xs">
            <a href="javascript:void(0)" class="btn-open-dossier hover:underline" data-id="${app.id}">
              ${escapeHtml(app.tracking_id)}
            </a>
          </td>
          <td>
            <div class="font-semibold text-[#0f2419] text-sm">${escapeHtml(app.full_name)}</div>
            <div class="text-xs text-[#475e52] font-mono">CNIC: ${escapeHtml(app.cnic)}</div>
          </td>
          <td>
            <div class="text-xs font-semibold text-[#133020]">${escapeHtml(app.category)}</div>
            <div class="text-xs text-[#006b34] font-medium truncate max-w-[200px]" title="${escapeHtml(app.preferred_department)}">
              ${escapeHtml(app.preferred_department)}
            </div>
          </td>
          <td>
            <div class="text-xs font-medium text-[#0f2419]">${escapeHtml(app.qualification)} - ${escapeHtml(app.degree_name)}</div>
            <div class="text-xs text-[#475e52] truncate max-w-[180px]" title="${escapeHtml(app.institute_name)}">
              ${escapeHtml(app.institute_name)}
            </div>
          </td>
          <td>
            <span class="text-xs bg-[#e6f7ee] text-[#005a2b] px-2 py-0.5 rounded font-medium">
              ${escapeHtml((app.preferred_location || '').replace('SICHN ', ''))}
            </span>
          </td>
          <td>
            <span class="badge-status badge-${statusClass}">
              ${escapeHtml(app.status)}
            </span>
          </td>
          <td>
            ${scoreBadge}
          </td>
          <td>
            <div class="flex items-center gap-1.5">
              <button class="btn btn-sm btn-primary py-1 px-2.5 text-xs btn-open-dossier" data-id="${app.id}" title="Review Dossier">
                <i class="fa-solid fa-file-medical"></i> Review
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    // Attach dossier view events
    document.querySelectorAll('.btn-open-dossier').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        openDossierModal(id);
      });
    });
  }

  function getStatusBadgeClass(status) {
    if (status.includes('Pending')) return 'pending';
    if (status.includes('Review')) return 'review';
    if (status.includes('Shortlist')) return 'shortlisted';
    if (status.includes('Interview')) return 'interview';
    if (status.includes('Accept') || status.includes('Offer')) return 'accepted';
    if (status.includes('Reject')) return 'rejected';
    return 'pending';
  }

  function renderPagination(page, totalPages) {
    const container = document.getElementById('table-pagination');
    if (!container) return;

    if (totalPages <= 1) {
      container.innerHTML = '';
      return;
    }

    container.innerHTML = `
      <div class="flex items-center gap-2">
        <button class="btn btn-secondary btn-sm ${page <= 1 ? 'opacity-50 cursor-not-allowed' : ''}" id="btn-page-prev" ${page <= 1 ? 'disabled' : ''}>
          <i class="fa-solid fa-chevron-left"></i> Prev
        </button>
        <span class="text-xs font-semibold text-[#475e52] px-2">Page ${page} of ${totalPages}</span>
        <button class="btn btn-secondary btn-sm ${page >= totalPages ? 'opacity-50 cursor-not-allowed' : ''}" id="btn-page-next" ${page >= totalPages ? 'disabled' : ''}>
          Next <i class="fa-solid fa-chevron-right"></i>
        </button>
      </div>
    `;

    document.getElementById('btn-page-prev')?.addEventListener('click', () => {
      if (adminState.currentPage > 1) {
        adminState.currentPage--;
        loadApplications();
      }
    });

    document.getElementById('btn-page-next')?.addEventListener('click', () => {
      if (adminState.currentPage < totalPages) {
        adminState.currentPage++;
        loadApplications();
      }
    });
  }

  // Open Full Dossier Modal
  async function openDossierModal(id) {
    try {
      const data = await apiCall(`/api/admin/applications/${id}`);
      const app = data.application;
      adminState.activeApplication = app;

      // Populate Dossier Header
      document.getElementById('dossier-tracking-id').textContent = app.tracking_id;
      document.getElementById('dossier-candidate-name').textContent = app.full_name;
      document.getElementById('dossier-status-badge').textContent = app.status;
      document.getElementById('dossier-status-badge').className = `badge-status badge-${getStatusBadgeClass(app.status)}`;

      // Tab 1: Profile Details
      document.getElementById('dos-fullname').textContent = app.full_name;
      document.getElementById('dos-father').textContent = app.father_name;
      document.getElementById('dos-cnic').textContent = app.cnic;
      document.getElementById('dos-dob').textContent = `${app.dob} (${app.gender})`;
      document.getElementById('dos-mobile').textContent = app.mobile;
      document.getElementById('dos-email').textContent = app.email;
      document.getElementById('dos-perm-addr').textContent = app.permanent_address;
      document.getElementById('dos-curr-addr').textContent = app.current_address;
      document.getElementById('dos-emergency').textContent = `${app.emergency_contact} (${app.emergency_relation})`;

      // Academic
      document.getElementById('dos-qual').textContent = app.qualification;
      document.getElementById('dos-degree').textContent = app.degree_name;
      document.getElementById('dos-univ').textContent = `${app.institute_name}, ${app.institute_city}`;
      document.getElementById('dos-years').textContent = `Enrolled: ${app.year_admission} | Completed/Expected: ${app.year_completion}`;
      document.getElementById('dos-cgpa').textContent = app.marks_cgpa;
      document.getElementById('dos-enrolled-status').textContent = app.is_enrolled === 'Yes' ? `Currently Enrolled (${app.current_year || 'Active'})` : 'Graduated';

      // Internship
      document.getElementById('dos-category').textContent = app.category;
      document.getElementById('dos-dept').textContent = app.preferred_department;
      document.getElementById('dos-location').textContent = app.preferred_location;
      document.getElementById('dos-duration').textContent = app.preferred_duration;
      document.getElementById('dos-start-date').textContent = app.preferred_start_date;
      document.getElementById('dos-prior-intern').textContent = app.has_previous_internship === 'Yes' ? (app.previous_internship_details || 'Yes (Details not provided)') : 'No previous internship';
      document.getElementById('dos-why-join').textContent = app.why_join;
      document.getElementById('dos-signature').textContent = `${app.digital_signature} (Signed on ${new Date(app.submitted_at).toLocaleString()})`;

      // Tab 2: Documents
      renderDossierDocuments(app);

      // Tab 3: Evaluation Rubric
      document.getElementById('rubric-academic').value = app.score_academic || 0;
      document.getElementById('rubric-experience').value = app.score_experience || 0;
      document.getElementById('rubric-sop').value = app.score_sop || 0;
      updateRubricTotal();

      // Tab 4: Status & Scheduling
      document.getElementById('action-status-select').value = app.status;
      document.getElementById('action-remarks').value = app.reviewer_remarks || '';
      document.getElementById('action-interview-date').value = app.interview_date || '';
      document.getElementById('action-interview-venue').value = app.interview_venue || 'PGME Secretariat, 2nd Floor, SICHN Karachi';

      // Tab 5: Committee Notes & Timeline
      renderDossierNotes(data.notes || []);
      renderDossierTimeline(data.timeline || []);

      // Show Modal
      document.getElementById('dossier-modal').classList.remove('hidden');
    } catch (err) {
      showAdminToast(err.message, 'error');
    }
  }

  // Open/Download candidate document with Authorization Bearer header
  async function viewAuthenticatedDocument(appId, docType, label, btnEl) {
    const origHtml = btnEl.innerHTML;
    btnEl.disabled = true;
    btnEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Loading...';

    try {
      const res = await fetch(`/api/documents/${appId}/${docType}`, {
        headers: { Authorization: `Bearer ${adminState.token}` },
        cache: 'no-store'
      });
      if (res.status === 401) {
        logoutAdmin(true, 'Session expired. Please log in again.');
        return;
      }
      if (!res.ok) {
        throw new Error(`Failed to fetch document (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, '_blank', 'noopener');
      if (!win) {
        // Fallback direct download if popup blocked
        const a = document.createElement('a');
        a.href = blobUrl;
        const ext = blob.type.includes('pdf') ? 'pdf' : blob.type.includes('png') ? 'png' : 'jpg';
        a.download = `${label.replace(/[^a-z0-9]+/gi, '_')}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      showAdminToast(err.message, 'error');
    } finally {
      btnEl.disabled = false;
      btnEl.innerHTML = origHtml;
    }
  }

  function renderDossierDocuments(app) {
    const container = document.getElementById('dos-docs-container');
    const docs = [
      { key: 'doc_cnic', docType: 'cnic', label: 'CNIC / B-Form' },
      { key: 'doc_resume', docType: 'resume', label: 'Curriculum Vitae (CV)' },
      { key: 'doc_photo', docType: 'photo', label: 'Passport Size Photograph' },
      { key: 'doc_enrollment', docType: 'enrollment', label: 'Recommendation / Enrollment Proof' },
      { key: 'doc_transcript', docType: 'transcript', label: 'Academic Transcript' },
      { key: 'doc_experience', docType: 'experience', label: 'Previous Internship Certificate' }
    ];

    container.innerHTML = docs.map(d => {
      const hasFile = Boolean(app[d.key]);
      return `
        <div class="flex items-center justify-between p-3 border border-[#d6e7dd] rounded-lg bg-[#f4faf6]">
          <div class="flex items-center gap-3">
            <i class="fa-solid ${hasFile ? 'fa-file-circle-check text-[#00A651] text-xl' : 'fa-circle-xmark text-slate-300 text-xl'}"></i>
            <div>
              <div class="text-xs font-bold text-[#0f2419]">${escapeHtml(d.label)}</div>
              <div class="text-[11px] ${hasFile ? 'text-[#008741] font-medium' : 'text-[#647e70]'}">
                ${hasFile ? 'Verified &amp; Attached' : 'Not submitted'}
              </div>
            </div>
          </div>
          <div>
            ${hasFile ? `
              <button type="button" class="btn btn-secondary btn-sm text-xs py-1 px-2.5 btn-view-doc" data-id="${app.id}" data-doc="${d.docType}" data-label="${escapeHtml(d.label)}">
                <i class="fa-solid fa-arrow-up-right-from-square"></i> View / Download
              </button>
            ` : '<span class="text-xs text-[#7c9487] italic">None</span>'}
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.btn-view-doc').forEach(btn => {
      btn.addEventListener('click', () => {
        viewAuthenticatedDocument(btn.dataset.id, btn.dataset.doc, btn.dataset.label, btn);
      });
    });
  }

  function renderDossierNotes(notes) {
    const list = document.getElementById('dos-notes-list');
    if (!notes || notes.length === 0) {
      list.innerHTML = '<p class="text-xs text-[#647e70] italic">No committee notes added yet.</p>';
      return;
    }
    list.innerHTML = notes.map(n => `
      <div class="p-2.5 bg-white border border-[#cce5d7] rounded-lg text-xs mb-2">
        <div class="flex justify-between font-bold text-[#005a2b] mb-1">
          <span>${escapeHtml(n.admin_name)}</span>
          <span class="text-[10px] text-[#546e5f] font-normal">${new Date(n.created_at).toLocaleString()}</span>
        </div>
        <p class="text-[#0f2419]">${escapeHtml(n.note)}</p>
      </div>
    `).join('');
  }

  function renderDossierTimeline(timeline) {
    const list = document.getElementById('dos-timeline-list');
    list.innerHTML = (timeline || []).map(t => `
      <div class="timeline-item">
        <div class="timeline-dot"></div>
        <div class="text-xs font-bold text-[#0f2419]">${escapeHtml(t.title)}</div>
        <div class="text-[11px] text-[#546e5f]">${new Date(t.created_at).toLocaleString()}</div>
        <div class="text-xs text-[#475e52] mt-0.5">${escapeHtml(t.description || '')}</div>
      </div>
    `).join('');
  }

  function updateRubricTotal() {
    const a = Math.max(0, Math.min(30, parseInt(document.getElementById('rubric-academic').value || 0, 10) || 0));
    const e = Math.max(0, Math.min(20, parseInt(document.getElementById('rubric-experience').value || 0, 10) || 0));
    const s = Math.max(0, Math.min(20, parseInt(document.getElementById('rubric-sop').value || 0, 10) || 0));
    const total = a + e + s;
    document.getElementById('rubric-total').textContent = `${total} / 70`;
    return total;
  }

  // Export CSV with Bearer Authorization header
  async function exportCsvAuthenticated() {
    const btn = document.getElementById('btn-export-csv');
    const orig = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Exporting CSV...';

    try {
      const res = await fetch('/api/admin/export', {
        headers: { Authorization: `Bearer ${adminState.token}` },
        cache: 'no-store'
      });
      if (res.status === 401) {
        logoutAdmin(true, 'Session expired. Please log in again.');
        return;
      }
      if (!res.ok) {
        throw new Error(`Export failed (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SICHN_Internship_Applications_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      showAdminToast('Candidate CSV exported successfully.', 'success');
    } catch (err) {
      showAdminToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  }

  // Setup Event Listeners
  function setupAdminEvents() {
    // Password visibility toggle
    const toggleBtn = document.getElementById('toggle-admin-password');
    const pwdInput = document.getElementById('admin_password');
    toggleBtn?.addEventListener('click', () => {
      if (!pwdInput) return;
      const isHidden = pwdInput.type === 'password';
      pwdInput.type = isHidden ? 'text' : 'password';
      toggleBtn.innerHTML = isHidden
        ? '<i class="fa-regular fa-eye-slash"></i>'
        : '<i class="fa-regular fa-eye"></i>';
    });

    // Login Form
    document.getElementById('admin-login-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const u = document.getElementById('admin_username').value.trim();
      const p = document.getElementById('admin_password').value;
      loginAdmin(u, p);
    });

    // Logout
    document.getElementById('btn-admin-logout')?.addEventListener('click', () => logoutAdmin(false));

    // Search and Filters
    const searchInput = document.getElementById('admin-search-input');
    let searchTimeout = null;
    searchInput?.addEventListener('input', e => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        adminState.currentFilters.search = e.target.value;
        adminState.currentPage = 1;
        loadApplications();
      }, 350);
    });

    ['status', 'category', 'location'].forEach(key => {
      const el = document.getElementById(`filter-${key}`);
      el?.addEventListener('change', () => {
        adminState.currentFilters[key] = el.value;
        adminState.currentPage = 1;
        loadApplications();
      });
    });

    // Refresh Button
    document.getElementById('btn-refresh-table')?.addEventListener('click', () => {
      loadStats();
      loadApplications();
      showAdminToast('Records refreshed.', 'info');
    });

    // Export CSV (Authenticated)
    document.getElementById('btn-export-csv')?.addEventListener('click', exportCsvAuthenticated);

    // Dossier Modal Close (Button, Backdrop, Escape)
    const modalEl = document.getElementById('dossier-modal');
    document.getElementById('btn-close-dossier')?.addEventListener('click', () => {
      modalEl?.classList.add('hidden');
    });
    modalEl?.addEventListener('click', e => {
      if (e.target === modalEl) modalEl.classList.add('hidden');
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && modalEl && !modalEl.classList.contains('hidden')) {
        modalEl.classList.add('hidden');
      }
    });

    // Rubric Score Inputs
    ['rubric-academic', 'rubric-experience', 'rubric-sop'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', updateRubricTotal);
    });

    // Save Rubric
    document.getElementById('btn-save-rubric')?.addEventListener('click', async () => {
      if (!adminState.activeApplication) return;
      const btn = document.getElementById('btn-save-rubric');
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';

      try {
        const payload = {
          score_academic: document.getElementById('rubric-academic').value,
          score_experience: document.getElementById('rubric-experience').value,
          score_sop: document.getElementById('rubric-sop').value
        };
        await apiCall(`/api/admin/applications/${adminState.activeApplication.id}/score`, {
          method: 'POST',
          body: payload
        });
        showAdminToast('Rubric evaluation saved.', 'success');
        openDossierModal(adminState.activeApplication.id);
        loadApplications();
      } catch (err) {
        showAdminToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-check"></i> Save Score';
      }
    });

    // Update Status Action
    document.getElementById('btn-update-status')?.addEventListener('click', async () => {
      if (!adminState.activeApplication) return;
      const btn = document.getElementById('btn-update-status');
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Updating...';

      try {
        const payload = {
          status: document.getElementById('action-status-select').value,
          reviewer_remarks: document.getElementById('action-remarks').value,
          interview_date: document.getElementById('action-interview-date').value,
          interview_venue: document.getElementById('action-interview-venue').value
        };
        await apiCall(`/api/admin/applications/${adminState.activeApplication.id}/status`, {
          method: 'PATCH',
          body: payload
        });
        showAdminToast(`Status changed to "${payload.status}".`, 'success');
        openDossierModal(adminState.activeApplication.id);
        loadStats();
        loadApplications();
      } catch (err) {
        showAdminToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Update Status & Schedule';
      }
    });

    // Add Committee Note
    document.getElementById('btn-add-note')?.addEventListener('click', async () => {
      if (!adminState.activeApplication) return;
      const noteInput = document.getElementById('new-note-text');
      const text = noteInput.value.trim();
      if (!text) return;

      try {
        await apiCall(`/api/admin/applications/${adminState.activeApplication.id}/notes`, {
          method: 'POST',
          body: { note: text }
        });
        noteInput.value = '';
        showAdminToast('Committee note appended.', 'success');
        openDossierModal(adminState.activeApplication.id);
      } catch (err) {
        showAdminToast(err.message, 'error');
      }
    });

    // Print Dossier
    document.getElementById('btn-print-dossier')?.addEventListener('click', () => {
      window.print();
    });
  }

  // Initialize
  document.addEventListener('DOMContentLoaded', () => {
    setupAdminEvents();
    checkAuth();
  });

})();
