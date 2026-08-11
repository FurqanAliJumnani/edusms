(function () {
    'use strict';

    // --- Hosting anti-bot guard ---
    // The custom domain serves a JS-challenge HTML page (aes.js) whenever the
    // __test cookie is missing/expired. Fetch then gets text/html instead of
    // JSON, which surfaces as "Connection error." Reload once so the challenge
    // re-solves and the cookie is refreshed.
    (function () {
        var origFetch = window.fetch;
        window.fetch = function (input, init) {
            return origFetch.call(window, input, init).then(function (resp) {
                var ct = (resp.headers.get('content-type') || '').toLowerCase();
                if (resp.status === 200 && ct.indexOf('text/html') !== -1) {
                    var last = parseInt(sessionStorage.getItem('__cb_reload') || '0', 10);
                    if (Date.now() - last > 120000) {
                        sessionStorage.setItem('__cb_reload', String(Date.now()));
                        window.location.reload();
                    }
                    throw new Error('challenge');
                }
                return resp;
            });
        };
    })();

    const adminData = sessionStorage.getItem('admin');
    if (!adminData) { window.location.href = 'index.html'; return; }
    const admin = JSON.parse(adminData);

    const userNameEl  = document.getElementById('userName');
    const userRoleEl  = document.getElementById('userRole');
    const logoutBtn   = document.getElementById('logoutBtn');
    const navLinks    = document.querySelectorAll('.nav-link');
    const pageTitle   = document.getElementById('pageTitle');
    const mainContent = document.getElementById('mainContent');
    const sidebar     = document.getElementById('sidebar');
    const hamburger   = document.getElementById('hamburger');
    const overlay     = document.getElementById('overlay');

    userNameEl.textContent = admin.full_name || admin.username;
    userRoleEl.textContent = admin.role || 'Administrator';

    logoutBtn.addEventListener('click', function () {
        sessionStorage.removeItem('admin');
        window.location.href = 'index.html';
    });

    // --- Role-based visibility ---
    document.querySelectorAll('[data-roles]').forEach(function (el) {
        var allowedRoles = el.dataset.roles.split(',').map(function (r) { return r.trim(); });
        if (allowedRoles.indexOf(admin.role) === -1) {
            el.style.display = 'none';
        }
    });

    // --- Submenu toggle ---
    document.querySelectorAll('.nav-parent[data-toggle]').forEach(function (parent) {
        parent.addEventListener('click', function (e) {
            e.preventDefault();
            var submenu = this.closest('.nav-submenu');
            submenu.classList.toggle('open');
        });
    });

    hamburger.addEventListener('click', function () {
        sidebar.classList.toggle('open');
        overlay.classList.toggle('show');
    });
    overlay.addEventListener('click', function () {
        sidebar.classList.remove('open');
        overlay.classList.remove('show');
    });

    // --- Pages ---
    const pages = {
        home:    { title: 'Dashboard Home',    render: renderHome },
        courses: { title: 'Course Management', render: renderCoursesPage },
        degree:  { title: 'Degree Programs',   render: renderDegrees },
        library: { title: 'Library',           render: renderLibrary },
        fees:    { title: 'Fees',              render: renderFees },
        students:{ title: 'Students',          render: renderStudents },
        faculty: { title: 'Faculty',           render: renderFaculty }
    };
    let currentPage = 'home';

    navLinks.forEach(link => {
        link.addEventListener('click', function (e) {
            e.preventDefault();
            const page = this.dataset.page;
            navLinks.forEach(l => l.classList.remove('active'));
            this.classList.add('active');
            navigateTo(page);
            sidebar.classList.remove('open');
            overlay.classList.remove('show');
        });
    });

    function navigateTo(page) {
        currentPage = page;
        const cfg = pages[page];
        if (!cfg) return;
        pageTitle.textContent = cfg.title;
        navLinks.forEach(function (l) { l.classList.remove('active'); });
        var targetLink = document.querySelector('.nav-link[data-page="' + page + '"]');
        if (targetLink) targetLink.classList.add('active');
        cfg.render();
    }
    window.navigateTo = navigateTo;

    let dashboardData = null;
    async function loadData() {
        try {
            const resp = await fetch('php/dashboard.php');
            const data = await resp.json();
            if (data.success) {
                dashboardData = data;
                const cfg = pages[currentPage];
                if (cfg) cfg.render();
            } else {
                mainContent.innerHTML = `<div class="error-state"><p>${data.message || 'Failed to load data.'}</p></div>`;
            }
        } catch (_) {
            mainContent.innerHTML = `<div class="error-state"><p>Connection error. Ensure XAMPP is running.</p></div>`;
        }
    }

    // ============================================================
    //  HOME
    // ============================================================
    function renderHome() {
        if (!dashboardData) {
            mainContent.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading data...</p></div>`;
            return;
        }
        const { courses, library, fees_by_source, totals } = dashboardData;

        let coursesHtml = '';
        if (courses && courses.length) {
            courses.forEach(c => {
                coursesHtml += `
                    <div class="stat-row">
                        <span class="stat-label">
                            <span class="course-badge" style="background:${getCourseColor(c.name)}">${c.code}</span>
                            ${c.name}
                        </span>
                        <span class="stat-value">${c.total_students} student${c.total_students != 1 ? 's' : ''}</span>
                    </div>
                `;
            });
        }

        let feesHtml = '';
        if (fees_by_source && fees_by_source.length) {
            fees_by_source.forEach(f => {
                feesHtml += `
                    <div class="stat-row">
                        <span class="stat-label">${f.source}</span>
                        <span class="stat-value">Rs ${parseFloat(f.total_collected).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                `;
            });
        }

        mainContent.innerHTML = `
            <div class="cards-grid">
                <div class="card card-courses" data-page="courses" style="cursor:pointer;">
                    <div class="card-header">
                        <div class="card-icon">
                            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>
                            </svg>
                        </div>
                        <h2>Courses</h2>
                        <span class="card-badge">${totals.total_courses} courses</span>
                    </div>
                    <div class="card-body">
                        <div class="stats-list">
                            ${coursesHtml || '<p class="empty">No courses found.</p>'}
                        </div>
                    </div>
                    <div class="card-footer">
                        <span>Total Students</span>
                        <strong>${totals.total_students}</strong>
                    </div>
                </div>

                <div class="card card-library" data-page="library" style="cursor:pointer;">
                    <div class="card-header">
                        <div class="card-icon">
                            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>
                            </svg>
                        </div>
                        <h2>Library</h2>
                    </div>
                    <div class="card-body center">
                        <div class="big-stat">${totals.library_members}</div>
                        <p>Total Members</p>
                    </div>
                    <div class="card-footer">
                        <span>Library Students</span>
                        <strong>${totals.lib_students_count || 0}</strong>
                    </div>
                </div>

                <div class="card card-fees" data-page="fees" style="cursor:pointer;">
                    <div class="card-header">
                        <div class="card-icon">
                            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2">
                                <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>
                            </svg>
                        </div>
                        <h2>Fees</h2>
                    </div>
                    <div class="card-body">
                        <div class="total-revenue">
                            <span class="revenue-label">Total Collected</span>
                            <span class="revenue-value">Rs ${parseFloat(totals.total_revenue).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div class="divider"></div>
                        <div class="stats-list">
                            ${feesHtml || '<p class="empty">No fees recorded.</p>'}
                        </div>
                    </div>
                    <div class="card-footer" style="justify-content:space-between;">
                        <span>Paid: <strong>${totals.paid_count || 0}</strong></span>
                        <span>Unpaid: <strong>${totals.unpaid_count || 0}</strong></span>
                    </div>
                </div>
            </div>
        `;

        document.querySelectorAll('.cards-grid .card[data-page]').forEach(function (el) {
            el.addEventListener('click', function () {
                navigateTo(this.dataset.page);
            });
        });
    }

    // ============================================================
    //  COURSES PAGE (Course Management)
    // ============================================================
    function renderCoursesPage() {
        mainContent.innerHTML = '<div id="coursesSubContent"></div>';
        renderCourseManagement();
    }

    let courseOptions = [];


    async function loadCourseOptions() {
        try {
            const resp = await fetch('php/courses.php');
            const data = await resp.json();
            if (data.success) courseOptions = data.courses || [];
        } catch (_) { courseOptions = []; }
    }


    // ============================================================
    //  COURSE MANAGEMENT
    // ============================================================
    let courseManagementData = [];

    async function renderCourseManagement() {
        const sub = document.getElementById('coursesSubContent');
        sub.innerHTML = `
            <div class="page-section">
                <div class="section-toolbar">
                    <h3>All Courses</h3>
                    <button class="btn btn-primary" id="addCourseBtn">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                        </svg>
                        Add Course
                    </button>
                </div>
                <div class="table-wrapper">
                    <table class="data-table">
                        <colgroup>
                            <col style="width:7%"><col style="width:22%"><col style="width:8%"><col style="width:12%"><col style="width:10%"><col style="width:10%"><col style="width:8%"><col style="width:8%"><col style="width:15%">
                        </colgroup>
                        <thead>
                            <tr>
                                <th>Code</th>
                                <th>Course Name</th>
                                <th>Duration</th>
                                <th>Timing</th>
                                <th>Fees (Rs)</th>
                                <th>Batch</th>
                                <th>Capacity</th>
                                <th>Enrolled</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody id="courseTableBody">
                            <tr><td colspan="9" class="empty-cell">Loading...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Add Course Modal -->
            <div class="modal-overlay" id="addCourseModal" style="display:none;">
                <div class="modal">
                    <div class="modal-header">
                        <h3>Add New Course</h3>
                        <button class="modal-close" onclick="document.getElementById('addCourseModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <form id="courseForm" class="modal-form">
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Course Name *</label>
                                    <input type="text" name="name" class="form-input" required>
                                </div>
                                <div class="form-group">
                                    <label>Course Code *</label>
                                    <input type="text" name="code" class="form-input" required placeholder="e.g., AI">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Duration</label>
                                    <input type="text" name="duration" class="form-input" placeholder="e.g., 6 months">
                                </div>
                                <div class="form-group">
                                    <label>Batch</label>
                                    <input type="text" name="batch" class="form-input" placeholder="e.g., Morning">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Timing Start</label>
                                    <input type="time" name="timing_start" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>Timing End</label>
                                    <input type="time" name="timing_end" class="form-input">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Fees (Rs)</label>
                                    <input type="number" name="fees" class="form-input" step="0.01" min="0">
                                </div>
                                <div class="form-group">
                                    <label>Students per Batch</label>
                                    <input type="number" name="students_per_batch" class="form-input" min="1" value="20">
                                </div>
                            </div>
                            <div class="form-group">
                                <label>Description</label>
                                <textarea name="description" class="form-input" rows="2"></textarea>
                            </div>
                        </form>
                        <div id="courseFormMsg" class="form-message" style="display:none;"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('addCourseModal').style.display='none'">Cancel</button>
                        <button class="btn btn-primary" id="saveCourseBtn">Save Course</button>
                    </div>
                </div>
            </div>

            <!-- Batches Manager Modal -->
            <div class="modal-overlay" id="courseBatchesModal" style="display:none;">
                <div class="modal modal-lg">
                    <div class="modal-header">
                        <h3 id="courseBatchesTitle">Course Batches</h3>
                        <button class="modal-close" onclick="document.getElementById('courseBatchesModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;margin-bottom:.75rem;flex-wrap:wrap;">
                            <p style="color:var(--gray-500);font-size:.9rem;flex:1;min-width:240px;">Batches group a course's students into <strong>Batch 1, Batch 2</strong>, etc. When a batch finishes, mark it <strong>Complete</strong> and all its active students are marked completed automatically.</p>
                            <button class="btn btn-sm btn-primary" id="addBatchBtn">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                Add Batch
                            </button>
                        </div>
                        <div class="table-wrapper">
                            <table class="data-table">
                                <thead>
                                    <tr>
                                        <th>Batch</th>
                                        <th>Dates</th>
                                        <th>Duration</th>
                                        <th>Timing</th>
                                        <th>Seats</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody id="batchTableBody">
                                    <tr><td colspan="7" class="empty-cell">Loading...</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('courseBatchesModal').style.display='none'">Close</button>
                    </div>
                </div>
            </div>

            <!-- Add/Edit Batch Modal -->
            <div class="modal-overlay" id="batchModal" style="display:none;">
                <div class="modal">
                    <div class="modal-header">
                        <h3 id="batchModalTitle">Add Batch</h3>
                        <button class="modal-close" onclick="document.getElementById('batchModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <form id="batchForm" class="modal-form">
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Batch Name *</label>
                                    <input type="text" id="batchName" class="form-input" placeholder="e.g., Batch 1 / Morning">
                                </div>
                                <div class="form-group">
                                    <label>Status</label>
                                    <select id="batchStatus" class="form-input">
                                        <option value="upcoming">Upcoming</option>
                                        <option value="active" selected>Active</option>
                                        <option value="completed">Completed</option>
                                    </select>
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Start Date</label>
                                    <input type="date" id="batchStartDate" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>End Date</label>
                                    <input type="date" id="batchEndDate" class="form-input">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Duration</label>
                                    <input type="text" id="batchDuration" class="form-input" placeholder="e.g., 2 months">
                                </div>
                                <div class="form-group">
                                    <label>Students per Batch</label>
                                    <input type="number" id="batchCapacity" class="form-input" min="1" value="20">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Timing Start</label>
                                    <input type="time" id="batchTimingStart" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>Timing End</label>
                                    <input type="time" id="batchTimingEnd" class="form-input">
                                </div>
                            </div>
                        </form>
                        <div id="batchFormMsg" class="form-message" style="display:none;"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('batchModal').style.display='none'">Cancel</button>
                        <button class="btn btn-primary" id="saveBatchBtn">Save Batch</button>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('addCourseBtn').addEventListener('click', () => {
            document.getElementById('addCourseModal').style.display = 'flex';
            document.getElementById('courseForm').reset();
            document.getElementById('courseFormMsg').style.display = 'none';
        });
        document.getElementById('saveCourseBtn').addEventListener('click', saveCourse);
        document.getElementById('addBatchBtn').addEventListener('click', openAddBatch);
        document.getElementById('saveBatchBtn').addEventListener('click', saveBatch);

        await loadCourseManagementData();
        await loadAllBatches();
    }

    async function loadCourseManagementData() {
        const tbody = document.getElementById('courseTableBody');
        if (!tbody) return;
        try {
            const resp = await fetch('php/courses.php');
            const data = await resp.json();
            if (data.success) {
                courseManagementData = data.courses || [];
                renderCourseTable();
            } else {
                tbody.innerHTML = '<tr><td colspan="9" class="empty-cell">Failed to load.</td></tr>';
            }
        } catch (_) {
            tbody.innerHTML = '<tr><td colspan="9" class="empty-cell">Error loading courses.</td></tr>';
        }
    }

    function renderCourseTable() {
        const tbody = document.getElementById('courseTableBody');
        if (!tbody) return;
        if (!courseManagementData.length) {
            tbody.innerHTML = '<tr><td colspan="9" class="empty-cell">No courses yet. Add one!</td></tr>';
            return;
        }
        tbody.innerHTML = courseManagementData.map((c, i) => `
            <tr>
                <td><span class="course-badge" style="background:${getCourseColor(c.name)}">${c.code}</span></td>
                <td><strong>${escHtml(c.name)}</strong></td>
                <td>${c.duration || '-'}</td>
                <td>${c.timing_start || '?'} - ${c.timing_end || '?'}</td>
                <td>Rs ${parseFloat(c.fees || 0).toFixed(2)}</td>
                <td>${c.batch || '-'}</td>
                <td>${c.students_per_batch || '-'}</td>
                <td>${c.enrolled_students || 0}</td>
                <td>
                    <button class="btn btn-secondary btn-sm" onclick="openCourseBatches(${i})" title="Manage batches">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>
                        </svg>
                        Batches
                    </button>
                    <button class="btn btn-danger btn-sm" onclick="deleteCourse(${c.id})" title="Delete">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                        </svg>
                    </button>
                </td>
            </tr>
        `).join('');
    }

    window.deleteCourse = async function (id) {
        if (!confirm('Delete this course? Students enrolled will also be removed.')) return;
        try {
            const resp = await fetch('php/courses.php?id=' + id, { method: 'DELETE' });
            const data = await resp.json();
            if (data.success) {
                showToast('Course deleted.');
                await loadCourseManagementData();
                await loadCourseOptions(); // refresh cache
            } else {
                showToast('Failed: ' + (data.message || ''), 'error');
            }
        } catch (_) {
            showToast('Error deleting course.', 'error');
        }
    };

    // ============================================================
    //  COURSE BATCHES
    // ============================================================
    let batchesCache = [];
    let currentBatchCourse = null;

    async function loadAllBatches() {
        try {
            const r = await fetch('php/batches.php');
            const d = await r.json();
            if (d.success) batchesCache = d.batches || [];
            else batchesCache = [];
        } catch (_) {
            batchesCache = [];
        }
        populateBatchFilters();
        return batchesCache;
    }

    function populateBatchFilters() {
        var cand = document.getElementById('candidateBatchFilter');
        var manual = document.getElementById('manualBatchSelect');
        if (!cand && !manual) return;
        var opts = '';
        batchesCache.forEach(function (b) {
            opts += '<option value="' + b.id + '">' + escHtml(b.batch_name) + ' (' + escHtml(b.course_code) + ')</option>';
        });
        if (cand) {
            var v = cand.value;
            cand.innerHTML = '<option value="">All Batches</option>' + opts;
            cand.value = v;
        }
        if (manual) {
            var mv = manual.value;
            manual.innerHTML = '<option value="">No Batch / General</option>' + opts;
            manual.value = mv;
        }
    }

    async function openCourseBatches(idx) {
        var c = courseManagementData[idx];
        if (!c) return;
        currentBatchCourse = c;
        document.getElementById('courseBatchesTitle').textContent = c.name + ' (' + c.code + ') — Batches';
        document.getElementById('courseBatchesModal').style.display = 'flex';
        await loadAllBatches();
        renderBatchesTable();
    }

    window.openCourseBatches = openCourseBatches;

    function renderBatchesTable() {
        var tbody = document.getElementById('batchTableBody');
        if (!tbody) return;
        if (!currentBatchCourse) return;
        var list = batchesCache.filter(function (b) { return b.course_id == currentBatchCourse.id; });
        if (!list.length) {
            tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">No batches yet. Click "Add Batch" to create Batch 1.</td></tr>';
            return;
        }
        tbody.innerHTML = list.map(function (b) {
            var cap = parseInt(b.students_per_batch || 20);
            var enrolled = parseInt(b.enrolled || 0);
            var pct = Math.min(100, Math.round((enrolled / cap) * 100));
            var sc = b.status === 'completed' ? '#3b82f6' : b.status === 'upcoming' ? '#f59e0b' : '#10b981';
            var capTxt = enrolled + '/' + cap + (enrolled >= cap ? ' (Full)' : '');
            return '<tr>' +
                '<td><strong>' + escHtml(b.batch_name) + '</strong></td>' +
                '<td>' + (b.start_date || '-') + ' &rarr; ' + (b.end_date || '-') + '</td>' +
                '<td>' + escHtml(b.duration || '-') + '</td>' +
                '<td>' + (b.timing_start || '?') + ' - ' + (b.timing_end || '?') + '</td>' +
                '<td>' + capTxt +
                    '<div style="background:#e5e7eb;border-radius:4px;height:6px;margin-top:3px;"><div style="width:' + pct + '%;background:' + sc + ';height:6px;border-radius:4px;"></div></div>' +
                '</td>' +
                '<td><span class="course-badge" style="background:' + sc + '">' + escHtml(b.status) + '</span></td>' +
                '<td>' +
                    (b.status !== 'completed'
                        ? '<button class="btn-action btn-action-warning" title="Mark Batch Completed" onclick="completeBatch(' + b.id + ')"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg></button>'
                        : '') +
                    '<button class="btn-action btn-action-primary" title="Edit" onclick="editBatch(' + b.id + ')"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>' +
                    '<button class="btn-action btn-action-danger" title="Delete" onclick="deleteBatch(' + b.id + ')"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg></button>' +
                '</td>' +
            '</tr>';
        }).join('');
    }

    window.openAddBatch = function () {
        if (!currentBatchCourse) return;
        document.getElementById('batchModalTitle').textContent = 'Add Batch — ' + currentBatchCourse.name;
        document.getElementById('saveBatchBtn').dataset.batchId = '';
        document.getElementById('batchForm').reset();
        document.getElementById('batchStatus').value = 'active';
        document.getElementById('batchCapacity').value = currentBatchCourse.students_per_batch || 20;
        document.getElementById('batchFormMsg').style.display = 'none';
        document.getElementById('batchModal').style.display = 'flex';
    };

    window.editBatch = function (id) {
        var b = batchesCache.find(function (x) { return x.id == id; });
        if (!b) return;
        document.getElementById('batchModalTitle').textContent = 'Edit Batch';
        document.getElementById('saveBatchBtn').dataset.batchId = id;
        document.getElementById('batchName').value = b.batch_name || '';
        document.getElementById('batchStatus').value = b.status || 'active';
        document.getElementById('batchStartDate').value = b.start_date || '';
        document.getElementById('batchEndDate').value = b.end_date || '';
        document.getElementById('batchDuration').value = b.duration || '';
        document.getElementById('batchCapacity').value = b.students_per_batch || 20;
        document.getElementById('batchTimingStart').value = b.timing_start || '';
        document.getElementById('batchTimingEnd').value = b.timing_end || '';
        document.getElementById('batchFormMsg').style.display = 'none';
        document.getElementById('batchModal').style.display = 'flex';
    };

    window.saveBatch = async function () {
        var id = document.getElementById('saveBatchBtn').dataset.batchId;
        var name = document.getElementById('batchName').value.trim();
        if (!name) {
            document.getElementById('batchFormMsg').textContent = 'Batch name is required.';
            document.getElementById('batchFormMsg').style.color = 'var(--danger)';
            document.getElementById('batchFormMsg').style.display = 'block';
            return;
        }
        var payload = {
            id: id ? parseInt(id) : 0,
            course_id: currentBatchCourse ? currentBatchCourse.id : null,
            batch_name: name,
            status: document.getElementById('batchStatus').value,
            start_date: document.getElementById('batchStartDate').value,
            end_date: document.getElementById('batchEndDate').value,
            duration: document.getElementById('batchDuration').value,
            timing_start: document.getElementById('batchTimingStart').value,
            timing_end: document.getElementById('batchTimingEnd').value,
            students_per_batch: parseInt(document.getElementById('batchCapacity').value) || 20
        };
        try {
            var resp = await fetch('php/batches.php' + (id ? '?id=' + id : ''), {
                method: id ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            var data = await resp.json();
            if (data.success) {
                document.getElementById('batchModal').style.display = 'none';
                showToast(data.message);
                await loadAllBatches();
                renderBatchesTable();
            } else {
                document.getElementById('batchFormMsg').textContent = data.message || 'Failed.';
                document.getElementById('batchFormMsg').style.color = 'var(--danger)';
                document.getElementById('batchFormMsg').style.display = 'block';
            }
        } catch (_) {
            document.getElementById('batchFormMsg').textContent = 'Connection error.';
            document.getElementById('batchFormMsg').style.color = 'var(--danger)';
            document.getElementById('batchFormMsg').style.display = 'block';
        }
    };

    window.completeBatch = async function (id) {
        if (!confirm('Mark this batch as Completed?\nAll active students in this batch will be marked Completed automatically.')) return;
        try {
            var resp = await fetch('php/batches.php?action=complete&id=' + id, { method: 'POST' });
            var data = await resp.json();
            if (data.success) {
                showToast(data.message);
                await loadAllBatches();
                renderBatchesTable();
            } else {
                showToast('Failed: ' + (data.message || ''), 'error');
            }
        } catch (_) {
            showToast('Error completing batch.', 'error');
        }
    };

    window.deleteBatch = async function (id) {
        if (!confirm('Delete this batch? Its students will become Unassigned (they are NOT deleted).')) return;
        try {
            var resp = await fetch('php/batches.php?id=' + id, { method: 'DELETE' });
            var data = await resp.json();
            if (data.success) {
                showToast(data.message);
                await loadAllBatches();
                renderBatchesTable();
            } else {
                showToast('Failed: ' + (data.message || ''), 'error');
            }
        } catch (_) {
            showToast('Error deleting batch.', 'error');
        }
    };

    async function saveCourse() {
        const form = document.getElementById('courseForm');
        const fd = new FormData(form);
        const data = {};
        fd.forEach((v, k) => { data[k] = v; });

        if (!data.name || !data.code) {
            showCourseMsg('Course name and code are required.', 'error');
            return;
        }

        try {
            const resp = await fetch('php/courses.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            const result = await resp.json();
            if (result.success) {
                document.getElementById('addCourseModal').style.display = 'none';
                showToast('Course added!');
                await loadCourseManagementData();
                await loadCourseOptions();
            } else {
                showCourseMsg(result.message || 'Failed.', 'error');
            }
        } catch (_) {
            showCourseMsg('Connection error.', 'error');
        }
    }

    function showCourseMsg(msg, type) {
        const el = document.getElementById('courseFormMsg');
        if (!el) return;
        el.textContent = msg;
        el.style.display = 'block';
        el.style.color = type === 'error' ? 'var(--danger)' : 'var(--success)';
    }

    // ============================================================
    //  DEGREE PROGRAMS
    // ============================================================
    let degreePrograms = [];
    let degreeStudents = [];
    let _editingDegreeProgramId = null;

    window.calcDegreeFeeTotal = function () {
        var total = 0;
        document.querySelectorAll('.deg-fee-comp-input').forEach(function (inp) {
            var val = parseFloat(inp.value) || 0;
            if (inp.dataset.compName === 'Discount/Scholarship') { total -= val; }
            else { total += val; }
        });
        document.getElementById('degreeFeeTotal').textContent = 'Rs ' + total.toFixed(2);
        document.getElementById('degreeFeesInput').value = total;
    };

    window.toggleDegreeFeeStructure = function () {
        var type = document.querySelector('input[name="deg_fee_structure_type"]:checked');
        var isInstallment = type && type.value === 'installment';
        document.getElementById('degInstallmentSection').style.display = isInstallment ? 'block' : 'none';
        document.getElementById('degBasicFeeNote').style.display = isInstallment ? 'none' : 'block';
    };

    window.generateDegreeInstallmentRows = function () {
        var count = parseInt(document.getElementById('degInstallmentCount').value) || 0;
        var container = document.getElementById('degInstallmentRows');
        container.innerHTML = '';
        for (var i = 1; i <= count; i++) {
            var row = document.createElement('div');
            row.className = 'form-row';
            row.style.marginTop = '4px';
            row.innerHTML = '<div class="form-group"><label>Installment #' + i + ' Amount (Rs)</label><input type="number" class="form-input deg-installment-amount" step="0.01" min="0" data-number="' + i + '" placeholder="Amount"></div><div class="form-group"><label>Due Date</label><input type="date" class="form-input deg-installment-date" data-number="' + i + '"></div>';
            container.appendChild(row);
        }
    };

    function openDegreeProgramModal(programId) {
        var modal = document.getElementById('degreeProgramModal');
        var form = document.getElementById('degreeProgramForm');
        var title = document.getElementById('degreeProgramModalTitle');

        form.reset();
        _editingDegreeProgramId = null;
        document.getElementById('degreeProgramFormMsg').style.display = 'none';
        document.querySelectorAll('.deg-fee-comp-input').forEach(function (inp) { inp.value = ''; });
        document.getElementById('degInstallmentRows').innerHTML = '';
        document.getElementById('degInstallmentCount').value = '';
        document.getElementById('degreeFeeTotal').textContent = 'Rs 0.00';
        document.getElementById('degreeFeesInput').value = '0';
        document.querySelector('input[name="deg_fee_structure_type"][value="basic"]').checked = true;
        if (window.toggleDegreeFeeStructure) window.toggleDegreeFeeStructure();
        if (window.calcDegreeFeeTotal) window.calcDegreeFeeTotal();

        if (programId) {
            title.textContent = 'Edit Degree Program';
            document.getElementById('saveDegreeProgramBtn').textContent = 'Update';
            fetch('php/degree_programs.php?id=' + programId)
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    if (!data.success || !data.program) { showToast('Failed to load.', 'error'); return; }
                    var p = data.program;
                    _editingDegreeProgramId = p.id;
                    form.querySelector('[name="name"]').value = p.name || '';
                    form.querySelector('[name="code"]').value = p.code || '';
                    form.querySelector('[name="duration"]').value = p.duration || '';
                    form.querySelector('[name="description"]').value = p.description || '';

                    var sRadios = document.querySelectorAll('input[name="deg_status"]');
                    sRadios.forEach(function (r) { r.checked = r.value === (p.status || 'active'); });

                    var ftRadios = document.querySelectorAll('input[name="deg_fee_structure_type"]');
                    ftRadios.forEach(function (r) { r.checked = r.value === (p.fee_structure_type || 'basic'); });
                    if (window.toggleDegreeFeeStructure) window.toggleDegreeFeeStructure();

                    if (p.fee_components) {
                        p.fee_components.forEach(function (comp) {
                            var inp = document.querySelector('.deg-fee-comp-input[data-comp-name="' + comp.component_name + '"]');
                            if (inp) inp.value = comp.amount;
                        });
                    }
                    if (window.calcDegreeFeeTotal) window.calcDegreeFeeTotal();

                    if (p.installments && p.installments.length) {
                        document.getElementById('degInstallmentCount').value = p.installments.length;
                        if (window.generateDegreeInstallmentRows) window.generateDegreeInstallmentRows();
                        p.installments.forEach(function (inst) {
                            var amtInp = document.querySelector('.deg-installment-amount[data-number="' + inst.installment_number + '"]');
                            var dateInp = document.querySelector('.deg-installment-date[data-number="' + inst.installment_number + '"]');
                            if (amtInp) amtInp.value = inst.amount;
                            if (dateInp) dateInp.value = inst.due_date || '';
                        });
                    }
                    modal.style.display = 'flex';
                })
                .catch(function () { showToast('Error loading program.', 'error'); });
        } else {
            title.textContent = 'Add Degree Program';
            document.getElementById('saveDegreeProgramBtn').textContent = 'Save';
            modal.style.display = 'flex';
        }
    }

    function renderDegrees() {
        mainContent.innerHTML = `
            <div class="page-section">
                <div class="section-toolbar">
                    <h3>Degree Programs</h3>
                    <button class="btn btn-success" id="addDegreeProgramBtn">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                        Add Program
                    </button>
                </div>
                <div class="table-wrapper">
                    <table class="data-table">
                        <colgroup>
                            <col style="width:4%"><col style="width:22%"><col style="width:7%"><col style="width:10%"><col style="width:12%"><col style="width:8%"><col style="width:9%"><col style="width:28%">
                        </colgroup>
                        <thead><tr>
                            <th>#</th><th>Program Name</th><th>Code</th><th>Duration</th><th>Fee (Rs)</th><th>Students</th><th>Status</th><th>Action</th>
                        </tr></thead>
                        <tbody id="degreeProgramTableBody"><tr><td colspan="8" class="empty-cell">Loading...</td></tr></tbody>
                    </table>
                </div>
            </div>

            <div class="page-section" id="degreeStudentsSection" style="display:none;">
                <div class="section-toolbar">
                    <h3 id="degreeStudentsTitle">Students</h3>
                    <div class="btn-group">
                        <button class="btn btn-primary" id="addDegreeStudentBtn">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Add Student
                        </button>
                        <button class="btn btn-secondary" id="backToDegreeProgramsBtn">Back to Programs</button>
                    </div>
                </div>
                <div class="filter-bar">
                    <div class="search-wrapper">
                        <svg class="search-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                        <input type="text" id="degreeStudentSearch" class="filter-input" placeholder="Search by name, father name, or phone...">
                    </div>
                </div>
                <div class="table-wrapper">
                    <table class="data-table">
                        <colgroup>
                            <col style="width:2%"><col style="width:13%"><col style="width:10%"><col style="width:6%"><col style="width:2%"><col style="width:6%"><col style="width:6%"><col style="width:7%"><col style="width:9%"><col style="width:4%"><col style="width:4%"><col style="width:4%"><col style="width:4%"><col style="width:5%"><col style="width:5%"><col style="width:6%">
                        </colgroup>
                        <thead><tr>
                            <th>#</th><th>Student Name</th><th>Father Name</th><th>Education</th><th>Age</th><th>WhatsApp</th><th>Parent WApp</th><th>Address</th><th>Program</th><th>Duration</th><th>Adm. Fee</th><th>Waiver</th><th>Base Fee</th><th>Enroll Date</th><th>Comp. Date</th><th>Action</th>
                        </tr></thead>
                        <tbody id="degreeStudentTableBody"><tr><td colspan="16" class="empty-cell">Loading...</td></tr></tbody>
                    </table>
                </div>
            </div>

            <!-- Program Modal (Add/Edit) -->
            <div class="modal-overlay" id="degreeProgramModal" style="display:none;">
                <div class="modal modal-lg">
                    <div class="modal-header">
                        <h3 id="degreeProgramModalTitle">Add Degree Program</h3>
                        <button class="modal-close" onclick="document.getElementById('degreeProgramModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <form id="degreeProgramForm" class="modal-form">
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Program Name *</label>
                                    <input type="text" name="name" class="form-input" required>
                                </div>
                                <div class="form-group">
                                    <label>Code *</label>
                                    <input type="text" name="code" class="form-input" required>
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Duration</label>
                                    <input type="text" name="duration" class="form-input" placeholder="e.g. 4 Years">
                                </div>
                                <div class="form-group">
                                    <label>Program Status</label>
                                    <div style="display:flex;gap:1rem;padding-top:6px;">
                                        <label><input type="radio" name="deg_status" value="active" checked> Active</label>
                                        <label><input type="radio" name="deg_status" value="inactive"> Inactive</label>
                                    </div>
                                </div>
                            </div>
                            <div class="form-group">
                                <label>Description</label>
                                <textarea name="description" class="form-input" rows="2"></textarea>
                            </div>

                            <hr style="margin:1rem 0;border:none;border-top:1px solid var(--gray-300);">

                            <div class="form-group">
                                <label style="font-weight:700;color:var(--primary);">Fee Structure Type</label>
                                <div style="display:flex;gap:2rem;padding-top:6px;" onchange="toggleDegreeFeeStructure()">
                                    <label><input type="radio" name="deg_fee_structure_type" value="basic" checked> Basic (Single Total Fee)</label>
                                    <label><input type="radio" name="deg_fee_structure_type" value="installment"> Installment-Based</label>
                                </div>
                            </div>

                            <hr style="margin:1rem 0;border:none;border-top:1px solid var(--gray-300);">

                            <div class="form-group">
                                <label style="font-weight:700;color:var(--primary);">Fee Components</label>
                                <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem;margin-top:.5rem;">
                                    <div class="form-group"><label>Admission Fee (Rs)</label><input type="number" class="form-input deg-fee-comp-input" data-comp-name="Admission Fee" step="0.01" min="0" oninput="calcDegreeFeeTotal()"></div>
                                    <div class="form-group"><label>Registration Fee (Rs)</label><input type="number" class="form-input deg-fee-comp-input" data-comp-name="Registration Fee" step="0.01" min="0" oninput="calcDegreeFeeTotal()"></div>
                                    <div class="form-group"><label>Tuition Fee (Rs)</label><input type="number" class="form-input deg-fee-comp-input" data-comp-name="Tuition Fee" step="0.01" min="0" oninput="calcDegreeFeeTotal()"></div>
                                    <div class="form-group"><label>Examination Fee (Rs)</label><input type="number" class="form-input deg-fee-comp-input" data-comp-name="Examination Fee" step="0.01" min="0" oninput="calcDegreeFeeTotal()"></div>
                                    <div class="form-group"><label>Laboratory Fee (Rs)</label><input type="number" class="form-input deg-fee-comp-input" data-comp-name="Laboratory Fee" step="0.01" min="0" oninput="calcDegreeFeeTotal()"></div>
                                    <div class="form-group"><label>Library Fee (Rs)</label><input type="number" class="form-input deg-fee-comp-input" data-comp-name="Library Fee" step="0.01" min="0" oninput="calcDegreeFeeTotal()"></div>
                                    <div class="form-group"><label>Internet/WiFi Fee (Rs)</label><input type="number" class="form-input deg-fee-comp-input" data-comp-name="Internet/WiFi Fee" step="0.01" min="0" oninput="calcDegreeFeeTotal()"></div>
                                    <div class="form-group"><label>Student Activity Fee (Rs)</label><input type="number" class="form-input deg-fee-comp-input" data-comp-name="Student Activity Fee" step="0.01" min="0" oninput="calcDegreeFeeTotal()"></div>
                                    <div class="form-group"><label>Other Charges (Rs)</label><input type="number" class="form-input deg-fee-comp-input" data-comp-name="Other Charges" step="0.01" min="0" oninput="calcDegreeFeeTotal()"></div>
                                    <div class="form-group"><label>Discount/Scholarship (Rs)</label><input type="number" class="form-input deg-fee-comp-input" data-comp-name="Discount/Scholarship" step="0.01" min="0" oninput="calcDegreeFeeTotal()"></div>
                                </div>
                                <div style="margin-top:.75rem;padding:.5rem;background:var(--gray-100);border-radius:6px;text-align:right;font-size:1.1rem;">
                                    <strong>Total Program Fee: <span id="degreeFeeTotal" style="color:var(--primary);">Rs 0.00</span></strong>
                                </div>
                                <input type="hidden" id="degreeFeesInput" name="fees" value="0">
                                <p id="degBasicFeeNote" style="margin-top:.5rem;font-size:.85rem;color:var(--gray-500);">
                                    <em>Total fee = sum of all components. For Installment structure, total will be divided across installments.</em>
                                </p>
                            </div>

                            <div id="degInstallmentSection" style="display:none;">
                                <hr style="margin:1rem 0;border:none;border-top:1px solid var(--gray-300);">
                                <div class="form-group">
                                    <label style="font-weight:700;color:var(--primary);">Installment Configuration</label>
                                </div>
                                <div class="form-row">
                                    <div class="form-group">
                                        <label>Number of Installments</label>
                                        <input type="number" id="degInstallmentCount" class="form-input" min="1" value="0" onchange="generateDegreeInstallmentRows()" placeholder="e.g. 6">
                                    </div>
                                </div>
                                <div id="degInstallmentRows"></div>
                            </div>
                        </form>
                        <div id="degreeProgramFormMsg" class="form-message" style="display:none;"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('degreeProgramModal').style.display='none'">Cancel</button>
                        <button class="btn btn-primary" id="saveDegreeProgramBtn">Save</button>
                    </div>
                </div>
            </div>

            <!-- Add Student Modal -->
            <div class="modal-overlay" id="degreeStudentModal" style="display:none;">
                <div class="modal modal-lg">
                    <div class="modal-header">
                        <h3>Add Degree Student</h3>
                        <button class="modal-close" onclick="document.getElementById('degreeStudentModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <form id="degreeStudentForm" class="modal-form">
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Student Name *</label>
                                    <input type="text" name="student_name" class="form-input" required>
                                </div>
                                <div class="form-group">
                                    <label>Father Name</label>
                                    <input type="text" name="father_name" class="form-input">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Education</label>
                                    <input type="text" name="current_education" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>Age</label>
                                    <input type="number" name="age" class="form-input" min="1">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>WhatsApp Number</label>
                                    <input type="text" name="whatsapp_number" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>Parents WhatsApp</label>
                                    <input type="text" name="parents_whatsapp_number" class="form-input">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Address</label>
                                    <input type="text" name="address" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>Duration</label>
                                    <input type="text" name="duration" class="form-input" placeholder="Auto from program">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Admission Fee (Rs)</label>
                                    <input type="number" name="admission_fee" class="form-input" step="0.01" min="0">
                                </div>
                                <div class="form-group">
                                    <label>Waiver (Rs)</label>
                                    <input type="number" name="admission_waiver" class="form-input" step="0.01" min="0">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Monthly Fee (Rs)</label>
                                    <input type="number" name="base_fee" class="form-input" step="0.01" min="0" placeholder="Auto from program">
                                </div>
                                <div class="form-group">
                                    <label>Enroll Date</label>
                                    <input type="date" name="enroll_date" class="form-input">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Completion Date</label>
                                    <input type="date" name="completion_date" class="form-input">
                                </div>
                            </div>
                        </form>
                        <div id="degreeStudentFormMsg" class="form-message" style="display:none;"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('degreeStudentModal').style.display='none'">Cancel</button>
                        <button class="btn btn-primary" id="saveDegreeStudentBtn">Save</button>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('addDegreeProgramBtn').addEventListener('click', function () { openDegreeProgramModal(null); });
        document.getElementById('saveDegreeProgramBtn').addEventListener('click', saveDegreeProgram);
        document.getElementById('backToDegreeProgramsBtn').addEventListener('click', function () {
            document.getElementById('degreeStudentsSection').style.display = 'none';
            document.getElementById('degreeProgramTableBody').closest('.page-section').style.display = '';
        });
        document.getElementById('addDegreeStudentBtn').addEventListener('click', function () {
            document.getElementById('degreeStudentForm').reset();
            document.getElementById('degreeStudentFormMsg').style.display = 'none';
            document.getElementById('degreeStudentModal').style.display = 'flex';
        });
        document.getElementById('saveDegreeStudentBtn').addEventListener('click', saveDegreeStudent);
        document.getElementById('degreeStudentSearch').addEventListener('input', filterDegreeStudentTable);

        loadDegreePrograms();
    }

    async function loadDegreePrograms() {
        try {
            const resp = await fetch('php/degree_programs.php');
            const data = await resp.json();
            if (data.success) {
                degreePrograms = data.programs || [];
                renderDegreeProgramTable();
                populateDegreeFeeFilter();
            }
        } catch (_) {}
    }

    function renderDegreeProgramTable() {
        const tbody = document.getElementById('degreeProgramTableBody');
        if (!tbody) return;
        if (!degreePrograms.length) {
            tbody.innerHTML = '<tr><td colspan="8" class="empty-cell">No programs yet. Add one!</td></tr>';
            return;
        }
        tbody.innerHTML = degreePrograms.map(function (p, i) {
            var isActive = p.status !== 'inactive';
            return '<tr>' +
                '<td>' + (i + 1) + '</td>' +
                '<td><strong>' + escHtml(p.name) + '</strong></td>' +
                '<td>' + escHtml(p.code) + '</td>' +
                '<td>' + (escHtml(p.duration) || '-') + '</td>' +
                '<td>Rs ' + parseFloat(p.fees || 0).toFixed(2) + '</td>' +
                '<td>' + (p.enrolled_students || 0) + '</td>' +
                '<td><span class="status-badge" style="background:' + (isActive ? '#d1fae5' : '#e5e7eb') + ';color:' + (isActive ? '#065f46' : '#6b7280') + '">' + (isActive ? 'Active' : 'Inactive') + '</span></td>' +
                '<td style="display:flex;gap:4px;">' +
                    '<button class="btn-action btn-action-primary" onclick="openDegreeProgramModal(' + p.id + ')" title="Edit"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>' +
                    '<button class="btn btn-sm btn-primary" onclick="viewDegreeStudents(' + p.id + ',\'' + escHtml(p.name) + '\')">Students</button>' +
                    '<button class="btn-action btn-action-danger" onclick="deleteDegreeProgram(' + p.id + ')" title="Delete"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg></button>' +
                '</td>' +
            '</tr>';
        }).join('');
    }

    window.openDegreeProgramModal = openDegreeProgramModal;

    window.viewDegreeStudents = function (id, name) {
        _currentDegreeProgramId = id;
        document.getElementById('degreeStudentsTitle').textContent = 'Students — ' + name;
        document.getElementById('degreeStudentsSection').style.display = '';
        document.getElementById('degreeProgramTableBody').closest('.page-section').style.display = 'none';
        loadDegreeStudents(id);
    };

    window.deleteDegreeProgram = async function (id) {
        if (!confirm('Delete this program and all its students?')) return;
        try {
            const resp = await fetch('php/degree_programs.php?id=' + id, { method: 'DELETE' });
            const data = await resp.json();
            if (data.success) {
                loadDegreePrograms();
                populateDegreeFeeFilter();
            } else {
                alert(data.message || 'Delete failed.');
            }
        } catch (_) { alert('Error.'); }
    };

    async function saveDegreeProgram() {
        const form = document.getElementById('degreeProgramForm');
        var data = {};
        new FormData(form).forEach(function (v, k) { data[k] = v; });
        const msgEl = document.getElementById('degreeProgramFormMsg');

        data.status = document.querySelector('input[name="deg_status"]:checked')?.value || 'active';
        var feeType = document.querySelector('input[name="deg_fee_structure_type"]:checked');
        data.fee_structure_type = feeType ? feeType.value : 'basic';

        // Collect fee components
        data.fee_components = [];
        document.querySelectorAll('.deg-fee-comp-input').forEach(function (inp) {
            var val = parseFloat(inp.value) || 0;
            if (val > 0) data.fee_components.push({ name: inp.dataset.compName, amount: val });
        });

        // Collect installments
        data.installments = [];
        if (data.fee_structure_type === 'installment') {
            document.querySelectorAll('.deg-installment-amount').forEach(function (inp) {
                var num = parseInt(inp.dataset.number);
                var amt = parseFloat(inp.value) || 0;
                var dateInp = document.querySelector('.deg-installment-date[data-number="' + num + '"]');
                if (amt > 0) data.installments.push({ number: num, amount: amt, due_date: dateInp ? dateInp.value : null });
            });
        }

        var isEdit = !!_editingDegreeProgramId;
        var url = 'php/degree_programs.php';
        var method = 'POST';
        if (isEdit) { data.id = _editingDegreeProgramId; method = 'PUT'; }

        try {
            const resp = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            const result = await resp.json();
            if (result.success) {
                msgEl.style.color = 'var(--success)';
                msgEl.textContent = isEdit ? 'Program updated!' : 'Program added!';
                msgEl.style.display = 'block';
                form.reset();
                _editingDegreeProgramId = null;
                loadDegreePrograms();
                populateDegreeFeeFilter();
                setTimeout(function () { document.getElementById('degreeProgramModal').style.display = 'none'; }, 800);
            } else {
                msgEl.style.color = 'var(--danger)';
                msgEl.textContent = result.message || 'Error.';
                msgEl.style.display = 'block';
            }
        } catch (_) {
            msgEl.style.color = 'var(--danger)';
            msgEl.textContent = 'Network error.';
            msgEl.style.display = 'block';
        }
    }

    let _currentDegreeProgramId = null;

    async function loadDegreeStudents(programId) {
        try {
            const resp = await fetch('php/degree_students.php?degree_program_id=' + programId);
            const data = await resp.json();
            if (data.success) {
                degreeStudents = data.students || [];
                renderDegreeStudentTable();
            }
        } catch (_) {}
    }

    function filterDegreeStudentTable() {
        const search = (document.getElementById('degreeStudentSearch')?.value || '').toLowerCase();
        const filtered = degreeStudents.filter(function (s) {
            return s.student_name.toLowerCase().includes(search) ||
                (s.father_name || '').toLowerCase().includes(search) ||
                (s.whatsapp_number || '').includes(search);
        });
        renderDegreeStudentTable(filtered);
    }

    function renderDegreeStudentTable(filtered) {
        const tbody = document.getElementById('degreeStudentTableBody');
        if (!tbody) return;
        const list = filtered || degreeStudents;
        if (!list.length) {
            tbody.innerHTML = '<tr><td colspan="16" class="empty-cell">No students found.</td></tr>';
            return;
        }
        tbody.innerHTML = list.map(function (s, i) {
            return '<tr>' +
                '<td>' + (i + 1) + '</td>' +
                '<td><strong>' + escHtml(s.student_name) + '</strong></td>' +
                '<td>' + (escHtml(s.father_name) || '-') + '</td>' +
                '<td>' + (escHtml(s.current_education) || '-') + '</td>' +
                '<td>' + (s.age || '-') + '</td>' +
                '<td>' + (escHtml(s.whatsapp_number) || '-') + '</td>' +
                '<td>' + (escHtml(s.parents_whatsapp_number) || '-') + '</td>' +
                '<td title="' + escHtml(s.address) + '">' + ((s.address || '').substring(0, 25) + ((s.address || '').length > 25 ? '...' : '')) + '</td>' +
                '<td><span class="course-badge" style="background:#0049AF">DEG</span> ' + escHtml(s.program_name) + '</td>' +
                '<td>' + (escHtml(s.duration) || '-') + '</td>' +
                '<td>Rs ' + parseFloat(s.admission_fee || 0).toFixed(2) + '</td>' +
                '<td>Rs ' + parseFloat(s.admission_waiver || 0).toFixed(2) + '</td>' +
                '<td>Rs ' + parseFloat(s.base_fee || s.fees || 0).toFixed(2) + '</td>' +
                '<td>' + (s.enroll_date || '-') + '</td>' +
                '<td>' + (s.completion_date || '-') + '</td>' +
                '<td><button class="btn btn-danger btn-sm" onclick="deleteDegreeStudent(' + s.id + ')" title="Delete"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg></button></td>' +
            '</tr>';
        }).join('');
    }

    async function saveDegreeStudent() {
        const form = document.getElementById('degreeStudentForm');
        const data = Object.fromEntries(new FormData(form));
        data.degree_program_id = _currentDegreeProgramId;
        const msgEl = document.getElementById('degreeStudentFormMsg');
        try {
            const resp = await fetch('php/degree_students.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            const result = await resp.json();
            if (result.success) {
                msgEl.style.color = 'var(--success)';
                msgEl.textContent = 'Student added!';
                msgEl.style.display = 'block';
                form.reset();
                loadDegreeStudents(_currentDegreeProgramId);
                setTimeout(function () { document.getElementById('degreeStudentModal').style.display = 'none'; }, 800);
            } else {
                msgEl.style.color = 'var(--danger)';
                msgEl.textContent = result.message || 'Error.';
                msgEl.style.display = 'block';
            }
        } catch (_) {
            msgEl.style.color = 'var(--danger)';
            msgEl.textContent = 'Network error.';
            msgEl.style.display = 'block';
        }
    }

    window.deleteDegreeStudent = async function (id) {
        if (!confirm('Delete this student?')) return;
        try {
            const resp = await fetch('php/degree_students.php?id=' + id, { method: 'DELETE' });
            const data = await resp.json();
            if (data.success) {
                loadDegreeStudents(_currentDegreeProgramId);
            } else {
                alert(data.message || 'Delete failed.');
            }
        } catch (_) { alert('Error.'); }
    };

    function populateDegreeFeeFilter() {
        const sel = document.getElementById('feeTypeFilter');
        if (!sel) return;
        const currentVal = sel.value;
        for (let i = sel.options.length - 1; i >= 0; i--) {
            if (sel.options[i].dataset.group === 'degree') {
                sel.remove(i);
            }
        }
        degreePrograms.forEach(function (p) {
            const opt = document.createElement('option');
            opt.value = p.id;
            opt.textContent = p.name + ' (' + p.code + ')';
            opt.dataset.group = 'degree';
            sel.appendChild(opt);
        });
        sel.value = currentVal;
    }

    // ============================================================
    //  LIBRARY (standalone management page)
    // ============================================================
    let libraryStudents = [];

    function renderLibrary() {
        mainContent.innerHTML = `
            <div class="page-section">
                <div class="section-toolbar">
                    <h3>Library Students</h3>
                    <div class="btn-group">
                        <button class="btn btn-success" id="addLibraryStudentBtn">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                            </svg>
                            Add Student
                        </button>
                    </div>
                </div>

                <div class="cards-grid mini" style="margin-bottom:1.5rem;">
                <div class="card card-library" onclick="navigateTo('library')" style="cursor:pointer;">
                        <div class="card-body center">
                            <div class="big-stat" id="libraryTotalCount">0</div>
                            <p>Total Enrolled Students</p>
                        </div>
                    </div>
                </div>

                <div class="table-wrapper">
                    <table class="data-table">
                        <colgroup>
                            <col style="width:2%"><col style="width:13%"><col style="width:10%"><col style="width:8%"><col style="width:9%"><col style="width:8%"><col style="width:9%"><col style="width:5%"><col style="width:5%"><col style="width:4%"><col style="width:4%"><col style="width:5%"><col style="width:5%"><col style="width:4%"><col style="width:4%"><col style="width:5%">
                        </colgroup>
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Student Name</th>
                                <th>Father Name</th>
                                <th>Contact No.</th>
                                <th>CNIC</th>
                                <th>WhatsApp</th>
                                <th>Address</th>
                                <th>Education</th>
                                <th>Purpose</th>
                                <th>Arrival</th>
                                <th>Leave</th>
                                <th>Fees (Rs)</th>
                                <th>Enroll Date</th>
                                <th>Adm. (Rs)</th>
                                <th>Waiver (Rs)</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody id="libraryStudentTableBody">
                            <tr><td colspan="16" class="empty-cell">Loading...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Add Library Student Modal -->
            <div class="modal-overlay" id="libraryModal" style="display:none;">
                <div class="modal modal-lg">
                    <div class="modal-header">
                        <h3>Add Library Student</h3>
                        <button class="modal-close" onclick="document.getElementById('libraryModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <form id="libraryStudentForm" class="modal-form">
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Student Name *</label>
                                    <input type="text" name="student_name" class="form-input" required>
                                </div>
                                <div class="form-group">
                                    <label>Father Name</label>
                                    <input type="text" name="father_name" class="form-input">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Contact Number</label>
                                    <input type="text" name="contact_number" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>CNIC</label>
                                    <input type="text" name="cnic" class="form-input" placeholder="12345-6789012-3">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>WhatsApp Number</label>
                                    <input type="text" name="whatsapp_number" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>Current Education</label>
                                    <input type="text" name="current_education" class="form-input">
                                </div>
                            </div>
                            <div class="form-group">
                                <label>Address</label>
                                <textarea name="address" class="form-input" rows="2"></textarea>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Purpose</label>
                                    <input type="text" name="purpose" class="form-input" placeholder="e.g., Study, Research, Group Study">
                                </div>
                                <div class="form-group">
                                    <label>Enroll Date</label>
                                    <input type="date" name="enroll_date" class="form-input">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Arrival Time</label>
                                    <input type="time" name="arrival_time" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>Leave Time</label>
                                    <input type="time" name="leave_time" class="form-input">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Fees (Rs)</label>
                                    <input type="number" name="fees" class="form-input" step="0.01" min="0">
                                </div>
                                <div class="form-group">
                                    <label>Admission Fee (Rs)</label>
                                    <input type="number" name="admission_fee" class="form-input" step="0.01" min="0">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Admission Fee Waiver (Rs)</label>
                                    <input type="number" name="admission_fee_waiver" class="form-input" step="0.01" min="0">
                                </div>
                            </div>
                        </form>
                        <div id="libraryFormMsg" class="form-message" style="display:none;"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('libraryModal').style.display='none'">Cancel</button>
                        <button class="btn btn-primary" id="saveLibraryStudentBtn">Save</button>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('addLibraryStudentBtn').addEventListener('click', () => {
            document.getElementById('libraryModal').style.display = 'flex';
            document.getElementById('libraryStudentForm').reset();
            document.getElementById('libraryFormMsg').style.display = 'none';
        });
        document.getElementById('saveLibraryStudentBtn').addEventListener('click', saveLibraryStudent);

        loadLibraryStudents();
    }

    async function loadLibraryStudents() {
        const tbody = document.getElementById('libraryStudentTableBody');
        if (!tbody) return;
        try {
            const resp = await fetch('php/library_students.php');
            const data = await resp.json();
            if (data.success) {
                libraryStudents = data.students || [];
                renderLibraryTable();
            } else {
                tbody.innerHTML = '<tr><td colspan="16" class="empty-cell">Failed to load.</td></tr>';
            }
        } catch (_) {
            tbody.innerHTML = '<tr><td colspan="16" class="empty-cell">Error loading data.</td></tr>';
        }
    }

    function renderLibraryTable() {
        const tbody = document.getElementById('libraryStudentTableBody');
        if (!tbody) return;

        const totalEl = document.getElementById('libraryTotalCount');
        if (totalEl) totalEl.textContent = libraryStudents.length;

        if (!libraryStudents.length) {
            tbody.innerHTML = '<tr><td colspan="16" class="empty-cell">No library students yet. Add one!</td></tr>';
            return;
        }

        tbody.innerHTML = libraryStudents.map((s, i) => `
            <tr>
                <td>${i + 1}</td>
                <td><strong>${escHtml(s.student_name)}</strong></td>
                <td>${escHtml(s.father_name) || '-'}</td>
                <td>${escHtml(s.contact_number) || '-'}</td>
                <td>${escHtml(s.cnic) || '-'}</td>
                <td>${escHtml(s.whatsapp_number) || '-'}</td>
                <td title="${escHtml(s.address)}">${(s.address || '').substring(0, 25)}${(s.address || '').length > 25 ? '...' : ''}</td>
                <td>${escHtml(s.current_education) || '-'}</td>
                <td>${escHtml(s.purpose) || '-'}</td>
                <td>${s.arrival_time || '-'}</td>
                <td>${s.leave_time || '-'}</td>
                <td>Rs ${parseFloat(s.fees || 0).toFixed(2)}</td>
                <td>${s.enroll_date || '-'}</td>
                <td>Rs ${parseFloat(s.admission_fee || 0).toFixed(2)}</td>
                <td>Rs ${parseFloat(s.admission_fee_waiver || 0).toFixed(2)}</td>
                <td>
                    <button class="btn btn-danger btn-sm" onclick="deleteLibraryStudent(${s.id})" title="Delete">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                        </svg>
                    </button>
                </td>
            </tr>
        `).join('');
    }

    window.deleteLibraryStudent = async function (id) {
        if (!confirm('Delete this library student record?')) return;
        try {
            const resp = await fetch('php/library_students.php?id=' + id, { method: 'DELETE' });
            const data = await resp.json();
            if (data.success) {
                libraryStudents = libraryStudents.filter(s => s.id != id);
                renderLibraryTable();
                showToast('Library student deleted.');
            } else {
                showToast('Failed: ' + (data.message || ''), 'error');
            }
        } catch (_) {
            showToast('Error deleting.', 'error');
        }
    };

    async function saveLibraryStudent() {
        const form = document.getElementById('libraryStudentForm');
        const fd = new FormData(form);
        const data = {};
        fd.forEach((v, k) => { data[k] = v; });

        if (!data.student_name) {
            showLibMsg('Student name is required.', 'error');
            return;
        }

        try {
            const resp = await fetch('php/library_students.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            const result = await resp.json();
            if (result.success) {
                document.getElementById('libraryModal').style.display = 'none';
                showToast('Library student added!');
                await loadLibraryStudents();
            } else {
                showLibMsg(result.message || 'Failed.', 'error');
            }
        } catch (_) {
            showLibMsg('Connection error.', 'error');
        }
    }

    function showLibMsg(msg, type) {
        const el = document.getElementById('libraryFormMsg');
        if (!el) return;
        el.textContent = msg;
        el.style.display = 'block';
        el.style.color = type === 'error' ? 'var(--danger)' : 'var(--success)';
    }

    // ============================================================
    //  FEES page — full management with stats, filter, table, modal
    // ============================================================
    let feeStudents = [];
    let feeCourses = [];

    function renderFees() {
        mainContent.innerHTML = `
            <div class="page-section" style="margin-bottom:1.5rem;">
                <div class="section-toolbar">
                    <h3>Fee Dashboard — <span id="feeMonthLabel">Current Month</span></h3>
                </div>
                <div class="cards-grid fee-stats" id="feeStatsGrid">
                    <div class="card fee-stat-card card-fees" onclick="filterFees('course','paid')" style="cursor:pointer;">
                        <div class="card-body center">
                            <div class="stat-icon paid-icon">
                                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>
                                </svg>
                            </div>
                            <div class="big-stat fee-big" id="coursePaidCount">0</div>
                            <p>Course Students Fee Paid</p>
                        </div>
                    </div>
                    <div class="card fee-stat-card card-fees" onclick="filterFees('course','unpaid')" style="cursor:pointer;">
                        <div class="card-body center">
                            <div class="stat-icon unpaid-icon">
                                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>
                                </svg>
                            </div>
                            <div class="big-stat fee-big" id="courseUnpaidCount" style="color:var(--danger)">0</div>
                            <p>Course Students Fee Unpaid</p>
                        </div>
                    </div>
                    <div class="card fee-stat-card card-fees" onclick="filterFees('library','paid')" style="cursor:pointer;">
                        <div class="card-body center">
                            <div class="stat-icon paid-icon">
                                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2">
                                    <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>
                                </svg>
                            </div>
                            <div class="big-stat fee-big" id="libPaidCount">0</div>
                            <p>Library Students Fee Paid</p>
                        </div>
                    </div>
                    <div class="card fee-stat-card card-fees" onclick="filterFees('library','unpaid')" style="cursor:pointer;">
                        <div class="card-body center">
                            <div class="stat-icon unpaid-icon">
                                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2">
                                    <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>
                                </svg>
                            </div>
                            <div class="big-stat fee-big" id="libUnpaidCount" style="color:var(--danger)">0</div>
                            <p>Library Students Fee Unpaid</p>
                        </div>
                    </div>
                    <div class="card fee-stat-card card-fees" onclick="filterFees('degree','paid')" style="cursor:pointer;">
                        <div class="card-body center">
                            <div class="stat-icon paid-icon">
                                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c0 1.1 2.7 3 6 3s6-1.9 6-3v-5"/>
                                </svg>
                            </div>
                            <div class="big-stat fee-big" id="degreePaidCount">0</div>
                            <p>Degree Students Fee Paid</p>
                        </div>
                    </div>
                    <div class="card fee-stat-card card-fees" onclick="filterFees('degree','unpaid')" style="cursor:pointer;">
                        <div class="card-body center">
                            <div class="stat-icon unpaid-icon">
                                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c0 1.1 2.7 3 6 3s6-1.9 6-3v-5"/>
                                </svg>
                            </div>
                            <div class="big-stat fee-big" id="degreeUnpaidCount" style="color:var(--danger)">0</div>
                            <p>Degree Students Fee Unpaid</p>
                        </div>
                    </div>
                </div>
            </div>

            <div class="page-section" style="padding:.75rem .25rem;">
                <div class="section-toolbar" style="padding:0 .5rem;margin-bottom:.5rem;">
                    <h3>All Fee Records</h3>
                    <div style="display:flex;gap:.5rem;">
                        <button class="btn btn-sm btn-primary" id="feeReportBtn">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
                            </svg>
                            Report
                        </button>
                        <button class="btn btn-sm btn-secondary" id="printFeeListBtn">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>
                            </svg>
                            Print List
                        </button>
                    </div>

                </div>

                <div class="filter-bar" style="margin-bottom:.5rem;padding:0 .5rem;">
                    <div class="search-wrapper">
                        <svg class="search-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                        </svg>
                        <input type="text" id="feeSearch" class="filter-input" placeholder="Search by name or father name...">
                    </div>
                    <select id="feeTypeFilter" class="filter-select">
                        <option value="all">All Types</option>
                        <option value="library">Library Students</option>
                    </select>
                    <div class="filter-btn-group" id="feeStatusBtnGroup">
                        <button class="filter-btn" data-status="paid">Paid</button>
                        <button class="filter-btn" data-status="unpaid">Unpaid</button>
                    </div>
                </div>

                <div class="table-wrapper">
                    <table class="data-table" id="feeDataTable">
                        <colgroup>
                            <col style="width:3%"><col style="width:13%"><col style="width:10%"><col style="width:7%"><col style="width:9%"><col style="width:12%"><col style="width:6%"><col style="width:6%"><col style="width:6%"><col style="width:6%"><col style="width:6%"><col style="width:6%"><col style="width:5%"><col style="width:5%">
                        </colgroup>
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Student Name</th>
                                <th>Father Name</th>
                                <th>Education</th>
                                <th>Parents WhatsApp</th>
                                <th>Course</th>
                                <th style="background:var(--gray-200);">Adm. Fee</th>
                                <th>Fees (Rs)</th>
                                <th>Duration</th>
                                <th>Enroll Date</th>
                                <th>Last Paid Month</th>
                                <th>Current Paid Month</th>
                                <th>Status</th>
                                <th style="background:var(--gray-200);">Action</th>
                            </tr>
                        </thead>
                        <tbody id="feeTableBody">
                            <tr><td colspan="14" class="empty-cell">Loading...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Submit Fee Modal -->
            <div class="modal-overlay" id="feeModal" style="display:none;">
                <div class="modal modal-lg">
                    <div class="modal-header">
                        <h3>Submit Fee</h3>
                        <button class="modal-close" onclick="document.getElementById('feeModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <div class="modal-form">
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Student Name</label>
                                    <input type="text" id="feeModalName" class="form-input" readonly>
                                </div>
                                <div class="form-group">
                                    <label>Father Name</label>
                                    <input type="text" id="feeModalFather" class="form-input" readonly>
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Education</label>
                                    <input type="text" id="feeModalEducation" class="form-input" readonly>
                                </div>
                                <div class="form-group">
                                    <label>Course</label>
                                    <input type="text" id="feeModalCourse" class="form-input" readonly>
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Duration</label>
                                    <input type="text" id="feeModalDuration" class="form-input" readonly>
                                </div>
                                <div class="form-group">
                                    <label>Base Fee (Rs)</label>
                                    <input type="text" id="feeModalBaseFee" class="form-input" readonly>
                                </div>
                            </div>
                            <hr style="border:none;border-top:1px solid var(--gray-200);margin:.5rem 0;">
                            <div class="form-row">
                                <div class="form-group" style="flex:1;">
                                    <label>Select Months to Pay *</label>
                                    <div id="feeModalMonthsContainer" style="max-height:160px;overflow-y:auto;border:1px solid var(--gray-200);border-radius:.375rem;padding:.5rem;background:#fafafa;">
                                        <span style="color:var(--gray-400);font-size:.85rem;">Loading months...</span>
                                    </div>
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Status *</label>
                                    <select id="feeModalStatus" class="form-input">
                                        <option value="paid">Paid</option>
                                        <option value="unpaid">Unpaid</option>
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label>Recipient Name *</label>
                                    <input type="text" id="feeModalRecipient" class="form-input" placeholder="Who received the fee" required>
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Depositor Name</label>
                                    <input type="text" id="feeModalDepositor" class="form-input" placeholder="Who deposited the fee">
                                </div>
                                <div class="form-group">
                                    <label>Total Fee (Rs) *</label>
                                    <input type="text" id="feeModalAmount" class="form-input" readonly style="font-weight:700;color:var(--primary);font-size:1.1rem;">
                                </div>
                            </div>
                        </div>
                        <div id="feeFormMsg" class="form-message" style="display:none;"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('feeModal').style.display='none'">Cancel</button>
                        <button class="btn btn-primary" id="saveFeeBtn">Save</button>
                        <button class="btn btn-success" id="savePrintFeeBtn">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>
                            </svg>
                            Print / Save
                        </button>
                    </div>
                </div>
            </div>

            <!-- Report Modal -->
            <div class="modal-overlay" id="feeReportModal" style="display:none;">
                <div class="modal">
                    <div class="modal-header">
                        <h3>Generate Fee Report</h3>
                        <button class="modal-close" onclick="document.getElementById('feeReportModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <div class="modal-form">
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Report Period</label>
                                    <select id="reportPeriod" class="form-input" onchange="toggleReportDates()">
                                        <option value="today">Today</option>
                                        <option value="7days">Last 7 Days</option>
                                        <option value="30days">Last 30 Days</option>
                                        <option value="90days">Last 90 Days</option>
                                        <option value="thisMonth" selected>This Month</option>
                                        <option value="lastMonth">Last Month</option>
                                        <option value="custom">Custom Range</option>
                                    </select>
                                </div>
                            </div>
                            <div class="form-row" id="reportDateRow" style="display:none;">
                                <div class="form-group">
                                    <label>From Date</label>
                                    <input type="date" id="reportDateFrom" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>To Date</label>
                                    <input type="date" id="reportDateTo" class="form-input">
                                </div>
                            </div>
                            <hr style="border:none;border-top:1px solid var(--gray-200);margin:.5rem 0;">
                            <div id="reportPreview" style="max-height:300px;overflow-y:auto;font-size:.85rem;"></div>
                        </div>
                        <div id="reportFormMsg" class="form-message" style="display:none;"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('feeReportModal').style.display='none'">Cancel</button>
                        <button class="btn btn-success" onclick="exportReportPDF()">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>
                            </svg>
                            Download PDF
                        </button>
                    </div>
                </div>
            </div>

            <!-- Challan Modal -->
            <div class="modal-overlay" id="challanModal" style="display:none;">
                <div class="modal">
                    <div class="modal-header">
                        <h3>Generate Fee Challan</h3>
                        <button class="modal-close" onclick="document.getElementById('challanModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <div class="modal-form">
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Student Name</label>
                                    <input type="text" id="challanModalName" class="form-input" readonly>
                                </div>
                                <div class="form-group">
                                    <label>Course</label>
                                    <input type="text" id="challanModalCourse" class="form-input" readonly>
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Admission Fee</label>
                                    <input type="text" id="challanModalAdmissionFee" class="form-input" readonly>
                                </div>
                                <div class="form-group">
                                    <label>Monthly Fee</label>
                                    <input type="text" id="challanModalFee" class="form-input" readonly>
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Total Amount</label>
                                    <input type="text" id="challanModalTotal" class="form-input" readonly style="font-weight:700;color:var(--primary);font-size:1.1rem;">
                                </div>
                                <div class="form-group"></div>
                            </div>
                            <hr style="border:none;border-top:1px solid var(--gray-200);margin:.5rem 0;">
                            <label style="font-size:.85rem;font-weight:600;color:var(--gray-600);">Select months to include in challan:</label>
                            <div id="challanModalMonths" style="margin-top:.5rem;max-height:250px;overflow-y:auto;"></div>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('challanModal').style.display='none'">Cancel</button>
                        <button class="btn btn-warning" id="generateChallanBtn">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
                            </svg>
                            Generate Challan
                        </button>
                    </div>
                </div>

        `;

        // Cache course data for filter dropdown
        (async function () {
            await loadCourseOptions();
            const feeTypeSel = document.getElementById('feeTypeFilter');
            if (feeTypeSel) {
                const currentVal = feeTypeSel.value;
                feeTypeSel.innerHTML = '<option value="all">All Types</option><option value="library">Library Students</option>';
                courseOptions.forEach(function (c) {
                    feeTypeSel.innerHTML += `<option value="${c.id}">${c.name} (${c.code})</option>`;
                });
                feeTypeSel.value = currentVal;
            }
        })();

        // Event listeners
        document.getElementById('feeSearch').addEventListener('input', function () {
            filterFeeTable();
        });
        document.getElementById('feeTypeFilter').addEventListener('change', function () {
            const searchEl = document.getElementById('feeSearch');
            if (searchEl) searchEl.value = '';
            filterFeeTable();
        });
        document.querySelectorAll('#feeStatusBtnGroup .filter-btn').forEach(btn => {
            btn.addEventListener('click', function () {
                const isActive = this.classList.contains('active-paid') || this.classList.contains('active-unpaid');
                document.querySelectorAll('#feeStatusBtnGroup .filter-btn').forEach(b => {
                    b.classList.remove('active-paid', 'active-unpaid');
                });
                if (!isActive) {
                    const status = this.dataset.status;
                    this.classList.add(status === 'paid' ? 'active-paid' : 'active-unpaid');
                }
                const searchEl = document.getElementById('feeSearch');
                if (searchEl) searchEl.value = '';
                filterFeeTable();
            });
        });

        document.getElementById('saveFeeBtn').addEventListener('click', saveFeeTransaction);
        document.getElementById('savePrintFeeBtn').addEventListener('click', saveFeeTransaction);
        document.getElementById('feeReportBtn').addEventListener('click', openFeeReport);
        document.getElementById('printFeeListBtn').addEventListener('click', printFeeList);
        document.getElementById('reportPeriod').addEventListener('change', generateReportPreview);
        document.getElementById('reportDateFrom').addEventListener('change', generateReportPreview);
        document.getElementById('reportDateTo').addEventListener('change', generateReportPreview);
        document.getElementById('generateChallanBtn').addEventListener('click', function () {
            var s = _challanContext;
            if (!s) return;

            var cbs = document.querySelectorAll('#challanModalMonths .challan-month-cb:checked');
            if (!cbs.length) {
                showToast('Select at least one month.', 'error');
                return;
            }

            var months = [];
            cbs.forEach(function (cb) {
                months.push({
                    value: cb.value,
                    label: cb.getAttribute('data-label')
                });
            });

            document.getElementById('challanModal').style.display = 'none';
            buildChallanPdf(s, months);
        });



        // Load stats + student data
        loadFeeStats();
        loadFeeStudents();
    }

    window.printFeeList = function () {
        var list = window.filteredFeeList;
        if (!list || !list.length) { showToast('No filtered data to print.', 'error'); return; }
        if (typeof window.jspdf === 'undefined') { showToast('PDF library not loaded.', 'error'); return; }

        var logoImg = new Image();
        logoImg.crossOrigin = 'anonymous';
        logoImg.onload = function () { buildFeeListPdf(logoImg); };
        logoImg.onerror = function () { buildFeeListPdf(null); };
        logoImg.src = 'assets/logo.png';

        function buildFeeListPdf(logo) {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF({ unit: 'mm', format: 'a4' });
            const pageW = 210, margin = 15, contentW = pageW - margin * 2;
            let y = margin;

            const primaryColor = [50, 50, 50];
            const grayColor = [107, 114, 128];

            doc.setFillColor(...primaryColor);
            doc.rect(0, 0, pageW, 35, 'F');
            doc.setTextColor(255, 255, 255);

            var logoX = margin;
            if (logo) {
                try { doc.addImage(logo, 'PNG', logoX, 3, 44, 32); } catch (_) {}
                logoX = margin + 48;
            }
            doc.setFontSize(16);
            doc.setFont(undefined, 'bold');
            doc.text('Fee Records List', logoX, 22);
            doc.setFontSize(9);
            doc.setFont(undefined, 'normal');
            doc.text('Generated: ' + new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), logoX, 30);

            var paidCount = 0, unpaidCount = 0, totalAmt = 0;
            list.forEach(function (s) {
                var isPaid = s.current_status === 'paid';
                if (isPaid) paidCount++; else unpaidCount++;
                totalAmt += parseFloat(s.base_fee || 0);
            });

            y = 45;
            doc.setFontSize(10);
            doc.setTextColor(...grayColor);
            doc.text(list.length + ' students  |  Paid: ' + paidCount + '  |  Unpaid: ' + unpaidCount, margin, y);
            y += 8;

            var cols = [
                { label: '#', x: margin, w: 6 },
                { label: 'Name', x: margin + 6, w: 26 },
                { label: 'Father', x: margin + 32, w: 20 },
                { label: 'Type', x: margin + 52, w: 8 },
                { label: 'Course', x: margin + 60, w: 24 },
                { label: 'Fee (Rs)', x: margin + 84, w: 14 },
                { label: 'Adm. Fee (Rs)', x: margin + 98, w: 16 },
                { label: 'Status', x: margin + 114, w: 12 },
                { label: 'Last Paid', x: margin + 126, w: 20 },
                { label: 'Month', x: margin + 146, w: 22 }
            ];

            doc.setFillColor(...primaryColor);
            doc.rect(margin, y - 4, contentW, 8, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(7);
            doc.setFont(undefined, 'bold');
            cols.forEach(function (c) { doc.text(c.label, c.x, y + 1); });
            y += 10;

            doc.setFont(undefined, 'normal');
            doc.setFontSize(7);
            list.forEach(function (s, i) {
                if (y > 270) {
                    doc.addPage();
                    y = margin + 10;
                    doc.setFillColor(...primaryColor);
                    doc.rect(margin, y - 4, contentW, 8, 'F');
                    doc.setTextColor(255, 255, 255);
                    doc.setFont(undefined, 'bold');
                    cols.forEach(function (c) { doc.text(c.label, c.x, y + 1); });
                    doc.setFont(undefined, 'normal');
                    y += 10;
                }
                doc.setTextColor(0, 0, 0);
                var isPaid = s.current_status === 'paid';
                var netAdm = s.last_paid_month ? 0 : (s.student_type === 'library'
                    ? (parseFloat(s.admission_fee || 0) > 0 ? Math.max(0, parseFloat(s.admission_fee || 0) - parseFloat(s.admission_waiver || s.admission_fee_waiver || 0)) : 0)
                    : Math.max(0, parseFloat(s.admission_fee || 0) - parseFloat(s.admission_waiver || 0)));

                doc.text(String(i + 1), cols[0].x, y);
                doc.text(String(s.student_name || '').substring(0, 14), cols[1].x, y);
                doc.text(String(s.father_name || '-').substring(0, 12), cols[2].x, y);
                doc.text(s.student_type === 'course' ? 'CRS' : (s.student_type === 'degree' ? 'DEG' : 'LIB'), cols[3].x, y);
                doc.text(String(s.course_or_library || '-').substring(0, 14), cols[4].x, y);
                doc.text((s.base_fee ? parseFloat(s.base_fee).toFixed(0) : '0'), cols[5].x, y);
                doc.text(netAdm.toFixed(0), cols[6].x, y);
                doc.setTextColor(isPaid ? 6 : 153, isPaid ? 95 : 27, isPaid ? 70 : 27);
                doc.setFont(undefined, 'bold');
                doc.text(isPaid ? 'Paid' : 'Unpaid', cols[7].x, y);
                doc.setTextColor(0, 0, 0);
                doc.setFont(undefined, 'normal');
                doc.text(String(s.last_paid_month || '-').substring(0, 10), cols[8].x, y);
                doc.text(String(s.current_paid_month || '-').substring(0, 12), cols[9].x, y);
                y += 5;
            });

            y += 4;
            doc.setDrawColor(...primaryColor);
            doc.setLineWidth(0.5);
            doc.line(margin, y, pageW - margin, y);
            y += 6;
            doc.setFont(undefined, 'bold');
            doc.setFontSize(10);
            doc.text('Total: Rs ' + totalAmt.toFixed(2) + '  |  Paid: ' + paidCount + '  |  Unpaid: ' + unpaidCount, margin, y);

            doc.setFont(undefined, 'normal');
            doc.setFontSize(7);
            doc.setTextColor(...grayColor);
            doc.text('Fee Records List | ' + new Date().toLocaleString(), margin, 280);
            doc.text('Officially generated by the HRM Admin System, developed by EduTech Solutions. (IT Team)', margin, 285);
            doc.text('For verification and support, visit www.edutechsolutionpk.com or email info@edutechsolutionpk.com', margin, 290);

            doc.save('Fee_Records_List_' + new Date().toISOString().split('T')[0] + '.pdf');
            showToast('Fee list PDF downloaded!');
        }
    }

    window.toggleReportDates = function () {
        const val = document.getElementById('reportPeriod').value;
        document.getElementById('reportDateRow').style.display = val === 'custom' ? 'flex' : 'none';
    }

    function getReportDateRange() {
        const now = new Date();
        const y = now.getFullYear(), m = now.getMonth();
        let from, to = now;

        switch (document.getElementById('reportPeriod').value) {
            case 'today': from = new Date(now.getFullYear(), now.getMonth(), now.getDate()); break;
            case '7days': from = new Date(now); from.setDate(from.getDate() - 7); break;
            case '30days': from = new Date(now); from.setDate(from.getDate() - 30); break;
            case '90days': from = new Date(now); from.setDate(from.getDate() - 90); break;
            case 'thisMonth': from = new Date(y, m, 1); break;
            case 'lastMonth': from = new Date(y, m - 1, 1); to = new Date(y, m, 0); break;
            case 'custom':
                from = new Date(document.getElementById('reportDateFrom').value);
                to = new Date(document.getElementById('reportDateTo').value);
                if (isNaN(from) || isNaN(to)) return null;
                to.setHours(23, 59, 59);
                break;
        }
        return { from, to };
    }

    async function openFeeReport() {
        document.getElementById('feeReportModal').style.display = 'flex';
        toggleReportDates();
        generateReportPreview();
    }

    async function generateReportPreview() {
        const range = getReportDateRange();
        if (!range) return;
        const el = document.getElementById('reportPreview');
        el.innerHTML = '<p style="color:var(--gray-400);text-align:center;">Loading...</p>';

        try {
            const resp = await fetch('php/fee_report.php?from=' + encodeURIComponent(range.from.toISOString()) + '&to=' + encodeURIComponent(range.to.toISOString()));
            const data = await resp.json();
            if (!data.success) { el.innerHTML = '<p class="empty-cell">Failed to load.</p>'; return; }

            reportData = data.entries || [];
            reportSummary = data.summary || { total_amount: 0, course_count: 0, library_count: 0, degree_count: 0 };

            if (!reportData.length) {
                el.innerHTML = '<p class="empty-cell">No fee records found for this period.</p>';
                return;
            }

            let html = `<table class="data-table" style="font-size:.8rem;">
                <thead><tr>
                    <th>#</th><th>Invoice #</th><th>Name</th><th>Type</th><th>Fee Type</th><th>Recipient</th><th>Date</th><th style="text-align:right;">Amount (Rs)</th>
                </tr></thead><tbody>`;
            reportData.forEach((r, i) => {
                html += `<tr>
                    <td>${i + 1}</td>
                    <td>${escHtml(r.inv_number || '-')}</td>
                    <td>${escHtml(r.student_name)}</td>
                    <td>${r.student_type === 'course' ? 'Course' : (r.student_type === 'degree' ? 'Degree' : 'Library')}</td>
                    <td>${escHtml(r.fee_type_label || 'Monthly')}</td>
                    <td>${escHtml(r.recipient_name || '-')}</td>
                    <td>${r.created_at ? r.created_at.split(' ')[0] : r.month_year}</td>
                    <td style="text-align:right;">${parseFloat(r.amount).toFixed(2)}</td>
                </tr>`;
            });
            html += `</tbody></table>
                <div style="display:flex;justify-content:space-between;padding:.75rem 0;font-weight:700;border-top:2px solid var(--gray-300);">
                    <span>Total (${reportData.length} entries):</span>
                    <span>Rs ${parseFloat(reportSummary.total_amount).toFixed(2)}</span>
                </div>`;
            el.innerHTML = html;
        } catch (_) {
            el.innerHTML = '<p class="empty-cell">Error loading report.</p>';
        }
    }

    let reportData = [];
    let reportSummary = { total_amount: 0 };

    window.exportReportPDF = function () {
        const range = getReportDateRange();
        if (!range || !reportData.length) { showToast('No data to export.', 'error'); return; }
        if (typeof window.jspdf === 'undefined') { showToast('PDF library not loaded.', 'error'); return; }

        var logoImg = new Image();
        logoImg.crossOrigin = 'anonymous';
        logoImg.onload = function () { buildReportPdf(logoImg); };
        logoImg.onerror = function () { buildReportPdf(null); };
        logoImg.src = 'assets/logo.png';

        function buildReportPdf(logo) {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF({ unit: 'mm', format: 'a4' });
            const pageW = 210, margin = 15, contentW = pageW - margin * 2;
            let y = margin;

            const primaryColor = [50, 50, 50];
            const grayColor = [107, 114, 128];

            // Header
            doc.setFillColor(...primaryColor);
            doc.rect(0, 0, pageW, 35, 'F');
            doc.setTextColor(255, 255, 255);

            var logoX = margin;
            if (logo) {
                try { doc.addImage(logo, 'PNG', logoX, 3, 44, 32); } catch (_) {}
                logoX = margin + 48;
            }
            doc.setFontSize(16);
            doc.setFont(undefined, 'bold');
            doc.text('Fee Report', logoX, 22);
            doc.setFontSize(9);
            doc.setFont(undefined, 'normal');
            doc.text(range.from.toLocaleDateString() + ' — ' + range.to.toLocaleDateString(), logoX, 30);

            // Subheader
            y = 45;
            doc.setFontSize(10);
            doc.setTextColor(...grayColor);
            doc.text(reportData.length + ' entries  |  Course: ' + reportSummary.course_count + '  |  Library: ' + reportSummary.library_count + '  |  Degree: ' + (reportSummary.degree_count || 0), margin, y);

            y += 8;

            // Table header
            const cols = [
                { label: '#', x: margin, w: 6 },
                { label: 'Invoice #', x: margin + 6, w: 18 },
                { label: 'Name', x: margin + 24, w: 36 },
                { label: 'Type', x: margin + 60, w: 12 },
                { label: 'Fee Type', x: margin + 72, w: 20 },
                { label: 'Recipient', x: margin + 92, w: 20 },
                { label: 'Date', x: margin + 112, w: 24 },
                { label: 'Amount (Rs)', x: margin + 136, w: 36 }
            ];

            doc.setFillColor(...primaryColor);
            doc.rect(margin, y - 4, contentW, 8, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(8);
            doc.setFont(undefined, 'bold');
            cols.forEach(c => doc.text(c.label, c.x, y + 1));
            y += 10;

            // Table rows
            doc.setFont(undefined, 'normal');
            doc.setFontSize(8);
            reportData.forEach((r, i) => {
                if (y > 270) {
                    doc.addPage();
                    y = margin + 10;
                    doc.setFillColor(...primaryColor);
                    doc.rect(margin, y - 4, contentW, 8, 'F');
                    doc.setTextColor(255, 255, 255);
                    doc.setFont(undefined, 'bold');
                    cols.forEach(c => doc.text(c.label, c.x, y + 1));
                    doc.setFont(undefined, 'normal');
                    y += 10;
                }
                doc.setTextColor(0, 0, 0);
            doc.text(String(i + 1), cols[0].x, y);
            doc.text(r.inv_number || '-', cols[1].x, y);
            doc.text(String(r.student_name || '').substring(0, 16), cols[2].x, y);
            doc.text(r.student_type === 'course' ? 'Course' : (r.student_type === 'degree' ? 'Degree' : 'Library'), cols[3].x, y);
            doc.text(r.fee_type_label || 'Monthly', cols[4].x, y);
            doc.text((r.recipient_name || '-').substring(0, 12), cols[5].x, y);
            doc.text(r.created_at ? r.created_at.split(' ')[0] : (r.month_year || ''), cols[6].x, y);
            doc.text(parseFloat(r.amount).toFixed(2), cols[7].x + cols[7].w - 8, y, { align: 'right' });
                y += 6;
            });

            // Total line
            y += 4;
            doc.setDrawColor(...primaryColor);
            doc.setLineWidth(0.5);
            doc.line(margin, y, pageW - margin, y);
            y += 6;
            doc.setFont(undefined, 'bold');
            doc.setFontSize(10);
            doc.text('Total (' + reportData.length + ' entries):', margin, y);
            doc.text('Rs ' + parseFloat(reportSummary.total_amount).toFixed(2), margin + contentW - 8, y, { align: 'right' });

            // Footer
            doc.setFont(undefined, 'normal');
            doc.setFontSize(7);
            doc.setTextColor(...grayColor);
            doc.text('Fee Report | ' + new Date().toLocaleString(), margin, 280);
            doc.text('Officially generated by the HRM Admin System, developed by EduTech Solutions. (IT Team)', margin, 285);
            doc.text('For verification and support, visit www.edutechsolutionpk.com or email info@edutechsolutionpk.com', margin, 290);

            doc.save('Fee_Report_' + range.from.toISOString().split('T')[0] + '_to_' + range.to.toISOString().split('T')[0] + '.pdf');
            showToast('Report PDF downloaded!');
        }
    }

    let _feeModalContext = null; // holds the student data for the current modal

    function generateMonthOptions() {
        const months = [
            'January', 'February', 'March', 'April', 'May', 'June',
            'July', 'August', 'September', 'October', 'November', 'December'
        ];
        const now = new Date();
        const currentYear = now.getFullYear();
        let opts = '';
        for (let y = currentYear - 1; y <= currentYear + 1; y++) {
            for (const m of months) {
                const val = m + ' ' + y;
                const sel = (m === months[now.getMonth()] && y === currentYear) ? 'selected' : '';
                opts += `<option value="${val}" ${sel}>${val}</option>`;
            }
        }
        return opts;
    }

    async function loadFeeCourses() {
        try {
            const resp = await fetch('php/courses.php');
            const data = await resp.json();
            if (data.success) {
                feeCourses = data.courses || [];
                const filterSel = document.getElementById('feeFilter');
                feeCourses.forEach(c => {
                    const opt = document.createElement('option');
                    opt.value = c.id;
                    opt.textContent = c.name + ' (' + c.code + ')';
                    filterSel.appendChild(opt);
                });
            }
        } catch (_) {}
    }

    async function loadFeeStats() {
        try {
            const resp = await fetch('php/fee_transactions.php?stats=1');
            const data = await resp.json();
            if (data.success) {
                document.getElementById('feeMonthLabel').textContent = data.month;
                document.getElementById('coursePaidCount').textContent = data.stats.course_paid;
                document.getElementById('courseUnpaidCount').textContent = data.stats.course_unpaid;
                document.getElementById('libPaidCount').textContent = data.stats.library_paid;
                document.getElementById('libUnpaidCount').textContent = data.stats.library_unpaid;
                document.getElementById('degreePaidCount').textContent = data.stats.degree_paid || 0;
                document.getElementById('degreeUnpaidCount').textContent = data.stats.degree_unpaid || 0;
            }
            // Refresh home dashboard data
            const homeResp = await fetch('php/dashboard.php');
            const homeData = await homeResp.json();
            if (homeData.success) dashboardData = homeData;
            if (currentPage === 'home') {
                const cfg = pages['home'];
                if (cfg) cfg.render();
            }
        } catch (_) {}
    }

    async function loadFeeStudents() {
        const tbody = document.getElementById('feeTableBody');
        if (!tbody) return;
        try {
            let filter = document.getElementById('feeTypeFilter')?.value || 'all';
            const search = document.getElementById('feeSearch')?.value || '';
            const url = 'php/fee_transactions.php?filter=' + encodeURIComponent(filter) + '&search=' + encodeURIComponent(search);
            const resp = await fetch(url);
            const data = await resp.json();
            if (data.success) {
                feeStudents = data.students || [];
                renderFeeTable();
            } else {
                tbody.innerHTML = '<tr><td colspan="14" class="empty-cell">Failed to load.</td></tr>';
            }
        } catch (_) {
            tbody.innerHTML = '<tr><td colspan="14" class="empty-cell">Error loading data.</td></tr>';
        }
    }

    function filterFeeTable() {
        loadFeeStudents();
    }

    window.filterFees = function (type, status) {
        navigateTo('fees');
        document.getElementById('feeSearch').value = '';
        document.getElementById('feeTypeFilter').value = type === 'library' ? 'library' : 'all';
        // Set button state
        document.querySelectorAll('#feeStatusBtnGroup .filter-btn').forEach(b => {
            b.classList.remove('active-paid', 'active-unpaid');
            if (b.dataset.status === status) {
                b.classList.add(status === 'paid' ? 'active-paid' : 'active-unpaid');
            }
        });
        filterFeeTable();
    };

    function renderFeeTable() {
        const tbody = document.getElementById('feeTableBody');
        if (!tbody) return;

        // Apply status filter
        let filtered = feeStudents;
        const activeBtn = document.querySelector('#feeStatusBtnGroup .filter-btn.active-paid, #feeStatusBtnGroup .filter-btn.active-unpaid');
        if (activeBtn) {
            const statusFilter = activeBtn.dataset.status;
            filtered = feeStudents.filter(s => {
                const isCompleted = s.status === 'completed' || s.status === 'left' || (s.completion_date && new Date(s.completion_date) < new Date());
                if (isCompleted) return false;
                const status = s.current_status || '';
                if (statusFilter === 'paid') return status === 'paid';
                return status !== 'paid';
            });
        }

        window.filteredFeeList = filtered;

        if (!filtered.length) {
            tbody.innerHTML = '<tr><td colspan="16" class="empty-cell">No students found.</td></tr>';
            return;
        }

        const currentMonth = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

        tbody.innerHTML = filtered.map((s, i) => {
            const isCompleted = s.status === 'completed' || s.status === 'left' || (s.completion_date && new Date(s.completion_date) < new Date());
            const leftOnly = s.status === 'left';
            const displayMonth = isCompleted ? (s.last_paid_month || '-') : (s.current_paid_month || currentMonth);
            const displayStatus = isCompleted ? null : (s.current_status || 'unpaid');
            const isPaid = displayStatus === 'paid';

            const statusHtml = isCompleted
                ? `<span class="status-badge" style="background:${leftOnly ? '#fee2e2' : '#e5e7eb'};color:${leftOnly ? '#991b1b' : '#6b7280'};">${leftOnly ? 'Left' : 'Completed'}</span>`
                : (displayStatus
                    ? `<span class="status-badge" style="background:${isPaid ? '#d1fae5' : '#fee2e2'};color:${isPaid ? '#065f46' : '#991b1b'}">${isPaid ? 'Paid' : 'Unpaid'}</span>`
                    : '<span class="status-badge" style="background:#fef3c7;color:#92400e;">No Record</span>');

            const monthHtml = isCompleted
                ? `<span style="color:var(--gray-400)">${escHtml(s.last_paid_month || 'N/A')}</span>`
                : (displayStatus
                    ? `<span style="color:${isPaid ? 'var(--success)' : 'var(--danger)'};font-weight:600;">${escHtml(displayMonth)}</span>`
                    : `<span>${escHtml(displayMonth) || '-'}</span>`);

            return `
                <tr>
                    <td>${i + 1}</td>
                    <td><strong>${escHtml(s.student_name)}</strong></td>
                    <td>${escHtml(s.father_name) || '-'}</td>
                    <td>${escHtml(s.education) || '-'}</td>
                    <td>${escHtml(s.parents_whatsapp_number) || '-'}</td>
                    <td><span class="course-badge" style="background:${s.student_type === 'library' ? '#ECCD61' : (s.student_type === 'degree' ? '#10b981' : '#0049AF')}">${s.student_type === 'library' ? 'LIB' : (s.student_type === 'degree' ? 'DEG' : 'CRS')}</span> ${escHtml(s.course_or_library)}</td>
                    <td>${(()=>{if (s.last_paid_month) return '<span style="color:var(--gray-400)">—</span>';let af=parseFloat(s.admission_fee||0),aw=parseFloat(s.admission_waiver||s.admission_fee_waiver||0),net=Math.max(0,af-aw);return net>0?'Rs '+net.toFixed(2):'<span style="color:var(--gray-400)">—</span>';})()}</td>
                    <td>Rs ${s.base_fee ? parseFloat(s.base_fee).toFixed(2) : '0.00'}</td>
                    <td>${s.duration || '-'}</td>
                    <td>${s.enroll_date || '-'}</td>
                    <td>${escHtml(s.last_paid_month) || '-'}</td>
                    <td>${monthHtml}</td>
                    <td>${statusHtml}</td>
                    <td>
                        ${!isCompleted
                            ? ((s.current_status === 'paid' || s.last_status === 'paid')
                                ? `<button class="btn-action btn-action-success" onclick="printReceipt(${s.source_id},'${s.student_type}')" title="Print Receipt">Receipt</button>
                                <button class="btn-action btn-action-primary" onclick="openFeeModal(${s.source_id},'${s.student_type}')" title="Submit Fee">Pay</button>
                                <button class="btn-action btn-action-warning" onclick="generateChallan(${s.source_id},'${s.student_type}')" title="Generate Challan">Challan</button>`
                                : `<button class="btn-action btn-action-primary" onclick="openFeeModal(${s.source_id},'${s.student_type}')" title="Submit Fee">Pay</button>
                                <button class="btn-action btn-action-warning" onclick="generateChallan(${s.source_id},'${s.student_type}')" title="Generate Challan">Challan</button>`
                            )
                            : '<span style="color:var(--gray-400);font-size:.8rem;">—</span>'
                        }
                    </td>
                </tr>
            `;
        }).join('');
    }

    // Expose for onclick
    window.openFeeModal = function (sourceId, studentType) {
        const s = feeStudents.find(st => st.source_id === sourceId && st.student_type === studentType);
        if (!s) return;
        _feeModalContext = s;

        document.getElementById('feeModalName').value = s.student_name;
        document.getElementById('feeModalFather').value = s.father_name || '';
        document.getElementById('feeModalEducation').value = s.education || '';
        document.getElementById('feeModalCourse').value = s.course_or_library || '';
        document.getElementById('feeModalDuration').value = s.duration || '';

        const monthlyFee = parseFloat(s.base_fee || 0);
        let admissionFee = 0;

        if (s.student_type === 'course') {
            admissionFee = parseFloat(s.admission_fee || 0) - parseFloat(s.admission_waiver || 0);
        } else if (s.student_type === 'library') {
            const admFee = parseFloat(s.admission_fee || 0);
            const admWaiver = parseFloat(s.admission_fee_waiver || 0);
            admissionFee = admFee > 0 ? Math.max(0, admFee - admWaiver) : admWaiver;
        } else {
            // degree or candidate
            admissionFee = parseFloat(s.admission_fee || 0) - parseFloat(s.admission_waiver || 0);
        }

        const isFirstPayment = !s.last_paid_month;
        const firstPaymentNote = isFirstPayment && admissionFee > 0
            ? 'First payment includes Admission Fee (Rs ' + admissionFee.toFixed(2) + ') + Monthly Fee (Rs ' + monthlyFee.toFixed(2) + ')'
            : '';

        // Update base fee display
        document.getElementById('feeModalBaseFee').value = isFirstPayment && admissionFee > 0
            ? 'Admission: Rs ' + admissionFee.toFixed(2) + ' + Monthly: Rs ' + monthlyFee.toFixed(2)
            : 'Rs ' + monthlyFee.toFixed(2);

        document.getElementById('feeModalStatus').value = 'paid';
        document.getElementById('feeModalRecipient').value = '';
        document.getElementById('feeModalDepositor').value = '';
        document.getElementById('feeModalAmount').value = 'Rs 0.00';

        // Fetch unpaid months
        var container = document.getElementById('feeModalMonthsContainer');
        container.innerHTML = '<span style="color:var(--gray-400);font-size:.85rem;">Loading months...</span>';

        var params = 'unpaid_months=1&student_type=' + s.student_type;
        if (s.student_type === 'course') {
            params += '&student_id=' + s.source_id;
        } else if (s.student_type === 'library') {
            params += '&library_student_id=' + s.source_id;
        } else if (s.student_type === 'degree') {
            params += '&degree_student_id=' + s.source_id;
        } else if (s.student_type === 'candidate') {
            params += '&candidate_id=' + s.source_id;
        }

        fetch('php/fee_transactions.php?' + params)
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data.success || !data.months || !data.months.length) {
                    container.innerHTML = '<span style="color:var(--gray-400);font-size:.85rem;">All months are paid up.</span>';
                    return;
                }
                var html = '';
                data.months.forEach(function (m) {
                    var labelClass = m.overdue ? 'overdue' : (m.advance ? 'advance' : 'current');
                    html += '<label style="display:flex;align-items:center;gap:.5rem;padding:4px 0;cursor:pointer;">' +
                        '<input type="checkbox" class="month-checkbox" value="' + m.value + '" data-overdue="' + m.overdue + '" style="cursor:pointer;">' +
                        '<span class="month-label ' + labelClass + '">' + m.label + '</span>' +
                        '</label>';
                });
                html += '<hr style="border:none;border-top:1px dashed var(--gray-300);margin:4px 0;"><div style="font-size:.85rem;color:var(--gray-500);">Monthly Fee: Rs ' + monthlyFee.toFixed(2) + ' × <span id="selectedMonthCount">0</span> month(s)</div>';
                container.innerHTML = html;

                // Add event listeners to checkboxes
                container.querySelectorAll('.month-checkbox').forEach(function (cb) {
                    cb.addEventListener('change', function () {
                        updateFeeTotal(monthlyFee, admissionFee, isFirstPayment, firstPaymentNote);
                    });
                });

                // Auto-select overdue months by default
                container.querySelectorAll('.month-checkbox[data-overdue="1"]').forEach(function (cb) {
                    cb.checked = true;
                });
                updateFeeTotal(monthlyFee, admissionFee, isFirstPayment, firstPaymentNote);
            })
            .catch(function () {
                container.innerHTML = '<span style="color:var(--danger);font-size:.85rem;">Error loading months.</span>';
            });

        var msgEl = document.getElementById('feeFormMsg');
        if (firstPaymentNote) {
            msgEl.textContent = firstPaymentNote;
            msgEl.style.display = 'block';
            msgEl.className = 'form-message';
            msgEl.style.color = '#065f46';
            msgEl.style.background = '#d1fae5';
            msgEl.style.padding = '.5rem';
            msgEl.style.borderRadius = '.375rem';
            msgEl.style.marginBottom = '.5rem';
        } else {
            msgEl.style.display = 'none';
        }

        document.getElementById('feeModal').style.display = 'flex';
    };

    function updateFeeTotal(monthlyFee, admissionFee, isFirstPayment, firstPaymentNote) {
        var cbs = document.querySelectorAll('#feeModalMonthsContainer .month-checkbox:checked');
        var count = cbs.length;
        document.getElementById('selectedMonthCount').textContent = count;
        var total = count * monthlyFee;
        if (isFirstPayment && count > 0 && admissionFee > 0) {
            total += admissionFee;
        }
        document.getElementById('feeModalAmount').value = 'Rs ' + total.toFixed(2);
    }

    window.saveFeeTransaction = async function () {
        const s = _feeModalContext;
        if (!s) return;

        var cbs = document.querySelectorAll('#feeModalMonthsContainer .month-checkbox:checked');
        var months = [];
        cbs.forEach(function (cb) { months.push(cb.value); });

        const status = document.getElementById('feeModalStatus').value;
        const recipient = document.getElementById('feeModalRecipient').value;
        const depositor = document.getElementById('feeModalDepositor').value;

        if (!months.length) {
            showFeeMsg('Select at least one month.', 'error');
            return;
        }
        if (status === 'paid' && !recipient.trim()) {
            showFeeMsg('Recipient name is required.', 'error');
            return;
        }

        var totalStr = document.getElementById('feeModalAmount').value;
        var totalAmount = parseFloat(totalStr.replace('Rs ', '')) || 0;

        const monthlyFee = parseFloat(s.base_fee || 0);

        const payload = {
            student_type: s.student_type,
            months: months,
            amount: totalAmount,
            single_amount: monthlyFee,
            status: status,
            recipient_name: recipient,
            depositor_name: depositor
        };

        if (s.student_type === 'course') {
            payload.student_id = s.source_id;
        } else if (s.student_type === 'library') {
            payload.library_student_id = s.source_id;
        } else if (s.student_type === 'degree') {
            payload.degree_student_id = s.source_id;
        } else if (s.student_type === 'candidate') {
            payload.candidate_id = s.source_id;
        }

        try {
            const resp = await fetch('php/fee_transactions.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const result = await resp.json();
            if (result.success) {
                if (status === 'paid') {
                    generateFeeInvoice(s, {
                        months: months,
                        status: status,
                        amount: totalAmount,
                        monthlyFee: monthlyFee,
                        recipient: recipient,
                        depositor: depositor,
                        batchId: result.batch_id,
                        transactionId: result.ids && result.ids.length ? result.ids[0] : null
                    });
                }
                document.getElementById('feeModal').style.display = 'none';
                showToast('Fee transaction saved!');
                loadFeeStats();
                loadFeeStudents();
            } else {
                showFeeMsg(result.message || 'Failed.', 'error');
            }
        } catch (_) {
            showFeeMsg('Connection error.', 'error');
        }
    };

    function showFeeMsg(msg, type) {
        const el = document.getElementById('feeFormMsg');
        if (!el) return;
        el.textContent = msg;
        el.style.display = 'block';
        el.style.color = type === 'error' ? 'var(--danger)' : 'var(--success)';
    }

    // Print receipt for already-paid student
    window.printReceipt = function (sourceId, studentType) {
        const s = feeStudents.find(st => st.source_id === sourceId && st.student_type === studentType);
        if (!s) {
            showToast('Student not found.', 'error');
            return;
        }
        if (s.last_status !== 'paid') {
            showToast('No receipt available for this student.', 'error');
            return;
        }
        generateFeeInvoice(s, {
            months: [s.last_paid_month || s.current_paid_month || ''],
            status: 'paid',
            amount: parseFloat(s.last_amount || s.base_fee || 0),
            monthlyFee: parseFloat(s.base_fee || 0),
            recipient: s.last_recipient || s.current_recipient || '',
            depositor: s.last_depositor || s.current_depositor || '',
            transactionId: s.current_transaction_id
        });
    };

    // ============================================================
    //  CHALLAN GENERATION (jsPDF)
    // ============================================================
    window.generateChallan = function (sourceId, studentType) {
        const s = feeStudents.find(st => st.source_id === sourceId && st.student_type === studentType);
        if (!s) { showToast('Student not found.', 'error'); return; }

        if (typeof window.jspdf === 'undefined') {
            showToast('PDF library not loaded. Please refresh.', 'error');
            return;
        }

        _challanContext = s;

        // Compute admission fee same as openFeeModal (only for new entries with admission set)
        var admFee = 0;
        if (!s.last_paid_month) {
            if (s.student_type === 'course') {
                admFee = Math.max(0, parseFloat(s.admission_fee || 0) - parseFloat(s.admission_waiver || 0));
            } else if (s.student_type === 'library') {
                const aFee = parseFloat(s.admission_fee || 0);
                const aWvr = parseFloat(s.admission_fee_waiver || 0);
                admFee = aFee > 0 ? Math.max(0, aFee - aWvr) : 0;
            } else {
                admFee = Math.max(0, parseFloat(s.admission_fee || 0) - parseFloat(s.admission_waiver || 0));
            }
        }
        s._netAdmissionFee = admFee;

        document.getElementById('challanModalName').value = s.student_name;
        document.getElementById('challanModalCourse').value = s.course_or_library || '';
        document.getElementById('challanModalAdmissionFee').value = admFee > 0 ? 'Rs ' + admFee.toFixed(2) : 'N/A';
        document.getElementById('challanModalFee').value = 'Rs ' + parseFloat(s.base_fee || 0).toFixed(2);
        document.getElementById('challanModalTotal').value = 'Rs 0.00';

        var container = document.getElementById('challanModalMonths');
        container.innerHTML = '<span style="color:var(--gray-400);font-size:.85rem;">Loading months...</span>';

        var params = 'unpaid_months=1&student_type=' + s.student_type;
        if (s.student_type === 'course') {
            params += '&student_id=' + s.source_id;
        } else if (s.student_type === 'library') {
            params += '&library_student_id=' + s.source_id;
        } else if (s.student_type === 'degree') {
            params += '&degree_student_id=' + s.source_id;
        } else if (s.student_type === 'candidate') {
            params += '&candidate_id=' + s.source_id;
        }

        fetch('php/fee_transactions.php?' + params)
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data.success || !data.months || !data.months.length) {
                    container.innerHTML = '<span style="color:var(--gray-400);font-size:.85rem;">No unpaid fees for this student.</span>';
                    return;
                }
                var html = '';
                data.months.forEach(function (m) {
                    var labelClass = m.overdue ? 'overdue' : (m.advance ? 'advance' : 'current');
                    var checked = m.overdue ? 'checked' : '';
                    html += '<label style="display:flex;align-items:center;gap:.5rem;padding:4px 0;cursor:pointer;">' +
                        '<input type="checkbox" class="challan-month-cb" value="' + m.value + '" data-label="' + m.label + '" ' + checked + ' style="cursor:pointer;">' +
                        '<span class="month-label ' + labelClass + '">' + m.label + '</span>' +
                        '</label>';
                });
                container.innerHTML = html;

                container.querySelectorAll('.challan-month-cb').forEach(function (cb) {
                    cb.addEventListener('change', updateChallanTotal);
                });
                updateChallanTotal();

                document.getElementById('challanModal').style.display = 'flex';
            })
            .catch(function () {
                container.innerHTML = '<span style="color:var(--danger);font-size:.85rem;">Error loading months.</span>';
            });
    };

    var _challanContext = null;

    function updateChallanTotal() {
        var s = _challanContext;
        if (!s) return;
        var cbs = document.querySelectorAll('#challanModalMonths .challan-month-cb:checked');
        var count = cbs.length;
        var monthlyTotal = count * parseFloat(s.base_fee || 0);
        var admFee = s._netAdmissionFee || 0;
        var total = monthlyTotal + admFee;
        var parts = [];
        if (count > 0) parts.push(count + ' month(s)');
        if (admFee > 0) parts.push('Adm: Rs ' + admFee.toFixed(2));
        document.getElementById('challanModalTotal').value = 'Rs ' + total.toFixed(2) + ' (' + parts.join(', ') + ')';
    }

    function buildChallanPdf(student, months) {
        var monthlyFee = parseFloat(student.base_fee || 0);
        var admFee = student._netAdmissionFee || 0;
        var totalAmount = (months.length * monthlyFee) + admFee;

        // Preload logo and stamp
        var loaded = { logo: null, stamp: null };
        var pending = 2;
        var fallbackTimer = setTimeout(function () { renderChallan(loaded.logo, loaded.stamp); }, 4000);

        function tryLoad() {
            if (--pending <= 0) { clearTimeout(fallbackTimer); renderChallan(loaded.logo, loaded.stamp); }
        }

        var logoImg = new Image();
        logoImg.crossOrigin = 'anonymous';
        logoImg.onload = function () { loaded.logo = logoImg; tryLoad(); };
        logoImg.onerror = function () { loaded.logo = null; tryLoad(); };
        logoImg.src = 'assets/logo.png';

        var stampImg = new Image();
        stampImg.crossOrigin = 'anonymous';
        stampImg.onload = function () { loaded.stamp = stampImg; tryLoad(); };
        stampImg.onerror = function () { loaded.stamp = null; tryLoad(); };
        stampImg.src = 'assets/stamp.png';

        function renderChallan(logo, stamp) {
            try {
                const { jsPDF } = window.jspdf;
                const doc = new jsPDF({ unit: 'mm', format: 'a4' });

                const pageW = 210;
                const margin = 15;
                const contentW = pageW - margin * 2;
                const black = [0, 0, 0];
                const headerBg = [229, 229, 229];
                const sectionColor = [102, 102, 102];
                const rowBg = [245, 245, 245];
                const tblHeaderBg = [211, 211, 211];
                const grayColor = [107, 114, 128];

                const prefix = student.student_type === 'library' ? 'Lib' : (student.student_type === 'degree' ? 'Deg' : 'Crs');
                const challanNo = 'EDU/Challan/' + prefix + String(student.source_id).padStart(3, '0');

                function drawChallanCopy(startY, copyLabel) {
                    let y = startY;
                    var now = new Date();
                    var dueDate = new Date(now.getFullYear(), now.getMonth(), 5);
                    var isLate = now > dueDate;
                    var dueDateStr = dueDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

                    // === HEADER ===
                    doc.setFillColor(...headerBg);
                    doc.rect(margin, y, contentW, 20, 'F');
                    doc.setDrawColor(...black);
                    doc.setLineWidth(0.4);
                    doc.rect(margin, y, contentW, 20, 'S');
                    doc.setTextColor(...black);

                    var logoX = margin + 2;
                    if (logo) {
                        try { doc.addImage(logo, 'PNG', logoX, y + 2, 14, 14); } catch (_) {}
                        logoX = margin + 20;
                    }
                    doc.setFontSize(11);
                    doc.setFont(undefined, 'bold');
                    doc.text('FEE CHALLAN', logoX, y + 14);

                    doc.setFontSize(6);
                    doc.setFont(undefined, 'normal');
                    doc.text('Challan #: ' + challanNo, pageW - margin - 2, y + 5, { align: 'right' });
                    doc.text('Date: ' + new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), pageW - margin - 2, y + 11, { align: 'right' });
                    doc.text('Due: ' + dueDateStr, pageW - margin - 2, y + 17, { align: 'right' });

                    // Copy label
                    doc.setTextColor(...sectionColor);
                    doc.setFontSize(9);
                    doc.setFont(undefined, 'bold');
                    doc.text(copyLabel, pageW - margin - 2, y + 23, { align: 'right' });
                    doc.setTextColor(0, 0, 0);
                    doc.setFont(undefined, 'normal');

                    y += 22;

                    // === STUDENT DETAILS ===
                    doc.setDrawColor(...black);
                    doc.setLineWidth(0.3);
                    doc.line(margin, y, pageW - margin, y);
                    y += 3;

                    doc.setFontSize(8);
                    doc.setTextColor(...sectionColor);
                    doc.setFont(undefined, 'bold');
                    doc.text('Student Details', margin, y);
                    y += 5;

                    doc.setFontSize(6);
                    doc.setTextColor(0, 0, 0);
                    doc.setFont(undefined, 'normal');

                    var allDetails = [
                        ['Student Name', student.student_name],
                        ['Father Name', student.father_name || '-'],
                        ['Education', student.education || '-'],
                        ['Course', student.course_or_library || '-'],
                        ['WhatsApp', student.parents_whatsapp_number || '-'],
                        ['Monthly Fee', 'Rs ' + monthlyFee.toFixed(2)],
                        ['Admission Fee', admFee > 0 ? 'Rs ' + admFee.toFixed(2) : 'N/A']
                    ];

                    for (var di = 0; di < allDetails.length; di++) {
                        var label = allDetails[di][0], value = allDetails[di][1];
                        doc.setFillColor(...rowBg);
                        doc.rect(margin, y - 2, contentW * 0.3, 4.5, 'F');
                        doc.setDrawColor(...black);
                        doc.setLineWidth(0.15);
                        doc.rect(margin, y - 2, contentW * 0.3, 4.5, 'S');
                        doc.setTextColor(...sectionColor);
                        doc.text(label, margin + 1, y);
                        doc.setTextColor(0, 0, 0);
                        doc.text(String(value), margin + contentW * 0.3 + 3, y);
                        y += 5;
                    }

                    y += 2;

                    // === UNPAID MONTHS TABLE ===
                    doc.setFillColor(...tblHeaderBg);
                    doc.rect(margin, y - 1, contentW, 5.5, 'F');
                    doc.setDrawColor(...black);
                    doc.setLineWidth(0.4);
                    doc.rect(margin, y - 1, contentW, 5.5, 'S');
                    doc.setTextColor(0, 0, 0);
                    doc.setFontSize(7);
                    doc.setFont(undefined, 'bold');

                    var c1 = margin + 2;
                    var c2 = margin + 10;
                    var c3 = margin + contentW * 0.45;
                    var c4 = margin + contentW * 0.75;

                    doc.text('#', c1, y + 2.5);
                    doc.text('Month', c2, y + 2.5);
                    doc.text('Amount', c3, y + 2.5);
                    doc.text('Status', c4, y + 2.5);
                    y += 8;

                    doc.setFont(undefined, 'normal');
                    doc.setTextColor(0, 0, 0);
                    doc.setFontSize(7);

                    if (admFee > 0) {
                        doc.text('1', c1, y);
                        doc.text('Admission Fee', c2, y);
                        doc.text('Rs ' + admFee.toFixed(2), c3, y);
                        doc.setFont(undefined, 'bold');
                        doc.text('UNPAID', c4, y);
                        doc.setFont(undefined, 'normal');
                        y += 5.5;
                    }

                    months.forEach(function (m, idx) {
                        var num = admFee > 0 ? idx + 2 : idx + 1;
                        doc.text(String(num), c1, y);
                        doc.text(m.label, c2, y);
                        doc.text('Rs ' + monthlyFee.toFixed(2), c3, y);
                        doc.setFont(undefined, 'bold');
                        doc.text('UNPAID', c4, y);
                        doc.setFont(undefined, 'normal');
                        y += 5.5;
                    });

                    // Table bottom line
                    doc.setDrawColor(...black);
                    doc.setLineWidth(0.15);
                    doc.line(margin, y, pageW - margin, y);

                    y += 3;

                    // === TOTAL ===
                    doc.setDrawColor(...black);
                    doc.line(margin, y, pageW - margin, y);
                    y += 3;
                    doc.setFontSize(8);
                    doc.setFont(undefined, 'bold');
                    doc.text('Total Amount Due:', margin + 2, y);
                    doc.text('Rs ' + totalAmount.toFixed(2), pageW - margin - 2, y, { align: 'right' });
                    y += 5;

                    doc.setFontSize(5.5);
                    doc.setFont(undefined, 'normal');
                    doc.setTextColor(...sectionColor);
                    doc.text('(in words): Rupees ' + numberToWords(totalAmount) + ' only', margin + 2, y);
                    y += 4;

                    // === PAYMENT DETAILS ===
                    doc.setDrawColor(...black);
                    doc.setLineWidth(0.3);
                    doc.line(margin, y, pageW - margin, y);
                    y += 2;
                    doc.setFontSize(7);
                    doc.setTextColor(...sectionColor);
                    doc.setFont(undefined, 'bold');
                    doc.text('Payment Details', margin, y);
                    y += 5;

                    doc.setFontSize(6);
                    doc.setTextColor(0, 0, 0);
                    doc.setFont(undefined, 'normal');

                    var payLines = [
                        ['Recipient:', '_________________'],
                        ['Depositor:', '_________________'],
                        ['Authorized by:', admin.role || 'Administrator']
                    ];
                    for (var pi = 0; pi < payLines.length; pi++) {
                        doc.setTextColor(...sectionColor);
                        doc.text(payLines[pi][0], margin, y);
                        doc.setTextColor(0, 0, 0);
                        if (payLines[pi][1]) doc.text(payLines[pi][1], margin + contentW * 0.35, y);
                        y += 5;
                    }

                    // Late payment notice
                    if (isLate) {
                        y += 4;
                        doc.setFontSize(6);
                        doc.setTextColor(220, 38, 38);
                        doc.setFont(undefined, 'bold');
                        doc.text('Note: Payment is overdue. A 10% penalty will be added to the total amount.', margin, y);
                        doc.setFont(undefined, 'normal');
                        doc.setTextColor(0, 0, 0);
                    }

                    // Stamp at bottom-right
                    if (stamp) {
                        doc.saveGraphicsState();
                        doc.setGState(new doc.GState({ opacity: 0.35 }));
                        try { doc.addImage(stamp, 'PNG', pageW - margin - 20, y - 8, 20, 20); } catch (_) {}
                        doc.restoreGraphicsState();
                    }

                    return y;
                }

                // Draw first copy (Student Copy)
                var yEnd = drawChallanCopy(margin, 'STUDENT COPY');

                // Separator line
                yEnd += 4;
                doc.setDrawColor(...grayColor);
                doc.setLineWidth(0.2);
                doc.setLineDashPattern([2, 2], 0);
                doc.line(margin, yEnd, pageW - margin, yEnd);
                doc.setLineDashPattern([], 0);
                yEnd += 6;

                // Draw second copy (Office Copy)
                drawChallanCopy(yEnd, 'OFFICE COPY');

                // === FOOTER at bottom of page ===
                doc.setDrawColor(...grayColor);
                doc.setLineWidth(0.3);
                doc.line(margin, 285, pageW - margin, 285);
                doc.setFontSize(6);
                doc.setTextColor(...grayColor);
                doc.setFont(undefined, 'normal');
                doc.text('HRM & Admin Management System — Fee Challan | ' + new Date().toLocaleString(), margin, 289);
                doc.text('Officially generated by the HRM Admin System, developed by EduTech Solutions. (IT Team)', margin, 293);
                doc.text('For verification and support, visit www.edutechsolutionpk.com or email info@edutechsolutionpk.com', margin, 297);

                doc.save('Fee_Challan_' + student.student_name.replace(/\s+/g, '_') + '.pdf');
                showToast('Challan PDF downloaded!');
            } catch (e) {
                showToast('Challan PDF error: ' + e.message, 'error');
            }
        }
    }

    function numberToWords(num) {
        if (num === 0) return 'Zero';
        var a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
        var b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
        var fn = function (n) {
            if (n < 20) return a[n];
            if (n < 100) return b[Math.floor(n / 10)] + (n % 10 ? ' ' + a[n % 10] : '');
            if (n < 1000) return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' and ' + fn(n % 100) : '');
            return fn(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 ? ' ' + fn(n % 1000) : '');
        };
        return fn(Math.floor(num));
    }



    // ============================================================
    //  PDF INVOICE GENERATION (jsPDF)
    // ============================================================
    function generateFeeInvoice(student, tx) {
        if (typeof window.jspdf === 'undefined') {
            showToast('PDF library not loaded. Please refresh.', 'error');
            return;
        }

        // Preload images then generate PDF
        var loaded = { logo: null, stamp: null };
        var pending = 2;
        var fallbackTimer = setTimeout(function () { buildPdf(loaded.logo, loaded.stamp); }, 4000);

        function tryBuild() {
            if (--pending <= 0) { clearTimeout(fallbackTimer); buildPdf(loaded.logo, loaded.stamp); }
        }

        var logoImg = new Image();
        logoImg.crossOrigin = 'anonymous';
        logoImg.onload = function () { loaded.logo = logoImg; tryBuild(); };
        logoImg.onerror = function () { loaded.logo = null; tryBuild(); };
        logoImg.src = 'assets/logo.png';

        var stampImg = new Image();
        stampImg.crossOrigin = 'anonymous';
        stampImg.onload = function () { loaded.stamp = stampImg; tryBuild(); };
        stampImg.onerror = function () { loaded.stamp = null; tryBuild(); };
        stampImg.src = 'assets/stamp.png';

        function buildPdf(logo, stamp) {
            try {
                const { jsPDF } = window.jspdf;
                const doc = new jsPDF({ unit: 'mm', format: 'a4' });

            const pageW = 210;
            const margin = 15;
            const contentW = pageW - margin * 2;

            const primaryColor = [50, 50, 50];
            const grayColor = [107, 114, 128];
            const lightGray = [243, 244, 246];

            function drawCopy(startY, copyLabel, borderStyle) {
                let y = startY;
                const black = [0, 0, 0];
                const headerBg = [229, 229, 229];
                const sectionColor = [102, 102, 102];
                const rowBg = [245, 245, 245];
                const tblHeaderBg = [211, 211, 211];

                // === HEADER ===
                doc.setFillColor(...headerBg);
                doc.rect(margin, y, contentW, 24, 'F');
                doc.setDrawColor(...black);
                doc.setLineWidth(0.4);
                doc.rect(margin, y, contentW, 24, 'S');

                var logoX = margin + 2;
                if (logo) {
                    try { doc.addImage(logo, 'PNG', logoX, y + 4, 16, 16); } catch (_) {}
                    logoX = margin + 22;
                }
                doc.setTextColor(...black);
                doc.setFontSize(14);
                doc.setFont(undefined, 'bold');
                doc.text('FEE INVOICE', logoX, y + 9);

                doc.setFontSize(7);
                doc.setFont(undefined, 'normal');
                doc.text('Invoice #: INV/EDU-' + String(tx.transactionId || 1).padStart(4, '0'), pageW - margin - 2, y + 6, { align: 'right' });
                doc.text('Date: ' + new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), pageW - margin - 2, y + 13, { align: 'right' });
                var monthsDisplay = tx.months ? tx.months.join(', ') : (tx.monthYear || '');
                if (monthsDisplay.length > 40) monthsDisplay = monthsDisplay.substring(0, 37) + '...';
                doc.text('Months: ' + monthsDisplay, pageW - margin - 2, y + 20, { align: 'right' });

                var challanPrefix = student.student_type === 'library' ? 'Lib' : (student.student_type === 'degree' ? 'Deg' : (student.student_type === 'candidate' ? 'Can' : 'Crs'));
                var challanRef = 'EDU/Challan/' + challanPrefix + String(student.source_id).padStart(3, '0');
                doc.text('Challan Ref: ' + challanRef, pageW - margin - 2, y + 24, { align: 'right' });

                // Copy label
                doc.setTextColor(...sectionColor);
                doc.setFontSize(9);
                doc.setFont(undefined, 'bold');
                doc.text(copyLabel, pageW - margin - 2, y + 28, { align: 'right' });
                doc.setTextColor(0, 0, 0);
                doc.setFont(undefined, 'normal');

                y += 26;

                // === STUDENT DETAILS ===
                doc.setDrawColor(...black);
                doc.setLineWidth(0.4);
                doc.line(margin, y, pageW - margin, y);
                y += 3;

                doc.setFontSize(9);
                doc.setTextColor(...sectionColor);
                doc.setFont(undefined, 'bold');
                doc.text('Student Details', margin, y);
                y += 6;

                doc.setFontSize(7);
                doc.setTextColor(0, 0, 0);
                doc.setFont(undefined, 'normal');

                const details = [
                    ['Student Name', student.student_name],
                    ['Father Name', student.father_name || '-'],
                    ['Education', student.education || '-'],
                    ['Course', student.course_or_library || '-'],
                    ['WhatsApp', student.parents_whatsapp_number || '-']
                ];

                for (const [label, value] of details) {
                    doc.setFillColor(...rowBg);
                    doc.rect(margin, y - 3, contentW * 0.32, 5.5, 'F');
                    doc.setDrawColor(...black);
                    doc.setLineWidth(0.15);
                    doc.rect(margin, y - 3, contentW * 0.32, 5.5, 'S');
                    doc.setTextColor(...sectionColor);
                    doc.text(label, margin + 2, y);
                    doc.setTextColor(0, 0, 0);
                    doc.text(String(value), margin + contentW * 0.32 + 4, y);
                    y += 6.5;
                }

                y += 2;

                // === FEE TABLE (dynamic column widths) ===
                var cellPad = 3;
                var colS = margin;
                var colW = contentW;

                // Description:58%  Amount:22%  Status:20%
                var cDefs = [
                    { pct: 58, align: 'left'   },
                    { pct: 22, align: 'right'  },
                    { pct: 20, align: 'center' }
                ];

                var colX = [];
                var cx = colS;
                cDefs.forEach(function (d) {
                    colX.push(cx);
                    cx += colW * d.pct / 100;
                });

                function invGridLine(yPos, lw) {
                    doc.setDrawColor(...black);
                    doc.setLineWidth(lw || 0.15);
                    doc.line(colS, yPos, colS + colW, yPos);
                }

                // Table header
                var headerH = 6;
                doc.setFillColor(...tblHeaderBg);
                doc.rect(colS, y - 1, colW, headerH, 'F');
                doc.setDrawColor(...black);
                doc.setLineWidth(0.5);
                doc.rect(colS, y - 1, colW, headerH, 'S');
                doc.setTextColor(0, 0, 0);
                doc.setFontSize(7);
                doc.setFont(undefined, 'bold');

                var invHeaders = ['Description', 'Amount', 'Status'];
                invHeaders.forEach(function (h, i) {
                    doc.text(h, colX[i] + (i === 0 ? cellPad : colW * cDefs[i].pct / 100 / 2), y + 2.5, { align: i === 0 ? 'left' : 'center' });
                });
                y += headerH + 2;

                doc.setFont(undefined, 'normal');
                doc.setTextColor(0, 0, 0);
                doc.setFontSize(7);

                var rowH = 6;
                var invRows = [];

                var monthlyFee = parseFloat(tx.monthlyFee || student.base_fee || 0);
                var statusText = tx.status.charAt(0).toUpperCase() + tx.status.slice(1);

                if (tx.months && tx.months.length > 0) {
                    var monthlyTotal = monthlyFee * tx.months.length;
                    var showAdmission = tx.amount > monthlyTotal && tx.amount > monthlyFee;

                    if (showAdmission) {
                        var admFee = tx.amount - monthlyTotal;
                        invRows.push({ cells: ['Admission Fee', 'Rs ' + admFee.toFixed(2), statusText] });
                    }

                    var displayMonths = tx.months;
                    if (displayMonths.length > 14) displayMonths = displayMonths.slice(0, 14);
                    displayMonths.forEach(function (m) {
                        invRows.push({ cells: [m + ' - Fee', 'Rs ' + monthlyFee.toFixed(2), statusText] });
                    });
                    if (tx.months.length > 14) {
                        invRows.push({ cells: ['... and ' + (tx.months.length - 14) + ' more month(s)', '', ''], dim: true });
                    }
                } else {
                    var netAdmission = 0;
                    if (!student.last_paid_month) {
                        if (student.student_type === 'course') {
                            netAdmission = Math.max(0, parseFloat(student.admission_fee || 0) - parseFloat(student.admission_waiver || 0));
                        } else {
                            var libAdm = parseFloat(student.admission_fee || 0);
                            var libWaiver = parseFloat(student.admission_fee_waiver || 0);
                            netAdmission = libAdm > 0 ? Math.max(0, libAdm - libWaiver) : 0;
                        }
                    }
                    var hasAdmission = netAdmission > 0 && tx.amount >= monthlyFee + netAdmission;

                    if (hasAdmission) {
                        invRows.push({ cells: ['Admission Fee', 'Rs ' + netAdmission.toFixed(2), statusText] });
                        invRows.push({ cells: [(tx.monthYear || '') + ' - Monthly Fee', 'Rs ' + monthlyFee.toFixed(2), statusText] });
                    } else {
                        invRows.push({ cells: [(tx.monthYear || '') + ' - Fee', 'Rs ' + tx.amount.toFixed(2), statusText] });
                    }
                }

                invRows.forEach(function (row, ri) {
                    var rowY = y;
                    if (ri % 2 === 1) {
                        doc.setFillColor(250, 250, 250);
                        doc.rect(colS, rowY, colW, rowH, 'F');
                    }
                    doc.setDrawColor(...black);
                    doc.setLineWidth(0.15);
                    cDefs.forEach(function (d, ci) {
                        doc.line(colX[ci], rowY, colX[ci], rowY + rowH);
                    });
                    if (ri === invRows.length - 1) {
                        doc.line(colS, rowY + rowH, colS + colW, rowY + rowH);
                    }
                    doc.line(colS, rowY, colS + colW, rowY);

                    doc.setFont(undefined, row.dim ? 'normal' : 'bold');
                    if (row.dim) doc.setTextColor(...sectionColor);
                    row.cells.forEach(function (txt, ci) {
                        if (!txt) return;
                        var align = ci === 0 ? 'left' : 'center';
                        var xPos = ci === 0 ? colX[ci] + cellPad : colX[ci] + colW * cDefs[ci].pct / 100 / 2;
                        doc.text(txt, xPos, rowY + rowH - 1.5, { align: align });
                    });
                    doc.setTextColor(0, 0, 0);
                    y += rowH;
                });

                y += 3;

                // === TOTAL (double border) ===
                var totalBoxH = 10;
                doc.setDrawColor(...black);
                doc.setLineWidth(0.6);
                doc.rect(colS, y, colW, totalBoxH, 'S');
                doc.rect(colS + 1.5, y + 1.5, colW - 3, totalBoxH - 3, 'S');
                doc.setFontSize(9);
                doc.setFont(undefined, 'bold');
                doc.text('Total Amount:', colS + cellPad, y + 7);
                doc.text('Rs ' + tx.amount.toFixed(2), colS + colW - cellPad, y + 7, { align: 'right' });
                y += totalBoxH + 4;

                // === PAYMENT INFO ===
                if (tx.recipient || tx.depositor || stamp) {
                    doc.setDrawColor(...black);
                    doc.setLineWidth(0.3);
                    doc.line(colS, y, colS + colW, y);
                    y += 3;
                    doc.setFontSize(8);
                    doc.setTextColor(...sectionColor);
                    doc.setFont(undefined, 'bold');
                    doc.text('Payment Info', margin, y);
                    y += 5;

                    doc.setFontSize(7);
                    doc.setFont(undefined, 'normal');
                    doc.setTextColor(0, 0, 0);
                    var rx = margin;
                    if (tx.recipient) { doc.text('Recipient: ' + tx.recipient, rx, y); rx += contentW * 0.32; }
                    if (tx.depositor) { doc.text('Depositor: ' + tx.depositor, rx, y); rx += contentW * 0.32; }
                    var roleText = admin.role || 'Administrator';
                    doc.text('Authorized by: ' + roleText, rx, y);

                    // Paid Stamp Area
                    var stampBoxX = pageW - margin - 52;
                    var stampBoxY = y - 8;
                    var stampBoxW = 50;
                    var stampBoxH = 18;
                    doc.setDrawColor(...black);
                    doc.setLineWidth(0.3);
                    doc.setLineDashPattern([2, 2], 0);
                    doc.rect(stampBoxX, stampBoxY, stampBoxW, stampBoxH, 'S');
                    doc.setLineDashPattern([], 0);
                    doc.setFontSize(6);
                    doc.setTextColor(...sectionColor);
                    doc.text('PAID STAMP', stampBoxX + stampBoxW / 2, stampBoxY + stampBoxH / 2 + 1, { align: 'center' });

                    if (stamp) {
                        doc.saveGraphicsState();
                        doc.setGState(new doc.GState({ opacity: 0.35 }));
                        try { doc.addImage(stamp, 'PNG', stampBoxX + 15, stampBoxY + 2, 20, 14); } catch (_) {}
                        doc.restoreGraphicsState();
                    }
                    y += 8;
                }

                // Outer border for copy based on style
                var copyHeight = y - startY + 2;
                doc.setLineWidth(0.5);
                if (borderStyle === 'dashed') {
                    doc.setLineDashPattern([3, 3], 0);
                    doc.rect(margin - 2, startY - 1, contentW + 4, copyHeight + 2, 'S');
                    doc.setLineDashPattern([], 0);
                } else if (borderStyle === 'double') {
                    doc.rect(margin - 2, startY - 1, contentW + 4, copyHeight + 2, 'S');
                    doc.rect(margin - 0.5, startY + 0.5, contentW + 1, copyHeight - 1, 'S');
                } else {
                    doc.rect(margin - 2, startY - 1, contentW + 4, copyHeight + 2, 'S');
                }

                return y;
            }

            // Draw first copy (Student Copy — Solid Border)
            var yEnd = drawCopy(margin, 'STUDENT COPY', 'solid');

            // Separator line
            yEnd += 4;
            doc.setDrawColor(...grayColor);
            doc.setLineWidth(0.2);
            doc.setLineDashPattern([2, 2], 0);
            doc.line(margin, yEnd, pageW - margin, yEnd);
            doc.setLineDashPattern([], 0);
            yEnd += 6;

            // Draw second copy (Admin Record — Dashed Border)
            drawCopy(yEnd, 'OFFICE COPY', 'dashed');

            // Footer at bottom of page
            doc.setDrawColor(...grayColor);
            doc.setLineWidth(0.3);
            doc.line(margin, 285, pageW - margin, 285);
            doc.setFontSize(6);
            doc.setTextColor(...grayColor);
            doc.setFont(undefined, 'normal');
            doc.text('HRM & Admin Management System — Official Fee Invoice | ' + new Date().toLocaleString(), margin, 289);
            doc.text('Officially generated by the HRM Admin System, developed by EduTech Solutions. (IT Team)', margin, 293);
            doc.text('For verification and support, visit www.edutechsolutionpk.com or email info@edutechsolutionpk.com', margin, 297);

            var fileNameMonth = tx.months ? tx.months[0] : (tx.monthYear || '');
            doc.save('Fee_Invoice_' + student.student_name.replace(/\s+/g, '_') + '_' + fileNameMonth.replace(/\s+/g, '_') + '.pdf');
            showToast('Invoice PDF downloaded!');
                } catch (e) {
                    showToast('PDF generation error: ' + e.message, 'error');
                }
            }
        }

    // ============================================================
    //  STUDENTS PAGE (multi-course candidates)
    // ============================================================
    let candidates = [];
    let candidatesFiltered = [];

    function renderStudents() {
        mainContent.innerHTML = `
            <div class="page-section">
                <div class="section-toolbar">
                    <h3>All Students</h3>
                    <div style="display:flex;gap:.5rem;">
                        <button class="btn btn-sm btn-danger" id="deleteSelectedCandidatesBtn" style="display:none;">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                            </svg>
                            Delete Selected
                        </button>
                        <button class="btn btn-sm btn-secondary" id="studentsPrintListBtn">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>
                            </svg>
                            Print List
                        </button>
                        <button class="btn btn-sm btn-primary" id="addStudentBtn">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                            </svg>
                            Add Student
                        </button>
                    </div>
                </div>

                <div class="filter-bar" style="margin-bottom:.5rem;padding:0 .5rem;">
                    <div class="search-wrapper">
                        <svg class="search-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                        </svg>
                        <input type="text" id="candidateSearch" class="filter-input" placeholder="Search by name, father name or phone...">
                    </div>
                    <select id="candidateCourseFilter" class="filter-select">
                        <option value="">All Types</option>
                        <option value="completed">Completed</option>
                        <option value="left">Left</option>
                        <option value="library">Library</option>
                        <option value="degree">Degree Programs</option>
                    </select>
                    <select id="candidateBatchFilter" class="filter-select">
                        <option value="">All Batches</option>
                    </select>
                </div>

                <div class="table-wrapper">
                    <table class="data-table">
                        <colgroup>
                            <col style="width:3%"><col style="width:2%"><col style="width:16%"><col style="width:9%"><col style="width:22%"><col style="width:8%"><col style="width:5%"><col style="width:8%"><col style="width:8%"><col style="width:19%">
                        </colgroup>
                        <thead>
                            <tr>
                                <th>#</th>
                                <th><input type="checkbox" id="candidateSelectAll" title="Select all"></th>
                                <th>Student Name</th>
                                <th>WhatsApp</th>
                                <th>Courses</th>
                                <th>Monthly Fee</th>
                                <th>Source</th>
                                <th>Status</th>
                                <th>Enrolled</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody id="candidateTableBody">
                            <tr><td colspan="10" class="empty-cell">Loading...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Student Profile Modal -->
            <div class="modal-overlay" id="studentProfileModal" style="display:none;">
                <div class="modal modal-lg">
                    <div class="modal-header">
                        <h3 id="studentProfileTitle">Student Profile</h3>
                        <button class="modal-close" onclick="document.getElementById('studentProfileModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body" id="studentProfileBody" style="max-height:70vh;overflow-y:auto;"></div>
                    <div class="modal-footer" style="display:flex;gap:.5rem;justify-content:flex-end;padding:1rem;border-top:1px solid var(--border, #e5e7eb);">
                        <button class="btn btn-sm btn-secondary" onclick="document.getElementById('studentProfileModal').style.display='none'">Close</button>
                        <button class="btn btn-sm btn-warning" id="profileCertBtn" style="display:none;">Certificate</button>
                        <button class="btn btn-sm btn-primary" id="profileEditBtn">Edit Student</button>
                    </div>
                </div>
            </div>

            <!-- Add/Edit Student Modal -->
            <div class="modal-overlay" id="candidateModal" style="display:none;">
                <div class="modal modal-lg">
                    <div class="modal-header">
                        <h3 id="candidateModalTitle">Add Student</h3>
                        <button class="modal-close" onclick="document.getElementById('candidateModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <form id="candidateForm" class="modal-form">
                            <input type="hidden" id="candSource" value="candidate">
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Student Name *</label>
                                    <input type="text" id="candName" class="form-input" required>
                                </div>
                                <div class="form-group">
                                    <label>Father Name</label>
                                    <input type="text" id="candFather" class="form-input">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Education</label>
                                    <input type="text" id="candEducation" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>Age</label>
                                    <input type="number" id="candAge" class="form-input" min="1" max="120">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>WhatsApp Number</label>
                                    <input type="text" id="candWhatsapp" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>Parents WhatsApp</label>
                                    <input type="text" id="candParentsWhatsapp" class="form-input">
                                </div>
                            </div>
                            <div class="form-group">
                                <label>Address</label>
                                <textarea id="candAddress" class="form-input" rows="2"></textarea>
                            </div>

                            <hr style="border:none;border-top:1px solid var(--gray-200);margin:.75rem 0;">

                            <label style="font-weight:600;font-size:.9rem;display:block;margin-bottom:.5rem;">Courses Enrolled</label>
                            <div id="candidateCourseList" style="max-height:220px;overflow-y:auto;border:1px solid var(--gray-200);border-radius:6px;padding:.5rem;">
                                <p class="empty-cell" style="padding:.5rem;">Loading courses...</p>
                            </div>

                            <div id="candBatchBlock" style="display:none;margin-top:.5rem;">
                                <label style="font-weight:600;font-size:.9rem;display:block;margin-bottom:.25rem;">Batch</label>
                                <select id="candBatch" class="form-input">
                                    <option value="">No Batch / General</option>
                                </select>
                                <p style="font-size:.75rem;color:var(--gray-400);margin-top:.25rem;">Shown when a single course is selected. Optional.</p>
                            </div>

                            <div class="form-row" style="margin-top:.5rem;">
                                <div class="form-group">
                                    <label>Monthly Fee <span style="color:var(--gray-400);font-weight:400;font-size:.75rem;">(default per course)</span></label>
                                    <input type="number" id="candMonthlyFee" class="form-input" step="0.01" min="0" placeholder="Auto from course">
                                </div>
                                <div class="form-group">
                                    <label>Enroll Date</label>
                                    <input type="date" id="candEnrollDate" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>Completion Date</label>
                                    <input type="date" id="candCompletionDate" class="form-input">
                                </div>
                            </div>

                            <div class="form-row">
                                <div class="form-group">
                                    <label>Admission Fee (Rs)</label>
                                    <input type="number" id="candAdmissionFee" class="form-input" step="0.01" min="0" value="0">
                                </div>
                                <div class="form-group">
                                    <label>Admission Waiver (Rs)</label>
                                    <input type="number" id="candAdmissionWaiver" class="form-input" step="0.01" min="0" value="0">
                                </div>
                            </div>

                            <div style="margin-top:.5rem;font-size:.95rem;font-weight:600;color:var(--primary);">Total Monthly Fee: Rs <span id="candTotalFee">0.00</span></div>
                            <div style="font-size:.85rem;color:var(--gray-500);">Net Admission Fee: Rs <span id="candNetAdmFee">0.00</span></div>
                        </form>
                        <div id="candidateFormMsg" class="form-message" style="display:none;"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('candidateModal').style.display='none'">Cancel</button>
                        <button class="btn btn-primary" id="saveCandidateBtn">Save Student</button>
                    </div>
                </div>
            </div>
        `;

        loadCandidateCourseOptions();
        loadCandidates();
        // Load course list into filter dropdown
        (async function loadCandFilterCourses() {
            try {
                var r = await fetch('php/courses.php');
                var d = await r.json();
                if (d.success) courseOptions = d.courses || [];
            } catch (_) {}
            populateCandidateFilter();
        })();

        document.getElementById('addStudentBtn').addEventListener('click', function () {
            if (admin.role !== 'Super Admin') {
                showToast('Ask Super Admin to update this', 'error');
                return;
            }
            openCandidateModal();
        });
        document.getElementById('candidateSearch').addEventListener('input', filterCandidates);
        document.getElementById('candidateCourseFilter').addEventListener('change', filterCandidates);
        document.getElementById('candidateBatchFilter').addEventListener('change', filterCandidates);
        document.getElementById('saveCandidateBtn').addEventListener('click', saveCandidate);
        document.getElementById('studentsPrintListBtn').addEventListener('click', printCandidatesList);
        loadAllBatches();

        document.getElementById('candidateSelectAll').addEventListener('change', function () {
            document.querySelectorAll('.candidate-select').forEach(function (cb) {
                cb.checked = this.checked;
            }.bind(this));
            toggleDeleteSelectedBtn();
        });
        document.getElementById('candidateTableBody').addEventListener('change', function (e) {
            if (e.target.classList.contains('candidate-select')) toggleDeleteSelectedBtn();
            else if (e.target.classList.contains('cand-status')) {
                var row = e.target.closest('tr');
                var id = parseInt(row.dataset.id);
                var source = row.dataset.source;
                updateCandidateStatus(id, source, e.target.value);
            }
        });
        document.getElementById('deleteSelectedCandidatesBtn').addEventListener('click', deleteSelectedCandidates);
    }

    function populateCandidateFilter() {
        var sel = document.getElementById('candidateCourseFilter');
        if (!sel) return;
        var val = sel.value;
        sel.innerHTML = '<option value="">All Types</option><option value="completed">Completed</option><option value="left">Left</option><option value="library">Library</option><option value="degree">Degree Programs</option>';
        (courseOptions || []).forEach(function (c) {
            sel.innerHTML += '<option value="course_' + c.id + '">' + escHtml(c.name) + ' (' + c.code + ')</option>';
        });
        sel.value = val;
    }

    async function loadCandidateCourseOptions() {
        var container = document.getElementById('candidateCourseList');
        if (!container) return;
        try {
            var resp = await fetch('php/courses.php');
            var data = await resp.json();
            var courses = data.success ? (data.courses || []) : [];
            var html = '<div class="cand-course-item"><label style="display:flex;align-items:center;gap:.5rem;padding:.25rem 0;"><input type="checkbox" class="cand-course-cb" data-type="library" data-fees="0"> <strong>Library</strong> <span style="color:var(--gray-400);font-size:.8rem;">(Library Membership)</span></label><div class="cand-course-fee-row" style="display:none;padding:0 0 .25rem 1.5rem;font-size:.85rem;color:var(--gray-500);">Library Fee: <input type="number" class="cand-course-fee" step="0.01" min="0" value="0" style="width:90px;padding:2px 6px;border:1px solid var(--gray-300);border-radius:4px;margin-left:.25rem;"> Rs</div></div>';
            courses.forEach(function (c) {
                var fee = parseFloat(c.fees || 0);
                html += '<div class="cand-course-item"><label style="display:flex;align-items:center;gap:.5rem;padding:.25rem 0;"><input type="checkbox" class="cand-course-cb" data-type="course" data-course-id="' + c.id + '" data-fees="' + fee + '"> <span class="course-badge" style="background:' + getCourseColor(c.name) + ';padding:1px 6px;font-size:.7rem;">' + escHtml(c.code) + '</span> ' + escHtml(c.name) + ' <span style="color:var(--gray-400);font-size:.75rem;">(Rs ' + fee.toFixed(0) + ')</span></label><div class="cand-course-fee-row" style="display:none;padding:0 0 .25rem 1.5rem;font-size:.85rem;color:var(--gray-500);">Monthly Fee: <input type="number" class="cand-course-fee" step="0.01" min="0" value="' + fee.toFixed(2) + '" style="width:90px;padding:2px 6px;border:1px solid var(--gray-300);border-radius:4px;margin-left:.25rem;"> Rs</div></div>';
            });
            container.innerHTML = html;

            container.querySelectorAll('.cand-course-cb').forEach(function (cb) {
                cb.addEventListener('change', function () {
                    var row = this.closest('.cand-course-item').querySelector('.cand-course-fee-row');
                    if (row) row.style.display = this.checked ? 'block' : 'none';
                    updateCandTotalFee();
                    updateCandBatchDropdown();
                });
            });
            container.querySelectorAll('.cand-course-fee').forEach(function (inp) {
                inp.addEventListener('input', updateCandTotalFee);
            });
            document.getElementById('candAdmissionFee')?.addEventListener('input', updateCandTotalFee);
            document.getElementById('candAdmissionWaiver')?.addEventListener('input', updateCandTotalFee);
            updateCandTotalFee();
        } catch (_) {
            container.innerHTML = '<p class="empty-cell">Failed to load courses.</p>';
        }
    }

    function updateCandTotalFee() {
        var total = 0;
        document.querySelectorAll('.cand-course-cb:checked').forEach(function (cb) {
            var feeInput = cb.closest('.cand-course-item')?.querySelector('.cand-course-fee');
            total += parseFloat(feeInput ? feeInput.value : cb.dataset.fees) || 0;
        });
        var el = document.getElementById('candTotalFee');
        if (el) el.textContent = total.toFixed(2);

        var admFee = parseFloat(document.getElementById('candAdmissionFee')?.value) || 0;
        var admWvr = parseFloat(document.getElementById('candAdmissionWaiver')?.value) || 0;
        var netAdm = Math.max(0, admFee - admWvr);
        var admEl = document.getElementById('candNetAdmFee');
        if (admEl) admEl.textContent = netAdm.toFixed(2);
    }

    // Show the Batch dropdown only when exactly one non-library course is selected.
    function updateCandBatchDropdown() {
        var block = document.getElementById('candBatchBlock');
        var sel = document.getElementById('candBatch');
        if (!block || !sel) return;
        var checkedCourse = document.querySelectorAll('.cand-course-cb:checked:not([data-type="library"])');
        if (checkedCourse.length === 1) {
            var cid = checkedCourse[0].dataset.courseId;
            var list = batchesCache.filter(function (b) { return b.course_id == cid; });
            if (list.length) {
                var prev = sel.value;
                sel.innerHTML = '<option value="">No Batch / General</option>' +
                    list.map(function (b) { return '<option value="' + b.id + '">' + escHtml(b.batch_name) + '</option>'; }).join('');
                if (prev) sel.value = prev;
                block.style.display = 'block';
            } else {
                block.style.display = 'none';
                sel.innerHTML = '<option value="">No Batch / General</option>';
            }
        } else {
            block.style.display = 'none';
            sel.innerHTML = '<option value="">No Batch / General</option>';
        }
    }

    function openCandidateModal(data) {
        var isEdit = !!data;
        var source = data ? (data.source || 'candidate') : 'candidate';
        document.getElementById('candidateModalTitle').textContent = isEdit ? 'Edit Student' : 'Add Student';
        document.getElementById('candidateFormMsg').style.display = 'none';
        document.getElementById('saveCandidateBtn').dataset.editId = isEdit ? data.id : '';
        document.getElementById('candSource').value = source;

        document.getElementById('candName').value = isEdit ? data.student_name : '';
        document.getElementById('candFather').value = isEdit ? (data.father_name || '') : '';
        document.getElementById('candEducation').value = isEdit ? (data.current_education || '') : '';
        document.getElementById('candAge').value = isEdit ? (data.age || '') : '';
        document.getElementById('candWhatsapp').value = isEdit ? (data.whatsapp_number || '') : '';
        document.getElementById('candParentsWhatsapp').value = isEdit ? (data.parents_whatsapp_number || '') : '';
        document.getElementById('candAddress').value = isEdit ? (data.address || '') : '';

        document.getElementById('candAdmissionFee').value = isEdit ? parseFloat(data.admission_fee || 0).toFixed(2) : '0.00';
        document.getElementById('candAdmissionWaiver').value = isEdit ? parseFloat(data.admission_waiver || 0).toFixed(2) : '0.00';

        // Always show course checkboxes for all source types
        document.querySelectorAll('.cand-course-cb').forEach(function (cb) {
            cb.checked = false;
            var feeRow = cb.closest('.cand-course-item')?.querySelector('.cand-course-fee-row');
            var feeInput = cb.closest('.cand-course-item')?.querySelector('.cand-course-fee');
            if (feeRow) feeRow.style.display = 'none';
            if (isEdit && data.courses) {
                var matched = data.courses.some(function (cc) {
                    if (cb.dataset.type === 'library' && cc.is_library == 1) return true;
                    if (cb.dataset.type === 'course' && cc.course_id && cc.course_id == cb.dataset.courseId) return true;
                    return false;
                });
                cb.checked = matched;
                if (matched) {
                    var matchedCc = data.courses.find(function (cc) {
                        if (cb.dataset.type === 'library' && cc.is_library == 1) return true;
                        if (cb.dataset.type === 'course' && cc.course_id && cc.course_id == cb.dataset.courseId) return true;
                        return false;
                    });
                    if (feeInput && matchedCc) feeInput.value = parseFloat(matchedCc.fees || 0).toFixed(2);
                }
            }
            if (feeRow) feeRow.style.display = cb.checked ? 'block' : 'none';
        });

        updateCandBatchDropdown();
        var batchSel = document.getElementById('candBatch');
        if (batchSel && isEdit && data.batch_id) batchSel.value = data.batch_id;

        // Set monthly fee, dates - always visible now
        document.getElementById('candMonthlyFee').value = isEdit ? (data.base_fee || '') : '';
        document.getElementById('candEnrollDate').value = isEdit ? (data.enroll_date || '') : '';
        document.getElementById('candCompletionDate').value = isEdit ? (data.completion_date || '') : '';
        updateCandTotalFee();

        document.getElementById('candidateModal').style.display = 'flex';
    }

    async function saveCandidate() {
        var name = document.getElementById('candName').value.trim();
        if (!name) { showFormMsg2('Student name is required.', 'error'); return; }

        var source = document.getElementById('candSource').value;
        var editId = document.getElementById('saveCandidateBtn').dataset.editId;

        var payload = {
            student_name: name,
            father_name: document.getElementById('candFather').value.trim(),
            current_education: document.getElementById('candEducation').value.trim(),
            age: parseInt(document.getElementById('candAge').value) || 0,
            whatsapp_number: document.getElementById('candWhatsapp').value.trim(),
            parents_whatsapp_number: document.getElementById('candParentsWhatsapp').value.trim(),
            address: document.getElementById('candAddress').value.trim(),
            admission_fee: parseFloat(document.getElementById('candAdmissionFee').value) || 0,
            admission_waiver: parseFloat(document.getElementById('candAdmissionWaiver').value) || 0,
            source: source
        };

        // Build courses array from checkboxes (works for ALL source types)
        var courses = [];
        document.querySelectorAll('.cand-course-cb:checked').forEach(function (cb) {
            var feeInput = cb.closest('.cand-course-item')?.querySelector('.cand-course-fee');
            var fee = feeInput ? (parseFloat(feeInput.value) || 0) : (parseFloat(cb.dataset.fees) || 0);
            if (cb.dataset.type === 'library') {
                courses.push({ is_library: true, course_id: null, fees: fee });
            } else {
                courses.push({ is_library: false, course_id: parseInt(cb.dataset.courseId), fees: fee });
            }
        });
        if (!courses.length) { showFormMsg2('Select at least one course.', 'error'); return; }

        payload.courses = courses;
        payload.base_fee = parseFloat(document.getElementById('candMonthlyFee').value) || 0;
        payload.enroll_date = document.getElementById('candEnrollDate').value;
        payload.completion_date = document.getElementById('candCompletionDate').value;

        // Batch (only meaningful for a single course enrollment)
        var batchBlock = document.getElementById('candBatchBlock');
        if (batchBlock && batchBlock.style.display !== 'none') {
            var batchSel = document.getElementById('candBatch');
            payload.batch_id = batchSel && batchSel.value ? parseInt(batchSel.value) : null;
        } else {
            payload.batch_id = null;
        }

        // For non-candidate source edits: convert to candidate record
        if (editId && source !== 'candidate') {
            payload.convert_to_candidate = true;
        }

        if (editId) payload.id = parseInt(editId);

        try {
            var url = 'php/candidates.php';
            var method = editId ? 'PUT' : 'POST';
            if (editId && source !== 'candidate') method = 'PUT';

            var resp = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            var result = await resp.json();
            if (result.success) {
                document.getElementById('candidateModal').style.display = 'none';
                showToast(editId ? 'Student updated!' : 'Student added!');
                loadCandidates();
            } else {
                showFormMsg2(result.message || 'Failed.', 'error');
            }
        } catch (_) {
            showFormMsg2('Connection error.', 'error');
        }
    }

    function showFormMsg2(msg, type) {
        var el = document.getElementById('candidateFormMsg');
        if (!el) return;
        el.textContent = msg;
        el.style.display = 'block';
        el.style.color = type === 'error' ? 'var(--danger)' : 'var(--success)';
    }

    async function loadCandidates() {
        var tbody = document.getElementById('candidateTableBody');
        if (!tbody) return;
        try {
            var resp = await fetch('php/candidates.php');
            var data = await resp.json();
            if (data.success) {
                candidates = data.candidates || [];
                renderCandidatesTable();
            } else {
                tbody.innerHTML = '<tr><td colspan="11" class="empty-cell">Failed to load.</td></tr>';
            }
        } catch (_) {
            tbody.innerHTML = '<tr><td colspan="11" class="empty-cell">Error loading data.</td></tr>';
        }
    }

    function filterCandidates() {
        renderCandidatesTable();
    }

    function statusCell(c) {
        var st = c.status || 'active';
        var colors = { active: '#10b981', completed: '#3b82f6', left: '#ef4444' };
        var labels = { active: 'Active', completed: 'Completed', left: 'Left' };
        var badge = '<span class="course-badge" style="background:' + (colors[st] || '#9ca3af') + '">' + (labels[st] || st) + '</span>';
        if (admin && admin.role === 'Super Admin') {
            return '<select class="cand-status form-input" style="padding:3px 4px;min-width:96px;background:#fff;color:#111;border:1px solid #ccc">' +
                '<option value="active"' + (st === 'active' ? ' selected' : '') + '>Active</option>' +
                '<option value="completed"' + (st === 'completed' ? ' selected' : '') + '>Completed</option>' +
                '<option value="left"' + (st === 'left' ? ' selected' : '') + '>Left</option>' +
                '</select>';
        }
        return badge;
    }

    function updateCandidateStatus(id, source, status) {
        fetch('php/candidates.php?action=status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: id, source: source, status: status })
        }).then(function (r) { return r.json(); }).then(function (d) {
            if (d.success) {
                showToast('Status updated: ' + status, 'success');
                if (candidates) {
                    var c = candidates.find(function (x) { return x.source === source && x.id === id; });
                    if (c) c.status = status;
                }
                if (status === 'completed') {
                    var rec = candidates.find(function (x) { return x.source === source && x.id === id; });
                    if (rec) generateStudentCertificate(rec);
                }
            } else {
                showToast((d.message || 'Failed to update status') + ' - reloading', 'error');
                loadCandidates();
            }
        }).catch(function () {
            showToast('Failed to update status - reloading', 'error');
            loadCandidates();
        });
    }

    function openStudentProfile(id, source) {
        var rec = candidates.find(function (x) { return x.source === source && x.id === id; });
        if (!rec) {
            showToast('Student record not found - reloading', 'error');
            loadCandidates();
            return;
        }
        var totalFees = 0;
        var courseLines = '';
        if (rec.courses && rec.courses.length) {
            rec.courses.forEach(function (cc) {
                totalFees += parseFloat(cc.fees || 0);
                courseLines += '<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px dashed var(--border, #e5e7eb);">' +
                    '<span><span class="course-badge" style="background:' + (cc.is_library == 1 ? '#ECCD61' : '#0049AF') + ';color:' + (cc.is_library == 1 ? '#000' : '#fff') + '">' + escHtml(cc.course_code || (cc.is_library == 1 ? 'LIB' : 'CRS')) + '</span> ' + escHtml(cc.course_name || 'Course') + '</span>' +
                    '<span style="font-weight:600;">Rs ' + parseFloat(cc.fees || 0).toFixed(2) + '/month</span></div>';
            });
        } else {
            courseLines = '<span style="color:var(--gray-400)">No course assigned</span>';
        }
        var st = rec.status || 'active';
        var stLabel = st === 'completed' ? 'Completed' : (st === 'left' ? 'Left' : 'Active');
        var stColor = st === 'completed' ? '#3b82f6' : (st === 'left' ? '#ef4444' : '#10b981');

        function row(label, value) {
            return '<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border, #f3f4f6);">' +
                '<span style="color:var(--gray-500, #6b7280);">' + label + '</span>' +
                '<span style="font-weight:500;text-align:right;max-width:60%;">' + value + '</span></div>';
        }

        document.getElementById('studentProfileTitle').textContent = 'Student Profile';
        document.getElementById('studentProfileBody').innerHTML =
            '<div style="display:flex;align-items:center;gap:1rem;margin-bottom:1rem;padding-bottom:1rem;border-bottom:2px solid var(--border, #e5e7eb);">' +
                '<div style="width:52px;height:52px;border-radius:50%;background:#0049AF;color:#fff;display:flex;align-items:center;justify-content:center;font-size:1.3rem;font-weight:700;">' + escHtml((rec.student_name || '?').charAt(0).toUpperCase()) + '</div>' +
                '<div><div style="font-size:1.15rem;font-weight:700;">' + escHtml(rec.student_name) + '</div>' +
                '<span class="course-badge" style="background:' + stColor + ';color:#fff">' + stLabel + '</span> ' +
                '<span class="course-badge" style="background:#e5e7eb;color:#374151">' + (rec.source === 'course' || rec.source === 'candidate' ? 'Course Student' : rec.source === 'degree' ? 'Degree Student' : 'Library Member') + '</span></div>' +
            '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 .75rem;">' +
                row('Father Name', escHtml(rec.father_name || '-')) +
                row('Education', escHtml(rec.current_education || '-')) +
                row('Age', (rec.age || '-')) +
                row('WhatsApp', escHtml(rec.whatsapp_number || '-')) +
                row('Parents WhatsApp', escHtml(rec.parents_whatsapp_number || '-')) +
                row('Address', escHtml(rec.address || '-')) +
                row('Enrolled', escHtml((rec.created_at || '').split(' ')[0] || '-')) +
                row('Batch', escHtml(rec.batch_name || '-')) +
                row('Status', stLabel) +
            '</div>' +
            '<h4 style="margin:1rem 0 .5rem;">Courses & Fees</h4>' + courseLines +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 .75rem;margin-top:1rem;">' +
                row('Total Monthly Fee', 'Rs ' + totalFees.toFixed(2)) +
                row('Admission Fee', rec.source === 'candidate' ? 'Rs ' + parseFloat(rec.admission_fee || 0).toFixed(2) : '-') +
                row('Admission Waiver', rec.source === 'candidate' ? 'Rs ' + parseFloat(rec.admission_waiver || 0).toFixed(2) : '-') +
            '</div>';

        var certBtn = document.getElementById('profileCertBtn');
        if (certBtn) certBtn.style.display = st === 'completed' ? 'inline-flex' : 'none';
        var editBtn = document.getElementById('profileEditBtn');
        if (editBtn) {
            editBtn.onclick = function () {
                document.getElementById('studentProfileModal').style.display = 'none';
                handleCandEdit(id, source);
            };
        }
        document.getElementById('studentProfileModal').style.display = 'flex';
    }

    function generateStudentCertificate(rec) {
        if (typeof window.jspdf === 'undefined') {
            showToast('PDF library not loaded.', 'error');
            return;
        }
        var courseName = 'the course';
        var courseCode = '';
        if (rec.courses && rec.courses.length === 1) {
            courseName = rec.courses[0].course_name || 'the course';
            courseCode = rec.courses[0].course_code || '';
        } else if (rec.courses && rec.courses.length > 1) {
            courseName = 'the combined program';
        }
        var certNo = 'EDU-' + String(rec.id).padStart(6, '0') + '-' + rec.source.charAt(0).toUpperCase();
        var issueDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

        var logoImg = new Image();
        logoImg.crossOrigin = 'anonymous';
        logoImg.onload = function () { buildCert(logoImg); };
        logoImg.onerror = function () { buildCert(null); };
        logoImg.src = 'assets/logo.png';

        function buildCert(logo) {
            var doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
            var w = 297, h = 210;
            var gold = [212, 175, 55];
            var navy = [0, 73, 175];
            var dark = [31, 41, 55];

            // Outer border
            doc.setLineWidth(2);
            doc.setDrawColor(...gold);
            doc.rect(8, 8, w - 16, h - 16, 'S');
            doc.setLineWidth(0.5);
            doc.setDrawColor(...navy);
            doc.rect(12, 12, w - 24, h - 24, 'S');

            // Header
            var cx = w / 2;
            var y = 30;
            if (logo) {
                try { doc.addImage(logo, 'PNG', cx - 13, y - 11, 26, 22); } catch (_) {}
            }
            var nameY = logo ? 55 : 42;
            doc.setTextColor(...navy);
            doc.setFontSize(26);
            doc.setFont('times', 'bold');
            doc.text('EduTech Solutions', cx, nameY, { align: 'center' });
            doc.setFontSize(12);
            doc.setFont('times', 'normal');
            doc.setTextColor(...dark);
            doc.text('CERTIFICATE OF COMPLETION', cx, nameY + 9, { align: 'center' });

            doc.setDrawColor(...gold);
            doc.setLineWidth(0.8);
            doc.line(cx - 60, nameY + 14, cx + 60, nameY + 14);

            // Body
            var by = nameY + 34;
            doc.setFontSize(13);
            doc.setFont('times', 'italic');
            doc.setTextColor(...dark);
            doc.text('This is to certify that', cx, by, { align: 'center' });

            by += 13;
            doc.setFont('times', 'bold');
            doc.setFontSize(30);
            doc.setTextColor(...navy);
            doc.text(String(rec.student_name || ''), cx, by, { align: 'center' });

            by += 12;
            doc.setFont('times', 'normal');
            doc.setFontSize(13);
            doc.setTextColor(...dark);
            doc.text('has successfully completed ' + courseName, cx, by, { align: 'center' });
            if (courseCode) {
                by += 7;
                doc.text('Course Code: ' + courseCode, cx, by, { align: 'center' });
            }
            by += 7;
            doc.text('Father Name: ' + (rec.father_name || 'N/A') + '     WhatsApp: ' + (rec.whatsapp_number || 'N/A'), cx, by, { align: 'center' });

            // Signatures
            var sigY = h - 42;
            doc.setLineWidth(0.4);
            doc.setDrawColor(...dark);
            doc.line(45, sigY, 95, sigY);
            doc.line(200, sigY, 250, sigY);
            doc.setFontSize(11);
            doc.setFont('times', 'bold');
            doc.setTextColor(...dark);
            doc.text('Director / Principal', 70, sigY + 6, { align: 'center' });
            var signer = (admin && (admin.full_name || admin.username)) || '';
            doc.text(signer, 70, sigY - 3, { align: 'center' });
            doc.setFont('times', 'normal');
            doc.setFontSize(10);
            doc.text('Signature', 70, sigY + 13, { align: 'center' });
            doc.text('Date: ' + issueDate, 225, sigY - 3, { align: 'center' });
            doc.text('Signature', 225, sigY + 13, { align: 'center' });

            // Stamp
            var stampImg = new Image();
            stampImg.crossOrigin = 'anonymous';
            stampImg.onload = function () {
                try { doc.addImage(stampImg, 'PNG', 212, sigY - 18, 26, 26); } catch (_) {}
                finishCert(doc);
            };
            stampImg.onerror = function () { finishCert(doc); };
            stampImg.src = 'assets/stamp.png';

            function finishCert(d) {
                d.setFontSize(9);
                d.setTextColor(...dark);
                d.setFont('times', 'italic');
                d.text('Certificate No: ' + certNo, 40, h - 20);
                d.text('Issued on ' + issueDate, 40, h - 15);
                d.setFont('times', 'normal');
                d.text('Officially generated by the HRM Admin System.', w - 40, h - 15, { align: 'right' });
                d.save('Certificate_of_Completion_' + String(rec.student_name || 'Student').replace(/[^a-zA-Z0-9]+/g, '_') + '.pdf');
            }
        }
    }

    function renderCandidatesTable() {
        var tbody = document.getElementById('candidateTableBody');
        if (!tbody) return;

        var search = (document.getElementById('candidateSearch')?.value || '').toLowerCase();
        var courseFilter = document.getElementById('candidateCourseFilter')?.value || '';
        var batchFilter = document.getElementById('candidateBatchFilter')?.value || '';

        var filtered = candidates;
        if (courseFilter === 'completed') {
            filtered = filtered.filter(function (c) { return (c.status || 'active') === 'completed'; });
        } else if (courseFilter === 'left') {
            filtered = filtered.filter(function (c) { return (c.status || 'active') === 'left'; });
        } else if (courseFilter === 'library') {
            filtered = filtered.filter(function (c) {
                return c.source === 'library' || (c.courses && c.courses.some(function (cc) { return cc.is_library == 1; }));
            });
        } else if (courseFilter === 'degree') {
            filtered = filtered.filter(function (c) {
                return c.source === 'degree';
            });
        } else if (courseFilter && courseFilter.indexOf('course_') === 0) {
            var cid = parseInt(courseFilter.replace('course_', ''));
            filtered = filtered.filter(function (c) {
                return c.source === 'course' || (c.courses && c.courses.some(function (cc) { return cc.course_id == cid; }));
            });
        }
        if (batchFilter) {
            filtered = filtered.filter(function (c) { return c.batch_id && c.batch_id == batchFilter; });
        }
        if (search) {
            filtered = filtered.filter(function (c) {
                return (c.student_name || '').toLowerCase().includes(search) ||
                       (c.father_name || '').toLowerCase().includes(search) ||
                       (c.whatsapp_number || '').includes(search);
            });
        }

        candidatesFiltered = filtered;

        if (!filtered.length) {
            tbody.innerHTML = '<tr><td colspan="10" class="empty-cell">No students found.</td></tr>';
            return;
        }

        tbody.innerHTML = filtered.map(function (c, i) {
            var totalFees = 0;
            if (c.courses) {
                c.courses.forEach(function (cc) { totalFees += parseFloat(cc.fees || 0); });
            }
            var enrollDate = c.created_at ? c.created_at.split(' ')[0] : '-';
            var srcLabel = c.source === 'course' || c.source === 'candidate' ? '<span class="course-badge" style="background:#0049AF">CRS</span>'
                : c.source === 'degree' ? '<span class="course-badge" style="background:#10b981">DEG</span>'
                : '<span class="course-badge" style="background:#ECCD61;color:#000">LIB</span>';
            var isCandidateSource = c.source === 'candidate';
            var st = c.status || 'active';
            var batchBadge = (c.source === 'course' && c.batch_name)
                ? '<div style="margin-top:3px;"><span class="course-badge" style="background:#6b7280">' + escHtml(c.batch_name) + '</span></div>'
                : '';
            var certBtn = st === 'completed'
                ? '<button class="btn-action btn-action-warning btn-cand-cert" title="Certificate"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg></button>'
                : '';

            return '<tr data-id="' + c.id + '" data-source="' + c.source + '">' +
                '<td>' + (i + 1) + '</td>' +
                '<td><input type="checkbox" class="candidate-select" value="' + c.id + '" data-source="' + c.source + '"></td>' +
                '<td><strong>' + escHtml(c.student_name) + '</strong></td>' +
                '<td>' + escHtml(c.whatsapp_number || '-') + '</td>' +
                '<td>' + escHtml(c.courses_display || '-') + batchBadge + '</td>' +
                '<td>Rs ' + totalFees.toFixed(2) + '</td>' +
                '<td>' + srcLabel + '</td>' +
                '<td>' + statusCell(c) + '</td>' +
                '<td>' + enrollDate + '</td>' +
                '<td>' +
                    '<button class="btn-action btn-action-primary btn-cand-more" title="More"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button>' +
                    certBtn +
                    '<button class="btn-action btn-action-primary btn-cand-edit" title="Edit"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>' +
                    '<button class="btn-action btn-action-danger btn-cand-delete" title="Delete"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg></button>' +
                '</td>' +
            '</tr>';
        }).join('');

        // Attach click handlers via delegation
        tbody.querySelectorAll('.btn-cand-edit').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var row = this.closest('tr');
                var id = parseInt(row.dataset.id);
                var source = row.dataset.source;
                handleCandEdit(id, source);
            });
        });
        tbody.querySelectorAll('.btn-cand-more').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var row = this.closest('tr');
                var id = parseInt(row.dataset.id);
                var source = row.dataset.source;
                openStudentProfile(id, source);
            });
        });
        tbody.querySelectorAll('.btn-cand-cert').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var row = this.closest('tr');
                var id = parseInt(row.dataset.id);
                var source = row.dataset.source;
                var rec = candidates.find(function (x) { return x.source === source && x.id === id; });
                if (rec) generateStudentCertificate(rec);
            });
        });
        tbody.querySelectorAll('.btn-cand-delete').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var row = this.closest('tr');
                var id = parseInt(row.dataset.id);
                var source = row.dataset.source;
                handleCandDelete(id, source);
            });
        });
    }

    function handleCandEdit(id, source) {
        if (admin.role !== 'Super Admin') {
            showToast('Ask Super Admin to update this', 'error');
            return;
        }
        if (source === 'candidate') {
            editCandidate(id);
        } else {
            // Fetch the student data from the server and open modal
            fetch('php/candidates.php?action=get&id=' + id + '&source=' + source)
                .then(function (r) { return r.json(); })
                .then(function (d) {
                    if (d.success) {
                        openCandidateModal(d.data);
                    } else {
                        showToast('Failed to load student data.', 'error');
                    }
                })
                .catch(function () { showToast('Error loading student data.', 'error'); });
        }
    }

    function handleCandDelete(id, source) {
        if (!confirm('Delete this student record?')) return;
        if (admin.role !== 'Super Admin') {
            showToast('Ask Super Admin to update this', 'error');
            return;
        }
        if (source === 'candidate') {
            deleteCandidate(id);
        } else {
            fetch('php/candidates.php?action=delete&id=' + id + '&source=' + source, { method: 'DELETE' })
                .then(function (r) { return r.json(); })
                .then(function (d) {
                    if (d.success) {
                        candidates = candidates.filter(function (c) { return c.id != id || c.source !== source; });
                        renderCandidatesTable();
                        showToast('Student deleted.');
                    } else {
                        showToast('Failed: ' + (d.message || ''), 'error');
                    }
                })
                .catch(function () { showToast('Error deleting student.', 'error'); });
        }
    }

    window.editCandidate = function (id) {
        var c = candidates.find(function (x) { return x.id == id; });
        if (!c) return;
        openCandidateModal(c);
    };

    window.deleteCandidate = async function (id) {
        try {
            var resp = await fetch('php/candidates.php?id=' + id + '&source=candidate', { method: 'DELETE' });
            var data = await resp.json();
            if (data.success) {
                candidates = candidates.filter(function (c) { return c.id != id || c.source !== 'candidate'; });
                renderCandidatesTable();
                showToast('Student deleted.');
            } else {
                showToast('Failed: ' + (data.message || ''), 'error');
            }
        } catch (_) {
            showToast('Error deleting student.', 'error');
        }
    };

    function toggleDeleteSelectedBtn() {
        var checked = document.querySelectorAll('.candidate-select:checked');
        document.getElementById('deleteSelectedCandidatesBtn').style.display = checked.length ? 'inline-flex' : 'none';
    }

    window.deleteSelectedCandidates = async function () {
        var checked = document.querySelectorAll('.candidate-select:checked');
        if (!checked.length) { showToast('No students selected.', 'error'); return; }
        var picks = Array.from(checked).map(function (cb) { return { id: parseInt(cb.value), source: cb.getAttribute('data-source') || 'candidate' }; });
        if (!confirm('Delete ' + picks.length + ' selected student record(s)?')) return;
        var deleted = 0;
        for (var i = 0; i < picks.length; i++) {
            try {
                var resp = await fetch('php/candidates.php?id=' + picks[i].id + '&source=' + picks[i].source, { method: 'DELETE' });
                var data = await resp.json();
                if (data.success) deleted++;
            } catch (_) {}
        }
        if (deleted) {
            candidates = candidates.filter(function (c) {
                return !picks.some(function (p) { return p.id === c.id && p.source === c.source; });
            });
            renderCandidatesTable();
            showToast(deleted + ' student(s) deleted.');
        }
    };

    window.printCandidatesList = function () {
        var list = candidatesFiltered.length ? candidatesFiltered : candidates;
        if (!list || !list.length) { showToast('No data to print.', 'error'); return; }
        if (typeof window.jspdf === 'undefined') { showToast('PDF library not loaded.', 'error'); return; }

        var logoImg = new Image();
        logoImg.crossOrigin = 'anonymous';
        logoImg.onload = function () { buildCandPdf(logoImg); };
        logoImg.onerror = function () { buildCandPdf(null); };
        logoImg.src = 'assets/logo.png';

        function buildCandPdf(logo) {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF({ unit: 'mm', format: 'a4' });
            const pageW = 210, margin = 15, contentW = pageW - margin * 2;
            let y = margin;
            const primaryColor = [50, 50, 50];
            const grayColor = [107, 114, 128];

            doc.setFillColor(...primaryColor);
            doc.rect(0, 0, pageW, 35, 'F');
            doc.setTextColor(255, 255, 255);
            var logoX = margin;
            if (logo) {
                try { doc.addImage(logo, 'PNG', logoX, 3, 44, 32); } catch (_) {}
                logoX = margin + 48;
            }
            doc.setFontSize(16);
            doc.setFont(undefined, 'bold');
            doc.text('Students List', logoX, 22);
            doc.setFontSize(9);
            doc.setFont(undefined, 'normal');
            doc.text('Generated: ' + new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), logoX, 30);

            y = 45;
            doc.setFontSize(10);
            doc.setTextColor(...grayColor);
            doc.text(list.length + ' students', margin, y);
            y += 8;

            var cols = [
                { label: '#', x: margin, w: 6 },
                { label: 'Name', x: margin + 6, w: 30 },
                { label: 'Father', x: margin + 36, w: 20 },
                { label: 'Phone', x: margin + 56, w: 20 },
                { label: 'Courses', x: margin + 76, w: 36 },
                { label: 'Total (Rs)', x: margin + 112, w: 20 }
            ];

            doc.setFillColor(...primaryColor);
            doc.rect(margin, y - 4, contentW, 8, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(7);
            doc.setFont(undefined, 'bold');
            cols.forEach(function (c) { doc.text(c.label, c.x, y + 1); });
            y += 10;

            doc.setFont(undefined, 'normal');
            doc.setFontSize(7);
            list.forEach(function (c, i) {
                if (y > 270) {
                    doc.addPage(); y = margin + 10;
                    doc.setFillColor(...primaryColor);
                    doc.rect(margin, y - 4, contentW, 8, 'F');
                    doc.setTextColor(255, 255, 255);
                    doc.setFont(undefined, 'bold');
                    cols.forEach(function (cc) { doc.text(cc.label, cc.x, y + 1); });
                    doc.setFont(undefined, 'normal');
                    y += 10;
                }
                var totalFees = 0;
                if (c.courses) c.courses.forEach(function (cc) { totalFees += parseFloat(cc.fees || 0); });
                doc.setTextColor(0, 0, 0);
                doc.text(String(i + 1), cols[0].x, y);
                doc.text(String(c.student_name || '').substring(0, 18), cols[1].x, y);
                doc.text(String(c.father_name || '-').substring(0, 12), cols[2].x, y);
                doc.text(String(c.whatsapp_number || '-'), cols[3].x, y);
                doc.text(String(c.courses_display || '-').substring(0, 22), cols[4].x, y);
                doc.text(totalFees.toFixed(2), cols[5].x + cols[5].w - 6, y, { align: 'right' });
                y += 5;
            });

            y += 4;
            doc.setDrawColor(...primaryColor);
            doc.setLineWidth(0.5);
            doc.line(margin, y, pageW - margin, y);
            y += 6;
            doc.setFont(undefined, 'bold');
            doc.setFontSize(10);
            doc.text('Total: ' + list.length + ' students', margin, y);

            doc.setFont(undefined, 'normal');
            doc.setFontSize(7);
            doc.setTextColor(...grayColor);
            doc.text('Students List | ' + new Date().toLocaleString(), margin, 280);
            doc.text('Officially generated by the HRM Admin System, developed by EduTech Solutions. (IT Team)', margin, 285);
            doc.text('For verification and support, visit www.edutechsolutionpk.com or email info@edutechsolutionpk.com', margin, 290);

            doc.save('Students_List_' + new Date().toISOString().split('T')[0] + '.pdf');
            showToast('Students list PDF downloaded!');
        }
    };

    // ============================================================
    //  HELPERS
    // ============================================================
    function getCourseColor(name) {
        const map = {
            'Artificial Intelligence': '#0049AF',
            'Computer Science':        '#06b6d4',
            'English Literature':      '#ec4899'
        };
        return map[name] || '#8b5cf6';
    }

    function escHtml(str) {
        if (!str) return '';
        const d = document.createElement('div');
        d.textContent = str;
        return d.innerHTML;
    }

    // Toast system
    function showToast(msg, type) {
        const existing = document.querySelector('.toast-container');
        if (!existing) {
            const container = document.createElement('div');
            container.className = 'toast-container';
            document.body.appendChild(container);
        }
        const container = document.querySelector('.toast-container');
        const toast = document.createElement('div');
        toast.className = 'toast ' + (type === 'error' ? 'toast-error' : 'toast-success');
        toast.textContent = msg;
        container.appendChild(toast);
        setTimeout(() => { toast.remove(); }, 3000);
    }

    // Live clock
    function updateClock() {
        const now = new Date();
        const opts = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' };
        const el = document.getElementById('datetime');
        if (el) el.textContent = now.toLocaleDateString('en-US', opts);
    }
    updateClock();
    setInterval(updateClock, 30000);


    // ============================================================
    //  FACULTY PAGE
    // ============================================================

    let facultyList = [];
    let facultyCourseOptions = [];
    let facultyDegreeOptions = [];
    let facultyOfficeWorkOptions = [];
    let facultyStats = { total: 0, active: 0, inactive: 0, assigned: 0 };

    async function renderFaculty() {
        mainContent.innerHTML = '<div class="loading-state"><div class="spinner"></div></div>';
        try {
            const [listRes, coursesRes, statsRes] = await Promise.all([
                fetch('php/faculty.php?list=1').then(r => r.json()),
                fetch('php/faculty.php?courses=1').then(r => r.json()),
                fetch('php/faculty.php?stats=1').then(r => r.json())
            ]);
            if (!listRes.success) {
                mainContent.innerHTML = '<div class="error-state"><p>Failed to load faculty.</p></div>';
                return;
            }
            facultyList = listRes.faculty || [];
            facultyCourseOptions = coursesRes.courses || [];
            facultyDegreeOptions = coursesRes.degrees || [];
            facultyOfficeWorkOptions = coursesRes.office_work || [];
            if (statsRes.success) facultyStats = statsRes.stats || facultyStats;

            mainContent.innerHTML = `
                <div class="page-section">
                    <div class="section-toolbar">
                        <h3>Faculty Management</h3>
                        <div class="btn-group">
                            <button class="btn btn-secondary" id="manageOfficeWorkBtn">Office Work</button>
                            <button class="btn btn-primary" id="addFacultyBtn">
                                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                    <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                                </svg>
                                Add Faculty
                            </button>
                        </div>
                    </div>

                    <div class="cards-grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:1rem;margin-bottom:1.25rem;">
                        <div class="card" style="text-align:center;padding:1.25rem;">
                            <div style="font-size:2rem;font-weight:700;color:var(--primary);">${facultyStats.total}</div>
                            <div style="color:var(--gray-500);font-size:.85rem;margin-top:.25rem;">Total Faculty</div>
                        </div>
                        <div class="card" style="text-align:center;padding:1.25rem;">
                            <div style="font-size:2rem;font-weight:700;color:#10b981;">${facultyStats.active}</div>
                            <div style="color:var(--gray-500);font-size:.85rem;margin-top:.25rem;">Active</div>
                        </div>
                        <div class="card" style="text-align:center;padding:1.25rem;">
                            <div style="font-size:2rem;font-weight:700;color:#ef4444;">${facultyStats.inactive}</div>
                            <div style="color:var(--gray-500);font-size:.85rem;margin-top:.25rem;">Inactive</div>
                        </div>
                        <div class="card" style="text-align:center;padding:1.25rem;">
                            <div style="font-size:2rem;font-weight:700;color:#f59e0b;">${facultyStats.assigned}</div>
                            <div style="color:var(--gray-500);font-size:.85rem;margin-top:.25rem;">With Courses</div>
                        </div>
                    </div>

                    <div class="filter-bar" style="margin-bottom:.75rem;padding:0 .5rem;">
                        <div class="search-wrapper">
                            <svg class="search-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                            </svg>
                            <input type="text" id="facultySearchInput" class="filter-input" placeholder="Search by name, phone, or designation...">
                        </div>
                        <select id="facultyStatusFilter" class="filter-select">
                            <option value="">All Status</option>
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                        </select>
                    </div>

                    <div class="table-wrapper">
                        <table class="data-table">
                            <thead>
                                <tr><th>#</th><th>Name</th><th>Designation</th><th>Phone</th><th>Qualification</th><th>Courses</th><th>Status</th><th>Actions</th></tr>
                            </thead>
                            <tbody id="facultyTableBody">
                                <tr><td colspan="8" class="empty-cell">Loading...</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                <div class="modal-overlay" id="facultyModal" style="display:none;">
                    <div class="modal modal-lg">
                        <div class="modal-header">
                            <h3 id="facultyModalTitle">Add Faculty</h3>
                            <button class="modal-close" onclick="closeFacultyModal()">&times;</button>
                        </div>
                        <div class="modal-body">
                            <form id="facultyForm" class="modal-form">
                                <div class="form-row">
                                    <div class="form-group">
                                        <label class="form-label">Full Name *</label>
                                        <input type="text" class="form-input" name="full_name" required>
                                    </div>
                                    <div class="form-group">
                                        <label class="form-label">Designation</label>
                                        <input type="text" class="form-input" name="designation" placeholder="e.g. Senior Lecturer">
                                    </div>
                                    <div class="form-group">
                                        <label class="form-label">Email</label>
                                        <input type="email" class="form-input" name="email">
                                    </div>
                                    <div class="form-group">
                                        <label class="form-label">Phone</label>
                                        <input type="text" class="form-input" name="phone">
                                    </div>
                                    <div class="form-group">
                                        <label class="form-label">Qualification</label>
                                        <input type="text" class="form-input" name="qualification" placeholder="e.g. M.Phil CS">
                                    </div>
                                    <div class="form-group">
                                        <label class="form-label">Experience</label>
                                        <input type="text" class="form-input" name="experience" placeholder="e.g. 5 years">
                                    </div>
                                    <div class="form-group">
                                        <label class="form-label">Salary (Rs)</label>
                                        <input type="number" class="form-input" name="salary" step="0.01">
                                    </div>
                                    <div class="form-group">
                                        <label class="form-label">Join Date</label>
                                        <input type="date" class="form-input" name="join_date">
                                    </div>
                                    <div class="form-group">
                                        <label class="form-label">Status</label>
                                        <select class="form-input" name="status">
                                            <option value="active">Active</option>
                                            <option value="inactive">Inactive</option>
                                        </select>
                                    </div>
                                    <div class="form-group">
                                        <label class="form-label">Address</label>
                                        <input type="text" class="form-input" name="address">
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label class="form-label">Assign Courses / Degrees</label>
                                    <div id="facultyCourseChecks" style="max-height:220px;overflow-y:auto;border:1px solid var(--gray-200);border-radius:.375rem;padding:.5rem;background:#fafafa;">
                                        <span style="color:var(--gray-400);">Loading...</span>
                                    </div>
                                </div>
                                <div id="facultyFormMsg" class="form-message" style="display:none;"></div>
                            </form>
                        </div>
                        <div class="modal-footer">
                            <button class="btn btn-secondary" onclick="closeFacultyModal()">Cancel</button>
                            <button class="btn btn-primary" id="saveFacultyBtn">Save Faculty</button>
                        </div>
                    </div>
                </div>

                <div class="modal-overlay" id="facultyAssignModal" style="display:none;">
                    <div class="modal modal-lg">
                        <div class="modal-header">
                            <h3>Assign Courses</h3>
                            <button class="modal-close" onclick="closeFacultyAssignModal()">&times;</button>
                        </div>
                        <div class="modal-body">
                            <div class="form-group">
                                <label class="form-label">Faculty Member</label>
                                <select class="form-input" id="assignFacSelect"></select>
                            </div>
                            <div class="form-group" style="margin-top:1rem;">
                                <label class="form-label">Courses / Degrees</label>
                                <div id="assignCourseList" style="max-height:320px;overflow-y:auto;border:1px solid var(--gray-200);border-radius:.375rem;padding:.5rem;background:#fafafa;">
                                    <span style="color:var(--gray-400);">Loading...</span>
                                </div>
                            </div>
                            <div id="assignFormMsg" class="form-message" style="display:none;"></div>
                        </div>
                        <div class="modal-footer">
                            <button class="btn btn-secondary" onclick="closeFacultyAssignModal()">Cancel</button>
                            <button class="btn btn-primary" id="saveAssignBtn">Save Assignment</button>
                        </div>
                    </div>
                </div>

                <div class="modal" id="facultyProfileModal" style="display:none;">
                    <div class="modal-content" style="max-width:520px;">
                        <div class="modal-header">
                            <h3>Faculty Profile</h3>
                            <button class="modal-close" onclick="closeFacultyProfile()">&times;</button>
                        </div>
                        <div class="modal-body">
                            <div id="facultyProfileBody">Loading...</div>
                            <div class="form-group" style="margin-top:1rem;">
                                <label class="form-label">Letters (PDF)</label>
                                <div style="display:flex;flex-wrap:wrap;gap:.5rem;">
                                    <a class="btn btn-primary" target="_blank" rel="noopener" href="javascript:void(0)" id="letterOfferBtn" style="font-size:13px;padding:.5rem .75rem;">Offer Letter</a>
                                    <a class="btn btn-primary" target="_blank" rel="noopener" href="javascript:void(0)" id="letterJoiningBtn" style="font-size:13px;padding:.5rem .75rem;">Joining Letter</a>
                                    <a class="btn btn-primary" target="_blank" rel="noopener" href="javascript:void(0)" id="letterExplanationBtn" style="font-size:13px;padding:.5rem .75rem;">Explanation Letter</a>
                                    <a class="btn btn-primary" target="_blank" rel="noopener" href="javascript:void(0)" id="letterSuspensionBtn" style="font-size:13px;padding:.5rem .75rem;">Suspension Letter</a>
                                    <a class="btn btn-primary" target="_blank" rel="noopener" href="javascript:void(0)" id="letterExperienceBtn" style="font-size:13px;padding:.5rem .75rem;">Experience Letter</a>
                                </div>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button class="btn btn-secondary" onclick="closeFacultyProfile()">Close</button>
                        </div>
                    </div>
                </div>

                <div class="modal" id="officeWorkModal" style="display:none;">
                    <div class="modal-content" style="max-width:460px;">
                        <div class="modal-header">
                            <h3>Manage Office Work</h3>
                            <button class="modal-close" onclick="closeOfficeWorkModal()">&times;</button>
                        </div>
                        <div class="modal-body">
                            <div class="form-group">
                                <label class="form-label">New Office Work Role</label>
                                <input type="text" class="form-input" id="newOfficeWorkName" placeholder="e.g. Front Desk / Reception">
                                <input type="text" class="form-input" id="newOfficeWorkDesc" placeholder="Description (optional)" style="margin-top:.5rem;">
                                <button class="btn btn-primary" id="addOfficeWorkBtn" style="margin-top:.5rem;width:100%;">Add Role</button>
                            </div>
                            <div class="form-group" style="margin-top:1rem;">
                                <label class="form-label">Existing Roles</label>
                                <div id="officeWorkList" style="max-height:300px;overflow-y:auto;border:1px solid var(--gray-200);border-radius:.375rem;padding:.5rem;background:#fafafa;">
                                    <span style="color:var(--gray-400);">Loading...</span>
                                </div>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button class="btn btn-secondary" onclick="closeOfficeWorkModal()">Close</button>
                        </div>
                    </div>
                </div>
            `;

            document.getElementById('facultySearchInput').addEventListener('input', filterFacultyList);
            document.getElementById('facultyStatusFilter').addEventListener('change', filterFacultyList);
            document.getElementById('addFacultyBtn').addEventListener('click', function () { openFacultyModal(null); });
            document.getElementById('saveFacultyBtn').addEventListener('click', saveFaculty);
            document.getElementById('assignFacSelect').addEventListener('change', loadFacultyAssigned);
            document.getElementById('saveAssignBtn').addEventListener('click', saveFacultyAssignment);
            document.getElementById('manageOfficeWorkBtn').addEventListener('click', openOfficeWorkModal);
            document.getElementById('addOfficeWorkBtn').addEventListener('click', addOfficeWork);

            renderFacultyTable();
        } catch (_) {
            mainContent.innerHTML = '<div class="error-state"><p>Connection error loading faculty.</p></div>';
        }
    }

    function renderFacultyTable() {
        const tbody = document.getElementById('facultyTableBody');
        if (!tbody) return;
        const q = (document.getElementById('facultySearchInput')?.value || '').toLowerCase();
        const status = document.getElementById('facultyStatusFilter')?.value || '';
        let rows = facultyList;
        if (status) rows = rows.filter(f => f.status === status);
        if (q) {
            rows = rows.filter(f =>
                (f.full_name || '').toLowerCase().includes(q) ||
                (f.phone || '').toLowerCase().includes(q) ||
                (f.email || '').toLowerCase().includes(q) ||
                (f.designation || '').toLowerCase().includes(q) ||
                (f.qualification || '').toLowerCase().includes(q)
            );
        }
        if (!rows.length) {
            tbody.innerHTML = '<tr><td colspan="8" class="empty-cell">No faculty members found.</td></tr>';
            return;
        }
        tbody.innerHTML = rows.map((f, i) => {
            const statusBadge = f.status === 'active'
                ? '<span class="status-badge" style="background:#d1fae5;color:#065f46;">Active</span>'
                : '<span class="status-badge" style="background:#fee2e2;color:#991b1b;">Inactive</span>';
            const officeBadge = f.assigned_office_work
                ? `<br><span style="color:#9a3412;font-size:12px;">Office: ${escHtml(f.assigned_office_work)}</span>`
                : '';
            return `
                <tr>
                    <td>${i + 1}</td>
                    <td><strong><a href="javascript:void(0)" onclick="openFacultyProfile(${f.id})" style="color:var(--primary);text-decoration:none;">${escHtml(f.full_name)}</a></strong><br><small style="color:var(--gray-400);">${escHtml(f.email || '')}</small></td>
                    <td>${escHtml(f.designation || '-')}</td>
                    <td>${escHtml(f.phone || '-')}</td>
                    <td>${escHtml(f.qualification || '-')}</td>
                    <td>${escHtml(f.assigned_courses || 'None')}${officeBadge}</td>
                    <td>${statusBadge}</td>
                    <td>
                        <button class="btn-action btn-action-primary" onclick="openFacultyProfile(${f.id})" title="Profile">Profile</button>
                        <button class="btn-action btn-action-primary" onclick="openFacultyModal(${f.id})" title="Edit">Edit</button>
                        <button class="btn-action btn-action-success" onclick="openAssignModal(${f.id})" title="Assign Courses">Assign</button>
                        <button class="btn-action btn-action-danger" onclick="deleteFaculty(${f.id})" title="Delete">Del</button>
                    </td>
                </tr>`;
        }).join('');
    }

    window.filterFacultyList = function () { renderFacultyTable(); };

    function buildFacultyCourseChecks(assignedCourseIds, assignedDegreeIds, assignedOfficeWorkIds) {
        let html = '';
        facultyCourseOptions.forEach(c => {
            const checked = (assignedCourseIds || []).indexOf(c.id) !== -1 ? 'checked' : '';
            html += `<label style="display:flex;align-items:center;gap:.5rem;padding:4px 0;cursor:pointer;"><input type="checkbox" class="fac-course-cb" value="${c.id}" data-type="course" ${checked}> <span><strong>${escHtml(c.code)}</strong> - ${escHtml(c.name)} (Rs ${parseFloat(c.fees).toLocaleString()})</span></label>`;
        });
        facultyDegreeOptions.forEach(d => {
            const checked = (assignedDegreeIds || []).indexOf(d.id) !== -1 ? 'checked' : '';
            html += `<label style="display:flex;align-items:center;gap:.5rem;padding:4px 0;cursor:pointer;"><input type="checkbox" class="fac-course-cb" value="${d.id}" data-type="degree" ${checked}> <span><strong>${escHtml(d.code)}</strong> - ${escHtml(d.name)} (Degree)</span></label>`;
        });
        facultyOfficeWorkOptions.forEach(o => {
            const checked = (assignedOfficeWorkIds || []).indexOf(o.id) !== -1 ? 'checked' : '';
            html += `<label style="display:flex;align-items:center;gap:.5rem;padding:4px 0;cursor:pointer;"><input type="checkbox" class="fac-course-cb" value="${o.id}" data-type="office" ${checked}> <span><strong>${escHtml(o.name)}</strong> ${escHtml(o.description ? ' - ' + o.description : '')}</span></label>`;
        });
        return html || '<span style="color:var(--gray-400);">No courses, degrees or office work available.</span>';
    }

    window.openFacultyModal = async function (id) {
        let faculty = null;
        if (id) {
            try {
                const res = await fetch('php/faculty.php?id=' + id).then(r => r.json());
                if (res.success) faculty = res.faculty;
            } catch (_) { showToast('Error loading faculty.', 'error'); }
        }
        const form = document.getElementById('facultyForm');
        form.reset();
        document.getElementById('facultyModalTitle').textContent = faculty ? 'Edit Faculty' : 'Add Faculty';
        if (faculty) {
            form.elements['full_name'].value = faculty.full_name || '';
            form.elements['email'].value = faculty.email || '';
            form.elements['phone'].value = faculty.phone || '';
            form.elements['designation'].value = faculty.designation || '';
            form.elements['qualification'].value = faculty.qualification || '';
            form.elements['experience'].value = faculty.experience || '';
            form.elements['salary'].value = faculty.salary || '';
            form.elements['join_date'].value = faculty.join_date || '';
            form.elements['address'].value = faculty.address || '';
            form.elements['status'].value = faculty.status || 'active';
        }
        const assignedCourses = [];
        const assignedDegrees = [];
        const assignedOfficeWork = [];
        if (faculty && faculty.courses) {
            faculty.courses.forEach(c => {
                if (c.course_id) assignedCourses.push(c.course_id);
                if (c.degree_program_id) assignedDegrees.push(c.degree_program_id);
                if (c.office_work_id) assignedOfficeWork.push(c.office_work_id);
            });
        }
        document.getElementById('facultyCourseChecks').innerHTML = buildFacultyCourseChecks(assignedCourses, assignedDegrees, assignedOfficeWork);
        document.getElementById('facultyFormMsg').style.display = 'none';
        document.getElementById('facultyModal').style.display = 'flex';
        window._facultyEditId = faculty ? faculty.id : null;
    };

    window.closeFacultyModal = function () {
        document.getElementById('facultyModal').style.display = 'none';
        window._facultyEditId = null;
    };

    window.saveFaculty = async function () {
        const form = document.getElementById('facultyForm');
        const fd = new FormData(form);
        const courses = [];
        form.querySelectorAll('.fac-course-cb:checked').forEach(cb => {
            if (cb.dataset.type === 'course') courses.push({ course_id: cb.value });
            else if (cb.dataset.type === 'degree') courses.push({ degree_program_id: cb.value });
            else courses.push({ office_work_id: cb.value });
        });
        const id = window._facultyEditId;
        const payload = {
            action: id ? 'update' : 'add',
            full_name: fd.get('full_name'),
            email: fd.get('email'),
            phone: fd.get('phone'),
            designation: fd.get('designation'),
            qualification: fd.get('qualification'),
            experience: fd.get('experience'),
            salary: fd.get('salary'),
            join_date: fd.get('join_date'),
            address: fd.get('address'),
            status: fd.get('status'),
            courses: courses
        };
        if (id) payload.id = id;
        try {
            const resp = await fetch('php/faculty.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const result = await resp.json();
            if (result.success) {
                closeFacultyModal();
                showToast(id ? 'Faculty updated!' : 'Faculty added!');
                await renderFaculty();
            } else {
                const msgEl = document.getElementById('facultyFormMsg');
                msgEl.textContent = result.message || 'Failed to save.';
                msgEl.style.display = 'block';
            }
        } catch (_) {
            const msgEl = document.getElementById('facultyFormMsg');
            msgEl.textContent = 'Connection error.';
            msgEl.style.display = 'block';
        }
    };

    window.openAssignModal = async function (id) {
        try {
            const listRes = await fetch('php/faculty.php?list=1').then(r => r.json());
            if (listRes.success) facultyList = listRes.faculty || [];
        } catch (_) {}
        const sel = document.getElementById('assignFacSelect');
        let opts = '';
        facultyList.forEach(f => { opts += `<option value="${f.id}">${escHtml(f.full_name)} (${escHtml(f.designation || 'N/A')})</option>`; });
        sel.innerHTML = opts;
        document.getElementById('assignFormMsg').style.display = 'none';
        document.getElementById('facultyAssignModal').style.display = 'flex';
        if (id) sel.value = id;
        loadFacultyAssigned();
    };

    window.closeFacultyAssignModal = function () {
        document.getElementById('facultyAssignModal').style.display = 'none';
    };

    window.loadFacultyAssigned = async function () {
        const sel = document.getElementById('assignFacSelect');
        const facId = sel.value;
        const container = document.getElementById('assignCourseList');
        if (!facId) { container.innerHTML = '<span style="color:var(--gray-400);">Select a faculty member first.</span>'; return; }
        container.innerHTML = '<span style="color:var(--gray-400);">Loading...</span>';
        let assignedCourses = [];
        let assignedDegrees = [];
        let assignedOfficeWork = [];
        try {
            const res = await fetch('php/faculty.php?id=' + facId).then(r => r.json());
            if (res.success && res.faculty.courses) {
                res.faculty.courses.forEach(c => {
                    if (c.course_id) assignedCourses.push(c.course_id);
                    if (c.degree_program_id) assignedDegrees.push(c.degree_program_id);
                    if (c.office_work_id) assignedOfficeWork.push(c.office_work_id);
                });
            }
        } catch (_) {}
        container.innerHTML = buildFacultyCourseChecks(assignedCourses, assignedDegrees, assignedOfficeWork);
    };

    window.saveFacultyAssignment = async function () {
        const facId = document.getElementById('assignFacSelect').value;
        if (!facId) { showToast('Select a faculty member.', 'error'); return; }
        const courses = [];
        document.querySelectorAll('#assignCourseList .fac-course-cb:checked').forEach(cb => {
            if (cb.dataset.type === 'course') courses.push({ course_id: cb.value });
            else if (cb.dataset.type === 'degree') courses.push({ degree_program_id: cb.value });
            else courses.push({ office_work_id: cb.value });
        });
        try {
            const resp = await fetch('php/faculty.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'assign_courses', faculty_id: facId, courses: courses })
            });
            const result = await resp.json();
            if (result.success) {
                showToast('Courses assigned!');
                closeFacultyAssignModal();
                await renderFaculty();
            } else {
                showToast(result.message || 'Failed.', 'error');
            }
        } catch (_) {
            showToast('Connection error.', 'error');
        }
    };

    window.deleteFaculty = async function (id) {
        if (!confirm('Delete this faculty member?')) return;
        try {
            const resp = await fetch('php/faculty.php?id=' + id, { method: 'DELETE' });
            const result = await resp.json();
            if (result.success) {
                showToast('Faculty deleted.');
                renderFaculty();
            } else {
                showToast(result.message || 'Failed.', 'error');
            }
        } catch (_) {
            showToast('Connection error.', 'error');
        }
    };

    window.openFacultyProfile = async function (id) {
        document.getElementById('facultyProfileModal').style.display = 'flex';
        const body = document.getElementById('facultyProfileBody');
        body.innerHTML = 'Loading...';
        try {
            const res = await fetch('php/faculty.php?id=' + id).then(r => r.json());
            if (!res.success || !res.faculty) {
                body.innerHTML = '<p style="color:var(--gray-400);">Faculty not found.</p>';
                return;
            }
            const f = res.faculty;
            const assignments = (f.courses || []).map(c => {
                if (c.course_name) return '<li>' + escHtml(c.course_name) + '</li>';
                if (c.degree_name) return '<li>' + escHtml(c.degree_name) + ' (Degree)</li>';
                if (c.office_work_name) return '<li><span style="color:#9a3412;">Office: ' + escHtml(c.office_work_name) + '</span></li>';
                return '';
            }).filter(Boolean);
            const statusBadge = f.status === 'active'
                ? '<span class="status-badge" style="background:#d1fae5;color:#065f46;">Active</span>'
                : '<span class="status-badge" style="background:#fee2e2;color:#991b1b;">Inactive</span>';
            body.innerHTML = `
                <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1rem;">
                    <div style="width:52px;height:52px;border-radius:50%;background:var(--primary);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:20px;">${escHtml((f.full_name || '?').charAt(0).toUpperCase())}</div>
                    <div>
                        <div style="font-weight:600;font-size:17px;">${escHtml(f.full_name)}</div>
                        <div style="color:var(--gray-400);font-size:13px;">${escHtml(f.designation || 'No designation')}</div>
                    </div>
                    ${statusBadge}
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem 1rem;font-size:13px;margin-bottom:1rem;">
                    <div><span style="color:var(--gray-400);">Email:</span> ${escHtml(f.email || '-')}</div>
                    <div><span style="color:var(--gray-400);">Phone:</span> ${escHtml(f.phone || '-')}</div>
                    <div><span style="color:var(--gray-400);">Qualification:</span> ${escHtml(f.qualification || '-')}</div>
                    <div><span style="color:var(--gray-400);">Experience:</span> ${escHtml(f.experience || '-')}</div>
                    <div><span style="color:var(--gray-400);">Salary:</span> ${escHtml(f.salary ? 'Rs ' + parseFloat(f.salary).toLocaleString() : '-')}</div>
                    <div><span style="color:var(--gray-400);">Join Date:</span> ${escHtml(f.join_date || '-')}</div>
                    <div style="grid-column:1/-1;"><span style="color:var(--gray-400);">Address:</span> ${escHtml(f.address || '-')}</div>
                </div>
                <div style="font-size:13px;">
                    <span style="color:var(--gray-400);">Assigned:</span>
                    ${assignments.length ? '<ul style="margin:.25rem 0 0 1.25rem;">' + assignments.join('') + '</ul>' : '<span>None</span>'}
                </div>`;
            const base = 'php/faculty_letter.php?faculty_id=' + id + '&type=';
            document.getElementById('letterOfferBtn').href = base + 'offer';
            document.getElementById('letterJoiningBtn').href = base + 'joining';
            document.getElementById('letterExplanationBtn').href = base + 'explanation';
            document.getElementById('letterSuspensionBtn').href = base + 'suspension';
            document.getElementById('letterExperienceBtn').href = base + 'experience';
        } catch (_) {
            body.innerHTML = '<p style="color:var(--gray-400);">Error loading profile.</p>';
        }
    };

    window.closeFacultyProfile = function () {
        document.getElementById('facultyProfileModal').style.display = 'none';
    };

    window.openOfficeWorkModal = function () {
        document.getElementById('officeWorkModal').style.display = 'flex';
        loadOfficeWork();
    };

    window.closeOfficeWorkModal = function () {
        document.getElementById('officeWorkModal').style.display = 'none';
    };

    window.loadOfficeWork = async function () {
        const list = document.getElementById('officeWorkList');
        list.innerHTML = '<span style="color:var(--gray-400);">Loading...</span>';
        try {
            const res = await fetch('php/office_work.php').then(r => r.json());
            if (!res.success) { list.innerHTML = '<span style="color:var(--gray-400);">Failed to load.</span>'; return; }
            const rows = res.office_work || [];
            if (!rows.length) { list.innerHTML = '<span style="color:var(--gray-400);">No office work roles yet.</span>'; return; }
            list.innerHTML = rows.map(o => `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.4rem 0;border-bottom:1px solid var(--gray-100);">
                    <div>
                        <strong>${escHtml(o.name)}</strong>
                        ${o.description ? '<div style="color:var(--gray-400);font-size:12px;">' + escHtml(o.description) + '</div>' : ''}
                    </div>
                    <button class="btn-action btn-action-danger" onclick="deleteOfficeWork(${o.id})" title="Delete">Del</button>
                </div>`).join('');
        } catch (_) {
            list.innerHTML = '<span style="color:var(--gray-400);">Connection error.</span>';
        }
    };

    window.addOfficeWork = async function () {
        const name = document.getElementById('newOfficeWorkName').value.trim();
        const description = document.getElementById('newOfficeWorkDesc').value.trim();
        if (!name) { showToast('Enter a role name.', 'error'); return; }
        try {
            const resp = await fetch('php/office_work.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: name, description: description })
            });
            const result = await resp.json();
            if (result.success) {
                showToast('Office work role added!');
                document.getElementById('newOfficeWorkName').value = '';
                document.getElementById('newOfficeWorkDesc').value = '';
                loadOfficeWork();
            } else {
                showToast(result.message || 'Failed.', 'error');
            }
        } catch (_) {
            showToast('Connection error.', 'error');
        }
    };

    window.deleteOfficeWork = async function (id) {
        if (!confirm('Delete this office work role?')) return;
        try {
            const resp = await fetch('php/office_work.php?id=' + id, { method: 'DELETE' });
            const result = await resp.json();
            if (result.success) {
                showToast('Role deleted.');
                loadOfficeWork();
            } else {
                showToast(result.message || 'Failed.', 'error');
            }
        } catch (_) {
            showToast('Connection error.', 'error');
        }
    };

    loadData();
})();
