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
    currentFilters: {
      search: '',
      status: 'All',
      category: 'All',
      department: 'All',
      location: 'All'
    },
    activeApplication: null
  };

  // Toast Helper
  function showAdminToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icon = type === 'success' ? 'fa-circle-check' : type === 'error' ? 'fa-triangle-exclamation' : 'fa-circle-info';
    toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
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

    const res = await fetch(endpoint, options);
    if (res.status === 401) {
      logoutAdmin();
      throw new Error('Session expired. Please log in again.');
    }
    const ct = res.headers.get('content-type') || '';
    let data;
    if (ct.includes('application/json')) {
      data = await res.json();
    } else {
      const text = await res.text();
      throw new Error(`Server returned HTTP ${res.status}: ${text.substring(0, 140)}`);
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
      showDashboardView();
      loadStats();
      loadApplications();
    } catch (e) {
      logoutAdmin();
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
        body: JSON.stringify({ username, password })
      });
      const ct = res.headers.get('content-type') || '';
      let data;
      if (ct.includes('application/json')) {
        data = await res.json();
      } else {
        const text = await res.text();
        throw new Error(`Server returned HTTP ${res.status}: ${text.substring(0, 140)}`);
      }
      if (!res.ok) throw new Error(data.error || 'Invalid credentials.');

      adminState.token = data.token;
      adminState.adminUser = data.admin;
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

  function logoutAdmin() {
    adminState.token = null;
    adminState.adminUser = null;
    localStorage.removeItem('sichn_admin_token');
    showLoginView();
    showAdminToast('You have been logged out of PGME portal.', 'info');
  }

  function showLoginView() {
    document.getElementById('admin-login-view').classList.remove('hidden');
    document.getElementById('admin-dashboard-view').classList.add('hidden');
  }

  function showDashboardView() {
    document.getElementById('admin-login-view').classList.add('hidden');
    document.getElementById('admin-dashboard-view').classList.remove('hidden');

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
        deptList.innerHTML = stats.byDepartment.map(d => `
          <div class="flex items-center justify-between text-xs py-1.5 border-b border-slate-100">
            <span class="text-slate-700 font-medium truncate max-w-xs">${d.preferred_department}</span>
            <span class="font-bold bg-teal-50 text-teal-800 px-2 py-0.5 rounded">${d.count}</span>
          </div>
        `).join('');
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
        <td colspan="8" class="text-center py-8 text-slate-500">
          <i class="fa-solid fa-spinner fa-spin text-2xl text-teal-700"></i>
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
            <i class="fa-solid fa-triangle-exclamation"></i> ${err.message}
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
          <td colspan="8" class="text-center py-10 text-slate-400">
            <i class="fa-regular fa-folder-open text-4xl mb-2"></i>
            <p>No internship applications match the specified criteria.</p>
          </td>
        </tr>
      `;
      return;
    }

    tableBody.innerHTML = apps.map(app => {
      const statusClass = getStatusBadgeClass(app.status);
      const scoreBadge = app.score_total > 0
        ? `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-amber-100 text-amber-800"><i class="fa-solid fa-star text-amber-500 mr-1 text-[10px]"></i> ${app.score_total}/70</span>`
        : `<span class="text-xs text-slate-400 italic">Unscored</span>`;

      return `
        <tr class="hover:bg-slate-50 transition border-b border-slate-100">
          <td class="font-mono font-bold text-teal-700 text-xs">
            <a href="javascript:void(0)" class="btn-open-dossier hover:underline" data-id="${app.id}">
              ${app.tracking_id}
            </a>
          </td>
          <td>
            <div class="font-semibold text-slate-800 text-sm">${app.full_name}</div>
            <div class="text-xs text-slate-500 font-mono">CNIC: ${app.cnic}</div>
          </td>
          <td>
            <div class="text-xs font-semibold text-slate-700">${app.category}</div>
            <div class="text-xs text-teal-800 font-medium truncate max-w-[200px]" title="${app.preferred_department}">
              ${app.preferred_department}
            </div>
          </td>
          <td>
            <div class="text-xs font-medium text-slate-800">${app.qualification} - ${app.degree_name}</div>
            <div class="text-xs text-slate-500 truncate max-w-[180px]" title="${app.institute_name}">
              ${app.institute_name}
            </div>
          </td>
          <td>
            <span class="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
              ${app.preferred_location.replace('SICHN ', '')}
            </span>
          </td>
          <td>
            <span class="badge-status badge-${statusClass}">
              ${app.status}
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

  function renderPagination(page, totalPages, total) {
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
        <span class="text-xs font-semibold text-slate-600 px-2">Page ${page} of ${totalPages}</span>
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

  function renderDossierDocuments(app) {
    const container = document.getElementById('dos-docs-container');
    const docs = [
      { key: 'doc_cnic', label: 'CNIC / B-Form' },
      { key: 'doc_resume', label: 'Curriculum Vitae (CV)' },
      { key: 'doc_photo', label: 'Passport Size Photograph' },
      { key: 'doc_enrollment', label: 'Enrollment / Bonafide Certificate' },
      { key: 'doc_transcript', label: 'Academic Transcript' },
      { key: 'doc_experience', label: 'Previous Internship Certificate' }
    ];

    container.innerHTML = docs.map(d => {
      const file = app[d.key];
      return `
        <div class="flex items-center justify-between p-3 border rounded-lg bg-slate-50">
          <div class="flex items-center gap-3">
            <i class="fa-solid ${file ? 'fa-file-pdf text-red-600 text-xl' : 'fa-circle-xmark text-slate-300 text-xl'}"></i>
            <div>
              <div class="text-xs font-bold text-slate-800">${d.label}</div>
              <div class="text-[11px] text-slate-500">${file ? file : 'Not submitted'}</div>
            </div>
          </div>
          <div>
            ${file ? `
              <a href="/api/documents/${file}" target="_blank" class="btn btn-secondary btn-sm text-xs py-1 px-2.5">
                <i class="fa-solid fa-arrow-up-right-from-square"></i> View / Download
              </a>
            ` : '<span class="text-xs text-slate-400 italic">None</span>'}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderDossierNotes(notes) {
    const list = document.getElementById('dos-notes-list');
    if (!notes || notes.length === 0) {
      list.innerHTML = '<p class="text-xs text-slate-400 italic">No committee notes added yet.</p>';
      return;
    }
    list.innerHTML = notes.map(n => `
      <div class="p-2.5 bg-amber-50/60 border border-amber-200/60 rounded-lg text-xs mb-2">
        <div class="flex justify-between font-bold text-amber-900 mb-1">
          <span>${n.admin_name}</span>
          <span class="text-[10px] text-slate-500 font-normal">${new Date(n.created_at).toLocaleString()}</span>
        </div>
        <p class="text-slate-700">${n.note}</p>
      </div>
    `).join('');
  }

  function renderDossierTimeline(timeline) {
    const list = document.getElementById('dos-timeline-list');
    list.innerHTML = (timeline || []).map(t => `
      <div class="timeline-item">
        <div class="timeline-dot"></div>
        <div class="text-xs font-bold text-slate-800">${t.title}</div>
        <div class="text-[11px] text-slate-500">${new Date(t.created_at).toLocaleString()}</div>
        <div class="text-xs text-slate-600 mt-0.5">${t.description || ''}</div>
      </div>
    `).join('');
  }

  function updateRubricTotal() {
    const a = parseInt(document.getElementById('rubric-academic').value || 0, 10);
    const e = parseInt(document.getElementById('rubric-experience').value || 0, 10);
    const s = parseInt(document.getElementById('rubric-sop').value || 0, 10);
    const total = a + e + s;
    document.getElementById('rubric-total').textContent = `${total} / 70`;
    return total;
  }

  // Setup Event Listeners
  function setupAdminEvents() {
    // Demo Login Helper
    document.getElementById('btn-fill-demo')?.addEventListener('click', () => {
      document.getElementById('admin_username').value = 'pgme.admin@sichn.gov.pk';
      document.getElementById('admin_password').value = 'SichnAdmin2026!';
    });

    // Login Form
    document.getElementById('admin-login-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const u = document.getElementById('admin_username').value.trim();
      const p = document.getElementById('admin_password').value;
      loginAdmin(u, p);
    });

    // Logout
    document.getElementById('btn-admin-logout')?.addEventListener('click', logoutAdmin);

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

    // Export CSV
    document.getElementById('btn-export-csv')?.addEventListener('click', () => {
      window.location.href = '/api/admin/export';
    });

    // Dossier Modal Close
    document.getElementById('btn-close-dossier')?.addEventListener('click', () => {
      document.getElementById('dossier-modal').classList.add('hidden');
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
